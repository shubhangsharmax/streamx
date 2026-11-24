import { describe, expect, it } from "vitest";
import {
  formatClock,
  formatDuration,
  progressPercent,
  titleCase,
  truncate,
} from "../lib/format";

describe("formatDuration", () => {
  it("renders short, minute and hour durations", () => {
    expect(formatDuration(20)).toBe("20s");
    expect(formatDuration(90)).toBe("2m");
    expect(formatDuration(3660)).toBe("1h 01m");
  });

  it("handles empty and invalid values", () => {
    expect(formatDuration()).toBe("—");
    expect(formatDuration(0)).toBe("—");
    expect(formatDuration(-10)).toBe("—");
    expect(formatDuration("not a number")).toBe("—");
  });
});

describe("formatClock", () => {
  it("pads playback times", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(65)).toBe("1:05");
    expect(formatClock(3723)).toBe("1:02:03");
  });

  it("never returns negative time", () => {
    expect(formatClock(-5)).toBe("0:00");
  });
});

describe("progressPercent", () => {
  it("calculates a clamped percentage", () => {
    expect(progressPercent(30, 120)).toBe(25);
    expect(progressPercent(200, 100)).toBe(100);
    expect(progressPercent(-4, 100)).toBe(0);
  });

  it("returns zero when duration is unknown", () => {
    expect(progressPercent(30, 0)).toBe(0);
  });
});

describe("text helpers", () => {
  it("truncates long copy with an ellipsis", () => {
    expect(truncate("StreamX", 20)).toBe("StreamX");
    expect(truncate("StreamX is an adaptive streaming platform", 12)).toBe("StreamX is a…");
  });

  it("title-cases genre labels", () => {
    expect(titleCase("SCIENCE FICTION")).toBe("Science Fiction");
    expect(titleCase("drama")).toBe("Drama");
  });
});
