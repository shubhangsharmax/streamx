import { describe, expect, it } from "vitest";
import { normalizeMongoUri } from "../src/config/db.js";
import { slugify, formatDuration, randomSuffix } from "../src/utils/slug.js";
import { buildPagination, escapeRegex, getPagination } from "../src/utils/pagination.js";
import { hashOtp, generateOtp, otpPolicy } from "../src/utils/otp.js";
import { hashToken } from "../src/utils/tokens.js";

describe("MongoDB URI normalisation", () => {
  it("percent-encodes an unescaped @ in the password", () => {
    const uri = normalizeMongoUri("mongodb+srv://user:p@ss@cluster0.example.mongodb.net/streamx");
    expect(uri).toBe(
      "mongodb+srv://user:p%40ss@cluster0.example.mongodb.net/streamx"
    );
  });

  it("does not double encode an already-encoded password", () => {
    const uri = normalizeMongoUri("mongodb://user:p%40ss@localhost:27017/streamx");
    expect(uri).toBe("mongodb://user:p%40ss@localhost:27017/streamx");
  });

  it("leaves URIs without credentials untouched", () => {
    expect(normalizeMongoUri("mongodb://localhost:27017/streamx")).toBe(
      "mongodb://localhost:27017/streamx"
    );
  });

  it("returns empty values unchanged", () => {
    expect(normalizeMongoUri("")).toBe("");
    expect(normalizeMongoUri(undefined)).toBe(undefined);
  });
});

describe("slug utilities", () => {
  it("creates URL-safe slugs and strips accents", () => {
    expect(slugify("  Amélie's Great Escape! ")).toBe("amelies-great-escape");
    expect(slugify("The Last Journey")).toBe("the-last-journey");
  });

  it("limits slugs to 80 characters", () => {
    expect(slugify("a".repeat(200))).toHaveLength(80);
  });

  it("formats durations for the UI", () => {
    expect(formatDuration(45)).toBe("1m");
    expect(formatDuration(90)).toBe("2m");
    expect(formatDuration(3670)).toBe("1h 01m");
    expect(formatDuration(0)).toBe("0m");
  });

  it("generates the requested random suffix length", () => {
    expect(randomSuffix(8)).toHaveLength(8);
    expect(randomSuffix(8)).toMatch(/^[a-f0-9]{8}$/);
  });
});

describe("pagination helpers", () => {
  it("clamps query values to safe bounds", () => {
    expect(getPagination({ page: "0", limit: "9999" })).toEqual({
      page: 1,
      limit: 60,
      skip: 0,
    });
    expect(getPagination({ page: "2", limit: "10" })).toEqual({
      page: 2,
      limit: 10,
      skip: 10,
    });
  });

  it("builds navigation metadata", () => {
    expect(buildPagination({ page: 2, limit: 10, total: 25 })).toEqual({
      page: 2,
      limit: 10,
      total: 25,
      pages: 3,
      hasNext: true,
      hasPrev: true,
    });
  });

  it("escapes regular expression metacharacters", () => {
    expect(escapeRegex("a.b*c?")).toBe("a\\.b\\*c\\?");
  });
});

describe("OTP and token hashing", () => {
  it("generates six digit numeric OTPs", () => {
    const otp = generateOtp();
    expect(otp).toMatch(/^\d{6}$/);
    expect(otpPolicy.maxAttempts).toBeGreaterThan(0);
  });

  it("hashes the same OTP deterministically and different OTPs differently", () => {
    expect(hashOtp("123456")).toBe(hashOtp("123456"));
    expect(hashOtp("123456")).not.toBe(hashOtp("654321"));
  });

  it("hashes tokens without revealing the original value", () => {
    const token = "refresh-token-example";
    const hashed = hashToken(token);
    expect(hashed).toHaveLength(64);
    expect(hashed).not.toContain(token);
    expect(hashToken(token)).toBe(hashed);
  });
});
