import mongoose from "mongoose";

const qoeEventSchema = new mongoose.Schema(
  {
    videoId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Video",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    sessionId: {
      type: String,
      required: true,
      index: true,
      maxlength: 120,
    },
    type: {
      type: String,
      required: true,
      enum: [
        "playback_start",
        "playback_pause",
        "playback_complete",
        "buffer_start",
        "buffer_end",
        "playback_error",
        "quality_change",
        "progress",
        "seek",
      ],
      index: true,
    },
    position: { type: Number, default: 0, min: 0 },
    duration: { type: Number, default: 0, min: 0 },
    quality: { type: String, default: "" },
    bufferDuration: { type: Number, default: 0, min: 0 },
    message: { type: String, default: "", maxlength: 500 },
    createdAt: { type: Date, default: Date.now, index: true },
  },
  { versionKey: false }
);

qoeEventSchema.index({ videoId: 1, type: 1, createdAt: -1 });
qoeEventSchema.index({ createdAt: -1 });

export const QoeEvent = mongoose.model("QoeEvent", qoeEventSchema);
export default QoeEvent;
