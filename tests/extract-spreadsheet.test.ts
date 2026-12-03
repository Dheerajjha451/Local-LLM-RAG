import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { extractText } from '../src/lib/rag/extract';

test('extracts labelled sheets from XLS and XLSX files', async () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    book,
    XLSX.utils.aoa_to_sheet([
      ['Product', 'Price'],
      ['Notebook', 12],
    ]),
    'Orders',
  );
  for (const extension of ['xls', 'xlsx'] as const) {
    const bytes = XLSX.write(book, {
      type: 'buffer',
      bookType: extension === 'xls' ? 'biff8' : 'xlsx',
    });
    const result = await extractText(new File([bytes], `orders.${extension}`));
    assert.match(result, /Sheet: Orders/);
    assert.match(result, /Notebook,12/);
  }
});
