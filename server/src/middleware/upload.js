import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";

const TEMP_DIR = path.join(env.uploadsRoot, "tmp");
fs.mkdirSync(TEMP_DIR, { recursive: true });

const ALLOWED_EXTENSIONS = new Set([".mp4", ".mkv", ".mov", ".webm", ".avi", ".m4v"]);
const ALLOWED_MIME = /^video\/(mp4|quicktime|x-matroska|webm|x-msvideo|x-m4v|avi)$/;

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, TEMP_DIR),
  filename: (_req, file, callback) => {
    const ext = path.extname(file.originalname || "").toLowerCase() || ".mp4";
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
    callback(null, `${unique}${ext}`);
  },
});

function fileFilter(_req, file, callback) {
  const ext = path.extname(file.originalname || "").toLowerCase();
  const mime = String(file.mimetype || "");

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return callback(
      ApiError.badRequest(
        `Unsupported video format "${ext || "unknown"}". Allowed: ${[...ALLOWED_EXTENSIONS].join(", ")}`,
        { code: "UNSUPPORTED_FILE_TYPE" }
      )
    );
  }
  if (!ALLOWED_MIME.test(mime)) {
    return callback(
      ApiError.badRequest("Unsupported video MIME type", { code: "UNSUPPORTED_FILE_TYPE" })
    );
  }
  return callback(null, true);
}

export const uploadVideo = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.uploadMaxBytes,
    files: 1,
  },
}).single("video");

/** Multer wrapper that forwards errors to the central error handler. */
export function handleVideoUpload(req, res, next) {
  uploadVideo(req, res, (error) => {
    if (error) return next(error);
    return next();
  });
}

export default handleVideoUpload;
