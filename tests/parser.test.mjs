import assert from 'node:assert/strict';
import {formatFromName, MIME_TYPES, parsePreview} from '../src/sashimi-data-preview/formats.js';
import {LIMITS, compareCells, parseDelimited, rowToTsv} from '../src/sashimi-data-preview/parser.js';

assert.deepEqual(LIMITS, {
    bytes: 12 * 1024 * 1024,
    rows: 2_000,
    columns: 128,
    cells: 100_000,
    fieldChars: 512,
});

for (const [name, format] of [
    ['x.csv', 'delimited'], ['x.tsv', 'delimited'], ['x.bed', 'bed'],
    ['x.bedgraph', 'bedgraph'], ['x.narrowPeak', 'narrowPeak'],
    ['x.broadPeak', 'broadPeak'], ['x.gff', 'gff'], ['x.gff3', 'gff'],
    ['x.gtf', 'gff'], ['x.vcf', 'vcf'],
]) assert.equal(formatFromName(name), format, name);
for (const name of ['x.txt', 'x.md', 'x.mtx', 'x.h5ad', 'x.parquet', 'x.vcf.gz'])
    assert.equal(formatFromName(name), null, name);
assert.deepEqual(MIME_TYPES, [
    'text/csv', 'text/x-csv', 'text/tab-separated-values',
    'text/x-sashimi-bed', 'text/x-sashimi-gff', 'text/x-sashimi-vcf',
]);

const csv = parsePreview('values.csv', 'gene,note\n"TP,53","line 1\nline 2"\nMYC,"a ""quote"""\n');
assert.deepEqual(csv.headers, ['gene', 'note']);
assert.deepEqual(csv.rows, [['TP,53', 'line 1\nline 2'], ['MYC', 'a "quote"']]);

const tsv = parsePreview('values.tsv', 'id\tvalue\r\nA\t1\r\nB\t\r\n');
assert.deepEqual(tsv.headers, ['id', 'value']);
assert.deepEqual(tsv.rows, [['A', '1'], ['B', '']]);

const bed = parsePreview('peaks.bed', 'track name="peaks"\nchr1\t100\t200\nchr2\t200\t300\tpeak2\n');
assert.deepEqual(bed.headers, ['chrom', 'chromStart', 'chromEnd', 'name']);
assert.deepEqual(bed.rows, [['chr1', '100', '200'], ['chr2', '200', '300', 'peak2']]);

const bedgraph = parsePreview('signal.bedgraph', 'chr1\t10\t20\t1.5\n');
assert.deepEqual(bedgraph.headers, ['chrom', 'chromStart', 'chromEnd', 'dataValue']);
assert.equal(bedgraph.rows[0][3], '1.5');
assert.deepEqual(parsePreview('x.narrowPeak', 'chr1\t1\t2\ta\t3\t+\t4\t5\t6\t7\n').headers,
    ['chrom', 'chromStart', 'chromEnd', 'name', 'score', 'strand', 'signalValue', 'pValue', 'qValue', 'peak']);
assert.equal(parsePreview('x.broadPeak', 'chr1\t1\t2\ta\t3\t+\t4\t5\t6\n').headers.length, 9);

const gff = parsePreview('genes.gff3', '##gff-version 3\nchr1\ttool\tgene\t1\t9\t.\t+\t.\tID=g1\n##FASTA\n>chr1\nACGT\n');
assert.deepEqual(gff.headers, ['seqid', 'source', 'type', 'start', 'end', 'score', 'strand', 'phase', 'attributes']);
assert.equal(gff.rows.length, 1);
assert.equal(gff.partial, true, 'the ignored FASTA section is outside the tabular preview');

const vcf = parsePreview('calls.vcf', '##fileformat=VCFv4.3\n##source=synthetic\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\tS1\nchr1\t42\t.\tA\tC\t40\tPASS\tDP=20\tGT\t0/1\n');
assert.deepEqual(vcf.headers, ['CHROM', 'POS', 'ID', 'REF', 'ALT', 'QUAL', 'FILTER', 'INFO', 'FORMAT', 'S1']);
assert.deepEqual(vcf.rows, [['chr1', '42', '.', 'A', 'C', '40', 'PASS', 'DP=20', 'GT', '0/1']]);

const partial = parsePreview('partial.csv', 'id,note\n1,complete\n2,"unfinished', {partial: true});
assert.deepEqual(partial.rows, [['1', 'complete']]);
assert.equal(partial.incompleteRecord, true);
assert.equal(partial.partial, true);
const malformed = parsePreview('malformed.csv', 'id\n1\n2,"unfinished');
assert.deepEqual(malformed.rows, [['1']]);
assert.equal(malformed.incompleteRecord, true);
assert.equal(parsePreview('empty.csv', '').headers.length, 0);

const clipped = parsePreview('long.csv', `value\n${'x'.repeat(600)}\n`);
assert.equal(clipped.rows[0][0].length, LIMITS.fieldChars);
assert.deepEqual(clipped.truncatedFields.get(0), [0]);
assert.equal(clipped.partial, true);
const clippedHeader = parsePreview('long-header.csv', `${'h'.repeat(600)}\nx\n`);
assert.equal(clippedHeader.headers[0].length, LIMITS.fieldChars);
assert.equal(clippedHeader.partial, true);

const width = 128;
const wideText = `${Array.from({length: width + 20}, (_, i) => `c${i}`).join(',')}\n` +
    `${Array(width + 20).fill('x').join(',')}\n`.repeat(LIMITS.rows + 1);
const wide = parsePreview('wide.csv', wideText);
assert.equal(wide.headers.length, LIMITS.columns);
assert.equal(wide.rows.length, Math.floor(LIMITS.cells / LIMITS.columns));
assert.ok(wide.rows.length * wide.headers.length <= LIMITS.cells);
assert.equal(wide.truncatedColumns, true);
assert.equal(wide.partial, true);

const rowLimited = parsePreview('rows.tsv', `id\n${'x\n'.repeat(LIMITS.rows)}`);
assert.equal(rowLimited.rows.length, LIMITS.rows);
assert.equal(rowLimited.partial, false, 'an exactly full, complete file is not marked partial');
const moreRows = parsePreview('more.tsv', `id\n${'x\n'.repeat(LIMITS.rows + 1)}`);
assert.equal(moreRows.rows.length, LIMITS.rows);
assert.equal(moreRows.truncatedRows, true);
assert.equal(moreRows.partial, true);

assert.equal(compareCells('2', '10'), -1);
assert.equal(compareCells('9007199254740992', '9007199254740993'), -1);
assert.equal(compareCells('same', 'same'), 0, 'equal rows stay stable under GTK sorting');
assert.deepEqual(['1e2', '3a', '20'].sort(compareCells), ['20', '1e2', '3a'],
    'mixed numeric and text values have a consistent order');
assert.equal(rowToTsv(['a\tb', 'a"b', 'line 1\r\nline 2', '']), '"a\tb"\t"a""b"\t"line 1\r\nline 2"\t');
assert.equal(rowToTsv([]), '');

const noHeader = parseDelimited('1,2\n3,4\n', ',', {header: false});
assert.deepEqual(noHeader.headers, ['Column 1', 'Column 2']);
assert.deepEqual(noHeader.rows, [['1', '2'], ['3', '4']]);

console.log('Sashimi format parsing, bounded tables, and sorting passed.');
