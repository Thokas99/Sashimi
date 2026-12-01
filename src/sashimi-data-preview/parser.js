export const LIMITS = Object.freeze({
    bytes: 12 * 1024 * 1024,
    rows: 2_000,
    columns: 128,
    cells: 100_000,
    fieldChars: 512,
});

export function parseDelimited(text, separator, {
    header = true,
    columns = [],
    minColumns = columns.length,
    skip = null,
    headerRow = null,
    stop = null,
    partial = false,
    quoted = true,
} = {}) {
    const rows = [];
    const truncatedFields = new Map();
    let headerValues = null;
    let columnCount = header ? 0 : minColumns;
    let rowLimit = Math.min(LIMITS.rows, Math.floor(LIMITS.cells / Math.max(1, columnCount)));
    let truncatedHeader = false;
    let truncatedColumns = false;
    let truncatedRows = false;
    let incompleteRecord = false;
    let formatStopped = false;
    let fields = [];
    let clipped = [];
    let field = '';
    let fieldClipped = false;
    let width = 0;
    let inQuotes = false;
    let startOfField = true;
    let stopped = false;

    const resizeTable = (nextWidth) => {
        if (nextWidth > LIMITS.columns) truncatedColumns = true;
        const next = Math.min(LIMITS.columns, Math.max(columnCount, nextWidth));
        if (next === columnCount) return;
        columnCount = next;
        rowLimit = Math.min(LIMITS.rows, Math.floor(LIMITS.cells / Math.max(1, columnCount)));
        if (rows.length > rowLimit) {
            rows.length = rowLimit;
            for (const index of truncatedFields.keys()) {
                if (index >= rowLimit) truncatedFields.delete(index);
            }
            truncatedRows = true;
        }
    };

    const acceptRecord = () => {
        const record = {cells: fields, width, clipped};
        fields = [];
        clipped = [];
        width = 0;
        if (stop?.(record.cells, record.width)) {
            formatStopped = true;
            stopped = true;
            return;
        }
        const detectedHeader = headerRow?.(record.cells, record.width);
        if (detectedHeader !== null && detectedHeader !== undefined) {
            headerValues = detectedHeader.slice(0, LIMITS.columns);
            truncatedHeader = record.clipped.length > 0;
            resizeTable(record.width);
            return;
        }
        if (skip?.(record.cells, record.width)) return;
        if (header && headerValues === null) {
            headerValues = record.cells.slice(0, LIMITS.columns);
            truncatedHeader = record.clipped.length > 0;
            resizeTable(record.width);
            return;
        }

        resizeTable(Math.max(minColumns, record.width));
        if (rows.length >= rowLimit) {
            truncatedRows = true;
            stopped = true;
            return;
        }
        const index = rows.length;
        rows.push(record.cells);
        if (record.clipped.length) truncatedFields.set(index, record.clipped);
    };

    const flushField = () => {
        if (width < LIMITS.columns) {
            fields.push(field);
            if (fieldClipped) clipped.push(width);
        } else {
            truncatedColumns = true;
        }
        width++;
        field = '';
        fieldClipped = false;
        startOfField = true;
    };

    const append = character => {
        if (field.length < LIMITS.fieldChars) field += character;
        else fieldClipped = true;
    };

    let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
    for (; i < text.length && !stopped; i++) {
        const character = text[i];
        if (quoted && character === '"') {
            if (inQuotes && text[i + 1] === '"') {
                append('"');
                i++;
            } else if (inQuotes) {
                inQuotes = false;
            } else if (startOfField) {
                inQuotes = true;
                startOfField = false;
            } else {
                append(character);
            }
        } else if (character === separator && !inQuotes) {
            flushField();
        } else if ((character === '\n' || character === '\r') && !inQuotes) {
            if (character === '\r' && text[i + 1] === '\n') i++;
            flushField();
            acceptRecord();
        } else {
            append(character);
            startOfField = false;
        }
    }

    const unfinished = width > 0 || field.length > 0 || fieldClipped || !startOfField;
    if (!stopped && unfinished) {
        if (partial || inQuotes) {
            incompleteRecord = true;
        } else {
            flushField();
            acceptRecord();
        }
    } else if (inQuotes) {
        incompleteRecord = true;
    }

    const names = headerValues ?? columns;
    const headers = Array.from({length: columnCount}, (_, index) => {
        const value = names[index];
        return value === undefined || String(value).trim() === '' ? `Column ${index + 1}` : String(value).trim();
    });
    const partialPreview = partial || incompleteRecord || truncatedRows || truncatedColumns ||
        truncatedHeader || truncatedFields.size > 0 || formatStopped;
    return {headers, rows, truncatedFields, incompleteRecord, truncatedRows, truncatedColumns,
        truncatedHeader, partial: partialPreview};
}

const numericCell = /^[+-]?(?:(?:\d+\.?\d*)|(?:\.\d+))(?:[eE][+-]?\d+)?$/;
const textCollator = new Intl.Collator(undefined, {sensitivity: 'base'});

export function compareCells(left, right) {
    const a = String(left ?? ''), b = String(right ?? '');
    const x = Number(a), y = Number(b);
    const aNumeric = numericCell.test(a) && Number.isFinite(x);
    const bNumeric = numericCell.test(b) && Number.isFinite(y);
    if (aNumeric !== bNumeric) return aNumeric ? -1 : 1;
    if (!aNumeric) return textCollator.compare(a, b);
    return x < y ? -1 : x > y ? 1 : a.localeCompare(b);
}

export function rowToTsv(cells) {
    return cells.map(value => {
        const text = String(value ?? '');
        return /[\t"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    }).join('\t');
}
