# Portrait Sushi preview implementation plan

> **For agentic workers:** Use superpowers:executing-plans for inline execution.

**Goal:** Open all previews at 4:5, fitting within 85% of the monitor height and the available width.

**Architecture:** Calculate the target in Sushi’s shared window overlay. Preserve the existing monitor fallback and resize handling.

**Tech stack:** Sushi 51.2 Flatpak, GJS, GTK4, GLib resource overlays.

- [x] Rebuild the patch against the installed upstream resource and verify the calculated dimensions for landscape and narrow monitors.
- [x] Update the documentation, back up and replace the local window overlay, and restart Sushi.
- [x] Run the Sashimi tests and commit the scoped changes.
