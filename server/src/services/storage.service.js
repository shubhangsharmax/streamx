import fs from "node:fs/promises";
import path from "node:path";
import { createReadStream } from "node:fs";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { ApiError } from "../utils/ApiError.js";

/**
 * Media storage abstraction.
 *
 * local  -> files live under server/uploads and are streamed by the API.
 * azure  -> renditions are uploaded to Azure Blob Storage and served via blob URLs.
 *
 * The application never requires Azure credentials for local development.
 */

const MEDIA_ROOT = path.join(env.uploadsRoot, "media");
const PUBLIC_ROOT = path.join(env.uploadsRoot, "public");
const ORIGINALS_ROOT = path.join(env.uploadsRoot, "originals");
const TEMP_ROOT = path.join(env.uploadsRoot, "tmp");

let azureClientPromise = null;

export async function ensureStorage() {
  await Promise.all(
    [MEDIA_ROOT, PUBLIC_ROOT, ORIGINALS_ROOT, TEMP_ROOT].map((dir) =>
      fs.mkdir(dir, { recursive: true })
    )
  );
}

export function paths() {
  return { MEDIA_ROOT, PUBLIC_ROOT, ORIGINALS_ROOT, TEMP_ROOT };
}

export function isAzureEnabled() {
  return env.storageProvider === "azure";
}

async function getBlobContainerClient() {
  if (!env.azureStorageConnectionString || !env.azureStorageContainer) {
    throw ApiError.badRequest(
      "Azure Blob Storage is selected but AZURE_STORAGE_CONNECTION_STRING or AZURE_STORAGE_CONTAINER is missing",
      { code: "AZURE_NOT_CONFIGURED" }
    );
  }

  if (!azureClientPromise) {
    azureClientPromise = (async () => {
      const { BlobServiceClient } = await import("@azure/storage-blob");
      const service = BlobServiceClient.fromConnectionString(env.azureStorageConnectionString);
      const container = service.getContainerClient(env.azureStorageContainer);
      await container.createIfNotExists();
      return container;
    })().catch((error) => {
      azureClientPromise = null;
      throw error;
    });
  }
  return azureClientPromise;
}

async function* walkDirectory(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walkDirectory(fullPath);
    } else {
      yield fullPath;
    }
  }
}

/**
 * Uploads a transcoded HLS directory to Azure and returns the public master URL.
 * @returns {Promise<{baseUrl: string, masterUrl: string}>}
 */
export async function uploadHlsDirectory(videoId, localDir) {
  const container = await getBlobContainerClient();
  const prefix = `media/${videoId}`;

  for await (const filePath of walkDirectory(localDir)) {
    const relative = path.relative(localDir, filePath).split(path.sep).join("/");
    const blobName = `${prefix}/${relative}`;
    const blob = container.getBlockBlobClient(blobName);
    await blob.uploadFile(filePath, {
      blobHTTPHeaders: {
        blobContentType: contentTypeForFile(filePath),
        blobCacheControl: relative.endsWith(".m3u8")
          ? "public, max-age=30"
          : "public, max-age=31536000, immutable",
      },
    });
  }

  const baseUrl = `${container.url}/${prefix}`;
  logger.info(`[storage] Uploaded HLS tree for video ${videoId} to Azure Blob Storage`);
  return { baseUrl, masterUrl: `${baseUrl}/master.m3u8` };
}

export async function uploadFileToAzure(blobName, localPath, contentType) {
  const container = await getBlobContainerClient();
  const blob = container.getBlockBlobClient(blobName);
  await blob.uploadFile(localPath, {
    blobHTTPHeaders: {
      blobContentType: contentType || contentTypeForFile(localPath),
      blobCacheControl: "public, max-age=31536000, immutable",
    },
  });
  return blob.url;
}

function contentTypeForFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    ".m3u8": "application/vnd.apple.mpegurl",
    ".ts": "video/mp2t",
    ".m4s": "video/iso.segment",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".vtt": "text/vtt",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".json": "application/json",
  };
  return map[ext] || "application/octet-stream";
}

export function mediaContentType(filePath) {
  return contentTypeForFile(filePath);
}

/**
 * Copies a locally generated poster/thumbnail to the public media folder and
 * returns its publicly accessible URL. Azure uses a blob URL instead.
 */
export async function publishPublicAsset(videoId, fileName, localFilePath) {
  if (isAzureEnabled()) {
    const blobName = `media/${videoId}/public/${fileName}`;
    return uploadFileToAzure(blobName, localFilePath);
  }

  const targetDir = path.join(PUBLIC_ROOT, String(videoId));
  await fs.mkdir(targetDir, { recursive: true });
  const targetPath = path.join(targetDir, fileName);
  await fs.copyFile(localFilePath, targetPath);
  return publicUrlForFile(`${videoId}/${fileName}`);
}

/**
 * Resolve a media-relative path while preventing directory traversal.
 */
export function resolveMediaPath(videoId, relativePath) {
  const normalizedId = String(videoId);
  if (!/^[a-fA-F0-9]{24}$/.test(normalizedId)) {
    throw ApiError.badRequest("Invalid media identifier");
  }

  const baseDir = path.join(MEDIA_ROOT, normalizedId);
  const target = path.resolve(baseDir, relativePath);
  const relative = path.relative(baseDir, target);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw ApiError.badRequest("Invalid media path");
  }
  return target;
}

export async function fileExists(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile();
  } catch {
    return false;
  }
}

export function createMediaReadStream(filePath) {
  return createReadStream(filePath);
}

export async function removeVideoStorage(videoId) {
  const dirs = [
    path.join(MEDIA_ROOT, String(videoId)),
    path.join(ORIGINALS_ROOT, String(videoId)),
  ];
  await Promise.all(
    dirs.map(async (dir) => {
      if (dir.startsWith(env.uploadsRoot)) {
        await fs.rm(dir, { recursive: true, force: true });
      }
    })
  );

  if (isAzureEnabled()) {
    try {
      const container = await getBlobContainerClient();
      for await (const blob of container.listBlobsFlat({ prefix: `media/${videoId}/` })) {
        await container.getBlockBlobClient(blob.name).deleteIfExists();
      }
    } catch (error) {
      logger.warn(`[storage] Could not remove Azure blobs for ${videoId}: ${error.message}`);
    }
  }
}

export function publicUrlForFile(filename) {
  return `/media/public/${filename}`;
}

export const storage = {
  ensureStorage,
  paths,
  isAzureEnabled,
  uploadHlsDirectory,
  uploadFileToAzure,
  resolveMediaPath,
  fileExists,
  createMediaReadStream,
  removeVideoStorage,
  publicUrlForFile,
  publishPublicAsset,
  mediaContentType,
};

export default storage;
