import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertIcon,
  CheckIcon,
  ExitFullscreenIcon,
  FullscreenIcon,
  KeyboardIcon,
  MuteIcon,
  PauseIcon,
  PictureInPictureIcon,
  PlayIcon,
  SettingsIcon,
  SubtitlesIcon,
  VolumeIcon,
  SpinnerIcon,
} from "./Icons";
import { formatClock } from "../lib/format";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

// StreamX ships a 360p / 480p / 720p ladder. The player refuses anything
// above 720p so a mis-stored manifest can never be played back.
const MAX_STREAM_HEIGHT = 720;

const SHORTCUTS = [
  ["Space / K", "Play or pause"],
  ["← / →", "Skip 5 seconds"],
  ["J / L", "Skip 10 seconds"],
  ["↑ / ↓", "Volume up or down"],
  ["M", "Mute"],
  ["F", "Fullscreen"],
  ["P", "Picture in picture"],
  ["?", "This list"],
];

/**
 * Custom HLS player with adaptive quality, keyboard shortcuts, subtitles,
 * resume support and QoE callbacks. HLS.js is loaded on demand so the rest of
 * the application does not pay for the player bundle.
 */
export default function VideoPlayer({
  src,
  poster,
  title,
  subtitles = [],
  initialTime = 0,
  preferredQuality = "auto",
  onProgress,
  onEvent,
}) {
  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const hlsRef = useRef(null);
  const hideTimer = useRef(null);
  const lastProgressSent = useRef(0);
  const startedRef = useRef(false);
  const bufferStartedAt = useRef(0);
  const latest = useRef({ position: 0, duration: 0 });

  const [reloadKey, setReloadKey] = useState(0);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [error, setError] = useState("");
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [levels, setLevels] = useState([]);
  const [engine, setEngine] = useState("hls");
  const [selectedLevel, setSelectedLevel] = useState(-1);
  const [currentLevel, setCurrentLevel] = useState(-1);
  const [fullscreen, setFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeSubtitle, setActiveSubtitle] = useState("off");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [pipActive, setPipActive] = useState(false);
  const [resumeNotice, setResumeNotice] = useState(initialTime > 5 ? initialTime : 0);

  const emit = useCallback(
    (type, payload = {}) => {
      if (onEvent) onEvent(type, payload);
    },
    [onEvent]
  );

  const showControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (!videoRef.current?.paused && !settingsOpen) setControlsVisible(false);
    }, 3200);
  }, [settingsOpen]);

  const saveProgress = useCallback(
    (force = false) => {
      const { position, duration: total } = latest.current;
      if (!onProgress || !total) return;
      const now = Date.now();
      if (!force && now - lastProgressSent.current < 9000) return;
      lastProgressSent.current = now;
      onProgress(position, total);
    },
    [onProgress]
  );

  // Set up the media source (native HLS or HLS.js).
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return undefined;

    let disposed = false;
    let hls = null;

    setReady(false);
    setError("");
    setWaiting(true);
    startedRef.current = false;

    const canPlayNative = Boolean(video.canPlayType("application/vnd.apple.mpegurl"));

    async function setup() {
      let Hls = null;
      try {
        const module = await import("hls.js");
        Hls = module.default;
      } catch {
        Hls = null;
      }

      if (disposed) return;

      // hls.js is preferred wherever it is supported: it provides adaptive
      // bitrate switching and the manual quality menu. Safari/iOS fall back to
      // native HLS because MediaSource is not available there.
      if (!Hls || !Hls.isSupported()) {
        if (!canPlayNative) {
          setError("Your browser cannot play HLS video. Try Chrome, Edge, Firefox or Safari.");
          setWaiting(false);
          return;
        }

        setEngine("native");
        video.src = src;
        const onLoaded = () => {
          if (!disposed) setReady(true);
        };
        video.addEventListener("loadedmetadata", onLoaded);
        return;
      }

      try {
        setEngine("hls");

        hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          backBufferLength: 30,
          maxBufferLength: 30,
          capLevelToPlayerSize: true,
          startLevel: -1,
        });
        hlsRef.current = hls;

        hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
          if (disposed) return;

          const all = (data.levels || []).map((level, index) => ({
            index,
            height: level.height,
            bitrate: level.bitrate,
            label: level.height ? `${level.height}p` : `${Math.round(level.bitrate / 1000)} kbps`,
          }));

          // Hard cap: only the 360p / 480p / 720p ladder is ever offered.
          const allowed = all.filter((level) => !level.height || level.height <= MAX_STREAM_HEIGHT);
          setLevels(allowed);

          // Never let the adaptive algorithm climb above the cap.
          const highest = allowed.reduce((best, level) => {
            if (!best) return level;
            return level.height > best.height ? level : best;
          }, null);
          if (highest && typeof hls.autoLevelCapping === "number") {
            hls.autoLevelCapping = highest.index;
          }

          const preferred =
            preferredQuality && preferredQuality !== "auto"
              ? allowed.find((level) => level.label === preferredQuality)
              : null;
          if (preferred) {
            hls.currentLevel = preferred.index;
            setSelectedLevel(preferred.index);
          }

          setReady(true);
          setWaiting(false);
          if (initialTime > 5) {
            video.currentTime = initialTime;
          }
        });

        hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
          if (!disposed) setCurrentLevel(data.level);
        });

        hls.on(Hls.Events.FRAG_BUFFERED, () => {
          if (!disposed) setWaiting(false);
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (disposed || !data.fatal) return;
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            setError("Playback was interrupted by a network problem. Retrying…");
            hls.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            setError("Recovering from a media error…");
            hls.recoverMediaError();
          } else {
            setError("This video could not be played. The stream may still be processing.");
            emit("playback_error", { message: data.details || data.type });
            setWaiting(false);
          }
        });

        hls.loadSource(src);
        hls.attachMedia(video);
      } catch {
        if (!disposed) {
          setError("The video player failed to load. Please check your connection and retry.");
          setWaiting(false);
        }
      }
    }

    setup();

    return () => {
      disposed = true;
      if (hls) {
        hls.destroy();
        hlsRef.current = null;
      }
      video.removeAttribute("src");
      video.load();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, reloadKey, preferredQuality]);

  // Media element event wiring.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;

    const updateTime = () => {
      const total = Number.isFinite(video.duration) ? video.duration : 0;
      setCurrentTime(video.currentTime);
      latest.current = { position: video.currentTime, duration: total };
      if (total && total !== duration) setDuration(total);

      if (video.buffered.length > 0) {
        setBuffered(video.buffered.end(video.buffered.length - 1));
      }
      saveProgress(false);
    };

    const onPlay = () => {
      setPlaying(true);
      setControlsVisible(true);
      showControls();
      if (!startedRef.current) {
        startedRef.current = true;
        emit("playback_start", { position: video.currentTime, duration: video.duration || 0 });
      }
    };
    const onPause = () => {
      setPlaying(false);
      setControlsVisible(true);
      saveProgress(true);
    };
    const onWaiting = () => {
      setWaiting(true);
      bufferStartedAt.current = performance.now();
      emit("buffer_start");
    };
    const onPlaying = () => {
      setWaiting(false);
      setError("");
      if (bufferStartedAt.current) {
        const seconds = (performance.now() - bufferStartedAt.current) / 1000;
        bufferStartedAt.current = 0;
        emit("buffer_end", { bufferDuration: Math.round(seconds * 10) / 10 });
      }
    };
    const onLoaded = () => {
      setReady(true);
      setDuration(video.duration || 0);
      setWaiting(false);
      if (initialTime > 5 && Math.abs(video.currentTime - initialTime) > 2) {
        video.currentTime = Math.min(initialTime, Math.max(0, (video.duration || initialTime) - 3));
      }
    };
    const onEnded = () => {
      setPlaying(false);
      saveProgress(true);
      emit("playback_complete", { position: video.duration || 0, duration: video.duration || 0 });
    };
    const onError = () => {
      setError("This video could not be played. The stream may still be processing.");
      setWaiting(false);
      emit("playback_error", { message: video.error?.message || "media element error" });
    };

    video.addEventListener("timeupdate", updateTime);
    video.addEventListener("progress", updateTime);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("loadedmetadata", onLoaded);
    video.addEventListener("ended", onEnded);
    video.addEventListener("error", onError);

    return () => {
      video.removeEventListener("timeupdate", updateTime);
      video.removeEventListener("progress", updateTime);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("loadedmetadata", onLoaded);
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("error", onError);
    };
  }, [duration, emit, initialTime, saveProgress, showControls]);

  // Flush progress when leaving the player.
  useEffect(() => {
    const flush = () => saveProgress(true);
    window.addEventListener("beforeunload", flush);
    return () => {
      window.removeEventListener("beforeunload", flush);
      flush();
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [saveProgress]);

  useEffect(() => {
    const onFullscreenChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return undefined;
    const onEnter = () => setPipActive(true);
    const onLeave = () => setPipActive(false);
    video.addEventListener("enterpictureinpicture", onEnter);
    video.addEventListener("leavepictureinpicture", onLeave);
    return () => {
      video.removeEventListener("enterpictureinpicture", onEnter);
      video.removeEventListener("leavepictureinpicture", onLeave);
    };
  }, []);

  useEffect(() => {
    if (!resumeNotice) return undefined;
    const timer = setTimeout(() => setResumeNotice(0), 7000);
    return () => clearTimeout(timer);
  }, [resumeNotice]);

  const togglePlay = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (video.paused) {
        await video.play();
      } else {
        video.pause();
      }
    } catch {
      setError("Tap play once more to start playback.");
    }
  }, []);

  const seekTo = (value) => {
    const video = videoRef.current;
    if (!video) return;
    const next = Math.min(Math.max(0, Number(value)), duration || 0);
    video.currentTime = next;
    setCurrentTime(next);
    emit("seek", { position: next, duration });
  };

  const skip = (seconds) => {
    const video = videoRef.current;
    if (!video) return;
    seekTo(video.currentTime + seconds);
  };

  const changeVolume = (value) => {
    const video = videoRef.current;
    if (!video) return;
    const next = Math.min(1, Math.max(0, Number(value)));
    video.volume = next;
    video.muted = next === 0;
    setVolume(next);
    setMuted(next === 0);
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
  };

  const changeSpeed = (value) => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = value;
    setSpeed(value);
  };

  const selectLevel = (index) => {
    setSelectedLevel(index);
    if (hlsRef.current) hlsRef.current.currentLevel = index;
    const level = levels.find((item) => item.index === index);
    emit("quality_change", { quality: index === -1 ? "auto" : level?.label || String(index) });
  };

  const changeSubtitle = (lang) => {
    const video = videoRef.current;
    if (!video) return;
    setActiveSubtitle(lang);
    Array.from(video.textTracks || []).forEach((track) => {
      const matches = lang !== "off" && (track.language === lang || track.label === lang);
      track.mode = matches ? "showing" : "disabled";
    });
  };

  const toggleFullscreen = async () => {
    const container = containerRef.current;
    if (!container) return;
    try {
      if (!document.fullscreenElement) {
        await container.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen can be blocked by the browser; ignore silently.
    }
  };

  const togglePictureInPicture = async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // Picture-in-picture can be blocked; the player keeps working without it.
    }
  };

  const onKeyDown = (event) => {
    const tag = event.target?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;

    switch (event.key) {
      case " ":
      case "k":
        event.preventDefault();
        togglePlay();
        break;
      case "ArrowRight":
        event.preventDefault();
        skip(5);
        break;
      case "ArrowLeft":
        event.preventDefault();
        skip(-5);
        break;
      case "l":
        event.preventDefault();
        skip(10);
        break;
      case "j":
        event.preventDefault();
        skip(-10);
        break;
      case "ArrowUp":
        event.preventDefault();
        changeVolume(volume + 0.1);
        break;
      case "ArrowDown":
        event.preventDefault();
        changeVolume(volume - 0.1);
        break;
      case "f":
        toggleFullscreen();
        break;
      case "m":
        toggleMute();
        break;
      case "p":
        togglePictureInPicture();
        break;
      case "?":
        event.preventDefault();
        setShortcutsOpen((value) => !value);
        break;
      default:
        break;
    }
    showControls();
  };

  const playedPercent = duration ? (currentTime / duration) * 100 : 0;
  const bufferedPercent = duration ? (buffered / duration) * 100 : 0;
  const levelLabel =
    selectedLevel === -1
      ? "Auto"
      : levels.find((level) => level.index === selectedLevel)?.label || "Auto";
  const activeLevelLabel =
    currentLevel >= 0 ? levels.find((level) => level.index === currentLevel)?.label : "";

  return (
    <div
      className={`player ${controlsVisible ? "player--controls" : ""} ${fullscreen ? "player--fullscreen" : ""}`}
      ref={containerRef}
      onMouseMove={showControls}
      onMouseLeave={() => playing && setControlsVisible(false)}
      tabIndex={0}
      role="region"
      aria-label={`Video player: ${title || "StreamX"}`}
      onKeyDown={onKeyDown}
    >
      <video
        ref={videoRef}
        className="player__video"
        poster={poster || undefined}
        playsInline
        preload="metadata"
        crossOrigin="anonymous"
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
      >
        {subtitles.map((subtitle) => (
          <track
            key={subtitle.lang}
            kind="subtitles"
            src={subtitle.url}
            srcLang={subtitle.lang}
            label={subtitle.label}
            default={Boolean(subtitle.default) && activeSubtitle === subtitle.lang}
          />
        ))}
      </video>

      {!playing && ready && !error && (
        <button type="button" className="player__center-play" onClick={togglePlay} aria-label="Play video">
          <PlayIcon width={34} height={34} />
        </button>
      )}

      {waiting && !error && (
        <div className="player__loading">
          <SpinnerIcon width={42} height={42} />
          <span>Buffering…</span>
        </div>
      )}

      {error && (
        <div className="player__error">
          <AlertIcon width={30} height={30} />
          <h3>Playback issue</h3>
          <p>{error}</p>
          <button
            type="button"
            className="button button--primary"
            onClick={() => {
              setError("");
              setReloadKey((value) => value + 1);
            }}
          >
            Retry playback
          </button>
        </div>
      )}

      {resumeNotice > 0 && (
        <div className="player__resume">
          <CheckIcon width={16} height={16} />
          Resumed from {formatClock(resumeNotice)}
          <button type="button" onClick={() => seekTo(0)}>
            Start over
          </button>
        </div>
      )}

      <div className="player__topbar">
        <span className="player__title">{title}</span>
        {activeLevelLabel && <span className="player__quality-live">{activeLevelLabel}</span>}
      </div>

      <div className="player__controls" aria-hidden={!controlsVisible}>
        <div className="player__seek">
          <div className="player__seek-track">
            <span className="player__seek-buffer" style={{ width: `${bufferedPercent}%` }} />
            <span className="player__seek-played" style={{ width: `${playedPercent}%` }} />
          </div>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={currentTime}
            onChange={(event) => seekTo(event.target.value)}
            aria-label="Seek"
            style={{ "--seek-progress": `${playedPercent}%` }}
          />
        </div>

        <div className="player__buttons">
          <button type="button" className="player__btn" onClick={togglePlay} aria-label={playing ? "Pause" : "Play"}>
            {playing ? <PauseIcon width={22} height={22} /> : <PlayIcon width={22} height={22} />}
          </button>

          <button
            type="button"
            className="player__btn"
            onClick={() => skip(-10)}
            aria-label="Rewind 10 seconds"
            title="Rewind 10s"
          >
            <span className="player__skip">10</span>
          </button>
          <button
            type="button"
            className="player__btn"
            onClick={() => skip(10)}
            aria-label="Forward 10 seconds"
            title="Forward 10s"
          >
            <span className="player__skip player__skip--forward">10</span>
          </button>

          <div className="player__volume">
            <button type="button" className="player__btn" onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"}>
              {muted || volume === 0 ? <MuteIcon width={21} height={21} /> : <VolumeIcon width={21} height={21} />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(event) => changeVolume(event.target.value)}
              aria-label="Volume"
            />
          </div>

          <span className="player__time">
            {formatClock(currentTime)} <span>/</span> {formatClock(duration)}
          </span>

          <div className="player__spacer" />

          {subtitles.length > 0 && (
            <button
              type="button"
              className={`player__btn ${activeSubtitle !== "off" ? "is-active" : ""}`}
              onClick={() => changeSubtitle(activeSubtitle === "off" ? subtitles[0].lang : "off")}
              aria-label="Toggle subtitles"
              title="Subtitles"
            >
              <SubtitlesIcon width={21} height={21} />
            </button>
          )}

          <div className="player__settings-wrap">
            <button
              type="button"
              className={`player__btn ${settingsOpen ? "is-active" : ""}`}
              onClick={() => setSettingsOpen((value) => !value)}
              aria-label="Playback settings"
              aria-expanded={settingsOpen}
            >
              <SettingsIcon width={21} height={21} />
            </button>

            {settingsOpen && (
              <div className="player__settings">
                <div className="player__settings-group">
                  <h4>Speed</h4>
                  <div className="player__chips">
                    {SPEEDS.map((value) => (
                      <button
                        key={value}
                        type="button"
                        className={`player__chip ${speed === value ? "is-active" : ""}`}
                        onClick={() => changeSpeed(value)}
                      >
                        {value === 1 ? "Normal" : `${value}×`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="player__settings-group">
                  <h4>
                    Quality {selectedLevel === -1 && activeLevelLabel ? `· ${activeLevelLabel}` : ""} · max 720p
                  </h4>
                  <div className="player__quality-list">
                    <button
                      type="button"
                      className={`player__quality ${selectedLevel === -1 ? "is-active" : ""}`}
                      onClick={() => selectLevel(-1)}
                    >
                      Auto {activeLevelLabel ? <span>{activeLevelLabel}</span> : null}
                      {selectedLevel === -1 && <CheckIcon width={14} height={14} />}
                    </button>
                    {levels.map((level) => (
                      <button
                        key={level.index}
                        type="button"
                        className={`player__quality ${selectedLevel === level.index ? "is-active" : ""}`}
                        onClick={() => selectLevel(level.index)}
                      >
                        {level.label}
                        <span>{Math.round(level.bitrate / 1000)} kbps</span>
                        {selectedLevel === level.index && <CheckIcon width={14} height={14} />}
                      </button>
                    ))}
                    {levels.length === 0 && (
                      <p className="player__settings-empty">
                        {engine === "native"
                          ? "Manual quality selection is unavailable in native playback mode."
                          : "Quality data unavailable for this stream."}
                      </p>
                    )}
                  </div>
                </div>

                {subtitles.length > 0 && (
                  <div className="player__settings-group">
                    <h4>Subtitles</h4>
                    <div className="player__quality-list">
                      <button
                        type="button"
                        className={`player__quality ${activeSubtitle === "off" ? "is-active" : ""}`}
                        onClick={() => changeSubtitle("off")}
                      >
                        Off
                        {activeSubtitle === "off" && <CheckIcon width={14} height={14} />}
                      </button>
                      {subtitles.map((subtitle) => (
                        <button
                          key={subtitle.lang}
                          type="button"
                          className={`player__quality ${activeSubtitle === subtitle.lang ? "is-active" : ""}`}
                          onClick={() => changeSubtitle(subtitle.lang)}
                        >
                          {subtitle.label}
                          {activeSubtitle === subtitle.lang && <CheckIcon width={14} height={14} />}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="player__settings-footer">Quality: {levelLabel}</div>
              </div>
            )}
          </div>

          <button type="button" className="player__btn" onClick={toggleFullscreen} aria-label="Toggle fullscreen">
            {fullscreen ? <ExitFullscreenIcon width={21} height={21} /> : <FullscreenIcon width={21} height={21} />}
          </button>

          {typeof document !== "undefined" && document.pictureInPictureEnabled && (
            <button
              type="button"
              className={`player__btn ${pipActive ? "is-active" : ""}`}
              onClick={togglePictureInPicture}
              aria-label="Picture in picture"
              title="Picture in picture (P)"
            >
              <PictureInPictureIcon width={21} height={21} />
            </button>
          )}

          <button
            type="button"
            className={`player__btn ${shortcutsOpen ? "is-active" : ""}`}
            onClick={() => setShortcutsOpen((value) => !value)}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
          >
            <KeyboardIcon width={21} height={21} />
          </button>
        </div>
      </div>

      {shortcutsOpen && (
        <div className="player__shortcuts" role="dialog" aria-label="Keyboard shortcuts">
          <h4>Keyboard shortcuts</h4>
          <ul>
            {SHORTCUTS.map(([keys, description]) => (
              <li key={keys}>
                <kbd>{keys}</kbd>
                <span>{description}</span>
              </li>
            ))}
          </ul>
          <button type="button" className="player__shortcuts-close" onClick={() => setShortcutsOpen(false)}>
            Close
          </button>
        </div>
      )}
    </div>
  );
}
