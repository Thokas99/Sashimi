# Sashimi 12 MiB cap and shared Sushi preview sizing

## Intent

Raise Sashimi's per-file read cap from 8 MiB to 12 MiB and make Sushi previews feel more consistent across Sashimi tables, plain text, Markdown, and PDFs. The user wants a medium shared starting size, content that uses the available window, and horizontal scrolling when text or tables exceed its width.

## Goals

- Set Sashimi's byte limit to exactly 12 MiB and update every user-facing statement and smoke fixture that encodes the old limit.
- Change the existing user-level Sushi overlay's shared width and height targets from 80% to 70% of the active monitor. The window opens at 70% of the monitor width and height for all renderers.
- Keep content inside Sushi's resizable preview area. Preserve the existing scrollable PDF and Sashimi table views; disable wrapping in Sushi's built-in text view so long lines can scroll horizontally.
- Keep the Sushi changes per-user and keep the system Flatpak untouched as the rollback path.
- Preserve the current overlay's monitor fallback and existing Flatpak override. Back up the current overlay files before editing and restore them if validation fails.

## Non-goals and anti-goals

- Add Markdown, generic text, or other formats to Sashimi; do not change its MIME registrations.
- Change PDF rendering, add new renderer behavior, change the Sushi system installation, or submit a patch upstream.
- Reset unrelated Flatpak overrides or overwrite unowned or modified files.
- Add a configurable size option or a new runtime dependency.

## Constraints

- The active Sushi installation is system Flatpak version 51.2. Its shared `MainWindow` currently caps width and height at 50% of monitor geometry. Plain text and Markdown use Sushi's built-in `GtkSourceView` inside a `Gtk.ScrolledWindow`; PDF uses a built-in scrollable Papers view; Sashimi's renderer uses the shared `MAX_SIZE` policy.
- A user-level `G_RESOURCE_OVERLAYS` mapping already points `/org/gnome/NautilusPreviewer` to `~/.var/app/org.gnome.NautilusPreviewer/data/sushi-window-size-overlay`. That overlay currently targets 80% and has a fallback for missing monitor geometry. Keep the mapping and fallback intact.
- The active system Sushi is Flatpak 51.2. The overlay contains a full copy of Sushi 51.2's `mainWindow.js`; add a `ui/text.ui` overlay from the same installed resource bundle. Keep this patch scoped to 51.2 and fail closed if the active Sushi resource or source patterns differ.
- The overlay is version-sensitive. Refresh or remove it before relying on a changed Sushi resource layout.
- Test install and uninstall behavior only with temporary home directories and synthetic fixtures. Preserve the existing uncommitted Sashimi worktree.

## Approaches

1. **Sashimi-only change.** Update the byte cap and table sizing in this checkout. This is the smallest change but cannot affect Sushi's built-in text, Markdown, or PDF renderers, so it misses the shared-size goal.
2. **Rebuild Sushi as a user Flatpak.** This keeps the system installation for rollback, but requires an app build/export workflow and may duplicate the GNOME runtime.
3. **Update the existing per-user GLib resource overlay — selected.** Change the existing two size constants to 70% and add a text-view resource with wrapping disabled. Sushi's system installation and current `G_RESOURCE_OVERLAYS` setting remain unchanged. This is the smallest reversible global patch; its tradeoff is that the full copied `mainWindow.js` tracks Sushi 51.2 and needs review after updates.

## Design calls

- Treat the 12 MiB cap as separate from the three quality-of-life changes: shared 70% preview size, content fitting the resizable window, and horizontal scrolling for long text/table content.
- Update the already active user overlay in place; do not add install/uninstall scripts or change Flatpak overrides. Native Sushi installations continue to receive the Sashimi plugin, but cannot receive this Flatpak-specific global patch.
- Add/update tests for the 12 MiB limit and partial-read behavior. Inspect and validate the generated text UI resource; preserve all other overlay files and state.
- Run `npm test` after implementation, including its GTK smoke check where the required display stack is available. A live Sushi window check is needed to confirm the visible size and scrolling behavior.

## Left to the builder

- Use the existing shell/test style and Flatpak commands; avoid adding dependencies.
- Keep the overlay edit limited to the shared size calculation and the built-in text wrap setting; preserve the monitor fallback.
- Target Sushi 51.2 only. Other supported Sushi 51+ installations continue to receive Sashimi without this user-specific global layout adjustment.
- Keep the resulting diff limited to the cap, documentation/tests, and the existing user-level Sushi overlay files.
