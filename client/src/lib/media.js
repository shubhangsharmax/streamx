const CONFIGURED = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

/**
 * Resolves API-relative asset paths (thumbnails, posters) against the API
 * origin when the frontend is deployed separately from the backend.
 */
export function resolveAssetUrl(url) {
  if (!url) return "";
  if (/^(https?:)?\/\//i.test(url) || url.startsWith("data:") || url.startsWith("blob:")) {
    return url;
  }
  if (!url.startsWith("/")) return url;

  if (CONFIGURED) {
    try {
      const origin = new URL(CONFIGURED, window.location.origin).origin;
      return `${origin}${url}`;
    } catch {
      return url;
    }
  }
  return url;
}

export function posterFor(video) {
  return resolveAssetUrl(video?.posterUrl || video?.thumbnailUrl || video?.backdropUrl || "");
}

export function backdropFor(video) {
  return resolveAssetUrl(video?.backdropUrl || video?.thumbnailUrl || video?.posterUrl || "");
}

export function thumbnailFor(video) {
  return resolveAssetUrl(video?.thumbnailUrl || video?.backdropUrl || video?.posterUrl || "");
}

// 1×1 transparent GIF. Used as a placeholder so React never renders an empty
// `src` attribute, which makes browsers re-download the current page.
export const BLANK_IMAGE =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/**
 * Returns a safe `src` value for an image element.
 */
export function imageSrc(url) {
  return url || BLANK_IMAGE;
}

export default resolveAssetUrl;
