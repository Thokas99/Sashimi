# Sashimi repository cleanup design

## Intent

Finish the in-repository Sashimi rename and remove the old Sushi-Bioinfo-Preview auto-migration code so the active project is clean and Sashimi-branded. Keep the Git remote, history, and existing user backups.

## Goals

- Remove the legacy migration branch in `install.sh` and tests that only exercise it.
- Keep current Sashimi install, update, ownership, backup, and uninstall safety checks.
- Use Sashimi naming throughout active source, MIME definitions, tests, and documentation where the remote slug is not required.
- Keep installation user-level and safe; do not edit files already installed in the user's home during this cleanup.
- Verify the remaining test suite, installation scripts, and source references.

## Non-goals

- Rename the GitHub repository or change `origin`; the current remote slug must remain in README badge and clone URLs.
- Rewrite Git history, remove historical files from commits, or delete backups in the user profile.
- Rename the current checkout directory while working inside it.
- Add features or compatibility behavior for previous installations.

## Approaches

1. **Remove automatic migration, preserve its data — selected.** Delete only old-install discovery/restoration and its migration-only tests. Leave all existing backup files untouched. Old installations will no longer be automatically migrated by the Sashimi installer.
2. **Keep migration support.** This preserves convenience for legacy installs but retains old project names and compatibility logic in the clean Sashimi codebase.
3. **Delete historical and user backup data.** This would make the result look cleaner, but conflicts with the explicit choice to keep history and backups and risks data loss.

Approach 1 best matches the requested clean Sashimi repository while preserving the remote, history, and backups.

## Implementation choices

- Remove migration-specific paths and branches that inspect `bioinfo-preview-backup`, old plugin filenames, and old MIME filenames from `install.sh`.
- Remove test fixtures/assertions dedicated to auto-migration; retain tests for current installation, idempotence, uninstall safety, and preservation of user-modified files.
- Keep README links pointed at the existing repository, while cloning into a `sashimi` directory.
- Leave user-profile backups and any pre-existing legacy files untouched; the cleanup acts only on tracked repository content.

## Verification

Run `npm test`, inspect the final tracked/untracked file list and active Sashimi naming, and use `git diff --check`. Do not claim a live Sushi window render: the previous Flatpak smoke reached renderer readiness but Sushi's monitor lookup failed in the headless launch path.
