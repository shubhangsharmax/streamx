import mongoose from "mongoose";
import { formatDuration } from "../utils/slug.js";

const qualitySchema = new mongoose.Schema(
  {
    label: { type: String, required: true }, // e.g. "720p"
    height: { type: Number, required: true },
    bandwidth: { type: Number, required: true }, // bits per second
    playlist: { type: String, required: true }, // relative playlist URL
  },
  { _id: false }
);

const subtitleSchema = new mongoose.Schema(
  {
    lang: { type: String, required: true }, // e.g. "en"
    label: { type: String, required: true }, // e.g. "English"
    url: { type: String, required: true },
    default: { type: Boolean, default: false },
  },
  { _id: false }
);

const videoSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      maxlength: [160, "Title is too long"],
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      required: [true, "Description is required"],
      trim: true,
      maxlength: [3000, "Description is too long"],
    },
    genre: {
      type: String,
      required: [true, "Genre is required"],
      trim: true,
      index: true,
    },
    contentType: {
      type: String,
      enum: ["movie", "series"],
      default: "movie",
      index: true,
    },
    releaseYear: {
      type: Number,
      required: true,
      min: [1888, "Release year is invalid"],
      max: [2100, "Release year is invalid"],
      index: true,
    },
    duration: {
      type: Number, // seconds
      default: 0,
      min: 0,
    },
    rating: {
      type: Number,
      min: 0,
      max: 10,
      default: null,
    },
    maturityRating: {
      type: String,
      enum: ["G", "PG", "PG-13", "R", "TV-14", "TV-MA", "NR"],
      default: "NR",
    },
    cast: [{ type: String, trim: true }],
    thumbnailUrl: { type: String, default: "" },
    posterUrl: { type: String, default: "" },
    backdropUrl: { type: String, default: "" },
    videoUrl: { type: String, default: "" },
    // HLS master playlist. For local storage this is an API path.
    hlsMasterPlaylist: { type: String, default: "" },
    availableQualities: { type: [qualitySchema], default: [] },
    subtitles: { type: [subtitleSchema], default: [] },
    featured: { type: Boolean, default: false, index: true },
    published: { type: Boolean, default: false, index: true },
    downloadable: { type: Boolean, default: false },
    views: { type: Number, default: 0, min: 0 },
    tags: [{ type: String, trim: true }],
    trendingScore: { type: Number, default: 0, index: true },
    processingStatus: {
      type: String,
      enum: ["none", "pending", "processing", "ready", "failed"],
      default: "none",
      index: true,
    },
    processingError: { type: String, default: "" },
    processingProgress: { type: Number, default: 0, min: 0, max: 100 },
    storageProvider: { type: String, enum: ["local", "azure", "external"], default: "local" },
    storageKey: { type: String, default: "" }, // folder key inside uploads/media
    originalFilePath: { type: String, default: "", select: false },
    sourceMetadata: {
      width: Number,
      height: Number,
      videoCodec: String,
      audioCodec: String,
      bitrate: Number,
      sizeBytes: Number,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        delete ret.originalFilePath;
        delete ret.__v;
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

videoSchema.virtual("durationLabel").get(function durationLabel() {
  return formatDuration(this.duration);
});

videoSchema.virtual("year").get(function year() {
  return this.releaseYear;
});

// Full text search across the catalogue.
videoSchema.index({ title: "text", description: "text", genre: "text", tags: "text" });
videoSchema.index({ published: 1, createdAt: -1 });
videoSchema.index({ published: 1, genre: 1, releaseYear: -1 });

export const Video = mongoose.model("Video", videoSchema);
export default Video;
