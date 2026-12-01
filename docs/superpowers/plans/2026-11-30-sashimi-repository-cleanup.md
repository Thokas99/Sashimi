# Sashimi Repository Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove old-install auto-migration from Sashimi while keeping the existing Git remote, history, user backups, and current install/uninstall safety.

**Architecture:** The installer will manage only Sashimi's tracked plugin files, MIME registration, and state. The install test will confirm that old user files and backup records are left untouched, while current Sashimi installation behavior remains covered.

**Tech Stack:** Bash installation scripts, Node.js test runner, `shared-mime-info` test utility.

**Spec:** `docs/superpowers/specs/2026-11-30-sashimi-repository-cleanup-design.md`

## Global Constraints

- Keep the Git remote, history, and existing user backups.
- Cleanup acts only on tracked repository content; do not edit files installed in the user's home.
- Keep current Sashimi install, update, ownership, backup, and uninstall safety checks.
- Old installations will no longer be automatically migrated by the Sashimi installer.
- Keep README links pointed at the existing repository, while cloning into a `sashimi` directory.

## Review Focus

- Legacy plugin/MIME files and their backup records must survive Sashimi install and uninstall unchanged; cover with a temporary-home install test.
- A changed Sashimi-owned plugin must survive uninstall; existing changed-file test covers this.
- An unowned Sashimi destination must block install without replacement; existing install test covers this.
- Both native Sushi 51+ and Flatpak Sushi 51+ must still install and uninstall; existing install tests cover both.
- Sushi 50 must remain unsupported; existing installer test covers rejection.

---

### Task 1: Remove legacy migration and finish active Sashimi naming

**Files:**
- Modify: `install.sh`
- Modify: `tests/install.test.sh`
- Modify: `README.md`
- Test: `tests/install.test.sh`, `npm test`

**Interfaces:**
- Consumes: Existing `SOURCES`, `PLUGIN_FILES`, state ownership checks, and install/uninstall test helpers.
- Produces: An installer that only installs or updates Sashimi; tests that confirm old user data remains untouched and current install safety is intact.

- [x] **Step 1: Replace migration-success tests with a preservation regression test.** Prepare a temporary home containing old plugin, MIME, and backup marker files; run Sashimi install and uninstall; assert every marker and backup record remains byte-for-byte unchanged.
- [x] **Step 2: Run the focused install test and confirm it fails under the current migration behavior.** Run: `bash tests/install.test.sh`. Expected: FAIL because the installer migrates or removes the old markers.
- [x] **Step 3: Remove old-install migration from `install.sh`.** Delete legacy path/state detection, checksum validation, file restoration/removal, MIME database updates for old MIME files, and migration stamp creation. Keep all current Sashimi install checks and `install.sh`-created `sashimi/backup` behavior unchanged.
- [x] **Step 4: Remove migration-only tests.** Delete the prior successful migration and modified-legacy-plugin migration fixtures, retaining the new no-touch preservation regression case and all current Sashimi install/uninstall safety tests.
- [x] **Step 5: Update README checkout commands.** Keep badge and clone URLs pointing at `https://github.com/Thokas99/Sushi-Bioinfo-Preview.git`; use `git clone https://github.com/Thokas99/Sushi-Bioinfo-Preview.git sashimi` and `cd sashimi`.
- [x] **Step 6: Run focused and complete checks.** Run `bash tests/install.test.sh`, then `npm test`, then `git diff --check`. Expected: all commands exit 0.
- [x] **Step 7: Audit active names and repository changes.** Confirm no auto-migration code remains in `install.sh`, README checkout commands use `sashimi`, remote/history are unchanged, and only the deliberate preserved-legacy-data regression fixture mentions old install paths.

No commit is planned because the working tree already contains the broader Sashimi refactor; keep it reviewable as one existing diff.
