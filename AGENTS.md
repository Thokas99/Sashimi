# Contributor instructions

Sashimi is a small, read-only GTK4 plugin for GNOME Sushi 51+. Keep it native, bounded and easy to maintain. Do not add analysis, unrelated formats, runtime dependencies or configuration options.

- Keep one shared renderer and one table representation for every supported format.
- Treat preview files as untrusted. Never execute or modify them, access the network, or read beyond the fixed limits in `src/sashimi-data-preview/parser.js` and `renderer.js`.
- Preserve asynchronous loading, cancellation, native keyboard navigation and cleanup. Keep rows virtualized with GTK models and `Gtk.ColumnView`.
- Keep MIME registration limited to Sashimi's supported extensions. Do not override generic text types.
- Keep install and uninstall user-level, idempotent and careful with unowned or modified files. Exercise them only with temporary home directories.
- Use synthetic fixtures only. Do not add patient or study data.
- Run `npm test` after relevant changes. GTK smoke checks need GJS, GTK4, Libadwaita and Xvfb or an available display; a live Sushi session is needed for desktop integration validation.
- If a usable GitNexus index is available, inspect impact before changing symbols and detect graph changes before committing. Confirm unknown results with text search. Do not install or bootstrap GitNexus just for this project.
