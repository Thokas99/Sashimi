# Sashimi

*Raw data, at a glance.*

A lightweight GTK4 plugin that brings structured data previews to GNOME Sushi. Select a file, press Space, inspect its contents.

**Fewer features. One renderer. Zero additional runtime dependencies.**

[![CI](https://github.com/Thokas99/Sushi-Bioinfo-Preview/actions/workflows/ci.yml/badge.svg)](https://github.com/Thokas99/Sushi-Bioinfo-Preview/actions/workflows/ci.yml) [![License](https://img.shields.io/github/license/Thokas99/Sushi-Bioinfo-Preview)](LICENSE)

## Supported formats

- Delimited tables: `.csv`, `.tsv`
- Genomic intervals: `.bed`, `.bedgraph`, `.narrowPeak`, `.broadPeak`
- Genomic annotations: `.gff`, `.gff3`, `.gtf`
- Variant tables: `.vcf`

## Install

Sashimi requires GNOME Sushi 51 or newer and `shared-mime-info`. Installation is user-level and supports the native Sushi plugin directory and the Sushi Flatpak.

```sh
git clone https://github.com/Thokas99/Sushi-Bioinfo-Preview.git sashimi
cd sashimi
bash install.sh
```

Remove it with `bash uninstall.sh`. Restart Sushi after installing or removing the plugin.

Sushi 51.2 Flatpak users can apply the [shared preview size patch](docs/sushi/README.md) to open all previews at 70% of the monitor’s width and height.

## Preview limits

Previews read at most 12 MiB and show at most 2,000 rows, 128 columns, 100,000 cells and 512 characters per field. Wide tables show fewer rows. A preview may end at any of these limits; it does not describe the complete dataset.

## Development

Run `npm test` for the parser, installer, MIME and GTK smoke checks. The GTK smoke check needs GJS, GTK4, Libadwaita and either Xvfb or an available display. A normal GNOME session is needed to verify the complete Sushi window rendering.

No screenshot is included because this session could not produce a usable Sushi preview window.

## License and acknowledgement

[MIT](LICENSE). Sashimi is an independent plugin and is not officially affiliated with GNOME. It uses GNOME Sushi's plugin interface.
