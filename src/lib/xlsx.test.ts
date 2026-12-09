import { describe, expect, it } from 'vitest';
import { buildXlsx, colName } from '@/lib/xlsx';

// jsdom's Blob has no arrayBuffer(); FileReader works everywhere
const text = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new TextDecoder().decode(new Uint8Array(reader.result as ArrayBuffer)));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });

describe('xlsx writer', () => {
  it('names columns like a spreadsheet', () => {
    expect([colName(0), colName(25), colName(26), colName(701)]).toEqual(['A', 'Z', 'AA', 'ZZ']);
  });

  it('writes a zip with the workbook, styles and one part per sheet', async () => {
    const blob = buildXlsx([
      { name: 'Summary', rows: [[{ v: 'HR Report', s: 'title' }], ['Headcount', { v: 12, s: 'int' }]] },
      { name: 'Money & <stuff>', rows: [[{ v: 'Gross', s: 'header' }], [{ v: 1234567, s: 'money' }]], freezeRows: 1, filter: { header: 0, last: 1, cols: 1 } },
    ]);
    const raw = await text(blob);
    expect(raw.startsWith('PK')).toBe(true);
    expect(raw).toContain('xl/worksheets/sheet2.xml');
    expect(raw).toContain('<sheet name="Money &amp; &lt;stuff&gt;"');
    expect(raw).toContain('<v>1234567</v>');
    expect(raw).toContain('state="frozen"');
    expect(raw).toContain('<autoFilter ref="A1:A2"/>');
  });

  it('keeps sheet names unique and within 31 characters', async () => {
    const long = 'A very long sheet name that Excel would refuse';
    const raw = await text(buildXlsx([{ name: long, rows: [] }, { name: long, rows: [] }]));
    const names = [...raw.matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1]!);
    expect(names).toHaveLength(2);
    expect(new Set(names).size).toBe(2);
    names.forEach((n) => expect(n.length).toBeLessThanOrEqual(31));
  });
});
