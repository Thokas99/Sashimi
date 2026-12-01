import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';

Gtk.init();
Adw.init();
const {Klass} = await import(GLib.filename_to_uri(ARGV[0], null));
let resolveReady;
let timeout;
Klass.prototype.cancellable = new Gio.Cancellable();
Klass.prototype.markReady = function() { resolveReady(this); };

function openPreview(path) {
    let rejectReady;
    const ready = new Promise((resolve, reject) => {
        resolveReady = resolve;
        rejectReady = reject;
        timeout = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 20, () => {
            reject(new Error(`Preview did not become ready: ${path}`));
            return GLib.SOURCE_REMOVE;
        });
    });
    const file = Gio.File.new_for_path(path);
    const info = file.query_info('standard::size', Gio.FileQueryInfoFlags.NONE, null);
    return {preview: new Klass(file, info), ready, get timeout() { return timeout; }};
}

let opened = openPreview(ARGV[1]);
let preview = await opened.ready;
GLib.source_remove(opened.timeout);
if (preview._table.rows.length !== 2 || preview._table.rows[1][1] !== 'é' ||
    preview._store.get_n_items() !== 2)
    throw new Error('GTK4 preview did not populate its row model');
if (!(preview._scroll.get_child() instanceof Gtk.ColumnView))
    throw new Error('GTK4 preview did not create a ColumnView');
if (preview.resizePolicy !== 0)
    throw new Error('GTK4 preview did not use Sushi max-size policy');

preview._view.sort_by_column(preview._columns[0], Gtk.SortType.DESCENDING);
await new Promise(resolve => GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
    resolve();
    return GLib.SOURCE_REMOVE;
}));
if (preview._sortModel.get_item(0).cells[0] !== '2' || preview._sortModel.get_item(0).index !== 1)
    throw new Error('GTK4 sorting did not preserve the original record number');

const smallCancellable = preview.cancellable;
let remoteReadAttempted = false;
let resolveRemoteReady;
const remoteReady = new Promise(resolve => { resolveRemoteReady = resolve; });
Klass.prototype.cancellable = new Gio.Cancellable();
Klass.prototype.markReady = function() { resolveRemoteReady(this); };
const remotePreview = new Klass({
    is_native: () => false,
    get_basename: () => 'remote.csv',
    read_async: () => {
        remoteReadAttempted = true;
        throw new Error('remote reads must not start');
    },
}, {get_size: () => 12});
await remoteReady;
const messageWidget = remotePreview._scroll.get_child();
const messageLabel = messageWidget instanceof Gtk.Label ? messageWidget : messageWidget.get_child();
if (remoteReadAttempted || remotePreview._bytesRead !== 0 ||
    messageLabel.label !== 'Unsupported file')
    throw new Error('GTK4 renderer attempted to read a remote file');
remotePreview.cleanup();
Klass.prototype.cancellable = smallCancellable;
Klass.prototype.markReady = function() { resolveReady(this); };

Gtk.Settings.get_default().gtk_enable_animations = false;
const window = new Gtk.Window();
window.set_default_size(900, 600);
window.set_child(preview);
window.present();
await new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, () => {
    resolve();
    return GLib.SOURCE_REMOVE;
}));
if (preview._scroll.get_width() < 800 || preview._scroll.get_height() < 500)
    throw new Error('GTK table did not expand to fill its window');
preview._inspectValue(preview, 'first inspected value', false);
const firstPopover = preview._inspectPopover;
preview._inspectValue(preview, 'replacement inspected value', false);
const secondPopover = preview._inspectPopover;
if (firstPopover.get_parent() !== null)
    throw new Error('GTK4 renderer left the replaced inspector parented');

preview.cleanup();
if (!smallCancellable.is_cancelled() || preview.get_child() !== null || secondPopover.get_parent() !== null)
    throw new Error('GTK4 renderer cleanup did not cancel and release its view');
window.close();

Klass.prototype.cancellable = new Gio.Cancellable();
opened = openPreview(ARGV[3]);
const widePreview = await opened.ready;
GLib.source_remove(opened.timeout);
const wideWindow = new Gtk.Window();
wideWindow.set_default_size(900, 600);
wideWindow.set_child(widePreview);
wideWindow.present();
await new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, () => {
    resolve();
    return GLib.SOURCE_REMOVE;
}));
if (!widePreview._scroll.get_hscrollbar().get_visible())
    throw new Error('GTK wide table did not show a horizontal scrollbar');
widePreview.cleanup();
wideWindow.close();

Klass.prototype.cancellable = new Gio.Cancellable();
opened = openPreview(ARGV[2]);
const pending = opened.preview;
const pendingCancellable = pending.cancellable;
GLib.source_remove(opened.timeout);
pending.cleanup();
await new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, () => {
    resolve();
    return GLib.SOURCE_REMOVE;
}));
if (!pendingCancellable.is_cancelled() || pending._table !== null || pending.get_child() !== null)
    throw new Error('GTK4 renderer did not cancel an in-flight preview');

Klass.prototype.cancellable = new Gio.Cancellable();
opened = openPreview(ARGV[2]);
preview = await opened.ready;
GLib.source_remove(opened.timeout);
if (preview._bytesRead !== 12 * 1024 * 1024 || !preview._table.partial ||
    preview._table.rows.length !== 2_000)
    throw new Error('GTK4 file reads or table rows exceeded their fixed preview limits');
preview.cleanup();

Klass.prototype.cancellable = new Gio.Cancellable();
opened = openPreview(ARGV[4]);
preview = await opened.ready;
GLib.source_remove(opened.timeout);
if (preview._bytesRead !== 12 * 1024 * 1024 || preview._table.partial)
    throw new Error('GTK4 preview did not handle an exactly 12 MiB complete file');
preview.cleanup();

Klass.prototype.cancellable = new Gio.Cancellable();
opened = openPreview(ARGV[5]);
preview = await opened.ready;
GLib.source_remove(opened.timeout);
if (preview._bytesRead !== 12 * 1024 * 1024 || !preview._table.partial ||
    preview._table.rows.length !== 0 || preview._table.truncatedRows)
    throw new Error('GTK4 preview did not report a byte-limited file as partial');
preview.cleanup();

print('GTK4 table initialization, sorting, bounds, and cleanup passed.');
