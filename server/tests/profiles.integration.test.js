import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";

import { createApp } from "../src/app.js";
import { User } from "../src/models/User.js";
import { Video } from "../src/models/Video.js";
import { WatchHistory } from "../src/models/WatchHistory.js";
import { hashPassword } from "../src/services/auth.service.js";

let mongo;
let app;

const PASSWORD = "Password123";

async function createUser({ email, role = "user" }) {
  return User.create({
    name: "Part Two",
    email,
    role,
    isEmailVerified: true,
    passwordHash: await hashPassword(PASSWORD),
  });
}

async function createVideo(overrides = {}) {
  const title = overrides.title || "Fixture Video";
  return Video.create({
    title,
    slug: title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
    description: "A fixture used by the StreamX profiles test suite.",
    genre: "Action",
    contentType: "movie",
    releaseYear: 2024,
    duration: 120,
    rating: 7.5,
    published: true,
    processingStatus: "ready",
    maturityRating: "PG-13",
    hlsMasterPlaylist: "/api/stream/000000000000000000000000/master.m3u8",
    availableQualities: [
      { label: "360p", height: 360, bandwidth: 950000, playlist: "/api/stream/x/360p/index.m3u8" },
    ],
    ...overrides,
  });
}

async function loginAs(email) {
  const response = await request(app).post("/api/auth/login").send({ email, password: PASSWORD });
  expect(response.status).toBe(200);
  const cookies = response.headers["set-cookie"] || [];
  const refresh = cookies.find((value) => value.startsWith("streamx_refresh="));
  return {
    token: response.body.data.accessToken,
    cookie: refresh ? refresh.split(";")[0] : "",
  };
}

let viewer;
let admin;
let familyTitle;
let adultTitle;
let actionTitle;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  app = createApp();

  viewer = await createUser({ email: "profiles@example.com" });
  admin = await createUser({ email: "root@example.com", role: "admin" });

  [familyTitle, adultTitle, actionTitle] = await Promise.all([
    createVideo({ title: "Family Adventure", genre: "Family", maturityRating: "G" }),
    createVideo({ title: "Adult Thriller", genre: "Thriller", maturityRating: "TV-MA" }),
    createVideo({ title: "Action Encore", genre: "Action", maturityRating: "PG-13", views: 40 }),
  ]);
}, 180_000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

describe("viewer profiles", () => {
  it("creates a default profile when the account signs in", async () => {
    const { token } = await loginAs("profiles@example.com");
    const response = await request(app).get("/api/profiles").set("Authorization", `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].name).toBe("Primary");
    expect(response.body.data[0].maturityLimit).toBe("all");
    expect(response.body.data[0].hasPin).toBe(false);
  });

  it("creates, updates and deletes a profile", async () => {
    const { token } = await loginAs("profiles@example.com");
    const auth = { Authorization: `Bearer ${token}` };

    const created = await request(app)
      .post("/api/profiles")
      .set(auth)
      .send({ name: "Kids", isKids: true, maturityLimit: "G", avatarColor: "#34d399" });
    expect(created.status).toBe(201);
    const profileId = created.body.data.id;
    expect(created.body.data.isKids).toBe(true);
    expect(created.body.data.maturityLimit).toBe("G");

    const updated = await request(app)
      .patch(`/api/profiles/${profileId}`)
      .set(auth)
      .send({ name: "Kids room", preferredQuality: "480p" });
    expect(updated.status).toBe(200);
    expect(updated.body.data.name).toBe("Kids room");
    expect(updated.body.data.preferredQuality).toBe("480p");

    const removed = await request(app).delete(`/api/profiles/${profileId}`).set(auth);
    expect(removed.status).toBe(200);
    expect(removed.body.data.profiles).toHaveLength(1);
  });

  it("refuses to delete the last profile", async () => {
    const { token } = await loginAs("profiles@example.com");
    const auth = { Authorization: `Bearer ${token}` };
    const list = await request(app).get("/api/profiles").set(auth);
    const only = list.body.data[0];
    const response = await request(app).delete(`/api/profiles/${only.id}`).set(auth);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("LAST_PROFILE");
  });

  it("protects a profile with a PIN", async () => {
    const { token } = await loginAs("profiles@example.com");
    const auth = { Authorization: `Bearer ${token}` };

    const created = await request(app)
      .post("/api/profiles")
      .set(auth)
      .send({ name: "Locked", pin: "4321", maturityLimit: "PG" });
    expect(created.status).toBe(201);
    const profileId = created.body.data.id;
    expect(created.body.data.hasPin).toBe(true);

    const wrong = await request(app).post(`/api/profiles/${profileId}/pin`).set(auth).send({ pin: "0000" });
    expect(wrong.status).toBe(403);
    expect(wrong.body.code).toBe("INVALID_PIN");

    const correct = await request(app).post(`/api/profiles/${profileId}/pin`).set(auth).send({ pin: "4321" });
    expect(correct.status).toBe(200);
    expect(correct.body.data.verified).toBe(true);

    // Loosening the limit needs the current PIN.
    const withoutPin = await request(app)
      .patch(`/api/profiles/${profileId}`)
      .set(auth)
      .send({ maturityLimit: "all" });
    expect(withoutPin.status).toBe(403);

    const withPin = await request(app)
      .patch(`/api/profiles/${profileId}`)
      .set(auth)
      .send({ maturityLimit: "all", currentPin: "4321" });
    expect(withPin.status).toBe(200);
    expect(withPin.body.data.maturityLimit).toBe("all");

    await request(app).delete(`/api/profiles/${profileId}`).set(auth);
  });
});

describe("parental controls", () => {
  it("hides titles above the profile limit", async () => {
    const { token } = await loginAs("profiles@example.com");
    const auth = { Authorization: `Bearer ${token}` };

    const created = await request(app)
      .post("/api/profiles")
      .set(auth)
      .send({ name: "Young", maturityLimit: "G" });
    const profileId = created.body.data.id;

    const restricted = await request(app)
      .get("/api/videos?limit=60")
      .set(auth)
      .set("x-streamx-profile", profileId);
    expect(restricted.status).toBe(200);
    const slugs = restricted.body.data.map((video) => video.slug);
    expect(slugs).toContain("family-adventure");
    expect(slugs).not.toContain("adult-thriller");

    const unrestricted = await request(app).get("/api/videos?limit=60").set(auth);
    expect(unrestricted.body.data.map((video) => video.slug)).toContain("adult-thriller");

    await request(app).delete(`/api/profiles/${profileId}`).set(auth);
  });

  it("blocks playback of a restricted title", async () => {
    const { token } = await loginAs("profiles@example.com");
    const auth = { Authorization: `Bearer ${token}` };

    const created = await request(app)
      .post("/api/profiles")
      .set(auth)
      .send({ name: "Young", maturityLimit: "G" });
    const profileId = created.body.data.id;

    const blocked = await request(app)
      .get(`/api/stream/${adultTitle._id}`)
      .set(auth)
      .set("x-streamx-profile", profileId);
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe("MATURITY_RESTRICTED");

    const allowed = await request(app)
      .get(`/api/stream/${familyTitle._id}`)
      .set(auth)
      .set("x-streamx-profile", profileId);
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.maxQuality).toBe("720p");

    await request(app).delete(`/api/profiles/${profileId}`).set(auth);
  });

  it("never exposes a rendition above 720p", async () => {
    const tall = await createVideo({
      title: "Tall Cut",
      availableQualities: [
        { label: "720p", height: 720, bandwidth: 3200000, playlist: "/api/stream/x/720p/index.m3u8" },
        { label: "1080p", height: 1080, bandwidth: 6000000, playlist: "/api/stream/x/1080p/index.m3u8" },
      ],
    });

    const { token } = await loginAs("root@example.com");
    const response = await request(app)
      .get(`/api/stream/${tall._id}`)
      .set("Authorization", `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body.data.qualities.map((quality) => quality.label)).toEqual(["720p"]);

    await Video.deleteOne({ _id: tall._id });
  });
});

describe("recommendations", () => {
  it("uses the viewer's own activity", async () => {
    const { token } = await loginAs("profiles@example.com");
    const auth = { Authorization: `Bearer ${token}` };

    await WatchHistory.create({
      userId: viewer._id,
      videoId: actionTitle._id,
      progress: 45,
      duration: 120,
    });

    const response = await request(app).get("/api/videos/recommended").set(auth);
    expect(response.status).toBe(200);
    expect(response.body.meta.basis).toBe("activity");
    expect(response.body.meta.genres).toContain("Action");
    expect(response.body.data.map((video) => video.slug)).toContain("action-encore");

    await WatchHistory.deleteMany({ userId: viewer._id });
  });

  it("falls back to the popular catalogue without history", async () => {
    const { token } = await loginAs("root@example.com");
    const response = await request(app)
      .get("/api/videos/recommended")
      .set("Authorization", `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body.meta.basis).toBe("popular");
    expect(response.body.data.length).toBeGreaterThan(0);
  });
});

describe("session management", () => {
  it("lists the active sessions and can revoke the others", async () => {
    const { token, cookie } = await loginAs("profiles@example.com");
    const auth = { Authorization: `Bearer ${token}`, Cookie: cookie };

    const sessions = await request(app).get("/api/auth/sessions").set(auth);
    expect(sessions.status).toBe(200);
    expect(sessions.body.data.length).toBeGreaterThan(0);
    expect(sessions.body.data.some((session) => session.current)).toBe(true);

    const revoked = await request(app).post("/api/auth/sessions/revoke-others").set(auth);
    expect(revoked.status).toBe(200);
    expect(revoked.body.data.revoked).toBeGreaterThanOrEqual(0);

    const after = await request(app).get("/api/auth/sessions").set(auth);
    expect(after.body.data).toHaveLength(1);
  });
});

describe("admin account management", () => {
  it("lists accounts and updates a role", async () => {
    const { token } = await loginAs("root@example.com");
    const auth = { Authorization: `Bearer ${token}` };

    const list = await request(app).get("/api/admin/users").set(auth);
    expect(list.status).toBe(200);
    expect(list.body.data.some((user) => user.email === "profiles@example.com")).toBe(true);

    const target = list.body.data.find((user) => user.email === "profiles@example.com");
    const updated = await request(app)
      .patch(`/api/admin/users/${target.id}`)
      .set(auth)
      .send({ role: "admin" });
    expect(updated.status).toBe(200);
    expect(updated.body.data.role).toBe("admin");

    await request(app).patch(`/api/admin/users/${target.id}`).set(auth).send({ role: "user" });
  });

  it("keeps the administrator from demoting itself", async () => {
    const { token } = await loginAs("root@example.com");
    const auth = { Authorization: `Bearer ${token}` };
    const response = await request(app)
      .patch(`/api/admin/users/${admin._id}`)
      .set(auth)
      .send({ role: "user" });
    expect(response.status).toBe(400);
  });
});
