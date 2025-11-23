import path from "path";
import readline from "readline/promises";
import { stdin as input, stdout as output } from "process";

import { Algorithm, compareDirectories, scanDuplicates, SUPPORTED_ALGORITHMS, CompareRow } from "./tools.js";

const TOOL_DEFINITIONS = [
  {
    key: "compare",
    label: "Compare Folders",
    description: "Hash two folders and report matches, mismatches, and uniques.",
  },
  {
    key: "duplicates",
    label: "Find Duplicates",
    description: "Scan a folder and surface any files that share the same hash.",
  },
] as const;

const QUESTION_TIMEOUT_MS = 60_000;

const rl = readline.createInterface({ input, output, terminal: true });

const ask = async (question: string): Promise<string> => {
  const timer = setTimeout(() => {
    rl.write("\nTimed out waiting for input. Aborting.\n");
    rl.close();
    process.exit(1);
  }, QUESTION_TIMEOUT_MS);
  try {
    return await rl.question(question);
  } finally {
    clearTimeout(timer);
  }
};

const chooseAlgorithm = async (defaultValue: Algorithm): Promise<Algorithm> => {
  console.log("\nAvailable algorithms:");
  SUPPORTED_ALGORITHMS.forEach((value, index) => {
    console.log(`  ${index + 1}. ${value}`);
  });
  while (true) {
    const raw = await ask(`Select algorithm [default: ${defaultValue}]: `);
    if (!raw.trim()) {
      return defaultValue;
    }
    const normalized = raw.trim().toLowerCase();
    if (SUPPORTED_ALGORITHMS.includes(normalized as Algorithm)) {
      return normalized as Algorithm;
    }
    const numeric = Number(normalized);
    if (Number.isInteger(numeric) && numeric >= 1 && numeric <= SUPPORTED_ALGORITHMS.length) {
      return SUPPORTED_ALGORITHMS[numeric - 1];
    }
    console.log("  ■ Invalid algorithm. Try again.");
  }
};

const resolvePath = (candidate: string): string => path.resolve(candidate.trim());

const ensureDirectory = async (value: string): Promise<boolean> => {
  try {
    const stats = await import("fs/promises").then((fs) => fs.stat(value));
    return stats.isDirectory();
  } catch {
    return false;
  }
};

const main = async (): Promise<void> => {
  console.log("Toolbox CLI\n");
  TOOL_DEFINITIONS.forEach((tool, index) => {
    console.log(`${index + 1}. ${tool.label} — ${tool.description}`);
  });
  const selection = await ask("\nPick a tool (enter a number): ");
  const index = Number(selection.trim()) - 1;
  const tool = TOOL_DEFINITIONS[index];
  if (!tool) {
    console.log("Unknown selection. Exiting.");
    rl.close();
    return;
  }
  console.log(`\n→ ${tool.label}\n`);

  switch (tool.key) {
    case "compare":
      await handleCompare();
      break;
    case "duplicates":
      await handleDuplicates();
      break;
    default:
      console.log("Tool not implemented yet.");
  }

  rl.close();
};

const handleCompare = async () => {
  const left = resolvePath(await ask("Path to left directory: "));
  if (!(await ensureDirectory(left))) {
    console.log("Left path is not a directory.");
    return;
  }
  const right = resolvePath(await ask("Path to right directory: "));
  if (!(await ensureDirectory(right))) {
    console.log("Right path is not a directory.");
    return;
  }
  const algorithm = await chooseAlgorithm("sha256");

  console.log("\nComputing hashes…");
  try {
    const { rows, summary } = await compareDirectories(left, right, algorithm);
    printCompareResult(left, right, summary, rows);
  } catch (error) {
    console.error("Comparison failed:", error);
  }
};

const handleDuplicates = async () => {
  const target = resolvePath(await ask("Directory to scan: "));
  if (!(await ensureDirectory(target))) {
    console.log("Path is not a directory.");
    return;
  }
  const algorithm = await chooseAlgorithm("sha256");
  console.log("\nScanning for duplicates…");
  try {
    const { rows, summary } = await scanDuplicates(target, algorithm);
    printDuplicateResult(target, summary, rows);
  } catch (error) {
    console.error("Duplicate scan failed:", error);
  }
};

const printCompareResult = (
  left: string,
  right: string,
  summary: { matched: number; mismatched: number; onlyLeft: number; onlyRight: number },
  rows: CompareRow[]
) => {
  console.log(`\nResults for ${path.basename(left)} ↔ ${path.basename(right)}`);
  console.log("Summary:");
  console.log(`  Matches:     ${summary.matched}`);
  console.log(`  Mismatches:  ${summary.mismatched}`);
  console.log(`  Only left:   ${summary.onlyLeft}`);
  console.log(`  Only right:  ${summary.onlyRight}`);

  const mismatchRows = rows.filter((row) => row.status === "Mismatch");
  const leftOnlyRows = rows.filter((row) => row.status === "Left only");
  const rightOnlyRows = rows.filter((row) => row.status === "Right only");

  const printSection = (heading: string, entries: CompareRow[], includeHash?: "left" | "right") => {
    if (!entries.length) {
      return;
    }
    console.log(`\n${heading}`);
    entries.forEach((row) => {
      const hashInfo =
        includeHash === "left"
          ? row.leftHash
            ? ` hash: ${row.leftHash}`
            : ""
          : includeHash === "right"
          ? row.rightHash
            ? ` hash: ${row.rightHash}`
            : ""
          : "";
      const detailText = includeHash ? "" : row.detail;
      console.log(
        `  ${row.path}${hashInfo}${detailText ? ` — ${detailText}` : ""}`
      );
    });
  };

  printSection("Mismatched files:", mismatchRows);
  printSection("Only in left:", leftOnlyRows, "left");
  printSection("Only in right:", rightOnlyRows, "right");
};

const printDuplicateResult = (
  target: string,
  summary: { totalFiles: number; duplicateGroups: number },
  rows: { hash: string; count: number; samples: string[] }[]
) => {
  console.log(`\nDuplicate scan for ${path.basename(target)}`);
  console.log("Summary:");
  console.log(`  Files scanned:     ${summary.totalFiles}`);
  console.log(`  Duplicate groups:  ${summary.duplicateGroups}`);
  if (rows.length) {
    console.log("\nGroups:");
    rows.slice(0, 5).forEach((row, index) => {
      console.log(`  ${index + 1}. ${row.hash} (${row.count} files)`);
      console.log(`     samples: ${row.samples.join(", ")}`);
    });
  }
};

main().catch((error) => {
  console.error("Unexpected error:", error);
  rl.close();
});
