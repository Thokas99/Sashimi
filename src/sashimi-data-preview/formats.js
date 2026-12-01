import {parseDelimited} from './parser.js';

const BED_COLUMNS = ['chrom', 'chromStart', 'chromEnd', 'name', 'score', 'strand',
    'thickStart', 'thickEnd', 'itemRgb', 'blockCount', 'blockSizes', 'blockStarts'];
const GFF_COLUMNS = ['seqid', 'source', 'type', 'start', 'end', 'score', 'strand', 'phase', 'attributes'];
const VCF_COLUMNS = ['CHROM', 'POS', 'ID', 'REF', 'ALT', 'QUAL', 'FILTER', 'INFO'];

export function formatFromName(name) {
    const extension = String(name).toLowerCase().match(/\.([^.\/]+)$/)?.[1];
    if (extension === 'csv' || extension === 'tsv') return 'delimited';
    if (extension === 'bed') return 'bed';
    if (extension === 'bedgraph') return 'bedgraph';
    if (extension === 'narrowpeak') return 'narrowPeak';
    if (extension === 'broadpeak') return 'broadPeak';
    if (['gff', 'gff3', 'gtf'].includes(extension)) return 'gff';
    if (extension === 'vcf') return 'vcf';
    return null;
}

export function parsePreview(name, text, {partial = false} = {}) {
    const format = formatFromName(name);
    if (!format) return null;
    if (format === 'delimited') {
        const delimiter = String(name).toLowerCase().endsWith('.csv') ? ',' : '\t';
        return parseDelimited(text, delimiter, {partial});
    }
    if (format === 'bed' || format === 'bedgraph' || format === 'narrowPeak' || format === 'broadPeak') {
        const names = format === 'bedgraph' ? ['chrom', 'chromStart', 'chromEnd', 'dataValue'] :
            format === 'narrowPeak' ? [...BED_COLUMNS.slice(0, 6), 'signalValue', 'pValue', 'qValue', 'peak'] :
                format === 'broadPeak' ? [...BED_COLUMNS.slice(0, 6), 'signalValue', 'pValue', 'qValue'] : BED_COLUMNS;
        const minimum = format === 'bedgraph' ? 4 : format === 'narrowPeak' ? 10 : format === 'broadPeak' ? 9 : 3;
        return parseDelimited(text, '\t', {
            header: false,
            columns: names,
            minColumns: minimum,
            skip: cells => /^(?:\s*#|\s*track\b|\s*browser\b)/i.test(cells[0] ?? ''),
            quoted: false,
            partial,
        });
    }
    if (format === 'gff') {
        return parseDelimited(text, '\t', {
            header: false,
            columns: GFF_COLUMNS,
            skip: cells => (cells[0] ?? '').startsWith('#'),
            stop: cells => (cells[0] ?? '').startsWith('##FASTA'),
            quoted: false,
            partial,
        });
    }
    return parseDelimited(text, '\t', {
        columns: VCF_COLUMNS,
        minColumns: VCF_COLUMNS.length,
        header: false,
        headerRow: cells => cells[0] === '#CHROM' ? cells.map((value, index) => index ? value : value.slice(1)) : null,
        skip: cells => (cells[0] ?? '').startsWith('#'),
        quoted: false,
        partial,
    });
}

export const MIME_TYPES = [
    'text/csv', 'text/x-csv', 'text/tab-separated-values',
    'text/x-sashimi-bed', 'text/x-sashimi-gff', 'text/x-sashimi-vcf',
];
