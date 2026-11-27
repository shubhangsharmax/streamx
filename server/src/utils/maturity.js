/**
 * Maturity ratings and the parental-control ladder.
 *
 * `MATURITY_RANK` orders every rating the catalogue can carry. A profile stores
 * a `maturityLimit` (one of `MATURITY_LIMITS`); a title is allowed when its own
 * rating rank is less than or equal to the limit's rank. The special value
 * `"all"` lifts the restriction entirely and is what every existing account
 * gets on migration, so nothing disappears from a v1.0 library.
 */

export const MATURITY_RATINGS = ["G", "PG", "PG-13", "TV-14", "R", "TV-MA", "NR"];

// Unrated ("NR") content sits at the strict end: a parental control that hides
// violence should not silently let unclassified titles through.
export const MATURITY_RANK = {
  G: 0,
  PG: 1,
  "PG-13": 2,
  "TV-14": 3,
  R: 4,
  "TV-MA": 5,
  NR: 6,
};

export const MATURITY_LIMITS = [...MATURITY_RATINGS, "all"];

export const MATURITY_LIMIT_RANK = { ...MATURITY_RANK, all: 6 };

export function isUnrestricted(limit) {
  return !limit || limit === "all";
}

/** Ratings a profile with `limit` is allowed to see. */
export function allowedRatings(limit) {
  if (isUnrestricted(limit)) return null;
  const max = MATURITY_LIMIT_RANK[limit] ?? MATURITY_RANK.NR;
  return MATURITY_RATINGS.filter((rating) => MATURITY_RANK[rating] <= max);
}

/**
 * Mongo filter fragment for a profile limit. Returns an empty object when the
 * profile is unrestricted so unrelated queries are untouched.
 */
export function maturityFilter(limit) {
  const allowed = allowedRatings(limit);
  if (!allowed) return {};
  return { maturityRating: { $in: allowed } };
}

/** True when `rating` is visible to a profile limited to `limit`. */
export function isRatingAllowed(rating, limit) {
  const allowed = allowedRatings(limit);
  if (!allowed) return true;
  return allowed.includes(rating || "NR");
}

/** True when moving from `from` to `to` loosens the restriction. */
export function isLooserLimit(from, to) {
  return (MATURITY_LIMIT_RANK[to] ?? 0) > (MATURITY_LIMIT_RANK[from] ?? 0);
}

export default {
  MATURITY_RATINGS,
  MATURITY_RANK,
  MATURITY_LIMITS,
  MATURITY_LIMIT_RANK,
  isUnrestricted,
  allowedRatings,
  maturityFilter,
  isRatingAllowed,
  isLooserLimit,
};
