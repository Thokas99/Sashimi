# Shared Sushi Preview Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Set Sushi's shared preview target to 70% of the active monitor and allow long built-in text lines to scroll horizontally.

**Architecture:** Update the already-active per-user GLib resource overlay for Sushi 51.2. Preserve its monitor fallback and Flatpak override mapping; add the original Sushi 51.2 text UI resource with wrapping disabled.

**Tech Stack:** Sushi 51.2 Flatpak, GLib `G_RESOURCE_OVERLAYS`, GResource, GTK4 UI XML.

**Spec:** `docs/superpowers/specs/2026-12-01-sashimi-shared-preview-design.md`

## Global Constraints

- Target the installed Sushi 51.2 resource bundle only; stop if the version or expected source patterns differ.
- Change only the existing user's `sushi-window-size-overlay`; leave the system Flatpak untouched.
- Preserve both existing monitor fallback branches and the current `G_RESOURCE_OVERLAYS` override.
- Use no network or new dependencies; keep the resource change reversible from a temporary backup.
- Validate with synthetic `.txt`, `.md` and table previews; do not use patient or study data.

## Review Focus

- Sushi version or resource drift — confirm 51.2 and source pattern before editing; abort on mismatch.
- Existing 80% fallback patch — compare with the installed GResource and preserve all current fallback logic while changing only the two size constants.
- Markdown renderer selection — open synthetic `.md` and confirm it follows Sushi's text view and shares the same window target as `.txt`.
- Long text line overflow — verify no wrapping and a visible horizontal scrollbar in the built-in text preview.
- Resizing and other viewers — verify the text viewport follows manual window resizing and that PDF/table scrollers still work.

---

### Task 1: Update the active per-user Sushi overlay

**Files:**
- Modify: `/home/thom/.var/app/org.gnome.NautilusPreviewer/data/sushi-window-size-overlay/js/core/mainWindow.js`
- Create: `/home/thom/.var/app/org.gnome.NautilusPreviewer/data/sushi-window-size-overlay/ui/text.ui`
- Modify: `/home/thom/.var/app/org.gnome.NautilusPreviewer/data/sushi-window-size-overlay/README.txt`

**Interfaces:**
- Consumes: the active Sushi 51.2 GResource bundle and existing user overlay mapping.
- Produces: 70% shared monitor targets, non-wrapping text in the existing scrolled text view, and unchanged monitor fallback and system app.

- [ ] **Step 1: Confirm the active app is Sushi 51.2 and extract the original `mainWindow.js` and `text.ui` into `/tmp` for comparison.**

Run:

```bash
flatpak info org.gnome.NautilusPreviewer
root="$(flatpak info --show-location org.gnome.NautilusPreviewer)"
resource="$root/files/share/sushi/org.gnome.NautilusPreviewer.src.gresource"
sha256sum "$resource" > /tmp/sashimi-sushi-src-hash.before
gresource extract "$resource" /org/gnome/NautilusPreviewer/js/core/mainWindow.js > /tmp/sashimi-sushi-mainWindow.js
gresource extract "$resource" /org/gnome/NautilusPreviewer/ui/text.ui > /tmp/sashimi-sushi-text.ui
```

Expected: version 51.2 and both resources are present; the active overlay differs from source only by its existing sizing/fallback patch and comment.

- [ ] **Step 2: Back up the current overlay directory under `/tmp` before editing the user-level overlay.**

Run: create a fresh directory with `mktemp -d /tmp/sashimi-sushi-overlay.XXXXXX`, then copy `sushi-window-size-overlay` into it with `cp -a` and record the backup path.

Expected: the backup contains the current 80% `mainWindow.js` and README, and no system Flatpak path is modified.

- [ ] **Step 3: Change both overlay percentages from `0.8` to `0.70`, preserving the existing monitor fallback.**

Update `README.txt` to describe the 70% target and horizontal text scrolling.

- [ ] **Step 4: Add the extracted Sushi 51.2 `ui/text.ui` resource with `GtkSourceView` `wrap-mode` set to `0`.**

Keep the containing `Gtk.ScrolledWindow`; its automatic horizontal policy should show a scrollbar for long lines.

- [ ] **Step 5: Verify the overlay contents and unchanged Flatpak override.**

Check that the overlay differs from the original Sushi resources only by the existing fallback, the two percentages, the comment, and text wrap mode; also confirm `G_RESOURCE_OVERLAYS` still points to this directory and `sha256sum -c /tmp/sashimi-sushi-src-hash.before` passes.

- [ ] **Step 6: Validate in a live Sushi session with synthetic plain text, Markdown, PDF and wide-table previews.**

Expected: text and Markdown use the shared medium window target; long text and wide tables scroll horizontally; resizing the window resizes the content area; PDF remains scrollable. If a live session is unavailable, report the exact parts not visually verified and retain the temporary backup until the user can review.

- [ ] **Step 7: Run `npm test` and `git diff --check` from the Sashimi checkout.**

Expected: all Sashimi checks pass and no unrelated uncommitted work is staged or committed.
