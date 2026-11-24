import { useState } from "react";
import api from "../../lib/api";
import { useApi } from "../../hooks/useApi";
import { ErrorState, PageLoader } from "../../components/Loader";
import { AlertIcon, ChartIcon, EyeIcon, FilmIcon, StarIcon } from "../../components/Icons";
import { formatClock } from "../../lib/format";

export default function AdminAnalytics() {
  const [days, setDays] = useState(30);
  const { data, loading, error, refetch } = useApi(
    () => api.get(`/admin/analytics?days=${days}`).then((response) => response.data.data),
    [days]
  );

  if (loading && !data) return <PageLoader label="Crunching playback telemetry…" />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!data) return null;

  const maxPlays = Math.max(1, ...data.dailyPlays.map((item) => item.plays));
  const maxQuality = Math.max(1, ...data.qualityDistribution.map((item) => item.count));

  return (
    <div className="admin-page">
      <header className="admin-head">
        <div>
          <p className="eyebrow">QUALITY OF EXPERIENCE</p>
          <h1>Playback analytics</h1>
          <p>Aggregated, privacy-conscious playback telemetry collected by the StreamX player.</p>
        </div>
        <label className="select-field select-field--inline">
          <span>Range</span>
          <select value={days} onChange={(event) => setDays(Number(event.target.value))}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        </label>
      </header>

      <div className="stat-grid">
        <article className="stat-card">
          <span className="stat-card__icon"><EyeIcon width={20} height={20} /></span>
          <strong>{data.plays.starts}</strong>
          <span>Play starts</span>
          <small>{data.plays.completes} completed</small>
        </article>
        <article className="stat-card">
          <span className="stat-card__icon"><ChartIcon width={20} height={20} /></span>
          <strong>{data.completionRate}%</strong>
          <span>Completion rate</span>
          <small>{data.historyCompletionRate}% of history entries</small>
        </article>
        <article className="stat-card">
          <span className="stat-card__icon"><AlertIcon width={20} height={20} /></span>
          <strong>{data.failureRate}%</strong>
          <span>Playback failures</span>
          <small>{data.plays.failures} fatal errors</small>
        </article>
        <article className="stat-card">
          <span className="stat-card__icon"><FilmIcon width={20} height={20} /></span>
          <strong>{data.bufferingPerPlay}</strong>
          <span>Buffers per play</span>
          <small>Avg buffer {data.averageBufferSeconds}s</small>
        </article>
        <article className="stat-card">
          <span className="stat-card__icon"><StarIcon width={20} height={20} /></span>
          <strong>{formatClock(data.averageWatchSeconds)}</strong>
          <span>Average watch time</span>
          <small>{data.watchEntries} history entries</small>
        </article>
      </div>

      <div className="admin-grid">
        <section className="panel">
          <div className="panel__head">
            <h2>Daily plays</h2>
            <p>Playback starts per day in the selected range.</p>
          </div>

          {data.dailyPlays.length === 0 ? (
            <p className="muted">No playback events recorded yet.</p>
          ) : (
            <div className="bar-chart" role="img" aria-label="Daily play starts bar chart">
              {data.dailyPlays.map((item) => (
                <div className="bar-chart__col" key={item.date}>
                  <div className="bar-chart__value">{item.plays}</div>
                  <div className="bar-chart__bar" style={{ height: `${Math.max(4, (item.plays / maxPlays) * 100)}%` }} />
                  <span>{item.date.slice(5)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel__head">
            <h2>Quality distribution</h2>
            <p>Which rendition players selected.</p>
          </div>

          {data.qualityDistribution.length === 0 ? (
            <p className="muted">Quality telemetry appears after playback starts.</p>
          ) : (
            <div className="quality-bars">
              {data.qualityDistribution.map((item) => (
                <div className="quality-bars__row" key={item.quality}>
                  <span>{item.quality}</span>
                  <div className="quality-bars__track">
                    <span style={{ width: `${(item.count / maxQuality) * 100}%` }} />
                  </div>
                  <strong>{item.count}</strong>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel__head">
            <h2>Most watched</h2>
            <p>Play starts grouped by title.</p>
          </div>

          {data.mostWatched.length === 0 ? (
            <p className="muted">No titles have been played in this range.</p>
          ) : (
            <ul className="most-watched">
              {data.mostWatched.map((item, index) => (
                <li key={item.videoId}>
                  <span className="most-watched__rank">{index + 1}</span>
                  <div>
                    <strong>{item.title}</strong>
                    <span>{item.genre} · {Number(item.views || 0).toLocaleString()} views</span>
                  </div>
                  <strong>{item.plays} plays</strong>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <div className="panel__head">
            <h2>Recent playback errors</h2>
            <p>Fatal errors reported by HLS.js and native players.</p>
          </div>

          {data.recentErrors.length === 0 ? (
            <p className="muted">No playback errors recorded. Nice.</p>
          ) : (
            <ul className="error-list">
              {data.recentErrors.map((item) => (
                <li key={`${item.videoId}-${item.createdAt}`}>
                  <AlertIcon width={16} height={16} />
                  <div>
                    <strong>{item.message || "Unknown playback error"}</strong>
                    <span>
                      {item.quality || "auto"} · {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
