# Sashimi 12 MiB Preview Cap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Raise Sashimi's per-file read ceiling from 8 MiB to exactly 12 MiB without changing its other preview limits.

**Architecture:** Keep `LIMITS.bytes` as the single source of truth used by the GTK reader. Update its parser assertion, GTK smoke fixture, README and changelog to the same binary MiB value.

**Tech Stack:** JavaScript ES modules, Node.js assertions, GJS/GTK4 smoke harness, Bash.

**Spec:** `docs/superpowers/specs/2026-12-01-sashimi-shared-preview-design.md`

## Global Constraints

- The byte limit is exactly `12 * 1024 * 1024`.
- Preserve the row, column, cell and field limits: 2,000 rows, 128 columns, 100,000 cells and 512 characters.
- Preserve asynchronous reads, cancellation, UTF-8 boundary handling and partial-preview reporting.
- Use synthetic fixtures only; add no dependencies or supported formats.
- Run `npm test` after relevant changes.

## Review Focus

- Binary MiB versus decimal MB — assert `LIMITS.bytes === 12 * 1024 * 1024` in `tests/parser.test.mjs`.
- Input exactly at the cap — a synthetic 12 MiB GFF comment fixture with known size reads fully and stays non-partial.
- Input just over the cap — an over-cap GFF comment fixture must observe exactly 12 MiB read, `partial === true`, no rows and no row truncation, so only the byte limit can explain partial status.
- Other resource limits remain fixed — keep the GTK smoke assertion at 2,000 rows and the parser assertions at 128 columns, 100,000 cells and 512 characters.
- UTF-8 split at the 64 KiB chunk boundary — keep the existing `é` fixture assertion in `tests/gtk-smoke.mjs` passing.

---

### Task 1: Update the shared read cap and its fixtures

**Files:**
- Modify: `src/sashimi-data-preview/parser.js`
- Modify: `tests/parser.test.mjs`
- Modify: `tests/gtk-smoke.mjs`
- Modify: `tests/gtk-smoke.test.sh`
- Modify: `README.md`
- Modify: `CHANGELOG.md`

**Interfaces:**
- Consumes: `LIMITS.bytes` from `src/sashimi-data-preview/parser.js`.
- Produces: the exact shared byte limit `12 * 1024 * 1024` for both parsing metadata and GTK reads.

- [ ] **Step 1: Set the parser assertion to 12 MiB and run it to confirm the old constant fails.**

Run: `node tests/parser.test.mjs`

Expected: FAIL because `LIMITS.bytes` is still 8 MiB.

- [ ] **Step 2: Change `LIMITS.bytes` to `12 * 1024 * 1024` and update README and changelog limit text.**

- [ ] **Step 3: Update the GTK smoke fixture and expected `_bytesRead` to 12 MiB.**

Keep the oversized CSV fixture larger than 12 MiB and assert `_bytesRead` is exactly the cap and rows remain capped at 2,000. Add exact- and over-12 MiB GFF comment fixtures; assert the exact file reads fully and the over-cap file is partial without row truncation.

- [ ] **Step 4: Run the parser and GTK smoke checks.**

Run: `node tests/parser.test.mjs && bash tests/gtk-smoke.test.sh`

Expected: both checks pass; the smoke check reports a 12 MiB read ceiling.

- [ ] **Step 5: Run the full suite and whitespace check.**

Run: `npm test && git diff --check`

Expected: all project checks pass and `git diff --check` is clean. Leave changes uncommitted because these files already contain the user's unrelated uncommitted refactor.
