import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';
import {Renderer, ResizePolicy} from 'resource://org/gnome/NautilusPreviewer/plugin-api-1.js';
import {compareCells, LIMITS, rowToTsv} from './parser.js';
import {formatFromName, MIME_TYPES, parsePreview} from './formats.js';

Gio._promisify(Gio.File.prototype, 'read_async', 'read_finish');
Gio._promisify(Gio.InputStream.prototype, 'read_bytes_async', 'read_bytes_finish');

const TableRow = GObject.registerClass(class TableRow extends GObject.Object {
    constructor(cells, index) {
        super();
        this.cells = cells;
        this.index = index;
    }
});

// GJS TextDecoder has no stream mode; keep a split UTF-8 character for the next read.
function utf8PrefixLength(bytes) {
    let start = bytes.length - 1;
    let continuation = 0;
    while (start >= 0 && (bytes[start] & 0xc0) === 0x80 && continuation < 3) {
        start--;
        continuation++;
    }
    if (start < 0 || (bytes[start] & 0xc0) === 0x80) return bytes.length;
    const lead = bytes[start];
    const length = lead >= 0xc2 && lead <= 0xdf ? 2 :
        lead >= 0xe0 && lead <= 0xef ? 3 :
            lead >= 0xf0 && lead <= 0xf4 ? 4 : 1;
    return length > continuation + 1 ? start : bytes.length;
}

async function readPrefix(file, cancellable, fileSize) {
    const stream = await file.read_async(GLib.PRIORITY_DEFAULT, cancellable);
    const decoder = new TextDecoder('utf-8', {ignoreBOM: true});
    let text = '';
    let bytes = 0;
    let pending = new Uint8Array();
    let eof = false;
    try {
        while (bytes < LIMITS.bytes) {
            const chunk = await stream.read_bytes_async(Math.min(65536, LIMITS.bytes - bytes),
                GLib.PRIORITY_DEFAULT, cancellable);
            if (chunk.get_size() === 0) {
                eof = true;
                break;
            }
            const data = chunk.get_data();
            bytes += data.length;
            const combined = new Uint8Array(pending.length + data.length);
            combined.set(pending);
            combined.set(data, pending.length);
            const complete = utf8PrefixLength(combined);
            text += decoder.decode(combined.subarray(0, complete));
            pending = combined.slice(complete);
        }
        if (eof || (fileSize > 0 && fileSize <= bytes)) text += decoder.decode(pending);
    } finally {
        try { stream.close(null); } catch (_) {}
    }
    return {text, bytes, partial: !eof && (fileSize === 0 || fileSize > bytes)};
}

function columnWidth(header, rows, column) {
    const label = new Gtk.Label();
    const layout = label.create_pango_layout('');
    let width = 0;
    // shortcut: sample 64 rows to bound sizing work; increase if later values must affect widths.
    const values = [header, ...rows.slice(0, 64).map(row => row[column] ?? '')];
    for (const value of values) {
        layout.set_text(String(value).replace(/[\r\n\t]/g, ' '), -1);
        width = Math.max(width, layout.get_pixel_size()[0]);
    }
    return Math.max(72, Math.min(320, width + 24));
}

export const Klass = class SashimiRenderer extends Adw.Bin {
    static {
        GObject.registerClass({Implements: [Renderer]}, this);
    }

    constructor(file, fileInfo, properties = {}) {
        super(properties);
        this._table = null;
        this._bytesRead = 0;
        this._view = null;
        this._scroll = new Gtk.ScrolledWindow({hexpand: true, vexpand: true});
        this._status = new Gtk.Label({xalign: 1, halign: Gtk.Align.END, visible: false,
            margin_start: 8, margin_end: 8, margin_top: 4, margin_bottom: 4});
        this._status.add_css_class('dim-label');
        const content = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL});
        content.append(this._status);
        content.append(this._scroll);
        this.set_child(content);
        this._load(file, Number(fileInfo?.get_size?.() ?? 0)).catch(() => {
            if (this.cancellable.is_cancelled()) return;
            this._showMessage('Preview unavailable');
            this.markReady();
        });
    }

    get resizePolicy() {
        return ResizePolicy.MAX_SIZE;
    }

    get topBarStyle() {
        return Adw.ToolbarStyle.FLAT;
    }

    cleanup() {
        this.cancellable.cancel();
        this._closeInspector();
        this._scroll.set_child(null);
        this.set_child(null);
        this._table = null;
        this._selection = null;
        this._sortModel = null;
        this._store = null;
        this._view = null;
        this._columns = null;
    }

    _closeInspector() {
        const popover = this._inspectPopover;
        if (!popover) return;
        this._inspectPopover = null;
        popover.popdown();
        if (popover.get_parent()) popover.unparent();
    }

    async _load(file, fileSize) {
        const basename = file.get_basename();
        if (!file.is_native() || !formatFromName(basename)) {
            this._showMessage('Unsupported file');
            this.markReady();
            return;
        }
        const {text, bytes, partial} = await readPrefix(file, this.cancellable, fileSize);
        if (this.cancellable.is_cancelled()) return;
        this._bytesRead = bytes;
        this._table = parsePreview(basename, text, {partial});
        if (!this._table) {
            this._showMessage('Unsupported file');
            this.markReady();
            return;
        }
        if (this._table.partial) {
            this._status.set_label(`Showing first ${this._table.rows.length.toLocaleString()} rows · ${this._table.headers.length} columns · Partial preview`);
            this._status.set_visible(true);
        }
        this._renderTable();
        this.markReady();
    }

    _showMessage(message) {
        this._status.set_visible(false);
        this._scroll.set_child(new Gtk.Label({label: message, wrap: true,
            margin_start: 12, margin_end: 12, margin_top: 12, margin_bottom: 12}));
    }

    _renderTable() {
        const {headers, rows} = this._table;
        if (!headers.length) {
            this._showMessage('No table data');
            return;
        }

        this._store = new Gio.ListStore({item_type: TableRow});
        rows.forEach((cells, index) => this._store.append(new TableRow(cells, index)));
        const view = new Gtk.ColumnView({show_row_separators: true});
        const sorter = view.get_sorter();
        this._sortModel = new Gtk.SortListModel({model: this._store, sorter, incremental: true});
        this._selection = new Gtk.SingleSelection({model: this._sortModel,
            autoselect: false, can_unselect: true});
        view.set_model(this._selection);
        this._view = view;
        this._columns = [];

        const keyController = new Gtk.EventControllerKey();
        keyController.connect('key-pressed', (_controller, keyval, _keycode, state) => {
            const selected = this._selection.get_selected_item();
            if (selected && keyval === Gdk.KEY_c && (state & Gdk.ModifierType.CONTROL_MASK)) {
                this._copyText(rowToTsv(selected.cells));
                return true;
            }
            return false;
        });
        view.add_controller(keyController);

        headers.forEach((header, columnIndex) => {
            const factory = new Gtk.SignalListItemFactory();
            factory.connect('setup', (_factory, item) => {
                const label = new Gtk.Label({xalign: 0, halign: Gtk.Align.FILL, hexpand: true,
                    ellipsize: Pango.EllipsizeMode.END, single_line_mode: true,
                    margin_start: 8, margin_end: 8, margin_top: 4, margin_bottom: 4});
                const click = new Gtk.GestureClick({button: Gdk.BUTTON_PRIMARY});
                label.add_controller(click);
                click.connect('pressed', (_gesture, presses) => {
                    const row = item.get_item();
                    const position = item.get_position();
                    if (!row || position < 0) return;
                    this._selection.select_item(position, false);
                    const value = row.cells[columnIndex] ?? '';
                    const truncated = this._table.truncatedFields.get(row.index)?.includes(columnIndex) ?? false;
                    if (presses === 2 && (value.length > 48 || truncated))
                        this._inspectValue(label, value, truncated);
                });
                item.set_child(label);
            });
            factory.connect('bind', (_factory, item) => {
                const value = String(item.get_item()?.cells?.[columnIndex] ?? '');
                item.get_child().set_label(value.replace(/[\r\n\t]/g, ' '));
            });

            const column = new Gtk.ColumnViewColumn({title: header, factory});
            column.set_fixed_width(columnWidth(header, rows, columnIndex));
            column.set_sorter(Gtk.CustomSorter.new((left, right) =>
                compareCells(left.cells[columnIndex] ?? '', right.cells[columnIndex] ?? '')));
            view.append_column(column);
            this._columns.push(column);
        });

        const numberFactory = new Gtk.SignalListItemFactory();
        numberFactory.connect('setup', (_factory, item) => {
            const label = new Gtk.Label({xalign: 1, width_chars: 4,
                margin_start: 4, margin_end: 4});
            label.add_css_class('dim-label');
            item.set_child(label);
        });
        numberFactory.connect('bind', (_factory, item) => {
            item.get_child().set_label(String(item.get_item().index + 1));
        });
        const numberColumn = new Gtk.ColumnViewColumn({title: '#', factory: numberFactory});
        numberColumn.set_fixed_width(48);
        view.insert_column(0, numberColumn);
        this._scroll.set_child(view);
    }

    _copyText(text) {
        this.get_display().get_clipboard().set_content(Gdk.ContentProvider.new_for_value(text));
    }

    _inspectValue(anchor, value, truncated) {
        this._closeInspector();
        const textView = new Gtk.TextView({editable: false, cursor_visible: true,
            monospace: true, wrap_mode: Gtk.WrapMode.WORD_CHAR,
            left_margin: 8, right_margin: 8, top_margin: 6, bottom_margin: 6});
        textView.get_buffer().set_text(value, -1);
        const scroll = new Gtk.ScrolledWindow({max_content_width: 520, max_content_height: 280});
        scroll.set_child(textView);
        const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 6,
            margin_start: 8, margin_end: 8, margin_top: 8, margin_bottom: 8});
        if (truncated) {
            const note = new Gtk.Label({label: `Value truncated to ${LIMITS.fieldChars} characters.`,
                xalign: 0, wrap: true});
            note.add_css_class('dim-label');
            box.append(note);
        }
        box.append(scroll);
        const popover = new Gtk.Popover({child: box});
        popover.set_parent(anchor);
        popover.connect('closed', () => {
            if (this._inspectPopover === popover) this._inspectPopover = null;
            if (popover.get_parent()) popover.unparent();
        });
        this._inspectPopover = popover;
        popover.popup();
    }
};

export const contentTypes = MIME_TYPES;
