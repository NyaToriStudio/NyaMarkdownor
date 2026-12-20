import { afterEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import {
  checkForApplicationUpdates,
  defaultUpdateChannelForVersion,
  downloadAndInstallApplicationUpdate,
  isPrereleaseVersion,
  normalizeUpdateCheckResult,
  resolveUpdateChannel
} from "./appUpdates";

vi.mock("@tauri-apps/api/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tauri-apps/api/core")>();
  return {
    ...actual,
    invoke: vi.fn()
  };
});

describe("update channel helpers", () => {
  it("detects SemVer prerelease suffixes and defaults channel accordingly", () => {
    expect(isPrereleaseVersion("1.1.3-beta.1")).toBe(true);
    expect(isPrereleaseVersion("v1.1.3-rc.2")).toBe(true);
    expect(isPrereleaseVersion("1.1.3-alpha.1+build.4")).toBe(true);
    expect(isPrereleaseVersion("1.1.3")).toBe(false);
    expect(isPrereleaseVersion("1.1.3+build.4")).toBe(false);
    expect(isPrereleaseVersion("invalid")).toBe(false);

    expect(defaultUpdateChannelForVersion("1.1.3-beta.1")).toBe("beta");
    expect(defaultUpdateChannelForVersion("1.1.3")).toBe("stable");
  });

  it("honors explicit channel preference over version-based smart default", () => {
    expect(resolveUpdateChannel(null, "1.1.3-beta.1")).toBe("beta");
    expect(resolveUpdateChannel(null, "1.1.3")).toBe("stable");
    expect(resolveUpdateChannel(undefined, "1.1.3-beta.1")).toBe("beta");
    expect(resolveUpdateChannel("stable", "1.1.3-beta.1")).toBe("stable");
    expect(resolveUpdateChannel("beta", "1.1.3")).toBe("beta");
  });
});

describe("Tauri updater commands", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it("forwards selected channel to check_for_updates and download_and_install_update", async () => {
    vi.stubGlobal("window", { __TAURI_INTERNALS__: {} });
    vi.mocked(invoke).mockResolvedValueOnce({
      status: "available",
      currentVersion: "1.1.2",
      version: "1.1.3-beta.1",
      releaseName: "NyaMarkdownor v1.1.3-beta.1",
      releaseNotes: "Beta notes",
      publishedAt: "2026-12-20T00:00:00Z"
    });

    const result = await checkForApplicationUpdates("beta");
    expect(invoke).toHaveBeenCalledWith("check_for_updates", { channel: "beta" });
    expect(result).toEqual({
      status: "available",
      currentVersion: "1.1.2",
      version: "1.1.3-beta.1",
      releaseName: "NyaMarkdownor v1.1.3-beta.1",
      releaseNotes: "Beta notes",
      publishedAt: "2026-12-20T00:00:00Z"
    });

    vi.mocked(invoke).mockResolvedValueOnce(undefined);
    await downloadAndInstallApplicationUpdate("1.1.3-beta.1", "beta");
    expect(invoke).toHaveBeenCalledWith("download_and_install_update", {
      version: "1.1.3-beta.1",
      channel: "beta"
    });
  });
});

describe("normalizeUpdateCheckResult", () => {
  it("normalizes an available GitHub release", () => {
    expect(normalizeUpdateCheckResult({
      status: "available",
      currentVersion: " 1.0.2 ",
      version: " 1.1.0 ",
      releaseName: " NyaMarkdownor v1.1.0 ",
      releaseNotes: " fixes ",
      publishedAt: " 2026-07-13T00:00:00Z "
    })).toEqual({
      status: "available",
      currentVersion: "1.0.2",
      version: "1.1.0",
      releaseName: "NyaMarkdownor v1.1.0",
      releaseNotes: "fixes",
      publishedAt: "2026-07-13T00:00:00Z"
    });
  });

  it("keeps portable installations explicitly unsupported", () => {
    expect(normalizeUpdateCheckResult({
      status: "unsupported",
      currentVersion: "1.0.2",
      reason: "notInstalled"
    })).toEqual({
      status: "unsupported",
      currentVersion: "1.0.2",
      reason: "notInstalled"
    });
  });

  it("rejects incomplete or unknown updater responses", () => {
    expect(() => normalizeUpdateCheckResult({ status: "available", currentVersion: "1.0.2" })).toThrow();
    expect(() => normalizeUpdateCheckResult({ status: "other", currentVersion: "1.0.2" })).toThrow();
  });
});
