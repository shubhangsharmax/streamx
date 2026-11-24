import { Link } from "react-router-dom";
import api from "../../lib/api";
import { useApi } from "../../hooks/useApi";
import { ErrorState, PageLoader } from "../../components/Loader";
import { AlertIcon, ChartIcon, EyeIcon, FilmIcon, ShieldIcon, UploadIcon, UserIcon } from "../../components/Icons";
import { formatClock } from "../../lib/format";

function StatCard({ label, value, hint, icon: Icon, tone = "" }) {
  return (
    <article className={`stat-card ${tone ? `stat-card--${tone}` : ""}`}>
      <span className="stat-card__icon">{Icon ? <Icon width={20} height={20} /> : null}</span>
      <strong>{value}</strong>
      <span>{label}</span>
      {hint && <small>{hint}</small>}
    </article>
  );
}

function statusLabel(status) {
  const labels = {
    ready: "Ready",
    processing: "Processing",
    pending: "Queued",
    failed: "Failed",
    none: "No media",
  };
  return labels[status] || status || "Unknown";
}

export default function AdminDashboard() {
  const dashboard = useApi(() => api.get("/admin/dashboard").then((r) => r.data.data), []);
  const analytics = useApi(() => api.get("/admin/analytics?days=30").then((r) => r.data.data), []);

  if (dashboard.loading) return <PageLoader label="Loading dashboard…" />;
  if (dashboard.error) {
    return <ErrorState message={dashboard.error} onRetry={dashboard.refetch} />;
  }

  const data = dashboard.data;
  if (!data) return null;
  const metrics = analytics.data;

  return (
    <div className="admin-page">
      <header className="admin-head">
        <div>
          <p className="eyebrow">CONTROL ROOM</p>
          <h1>Dashboard</h1>
          <p>Everything happening across StreamX right now.</p>
        </div>
        <Link to="/admin/upload" className="button button--primary">
          <UploadIcon width={17} height={17} /> Upload video
        </Link>
      </header>

      <div className="stat-grid">
        <StatCard label="Total users" value={data.users.total} hint={`${data.users.verified} verified`} icon={UserIcon} />
        <StatCard label="Total videos" value={data.videos.total} hint={`${data.videos.published} published`} icon={FilmIcon} />
        <StatCard
          label="Processing"
          value={data.videos.processing}
          hint={data.videos.failed > 0 ? `${data.videos.failed} failed` : "Queue healthy"}
          icon={UploadIcon}
          tone={data.videos.failed > 0 ? "warn" : ""}
        />
        <StatCard label="Total views" value={data.engagement.views.toLocaleString()} hint={`${data.engagement.playsLast30Days} plays / 30d`} icon={EyeIcon} />
      </div>

      <div className="admin-grid">
        <section className="panel">
          <div className="panel__head panel__head--row">
            <div>
              <h2>Recent uploads</h2>
              <p>Latest transcoding activity.</p>
            </div>
            <Link to="/admin/videos" className="text-link">Manage all</Link>
          </div>

          {data.recentVideos.length === 0 ? (
            <p className="muted">No videos yet. Upload the first title to get started.</p>
          ) : (
            <ul className="admin-list">
              {data.recentVideos.map((video) => (
                <li key={video._id}>
                  <div className="admin-list__thumb">
                    {video.thumbnailUrl ? <img src={video.thumbnailUrl} alt="" /> : <FilmIcon width={18} height={18} />}
                  </div>
                  <div className="admin-list__copy">
                    <strong>{video.title}</strong>
                    <span>
                      {video.processingStatus === "processing" || video.processingStatus === "pending"
                        ? `${statusLabel(video.processingStatus)} · ${video.processingProgress || 0}%`
                        : statusLabel(video.processingStatus)}
                      {video.published ? " · published" : ""}
                    </span>
                    {(video.processingStatus === "processing" || video.processingStatus === "pending") && (
                      <div className="mini-progress">
                        <span style={{ width: `${video.processingProgress || 5}%` }} />
                      </div>
                    )}
                  </div>
                  <Link to={`/title/${video._id}`} className="button button--ghost button--sm">
                    View
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <div className="panel__head panel__head--row">
            <div>
              <h2>QoE snapshot</h2>
              <p>Last 30 days of playback telemetry.</p>
            </div>
            <Link to="/admin/analytics" className="text-link">Full report</Link>
          </div>

          {!metrics ? (
            <p className="muted">Collecting playback events…</p>
          ) : (
            <>
              <div className="metric-grid metric-grid--compact">
                <div>
                  <strong>{metrics.plays.starts}</strong>
                  <span>Play starts</span>
                </div>
                <div>
                  <strong>{metrics.completionRate}%</strong>
                  <span>Completion rate</span>
                </div>
                <div>
                  <strong>{metrics.failureRate}%</strong>
                  <span>Failure rate</span>
                </div>
                <div>
                  <strong>{metrics.bufferingPerPlay}</strong>
                  <span>Buffers / play</span>
                </div>
                <div>
                  <strong>{formatClock(metrics.averageWatchSeconds)}</strong>
                  <span>Avg watch time</span>
                </div>
                <div>
                  <strong>{metrics.watchEntries}</strong>
                  <span>History entries</span>
                </div>
              </div>

              {metrics.mostWatched?.length > 0 && (
                <div className="top-titles">
                  <h3>Most watched</h3>
                  {metrics.mostWatched.slice(0, 4).map((item, index) => (
                    <div key={item.videoId} className="top-titles__row">
                      <span className="top-titles__rank">{index + 1}</span>
                      <span>{item.title}</span>
                      <strong>{item.plays} plays</strong>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>

        <section className="panel">
          <div className="panel__head">
            <h2>New viewers</h2>
            <p>Registrations in the last 30 days.</p>
          </div>
          {data.recentSignups.length === 0 ? (
            <p className="muted">No new signups yet.</p>
          ) : (
            <ul className="admin-list admin-list--compact">
              {data.recentSignups.map((user) => (
                <li key={user._id}>
                  <div className="avatar avatar--sm">{(user.name || "U").slice(0, 1).toUpperCase()}</div>
                  <div className="admin-list__copy">
                    <strong>{user.name}</strong>
                    <span>{user.email}</span>
                  </div>
                  <span className="badge badge--outline">{user.role}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <div className="panel__head">
            <h2>System</h2>
            <p>Processing and storage configuration.</p>
          </div>
          <ul className="system-list">
            <li>
              <ShieldIcon width={17} height={17} />
              <span>Queue</span>
              <strong>{data.system.queue.running ? "Encoding" : "Idle"}</strong>
            </li>
            <li>
              <ChartIcon width={17} height={17} />
              <span>Waiting jobs</span>
              <strong>{data.system.queue.waiting}</strong>
            </li>
            <li>
              <FilmIcon width={17} height={17} />
              <span>Media storage</span>
              <strong>{data.system.mediaStorageProvider}</strong>
            </li>
            <li>
              <AlertIcon width={17} height={17} />
              <span>Failed jobs</span>
              <strong>{data.videos.failed}</strong>
            </li>
          </ul>
          {data.videos.failed > 0 && (
            <p className="form-alert form-alert--warn">
              <AlertIcon width={16} height={16} /> Some uploads failed to transcode. Open Videos to retry.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
