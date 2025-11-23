import { describe, expect, test } from "@jest/globals";
import fs from "fs/promises";
import os from "os";
import path from "path";

import {
  compareDirectories,
  scanDuplicates,
  Algorithm,
} from "../src/tools.ts";

const TEMP_PREFIX = "toolbox-test-";

async function createTempDir() {
  return fs.mkdtemp(path.join(os.tmpdir(), TEMP_PREFIX));
}

async function removeDir(dirPath: string) {
  await fs.rm(dirPath, { recursive: true, force: true });
}

async function writeFile(filePath: string, content: string) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content, "utf-8");
}

describe("compareDirectories", () => {
  test("reports matches when folders are identical", async () => {
    const leftDir = await createTempDir();
    const rightDir = await createTempDir();
    try {
      await writeFile(path.join(leftDir, "alpha.txt"), "alpha");
      await writeFile(path.join(leftDir, "nested/beta.txt"), "beta");
      await writeFile(path.join(rightDir, "alpha.txt"), "alpha");
      await writeFile(path.join(rightDir, "nested/beta.txt"), "beta");

      const result = await compareDirectories(leftDir, rightDir, "sha256" as Algorithm);
      expect(result.summary.matched).toBe(2);
      expect(result.summary.mismatched).toBe(0);
      expect(result.summary.onlyLeft).toBe(0);
      expect(result.summary.onlyRight).toBe(0);
      expect(result.rows.every((row) => row.status === "Match")).toBe(true);
    } finally {
      await removeDir(leftDir);
      await removeDir(rightDir);
    }
  });

  test("detects mismatches and unique files", async () => {
    const leftDir = await createTempDir();
    const rightDir = await createTempDir();
    try {
      await writeFile(path.join(leftDir, "shared.txt"), "left");
      await writeFile(path.join(leftDir, "only.txt"), "unique-left");
      await writeFile(path.join(rightDir, "shared.txt"), "right");
      await writeFile(path.join(rightDir, "extra.txt"), "unique-right");

      const result = await compareDirectories(leftDir, rightDir, "sha256" as Algorithm);
      expect(result.summary.matched).toBe(0);
      expect(result.summary.mismatched).toBe(1);
      expect(result.summary.onlyLeft).toBe(1);
      expect(result.summary.onlyRight).toBe(1);
      expect(result.rows.some((row) => row.status === "Mismatch")).toBe(true);
    } finally {
      await removeDir(leftDir);
      await removeDir(rightDir);
    }
  });
});

describe("scanDuplicates", () => {
  test("groups files that share the same hash", async () => {
    const targetDir = await createTempDir();
    try {
      await writeFile(path.join(targetDir, "group/a.txt"), "copy");
      await writeFile(path.join(targetDir, "group/b.txt"), "copy");
      await writeFile(path.join(targetDir, "unique.txt"), "unique");

      const result = await scanDuplicates(targetDir, "sha256" as Algorithm);
      expect(result.summary.totalFiles).toBe(3);
      expect(result.summary.duplicateGroups).toBe(1);
      expect(result.rows[0].count).toBe(2);
      expect(result.rows[0].samples.length).toBeGreaterThan(0);
    } finally {
      await removeDir(targetDir);
    }
  });
});
