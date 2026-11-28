import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import * as tc from "@actions/tool-cache";
import { afterEach, describe, expect, test, vi } from "vitest";
import * as cache from "../src/cache";
import { MacOSChannelInstaller } from "../src/channel_macos";

vi.mock("@actions/tool-cache");
vi.mock("../src/cache");

const cacheFindSpy = vi.mocked(cache.find);
const cacheCacheDirSpy = vi.mocked(cache.cacheDir);
const tcDownloadToolSpy = vi.mocked(tc.downloadTool);
const tcExtractZipSpy = vi.mocked(tc.extractZip);

afterEach(() => {
  vi.resetAllMocks();
});

describe("MacOSChannelInstaller", () => {
  const installer = new MacOSChannelInstaller({
    os: "darwin",
    arch: "amd64",
  });

  describe("checkInstalledBrowser", () => {
    test("return undefined if not installed", async () => {
      cacheFindSpy.mockResolvedValue(undefined);

      const result = await installer.checkInstalledBrowser("stable");

      expect(result).toBeUndefined();
    });

    test.each([true, false])(
      "reuse only a bundled cache entry (%s)",
      async (bundled) => {
        const root = await mkdtemp(path.join(os.tmpdir(), "setup-chrome-"));
        try {
          const bin = bundled
            ? "Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
            : "Contents/MacOS/Google Chrome for Testing";
          const executable = path.join(root, bin);
          await mkdir(path.dirname(executable), { recursive: true });
          await writeFile(executable, "", { mode: 0o755 });
          cacheFindSpy.mockResolvedValue(root);

          expect(await installer.checkInstalledBrowser("stable")).toEqual(
            bundled ? { root, bin } : undefined,
          );
        } finally {
          await rm(root, { recursive: true, force: true });
        }
      },
    );
  });

  describe("downloadBrowser", () => {
    test("throw error if version is not release channel", async () => {
      await expect(installer.downloadBrowser("foo")).rejects.toThrowError(
        "Unexpected version: foo",
      );
    });

    test("download stable version", async () => {
      tcDownloadToolSpy.mockResolvedValue("/path/to/downloaded.dmg");

      const result = await installer.downloadBrowser("stable");

      expect(result).toEqual({ archive: "/path/to/downloaded.dmg" });
    });
  });

  describe("installBrowser", () => {
    test("throw error if version is not release channel", async () => {
      await expect(
        installer.installBrowser("foo", "/path/to/downloaded.dmg"),
      ).rejects.toThrowError("Unexpected version: foo");
    });

    test("install stable version", async () => {
      tcExtractZipSpy.mockResolvedValue("/path/to/archive");
      cacheCacheDirSpy.mockResolvedValue("/path/to/cache");

      const result = await installer.installBrowser(
        "stable",
        "/path/to/downloaded.dmg",
      );

      expect(result).toEqual({
        root: "/path/to/cache",
        bin: "Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
      });
      expect(cacheCacheDirSpy).toHaveBeenCalledWith(
        path.join("/path/to/archive", "chrome-mac-x64"),
        "chrome",
        "stable",
      );
    });
  });

  describe("checkInstalledDriver", () => {
    test("return undefined if not installed", async () => {
      cacheFindSpy.mockResolvedValue(undefined);

      const result = await installer.checkInstalledDriver("stable");
      expect(result).toBeUndefined();
    });

    test("return install result if installed", async () => {
      cacheFindSpy.mockResolvedValue("/path/to/chromedriver");

      const result = await installer.checkInstalledDriver("stable");
      expect(result).toEqual({
        root: "/path/to/chromedriver",
        bin: "chromedriver",
      });
    });
  });

  describe("downloadDriver", () => {
    test("throw error if version is not release channel", async () => {
      await expect(installer.downloadDriver("foo")).rejects.toThrowError(
        "Invalid version: foo",
      );
    });

    test("download driver", async () => {
      tcDownloadToolSpy.mockResolvedValue("/path/to/downloaded.zip");

      const result = await installer.downloadDriver("stable");

      expect(result).toEqual({ archive: "/path/to/downloaded.zip" });
    });
  });

  describe("installDriver", () => {
    test("install driver", async () => {
      cacheCacheDirSpy.mockResolvedValue("/path/to/chromedriver");
      tcExtractZipSpy.mockResolvedValue("/path/to/chromedriver");

      const result = await installer.installDriver(
        "stable",
        "/path/to/chromedriver.zip",
      );

      expect(result).toEqual({
        root: "/path/to/chromedriver",
        bin: "chromedriver",
      });
      expect(cacheCacheDirSpy).toHaveBeenCalledWith(
        "/path/to/chromedriver/chromedriver-mac-x64",
        "chromedriver",
        "stable",
      );
    });
  });
});
