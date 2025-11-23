# Repository Guidelines

## Project Structure & Module Organization
- All runtime code lives under `src/`: `index.ts` orchestrates the REPL-like CLI while `tools.ts` exposes the hashing helpers shared by commands.
- Compiled artifacts target `dist/` when running `npm run build`; do not edit `dist/` directly.
- Tests sit in `test/`; each file mirrors the module under test (e.g., `test/tools.test.ts` covers `src/tools.ts`).

## Build, Test, and Development Commands
- `npm run dev` → launches the CLI via `ts-node src/index.ts` for interactive runs without rebuilding.
- `npm run build` → compiles TypeScript into `dist/`; the CLI entry point becomes `dist/index.js`.
- `npm run start` → runs the compiled build (`npm run build` then `node dist/index.js`).
- `npm run test` → executes Jest via `--runInBand` to validate hashing/comparison logic (does not cover CLI prompts).

## Coding Style & Naming Conventions
- Stick to 2-space indentation and semicolon-free, modern TypeScript (ES2020); the formatter is unspecified but keep code consistent with the existing files.
- Prefer descriptive function names (`handleCompare`, `printCompareResult`) and camelCase for variables/parameters.
- Keep CLI strings in `index.ts`, and isolate reusable utilities in `tools.ts` so tests can import them directly.

## Testing Guidelines
- Jest powers unit tests; `ts-jest` compiles TypeScript through `tsconfig.test.json`.
- Test files live in `test/` and follow the `.test.ts` suffix pattern matching their source module (e.g., `tools.test.ts`).
- Focus tests on the hashing/comparison functions—avoid covering the interactive CLI, since it relies on `readline`.

## Commit & Pull Request Guidelines
- Keep commit messages concise and imperative (e.g., “Add CLI prompts for duplicate scan”).
- PRs should describe the change, mention relevant issue numbers, and list manual verification steps (build/test results). Include sample CLI output if the change affects the user experience.

## Additional Notes
- Avoid checking generated files (`dist/`, `node_modules/`) into git; `.gitignore` already excludes them.
- When adding features that touch prompts, keep `ask`/`chooseAlgorithm` logic centralized to minimize duplication between tools.
