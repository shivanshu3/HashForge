import path from "path";
import { createHash } from "crypto";
import { createReadStream } from "fs";
import { Dirent, promises as fsPromises } from "fs";

export const SUPPORTED_ALGORITHMS = ["md5", "sha1", "sha256"] as const;
export type Algorithm = (typeof SUPPORTED_ALGORITHMS)[number];

export interface CompareRow {
  path: string;
  status: "Match" | "Mismatch" | "Left only" | "Right only";
  detail: string;
  leftHash?: string;
  rightHash?: string;
}

export interface CompareSummary {
  matched: number;
  mismatched: number;
  onlyLeft: number;
  onlyRight: number;
}

export interface CompareResult {
  rows: CompareRow[];
  summary: CompareSummary;
}

export interface DuplicateRow {
  hash: string;
  count: number;
  samples: string[];
}

export interface DuplicateSummary {
  totalFiles: number;
  duplicateGroups: number;
}

export interface DuplicateResult {
  rows: DuplicateRow[];
  summary: DuplicateSummary;
}

function hashFile(filePath: string, algorithm: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash(algorithm);
    const stream = createReadStream(filePath);
    stream.on("error", reject);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

async function readDirectory(dirPath: string): Promise<Dirent[]> {
  return fsPromises.readdir(dirPath, { withFileTypes: true });
}

async function buildHashes(
  basePath: string,
  algorithm: string,
  map = new Map<string, string>(),
  relativePrefix = ""
): Promise<Map<string, string>> {
  const entries = await readDirectory(path.join(basePath, relativePrefix));
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const relPath = path.join(relativePrefix, entry.name);
    if (entry.isDirectory()) {
      await buildHashes(basePath, algorithm, map, relPath);
    } else if (entry.isFile()) {
      const digest = await hashFile(path.join(basePath, relPath), algorithm);
      const normalized = relPath.split(path.sep).join(path.posix.sep);
      map.set(normalized, digest);
    }
  }
  return map;
}

export async function compareDirectories(
  leftDir: string,
  rightDir: string,
  algorithm: string
): Promise<CompareResult> {
  const [leftHashes, rightHashes] = await Promise.all([
    buildHashes(leftDir, algorithm),
    buildHashes(rightDir, algorithm),
  ]);

  const allKeys = Array.from(new Set([...leftHashes.keys(), ...rightHashes.keys()])).sort();
  const rows: CompareRow[] = [];
  const summary: CompareSummary = {
    matched: 0,
    mismatched: 0,
    onlyLeft: 0,
    onlyRight: 0,
  };

  for (const key of allKeys) {
    const leftHash = leftHashes.get(key);
    const rightHash = rightHashes.get(key);
    if (leftHash && rightHash) {
      if (leftHash === rightHash) {
        summary.matched += 1;
        rows.push({
          path: key,
          status: "Match",
          detail: "Hashes identical",
        });
      } else {
        summary.mismatched += 1;
        rows.push({
          path: key,
          status: "Mismatch",
          detail: `${leftHash.slice(0, 8)} vs ${rightHash.slice(0, 8)}`,
        });
      }
    } else if (leftHash) {
      summary.onlyLeft += 1;
        rows.push({
          path: key,
          status: "Left only",
          detail: "",
          leftHash,
        });
    } else {
      summary.onlyRight += 1;
        rows.push({
          path: key,
          status: "Right only",
          detail: "",
          rightHash,
        });
    }
  }

  return { rows, summary };
}

export async function scanDuplicates(
  targetDir: string,
  algorithm: string
): Promise<DuplicateResult> {
  const hashes = await buildHashes(targetDir, algorithm);
  const bucket = new Map<string, string[]>();
  for (const [rel, digest] of hashes) {
    const list = bucket.get(digest) ?? [];
    list.push(rel);
    bucket.set(digest, list);
  }

  const rows: DuplicateRow[] = [];
  for (const [hash, entries] of bucket.entries()) {
    if (entries.length < 2) continue;
    rows.push({
      hash,
      count: entries.length,
      samples: entries.slice(0, 3),
    });
  }
  rows.sort((a, b) => {
    const delta = b.count - a.count;
    return delta !== 0 ? delta : a.hash.localeCompare(b.hash);
  });

  return {
    rows,
    summary: {
      totalFiles: hashes.size,
      duplicateGroups: rows.length,
    },
  };
}
