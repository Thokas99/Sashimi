# Shared Sushi preview size

The optional patch for Sushi 51.2 makes PDFs, images, tables and other previews open at 70% of the current monitor’s width and height. Manual resizing and fullscreen remain available. Sashimi's installer manages its table plugin only.

For the Sushi 51.2 Flatpak, apply the patch from the repository root with:

```sh
app=org.gnome.NautilusPreviewer
resource="$(flatpak info --show-location "$app")/files/share/sushi/$app.src.gresource"
overlay="$HOME/.var/app/$app/data/sushi-window-size-overlay"
tmp=$(mktemp -d)
gresource extract "$resource" "/org/gnome/NautilusPreviewer/js/core/mainWindow.js" > "$tmp/mainWindow.js" &&
  patch --fuzz=0 -o "$tmp/patched.js" "$tmp/mainWindow.js" docs/sushi/sushi-51.2-preview-size.patch &&
  install -Dm644 "$tmp/patched.js" "$overlay/js/core/mainWindow.js" &&
  flatpak override --user --env="G_RESOURCE_OVERLAYS=/org/gnome/NautilusPreviewer=$overlay" "$app"
```

If you already use `G_RESOURCE_OVERLAYS`, retain your other mappings when adding this one. Restart Sushi to apply the change. Remove the mapping to return to Sushi’s default sizing, and review the patch before reusing it after a Sushi upgrade.
