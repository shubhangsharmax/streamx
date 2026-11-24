import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";

import { createApp } from "../src/app.js";
import { User } from "../src/models/User.js";
import { Video } from "../src/models/Video.js";
import { WatchHistory } from "../src/models/WatchHistory.js";
import { QoeEvent } from "../src/models/QoeEvent.js";
import { hashPassword } from "../src/services/auth.service.js";

let mongo;
let app;

const PASSWORD = "Password123";

async function createUser({ email, role = "user", verified = true, password = PASSWORD }) {
  return User.create({
    name: `Test ${role}`,
    email,
    role,
    isEmailVerified: verified,
    passwordHash: await hashPassword(password),
  });
}

function videoFixture(overrides = {}) {
  return {
    description: "A fixture used by the StreamX integration test suite.",
    genre: "Action",
    contentType: "movie",
    releaseYear: 2024,
    duration: 120,
    rating: 8.1,
    published: true,
    processingStatus: "ready",
    hlsMasterPlaylist: "/api/stream/000000000000000000000000/master.m3u8",
    availableQualities: [
      { label: "360p", height: 360, bandwidth: 950000, playlist: "/api/stream/000000000000000000000000/360p/index.m3u8" },
    ],
    ...overrides,
  };
}

async function createVideo(overrides = {}) {
  const title = overrides.title || "Fixture Video";
  return Video.create({
    title,
    slug: title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
    ...videoFixture(overrides),
  });
}

function cookieFrom(response) {
  const cookies = response.headers["set-cookie"] || [];
  const refresh = cookies.find((value) => value.startsWith("streamx_refresh="));
  return refresh ? refresh.split(";")[0] : null;
}

async function loginAs(email, password = PASSWORD) {
  const response = await request(app).post("/api/auth/login").send({ email, password });
  expect(response.status).toBe(200);
  return response.body.data.accessToken;
}

let viewer;
let admin;
let videoA;
let videoB;
let draftVideo;
let notReadyVideo;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  app = createApp();

  [viewer, admin] = await Promise.all([
    createUser({ email: "viewer@example.com" }),
    createUser({ email: "admin@example.com", role: "admin" }),
    createUser({ email: "unverified@example.com", verified: false }),
  ]);

  [videoA, videoB, draftVideo, notReadyVideo] = await Promise.all([
    createVideo({
      title: "Alpha Action",
      genre: "Action",
      releaseYear: 2023,
      rating: 8.6,
      featured: true,
      views: 500,
      trendingScore: 90,
      tags: ["explosive", "hero"],
    }),
    createVideo({
      title: "Beta Drama",
      genre: "Drama",
      releaseYear: 2024,
      rating: 7.4,
      views: 100,
      trendingScore: 20,
    }),
    createVideo({
      title: "Delta Draft",
      genre: "Drama",
      releaseYear: 2022,
      published: false,
    }),
    createVideo({
      title: "Echo Encoding",
      genre: "Action",
      releaseYear: 2021,
      published: true,
      processingStatus: "processing",
      hlsMasterPlaylist: "",
      availableQualities: [],
    }),
  ]);
}, 180_000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

describe("service metadata", () => {
  it("serves the API root", async () => {
    const response = await request(app).get("/");
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.endpoints.videos).toBe("/api/videos");
  });

  it("reports a healthy database connection", async () => {
    const response = await request(app).get("/api/health");
    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe("ok");
    expect(response.body.data.database.status).toBe("connected");
  });

  it("returns a structured 404 for unknown routes", async () => {
    const response = await request(app).get("/api/does-not-exist");
    expect(response.status).toBe(404);
    expect(response.body.code).toBe("ROUTE_NOT_FOUND");
  });
});

describe("catalogue", () => {
  it("lists only published videos", async () => {
    const response = await request(app).get("/api/videos?limit=60");
    expect(response.status).toBe(200);
    const slugs = response.body.data.map((video) => video.slug);
    expect(slugs).toContain("alpha-action");
    expect(slugs).not.toContain("delta-draft");
  });

  it("filters by genre, type and year", async () => {
    const response = await request(app).get("/api/videos?genre=Action&type=movie&year=2023");
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].slug).toBe("alpha-action");
  });

  it("searches title, description and tags", async () => {
    const titleSearch = await request(app).get("/api/videos?q=Beta");
    expect(titleSearch.status).toBe(200);
    expect(titleSearch.body.data.map((video) => video.slug)).toEqual(["beta-drama"]);

    const tagSearch = await request(app).get("/api/videos/search?q=explosive");
    expect(tagSearch.status).toBe(200);
    expect(tagSearch.body.data.map((video) => video.slug)).toEqual(["alpha-action"]);
  });

  it("sorts and paginates", async () => {
    const sorted = await request(app).get("/api/videos?sort=title&limit=60");
    expect(sorted.status).toBe(200);
    const titles = sorted.body.data.map((video) => video.title);
    expect(titles).toEqual([...titles].sort((a, b) => a.localeCompare(b)));

    const page = await request(app).get("/api/videos?limit=1&page=2");
    expect(page.status).toBe(200);
    expect(page.body.data).toHaveLength(1);
    expect(page.body.pagination).toMatchObject({ page: 2, limit: 1, hasPrev: true });
  });

  it("rejects out-of-range pagination", async () => {
    const response = await request(app).get("/api/videos?limit=500");
    expect(response.status).toBe(422);
    expect(response.body.code).toBe("VALIDATION_ERROR");
  });

  it("accepts every supported sort option", async () => {
    for (const sort of ["newest", "oldest", "title", "rating", "year", "views", "trending"]) {
      const response = await request(app).get(`/api/videos?sort=${sort}&limit=60`);
      expect(response.status, `sort=${sort} should be accepted`).toBe(200);
    }
  });

  it("orders by view count when sort=views is requested", async () => {
    const response = await request(app).get("/api/videos?sort=views&limit=60");
    expect(response.status).toBe(200);
    const views = response.body.data.map((video) => video.views);
    expect(views).toEqual([...views].sort((a, b) => b - a));
    expect(response.body.data[0].slug).toBe("alpha-action");
  });

  it("returns featured, trending, recent and genre collections", async () => {
    const [featured, trending, recent, genres] = await Promise.all([
      request(app).get("/api/videos/featured"),
      request(app).get("/api/videos/trending"),
      request(app).get("/api/videos/recent"),
      request(app).get("/api/videos/genres"),
    ]);

    expect(featured.status).toBe(200);
    expect(featured.body.data.map((video) => video.slug)).toContain("alpha-action");

    expect(trending.status).toBe(200);
    expect(trending.body.data[0].slug).toBe("alpha-action");

    expect(recent.status).toBe(200);
    expect(recent.body.data.length).toBeGreaterThan(0);

    expect(genres.status).toBe(200);
    expect(genres.body.data.map((entry) => entry.genre)).toContain("Action");
  });

  it("counts genres for the requested content type", async () => {
    const movies = await request(app).get("/api/videos/genres?type=movie");
    expect(movies.status).toBe(200);
    expect(movies.body.data.map((entry) => entry.genre)).toContain("Action");
    expect(movies.body.data.every((entry) => entry.count >= 1)).toBe(true);
  });

  it("fetches a detail page by slug with related videos", async () => {
    const response = await request(app).get("/api/videos/alpha-action");
    expect(response.status).toBe(200);
    expect(response.body.data.video.title).toBe("Alpha Action");
    expect(response.body.data.related.map((video) => video.slug)).toContain("echo-encoding");
  });

  it("hides drafts from anonymous visitors but shows them to admins", async () => {
    const anonymous = await request(app).get(`/api/videos/${draftVideo._id}`);
    expect(anonymous.status).toBe(404);

    const token = await loginAs("admin@example.com");
    const asAdmin = await request(app)
      .get(`/api/videos/${draftVideo._id}`)
      .set("Authorization", `Bearer ${token}`);
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.data.video.title).toBe("Delta Draft");
  });

  it("returns related videos for a known id", async () => {
    const response = await request(app).get(`/api/videos/${videoA._id}/related`);
    expect(response.status).toBe(200);
    expect(response.body.data.every((video) => String(video._id) !== String(videoA._id))).toBe(true);
  });

  it("keeps the related list populated even when the genre has no other match", async () => {
    const response = await request(app).get(`/api/videos/${videoB._id}/related`);
    expect(response.status).toBe(200);
    expect(response.body.data.length).toBeGreaterThan(0);
    expect(response.body.data.map((video) => video.slug)).toContain("alpha-action");
    expect(response.body.data.every((video) => video.published)).toBe(true);
  });
});

describe("authentication", () => {
  it("registers, verifies an OTP and starts a session", async () => {
    const email = "new-user@example.com";
    const register = await request(app).post("/api/auth/register").send({
      name: "New User",
      email,
      password: "Sup3rSecret",
    });

    expect(register.status).toBe(201);
    expect(register.body.data.email).toBe(email);
    expect(register.body.data.otpRequired).toBe(true);
    const otp = register.body.data.emailDelivery.devOtp;
    expect(otp).toMatch(/^\d{6}$/);

    const wrong = await request(app)
      .post("/api/auth/verify-otp")
      .send({ email, otp: otp === "000000" ? "111111" : "000000" });
    expect(wrong.status).toBe(400);
    expect(wrong.body.code).toBe("OTP_INVALID");

    const verify = await request(app).post("/api/auth/verify-otp").send({ email, otp });
    expect(verify.status).toBe(200);
    expect(verify.body.data.user.email).toBe(email);
    expect(verify.body.data.user.isEmailVerified).toBe(true);
    expect(verify.body.data.accessToken).toEqual(expect.any(String));

    const cookie = cookieFrom(verify);
    expect(cookie).toBeTruthy();

    const me = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${verify.body.data.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe(email);

    const refreshed = await request(app).post("/api/auth/refresh").set("Cookie", cookie);
    expect(refreshed.status).toBe(200);
    const rotatedCookie = cookieFrom(refreshed);
    expect(rotatedCookie).toBeTruthy();
    expect(rotatedCookie).not.toBe(cookie);

    const logout = await request(app).post("/api/auth/logout").set("Cookie", rotatedCookie);
    expect(logout.status).toBe(200);

    const revoked = await request(app).post("/api/auth/refresh").set("Cookie", rotatedCookie);
    expect(revoked.status).toBe(401);
  });

  it("blocks sign-in for unverified accounts and bad passwords", async () => {
    const unverified = await request(app)
      .post("/api/auth/login")
      .send({ email: "unverified@example.com", password: PASSWORD });
    expect(unverified.status).toBe(403);
    expect(unverified.body.code).toBe("EMAIL_NOT_VERIFIED");

    const badPassword = await request(app)
      .post("/api/auth/login")
      .send({ email: "viewer@example.com", password: "WrongPassword1" });
    expect(badPassword.status).toBe(401);
    expect(badPassword.body.code).toBe("INVALID_CREDENTIALS");
  });

  it("rejects duplicate registrations for verified accounts", async () => {
    const response = await request(app).post("/api/auth/register").send({
      name: "Viewer Again",
      email: "viewer@example.com",
      password: PASSWORD,
    });
    expect(response.status).toBe(409);
    expect(response.body.code).toBe("EMAIL_IN_USE");
  });

  it("resets a password with an OTP-derived reset token", async () => {
    const email = "reset@example.com";
    await createUser({ email });

    const send = await request(app)
      .post("/api/auth/send-otp")
      .send({ email, purpose: "password_reset" });
    expect(send.status).toBe(200);
    const otp = send.body.data.emailDelivery.devOtp;
    expect(otp).toMatch(/^\d{6}$/);

    const verify = await request(app)
      .post("/api/auth/verify-otp")
      .send({ email, otp, purpose: "password_reset" });
    expect(verify.status).toBe(200);
    expect(verify.body.data.resetToken).toEqual(expect.any(String));

    const reset = await request(app).post("/api/auth/reset-password").send({
      resetToken: verify.body.data.resetToken,
      password: "BrandNewPass9",
    });
    expect(reset.status).toBe(200);

    const oldPassword = await request(app)
      .post("/api/auth/login")
      .send({ email, password: PASSWORD });
    expect(oldPassword.status).toBe(401);

    const newPassword = await request(app)
      .post("/api/auth/login")
      .send({ email, password: "BrandNewPass9" });
    expect(newPassword.status).toBe(200);
  });

  it("rejects protected routes without an access token", async () => {
    const response = await request(app).get("/api/auth/me");
    expect(response.status).toBe(401);
    expect(response.body.code).toBe("NO_TOKEN");
  });

  it("updates the signed-in profile", async () => {
    const token = await loginAs("viewer@example.com");
    const response = await request(app)
      .patch("/api/auth/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Updated Viewer" });
    expect(response.status).toBe(200);
    expect(response.body.data.user.name).toBe("Updated Viewer");
  });
});

describe("watchlist", () => {
  it("requires authentication", async () => {
    const response = await request(app).get("/api/watchlist");
    expect(response.status).toBe(401);
  });

  it("adds, lists and removes titles idempotently", async () => {
    const token = await loginAs("viewer@example.com");
    const auth = { Authorization: `Bearer ${token}` };

    const added = await request(app).post(`/api/watchlist/${videoA._id}`).set(auth);
    expect(added.status).toBe(200);
    expect(added.body.data.watchlist).toContain(String(videoA._id));

    const addedAgain = await request(app).post(`/api/watchlist/${videoA._id}`).set(auth);
    expect(addedAgain.status).toBe(200);

    const list = await request(app).get("/api/watchlist").set(auth);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].title).toBe("Alpha Action");

    const removed = await request(app).delete(`/api/watchlist/${videoA._id}`).set(auth);
    expect(removed.status).toBe(200);
    expect(removed.body.data.watchlist).not.toContain(String(videoA._id));
  });

  it("rejects unknown videos", async () => {
    const token = await loginAs("viewer@example.com");
    const response = await request(app)
      .post("/api/watchlist/000000000000000000000000")
      .set("Authorization", `Bearer ${token}`);
    expect(response.status).toBe(404);
  });
});

describe("watch history", () => {
  it("saves progress and marks completion", async () => {
    const token = await loginAs("viewer@example.com");
    const auth = { Authorization: `Bearer ${token}` };

    const saved = await request(app)
      .post("/api/history")
      .set(auth)
      .send({ videoId: String(videoB._id), progress: 30, duration: 120 });
    expect(saved.status).toBe(200);
    expect(saved.body.data).toMatchObject({ progress: 30, duration: 120, completed: false });

    const forVideo = await request(app).get(`/api/history/${videoB._id}`).set(auth);
    expect(forVideo.status).toBe(200);
    expect(forVideo.body.data.progress).toBe(30);

    const completed = await request(app)
      .post("/api/history")
      .set(auth)
      .send({ videoId: String(videoB._id), progress: 118, duration: 120 });
    expect(completed.body.data.completed).toBe(true);

    const list = await request(app).get("/api/history").set(auth);
    expect(list.status).toBe(200);
    expect(list.body.data[0].video.title).toBe("Beta Drama");

    const removed = await request(app).delete(`/api/history/${videoB._id}`).set(auth);
    expect(removed.status).toBe(200);

    const afterRemoval = await request(app).get("/api/history").set(auth);
    expect(afterRemoval.body.data).toHaveLength(0);

    const missing = await request(app).delete(`/api/history/${videoB._id}`).set(auth);
    expect(missing.status).toBe(404);

    const cleared = await request(app).delete("/api/history").set(auth);
    expect(cleared.status).toBe(200);
  });

  it("validates the video id", async () => {
    const token = await loginAs("viewer@example.com");
    const response = await request(app)
      .post("/api/history")
      .set("Authorization", `Bearer ${token}`)
      .send({ videoId: "not-an-id", progress: 10 });
    expect(response.status).toBe(422);
  });
});

describe("streaming", () => {
  it("returns a playback manifest for a ready video", async () => {
    const response = await request(app).get(`/api/stream/${videoA._id}`);
    expect(response.status).toBe(200);
    expect(response.body.data.masterPlaylist).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/api\/stream\//);
    expect(response.body.data.qualities[0].playlist).toMatch(/^http:\/\//);
  });

  it("refuses to stream a video that is still processing", async () => {
    const response = await request(app).get(`/api/stream/${notReadyVideo._id}`);
    expect(response.status).toBe(409);
    expect(response.body.code).toBe("VIDEO_NOT_READY");
  });

  it("returns 404 for an unknown video", async () => {
    const response = await request(app).get("/api/stream/000000000000000000000000");
    expect(response.status).toBe(404);
  });

  it("protects downloads", async () => {
    const anonymous = await request(app).get(`/api/stream/${videoA._id}/download`);
    expect(anonymous.status).toBe(401);

    const token = await loginAs("viewer@example.com");
    const disabled = await request(app)
      .get(`/api/stream/${videoA._id}/download`)
      .set("Authorization", `Bearer ${token}`);
    expect(disabled.status).toBe(403);
    expect(disabled.body.code).toBe("DOWNLOAD_DISABLED");
  });
});

describe("administration", () => {
  it("forbids regular users and allows administrators", async () => {
    const viewerToken = await loginAs("viewer@example.com");
    const forbidden = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${viewerToken}`);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.code).toBe("ADMIN_ONLY");

    const adminToken = await loginAs("admin@example.com");
    const dashboard = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.videos.total).toBeGreaterThanOrEqual(4);
    expect(dashboard.body.data.users.total).toBeGreaterThanOrEqual(4);
  });

  it("lists drafts and creates a metadata-only video", async () => {
    const token = await loginAs("admin@example.com");
    const auth = { Authorization: `Bearer ${token}` };

    const list = await request(app).get("/api/admin/videos").set(auth);
    expect(list.status).toBe(200);
    expect(list.body.data.map((video) => video.slug)).toContain("delta-draft");

    const created = await request(app).post("/api/admin/videos").set(auth).send({
      title: "Admin Created",
      description: "Created from the integration test without a source upload.",
      genre: "Documentary",
      releaseYear: 2025,
      rating: 9,
    });
    expect(created.status).toBe(201);
    expect(created.body.data.published).toBe(false);
    expect(created.body.data.processingStatus).toBe("none");

    const publish = await request(app)
      .post(`/api/admin/videos/${created.body.data._id}/publish`)
      .set(auth);
    expect(publish.status).toBe(409);
    expect(publish.body.code).toBe("VIDEO_NOT_READY");

    const deleted = await request(app)
      .delete(`/api/admin/videos/${created.body.data._id}`)
      .set(auth);
    expect(deleted.status).toBe(200);
  });

  it("validates video metadata", async () => {
    const token = await loginAs("admin@example.com");
    const response = await request(app)
      .post("/api/admin/videos")
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Incomplete" });
    expect(response.status).toBe(422);
    expect(response.body.code).toBe("VALIDATION_ERROR");
  });

  it("updates and publishes a ready video", async () => {
    const token = await loginAs("admin@example.com");
    const auth = { Authorization: `Bearer ${token}` };

    const updated = await request(app)
      .put(`/api/admin/videos/${videoB._id}`)
      .set(auth)
      .send({ title: "Beta Drama Remastered", featured: true });
    expect(updated.status).toBe(200);
    expect(updated.body.data.title).toBe("Beta Drama Remastered");
    expect(updated.body.data.featured).toBe(true);

    const unpublished = await createVideo({ title: "Pending Publish", published: false });
    const publish = await request(app)
      .post(`/api/admin/videos/${unpublished._id}/publish`)
      .set(auth);
    expect(publish.status).toBe(200);
    expect(publish.body.data.published).toBe(true);

    const publicDetail = await request(app).get(`/api/videos/${unpublished._id}`);
    expect(publicDetail.status).toBe(200);

    const deleted = await request(app).delete(`/api/admin/videos/${unpublished._id}`).set(auth);
    expect(deleted.status).toBe(200);
  });

  it("records QoE events and exposes analytics to administrators", async () => {
    const event = await request(app).post("/api/analytics/events").send({
      videoId: String(videoA._id),
      sessionId: "test-session-123456",
      type: "playback_start",
      position: 0,
      duration: 120,
      quality: "720p",
    });
    expect(event.status).toBe(202);

    const invalid = await request(app).post("/api/analytics/events").send({
      videoId: String(videoA._id),
      type: "not-a-real-event",
    });
    expect(invalid.status).toBe(422);

    const token = await loginAs("admin@example.com");
    const analytics = await request(app)
      .get("/api/admin/analytics?days=7")
      .set("Authorization", `Bearer ${token}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.plays.starts).toBeGreaterThanOrEqual(1);
    expect(analytics.body.data.qualityDistribution[0].quality).toBe("720p");
    expect(await QoeEvent.countDocuments({ type: "playback_start" })).toBe(1);
    expect(await WatchHistory.countDocuments({ userId: viewer._id })).toBe(0);
  });
});
