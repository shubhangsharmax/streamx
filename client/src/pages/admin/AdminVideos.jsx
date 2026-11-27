import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../../lib/api";
import { useApi } from "../../hooks/useApi";
import { ErrorState, PageLoader, EmptyState } from "../../components/Loader";
import { useToast } from "../../context/ToastContext";
import { AlertIcon, EditIcon, FilmIcon, RefreshIcon, TrashIcon, UploadIcon } from "../../components/Icons";
import { formatDuration } from "../../lib/format";
import { imageSrc, resolveAssetUrl } from "../../lib/media";

const STATUSES = [
  { value: "", label: "All statuses" },
  { value: "published", label: "Published" },
  { value: "draft", label: "Drafts" },
  { value: "processing", label: "Processing" },
  { value: "failed", label: "Failed" },
];

function statusClass(status) {
  return `status status--${status || "none"}`;
}

const EMPTY_FORM = {
  title: "",
  description: "",
  genre: "",
  contentType: "movie",
  releaseYear: new Date().getFullYear(),
  rating: "",
  maturityRating: "NR",
  featured: false,
  downloadable: false,
  cast: "",
  tags: "",
};

function EditModal({ video, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    title: video.title || "",
    description: video.description || "",
    genre: video.genre || "",
    contentType: video.contentType || "movie",
    releaseYear: video.releaseYear || EMPTY_FORM.releaseYear,
    rating: video.rating ?? "",
    maturityRating: video.maturityRating || "NR",
    featured: Boolean(video.featured),
    downloadable: Boolean(video.downloadable),
    cast: (video.cast || []).join(", "),
    tags: (video.tags || []).join(", "),
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const change = (key) => (event) => {
    const value = event.target.type === "checkbox" ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [key]: value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.put(`/admin/videos/${video._id}`, {
        title: form.title.trim(),
        description: form.description.trim(),
        genre: form.genre.trim(),
        contentType: form.contentType,
        releaseYear: Number(form.releaseYear),
        rating: form.rating === "" ? null : Number(form.rating),
        maturityRating: form.maturityRating,
        featured: form.featured,
        downloadable: form.downloadable,
        cast: form.cast.split(",").map((item) => item.trim()).filter(Boolean),
        tags: form.tags.split(",").map((item) => item.trim()).filter(Boolean),
      });
      toast.success("Video updated");
      onSaved();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, "Could not update the video"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="edit-video-title">
        <div className="modal__head">
          <div>
            <p className="eyebrow">EDIT TITLE</p>
            <h2 id="edit-video-title">{video.title}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close dialog">
            ✕
          </button>
        </div>

        {error && (
          <div className="form-alert" role="alert">
            <AlertIcon width={17} height={17} /> <span>{error}</span>
          </div>
        )}

        <form className="form modal__body" onSubmit={submit}>
          <label className="field">
            <span>Title</span>
            <input value={form.title} onChange={change("title")} required />
          </label>
          <label className="field">
            <span>Description</span>
            <textarea rows={4} value={form.description} onChange={change("description")} required />
          </label>
          <div className="form__grid">
            <label className="field">
              <span>Genre</span>
              <input value={form.genre} onChange={change("genre")} required />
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
            <input value={form.cast} onChange={change("cast")} />
          </label>
          <label className="field">
            <span>Tags (comma separated)</span>
            <input value={form.tags} onChange={change("tags")} />
          </label>

          <div className="form__checks">
            <label className="check">
              <input type="checkbox" checked={form.featured} onChange={change("featured")} /> Featured on homepage
            </label>
            <label className="check">
              <input type="checkbox" checked={form.downloadable} onChange={change("downloadable")} /> Allow downloads
            </label>
          </div>

          <div className="modal__actions">
            <button type="button" className="button button--ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="button button--primary" disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function AdminVideos() {
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [busyId, setBusyId] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const { data, loading, error, refetch } = useApi(
    () =>
      api
        .get("/admin/videos", { params: { page, limit: 20, status: status || undefined, search: search || undefined } })
        .then((response) => response.data),
    [page, status, search]
  );

  const act = async (id, action, successMessage, confirmMessage) => {
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    setBusyId(id);
    try {
      await action();
      toast.success(successMessage);
      refetch().catch(() => {});
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId("");
    }
  };

  const togglePublish = (video) =>
    act(
      video._id,
      () => api.post(`/admin/videos/${video._id}/publish`, { published: !video.published }),
      video.published ? "Video unpublished" : "Video published"
    );

  const remove = (video) =>
    act(
      video._id,
      () => api.delete(`/admin/videos/${video._id}`),
      "Video deleted",
      `Delete "${video.title}"? Media files, watch history and analytics for this title will also be removed.`
    );

  const retranscode = (video) =>
    act(
      video._id,
      () => api.post(`/admin/videos/${video._id}/retranscode`),
      "Transcoding re-queued"
    );

  const videos = data?.data || [];
  const pagination = data?.pagination;

  return (
    <div className="admin-page">
      <header className="admin-head">
        <div>
          <p className="eyebrow">CATALOGUE</p>
          <h1>Videos</h1>
          <p>Publish, edit and monitor every title in the library.</p>
        </div>
        <Link to="/admin/upload" className="button button--primary">
          <UploadIcon width={17} height={17} /> Upload video
        </Link>
      </header>

      <div className="admin-toolbar">
        <label className="search-inline">
          <span className="sr-only">Search videos</span>
          <input
            placeholder="Search by title or genre…"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
        </label>
        <label className="select-field select-field--inline">
          <span>Status</span>
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            {STATUSES.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <button type="button" className="button button--ghost button--sm" onClick={() => refetch().catch(() => {})} disabled={loading}>
          <RefreshIcon width={15} height={15} /> Refresh
        </button>
      </div>

      {loading && !data ? (
        <PageLoader label="Loading catalogue…" />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : videos.length === 0 ? (
        <EmptyState
          title="No videos match this view"
          message="Adjust the filters, or upload a new title to the catalogue."
          action={<Link to="/admin/upload" className="button button--primary">Upload video</Link>}
        />
      ) : (
        <div className="table-wrap panel">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Status</th>
                <th>Audience</th>
                <th>Quality</th>
                <th>Views</th>
                <th>Visibility</th>
                <th className="admin-table__actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {videos.map((video) => (
                <tr key={video._id}>
                  <td>
                    <div className="table-title">
                      <span className="table-title__thumb">
                        {video.thumbnailUrl ? (
                          <img src={imageSrc(resolveAssetUrl(video.thumbnailUrl))} alt="" />
                        ) : (
                          <FilmIcon width={16} height={16} />
                        )}
                      </span>
                      <div>
                        <Link to={`/title/${video.slug || video._id}`}>{video.title}</Link>
                        <span>
                          {video.genre} · {video.releaseYear} · {formatDuration(video.duration)}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className={statusClass(video.processingStatus)}>
                      {video.processingStatus || "none"}
                    </span>
                    {(video.processingStatus === "processing" || video.processingStatus === "pending") && (
                      <div className="mini-progress">
                        <span style={{ width: `${video.processingProgress || 5}%` }} />
                      </div>
                    )}
                    {video.processingError && (
                      <small className="field__error" title={video.processingError}>
                        {video.processingError.slice(0, 60)}…
                      </small>
                    )}
                  </td>
                  <td>
                    <span className={`maturity maturity--${(video.maturityRating || "NR").toLowerCase()}`}>
                      {video.maturityRating || "NR"}
                    </span>
                  </td>
                  <td>
                    {video.availableQualities?.length > 0
                      ? video.availableQualities.map((quality) => quality.label).join(" / ")
                      : "—"}
                  </td>
                  <td>{Number(video.views || 0).toLocaleString()}</td>
                  <td>
                    {video.published ? (
                      <span className="badge badge--success">Published</span>
                    ) : (
                      <span className="badge badge--outline">Draft</span>
                    )}
                  </td>
                  <td className="admin-table__actions">
                    <div className="table-actions">
                      <button
                        type="button"
                        className="icon-button"
                        onClick={() => setEditing(video)}
                        aria-label={`Edit ${video.title}`}
                        title="Edit"
                      >
                        <EditIcon width={16} height={16} />
                      </button>
                      <button
                        type="button"
                        className="button button--ghost button--sm"
                        onClick={() => togglePublish(video)}
                        disabled={busyId === video._id}
                      >
                        {video.published ? "Unpublish" : "Publish"}
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        onClick={() => retranscode(video)}
                        disabled={busyId === video._id}
                        aria-label={`Retranscode ${video.title}`}
                        title="Retranscode"
                      >
                        <RefreshIcon width={16} height={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-button icon-button--danger"
                        onClick={() => remove(video)}
                        disabled={busyId === video._id}
                        aria-label={`Delete ${video.title}`}
                        title="Delete"
                      >
                        <TrashIcon width={16} height={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pagination && pagination.pages > 1 && (
        <div className="pagination">
          <button
            type="button"
            className="button button--ghost button--sm"
            disabled={!pagination.hasPrev}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            Previous
          </button>
          <span>
            Page {pagination.page} of {pagination.pages}
          </span>
          <button
            type="button"
            className="button button--ghost button--sm"
            disabled={!pagination.hasNext}
            onClick={() => setPage((value) => value + 1)}
          >
            Next
          </button>
        </div>
      )}

      {editing && (
        <EditModal
          video={editing}
          onClose={() => setEditing(null)}
          onSaved={() => refetch().catch(() => {})}
        />
      )}
    </div>
  );
}
