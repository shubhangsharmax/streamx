import { Video } from "../models/Video.js";
import { logger } from "../utils/logger.js";
import { transcodeVideo } from "./transcode.service.js";

/**
 * Minimal in-process transcoding queue. CPU-bound FFmpeg jobs run one at a
 * time so a modest Windows laptop is not overwhelmed by parallel encodes.
 * Jobs are not persisted across restarts; a failed job is reported on the
 * video document and can be re-uploaded from the admin dashboard.
 */

const queue = [];
let running = false;

export function enqueueTranscode(videoId) {
  queue.push(String(videoId));
  logger.info(`[queue] Queued transcoding for video ${videoId} (${queue.length} waiting)`);
  // The actual start is deferred so the HTTP response returns immediately.
  setImmediate(processQueue);
}

async function processQueue() {
  if (running) return;
  running = true;

  try {
    while (queue.length > 0) {
      const videoId = queue.shift();
      await runJob(videoId);
    }
  } finally {
    running = false;
  }
}

async function runJob(videoId) {
  // `originalFilePath` is excluded from normal queries (select: false), so it
  // has to be requested explicitly or the transcode job cannot find its source.
  const video = await Video.findById(videoId).select("+originalFilePath");
  if (!video) {
    logger.warn(`[queue] Video ${videoId} no longer exists; skipping transcode`);
    return;
  }

  try {
    video.processingStatus = "processing";
    video.processingError = "";
    video.processingProgress = 1;
    await video.save();

    const result = await transcodeVideo(video, {
      onProgress: async (progress, extra = {}) => {
        await Video.updateOne(
          { _id: videoId },
          {
            $set: {
              processingProgress: progress,
              ...(extra.metadata
                ? {
                    sourceMetadata: {
                      width: extra.metadata.width,
                      height: extra.metadata.height,
                      videoCodec: extra.metadata.videoCodec,
                      audioCodec: extra.metadata.audioCodec,
                      bitrate: extra.metadata.bitrate,
                      sizeBytes: extra.metadata.sizeBytes,
                    },
                  }
                : {}),
            },
          }
        );
      },
    });

    await Video.updateOne(
      { _id: videoId },
      {
        $set: {
          hlsMasterPlaylist: result.hlsMasterPlaylist,
          availableQualities: result.qualities,
          storageProvider: result.storageProvider,
          duration: result.duration,
          processingStatus: "ready",
          processingProgress: 100,
          processingError: "",
          ...(result.posterUrl ? { posterUrl: result.posterUrl } : {}),
          ...(result.thumbnailUrl ? { thumbnailUrl: result.thumbnailUrl } : {}),
          ...(result.backdropUrl ? { backdropUrl: result.backdropUrl } : {}),
        },
      }
    );

    logger.info(`[queue] Transcoding complete for ${videoId}`);
  } catch (error) {
    logger.error(`[queue] Transcoding failed for ${videoId}: ${error.message}`);
    await Video.updateOne(
      { _id: videoId },
      {
        $set: {
          processingStatus: "failed",
          processingError: String(error.message).slice(0, 500),
          processingProgress: 0,
        },
      }
    ).catch(() => {});
  }
}

export function queueStatus() {
  return { running, waiting: queue.length };
}
