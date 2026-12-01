import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const renderer = readFileSync(new URL('../src/sashimi-data-preview/renderer.js', import.meta.url), 'utf8');
const entry = readFileSync(new URL('../src/sashimi.js', import.meta.url), 'utf8');
const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
for (const expression of [
    /new Gio\.ListStore\(/,
    /new Gtk\.ColumnView\(/,
    /new Gtk\.ScrolledWindow\(\{hexpand: true, vexpand: true\}\)/,
    /new Gtk\.SortListModel\(/,
    /new Gtk\.SingleSelection\(/,
    /Gdk\.KEY_c/,
    /Gdk\.BUTTON_PRIMARY/,
    /presses === 2/,
    /Gtk\.GestureClick/,
    /ResizePolicy\.MAX_SIZE/,
]) assert.match(renderer, expression, expression.toString());
for (const obsolete of ['Gtk.TreeView', 'PopoverMenu', 'Gtk.SearchEntry', 'WebKit',
    'Gtk.Grid', 'min_content_width', 'min_content_height', 'text/plain', 'GTK3'])
    assert.ok(!renderer.includes(obsolete), `renderer retains ${obsolete}`);
assert.match(entry, /export \{Klass, contentTypes\} from '\.\/sashimi-data-preview\/renderer\.js'/);
assert.match(renderer, /cleanup\(\)[\s\S]*?cancellable\.cancel\(\)/);
assert.match(workflow, /SASHIMI_GTK_SMOKE_REQUIRED:\s*['"]?1/);

console.log('Single GTK4 Sushi renderer structure passed.');
