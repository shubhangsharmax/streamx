import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api, { fieldErrors, getErrorMessage } from "../../lib/api";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../context/ToastContext";
import { AlertIcon, CheckIcon, FilmIcon, UploadIcon } from "../../components/Icons";

const EXTENSIONS = [".mp4", ".mkv", ".mov", ".webm", ".avi", ".m4v"];
// Evaluated once so the initial form state stays deterministic.
const CURRENT_YEAR = new Date().getFullYear();

export default function AdminUpload() {
  const toast = useToast();
  const diagnostics = useApi(() => api.get("/admin/diagnostics").then((r) => r.data.data), []);
  const fileRef = useRef(null);

  const [form, setForm] = useState({
    title: "",
    description: "",
    genre: "",
    contentType: "movie",
    releaseYear: CURRENT_YEAR,
    rating: "",
    maturityRating: "NR",
    featured: false,
    downloadable: true,
    cast: "",
    tags: "",
  });
  const [file, setFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [created, setCreated] = useState(null);

  const maxBytes = (diagnostics.data?.maxUploadMB || 2048) * 1024 * 1024;

  // Poll the transcoding status until the job finishes.
  useEffect(() => {
    if (!created?._id) return undefined;
    if (created.processingStatus === "ready" || created.processingStatus === "failed") return undefined;

    const timer = setInterval(async () => {
      try {
        const { data } = await api.get(`/admin/videos/${created._id}`);
        setCreated(data.data);
        if (data.data.processingStatus === "ready") {
          toast.success("Transcoding complete — the title is ready to publish.");
        } else if (data.data.processingStatus === "failed") {
          toast.error("Transcoding failed. Check the processing error below.");
        }
      } catch {
        // Ignore transient polling failures.
      }
    }, 3000);

    return () => clearInterval(timer);
  }, [created?._id, created?.processingStatus, toast]);

  const change = (key) => (event) => {
    const value = event.target.type === "checkbox" ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [key]: value }));
  };

  const pickFile = (event) => {
    const selected = event.target.files?.[0] || null;
    setError("");
    if (!selected) {
      setFile(null);
      return;
    }
    const ext = selected.name.slice(selected.name.lastIndexOf(".")).toLowerCase();
    if (!EXTENSIONS.includes(ext)) {
      setError(`Unsupported file type ${ext}. Allowed: ${EXTENSIONS.join(", ")}`);
      setFile(null);
      return;
    }
    if (selected.size > maxBytes) {
      setError(`That file is too large. Maximum ${Math.round(maxBytes / (1024 * 1024))} MB.`);
      setFile(null);
      return;
    }
    setFile(selected);
  };

  const resetForm = () => {
    setForm((current) => ({
      ...current,
      title: "",
      description: "",
      genre: "",
      rating: "",
      cast: "",
      tags: "",
    }));
    setFile(null);
    setErrors({});
    setError("");
    setUploadPercent(0);
    if (fileRef.current) fileRef.current.value = "";
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setErrors({});

    if (!file) {
      setError("Choose a video file to upload.");
      return;
    }
    if (form.title.trim().length < 1) {
      setError("A title is required.");
      return;
    }
    if (form.description.trim().length < 10) {
      setError("Add a description of at least 10 characters.");
      return;
    }

    const body = new FormData();
    body.append("video", file);
    body.append("title", form.title.trim());
    body.append("description", form.description.trim());
    body.append("genre", form.genre.trim());
    body.append("contentType", form.contentType);
    body.append("releaseYear", String(form.releaseYear));
    body.append("maturityRating", form.maturityRating);
    body.append("featured", String(form.featured));
    body.append("downloadable", String(form.downloadable));
    body.append("cast", form.cast);
    body.append("tags", form.tags);
    if (form.rating !== "") body.append("rating", String(form.rating));

    setUploading(true);
    setUploadPercent(0);
    setCreated(null);

    try {
      const { data } = await api.post("/admin/videos", body, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 0,
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            setUploadPercent(Math.round((progressEvent.loaded / progressEvent.total) * 100));
          }
        },
      });
      setCreated(data.data);
      toast.success("Upload received. Transcoding started.");
      resetForm();
    } catch (err) {
      setError(getErrorMessage(err, "Upload failed"));
      setErrors(fieldErrors(err));
    } finally {
      setUploading(false);
    }
  };

  const status = created?.processingStatus;
  const progress = status === "ready" ? 100 : created?.processingProgress || 0;

  return (
    <div className="admin-page">
      <header className="admin-head">
        <div>
          <p className="eyebrow">MEDIA INGESTION</p>
          <h1>Upload video</h1>
          <p>Upload a source file. StreamX inspects it with FFprobe and builds a 360p / 480p / 720p HLS ladder.</p>
        </div>
        <Link to="/admin/videos" className="button button--ghost">
          <FilmIcon width={17} height={17} /> Manage videos
        </Link>
      </header>

      {diagnostics.data && (
        <div className="upload-diagnostics">
          <span><strong>Max file</strong> {diagnostics.data.maxUploadMB} MB</span>
          <span><strong>Formats</strong> {diagnostics.data.allowedFormats.join(" ")}</span>
          <span><strong>Storage</strong> {diagnostics.data.storageProvider}</span>
          <span><strong>FFmpeg</strong> {diagnostics.data.ffmpegPath}</span>
        </div>
      )}

      {error && (
        <div className="form-alert" role="alert">
          <AlertIcon width={18} height={18} />
          <span>{error}</span>
        </div>
      )}

      {created && (
        <div className="panel upload-status">
          <div className="panel__head panel__head--row">
            <div>
              <h2>Processing “{created.title}”</h2>
              <p>
                {status === "ready"
                  ? "All renditions are ready. Publish it from the Videos page."
                  : status === "failed"
                    ? "The transcode job failed."
                    : "FFmpeg is generating the adaptive HLS ladder. This page updates automatically."}
              </p>
            </div>
            <span className={`status status--${status || "pending"}`}>{status || "queued"}</span>
          </div>

          <div className="upload-progress">
            <span style={{ width: `${progress}%` }} />
          </div>
          <div className="upload-progress__meta">
            <span>{progress}%</span>
            <span>
              {created.availableQualities?.length > 0
                ? created.availableQualities.map((quality) => quality.label).join(" · ")
                : "Waiting for renditions…"}
            </span>
          </div>

          {created.processingError && (
            <p className="form-alert form-alert--warn">
              <AlertIcon width={16} height={16} /> {created.processingError}
            </p>
          )}

          <div className="button-row">
            {status === "ready" && (
              <Link to="/admin/videos" className="button button--primary">
                Publish now
              </Link>
            )}
            {status === "failed" && (
              <button
                type="button"
                className="button button--primary"
                onClick={async () => {
                  try {
                    await api.post(`/admin/videos/${created._id}/retranscode`);
                    setCreated({ ...created, processingStatus: "pending", processingProgress: 0 });
                    toast.success("Retry queued");
                  } catch (err) {
                    toast.error(getErrorMessage(err));
                  }
                }}
              >
                Retry transcoding
              </button>
            )}
            <Link to={`/title/${created._id}`} className="button button--glass">
              Preview title page
            </Link>
          </div>
        </div>
      )}

      <form className="panel upload-form" onSubmit={submit}>
        <div className="panel__head">
          <h2>Source file</h2>
          <p>CPU-based FFmpeg transcoding runs one job at a time to keep your machine responsive.</p>
        </div>

        <label className={`file-drop ${file ? "file-drop--filled" : ""}`}>
          <input ref={fileRef} type="file" accept={EXTENSIONS.join(",")} onChange={pickFile} />
          <span className="file-drop__icon">{file ? <CheckIcon width={24} height={24} /> : <UploadIcon width={24} height={24} />}</span>
          <strong>{file ? file.name : "Choose a video file"}</strong>
          <span>
            {file
              ? `${(file.size / (1024 * 1024)).toFixed(1)} MB · ready to upload`
              : `MP4, MKV, MOV, WEBM, AVI or M4V · up to ${Math.round(maxBytes / (1024 * 1024))} MB`}
          </span>
        </label>

        {uploading && (
          <div className="upload-progress">
            <span style={{ width: `${uploadPercent}%` }} />
          </div>
        )}

        <div className="panel__head panel__head--spaced">
          <h2>Metadata</h2>
          <p>Shown across the catalogue and details pages.</p>
        </div>

        <div className="form">
          <label className="field">
            <span>Title</span>
            <input value={form.title} onChange={change("title")} required placeholder="The Dark Horizon" aria-invalid={Boolean(errors.title)} />
            {errors.title && <small className="field__error">{errors.title}</small>}
          </label>

          <label className="field">
            <span>Description</span>
            <textarea
              rows={4}
              value={form.description}
              onChange={change("description")}
              required
              placeholder="A short synopsis that sells the story…"
              aria-invalid={Boolean(errors.description)}
            />
            {errors.description && <small className="field__error">{errors.description}</small>}
          </label>

          <div className="form__grid">
            <label className="field">
              <span>Genre</span>
              <input value={form.genre} onChange={change("genre")} required placeholder="Action" aria-invalid={Boolean(errors.genre)} />
              {errors.genre && <small className="field__error">{errors.genre}</small>}
            </label>
            <label className="field">
              <span>Type</span>
              <select value={form.contentType} onChange={change("contentType")}>
                <option value="movie">Movie</option>
                <option value="series">Series</option>
              </select>
            </label>
            <label className="field">
              <span>Release year</span>
              <input type="number" min="1888" max="2100" value={form.releaseYear} onChange={change("releaseYear")} />
            </label>
            <label className="field">
              <span>Rating (0–10)</span>
              <input type="number" min="0" max="10" step="0.1" value={form.rating} onChange={change("rating")} />
            </label>
            <label className="field">
              <span>Maturity rating</span>
              <select value={form.maturityRating} onChange={change("maturityRating")}>
                {["G", "PG", "PG-13", "R", "TV-14", "TV-MA", "NR"].map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="field">
            <span>Cast (comma separated)</span>
            <input value={form.cast} onChange={change("cast")} placeholder="Mara Voss, Elias Kane" />
          </label>

          <label className="field">
            <span>Tags (comma separated)</span>
            <input value={form.tags} onChange={change("tags")} placeholder="thriller, arctic" />
          </label>

          <div className="form__checks">
            <label className="check">
              <input type="checkbox" checked={form.featured} onChange={change("featured")} /> Feature on homepage
            </label>
            <label className="check">
              <input type="checkbox" checked={form.downloadable} onChange={change("downloadable")} /> Allow downloads
            </label>
          </div>
        </div>

        <div className="upload-form__actions">
          <button type="submit" className="button button--primary button--lg" disabled={uploading}>
            {uploading ? `Uploading… ${uploadPercent}%` : "Upload and transcode"}
          </button>
          <Link to="/admin/videos" className="button button--ghost">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
