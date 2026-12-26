/* Run with: node test.js */
const assert = require('assert');
const M = require('./core.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (err) {
    console.error('FAIL ' + name);
    console.error('     ' + err.message);
    process.exitCode = 1;
  }
}

const orders = [
  ['order_id', 'email', 'amount'],
  ['1001', 'ana@example.com', '120'],
  ['1002', 'ben@example.com', '340'],
  ['1003', 'nobody@example.com', '55']
];

const contacts = [
  ['email', 'company', 'country'],
  ['ana@example.com', 'Ruiz Studio', 'Spain'],
  ['ben@example.com', 'Carter Ltd', 'UK']
];

test('brings the extra columns over on a left join', () => {
  const out = M.merge(orders, contacts, { leftKey: 1, rightKey: 0, carry: [1, 2] });
  assert.deepStrictEqual(out.headers, ['order_id', 'email', 'amount', 'company', 'country']);
  assert.deepStrictEqual(out.rows[1], ['1001', 'ana@example.com', '120', 'Ruiz Studio', 'Spain']);
});

test('counts what matched and what did not', () => {
  const out = M.merge(orders, contacts, { leftKey: 1, rightKey: 0, carry: [1] });
  assert.strictEqual(out.matched, 2);
  assert.strictEqual(out.unmatchedCount, 1);
});

test('leaves blanks for the rows that did not match', () => {
  const out = M.merge(orders, contacts, { leftKey: 1, rightKey: 0, carry: [1, 2] });
  assert.deepStrictEqual(out.rows[3], ['1003', 'nobody@example.com', '55', '', '']);
});

test('drops the rows that did not match on an inner join', () => {
  const out = M.merge(orders, contacts, { leftKey: 1, rightKey: 0, carry: [1], join: 'inner' });
  assert.strictEqual(out.rows.length, 3);
  assert.strictEqual(out.matched, 2);
});

test('ignores case and surrounding spaces by default', () => {
  const left = [['email'], ['  Ana@Example.COM  ']];
  const right = [['email', 'company'], ['ana@example.com', 'Ruiz Studio']];
  const out = M.merge(left, right, { leftKey: 0, rightKey: 0, carry: [1] });
  assert.strictEqual(out.matched, 1);
  assert.strictEqual(out.rows[1][1], 'Ruiz Studio');
});

test('can be told to respect case', () => {
  const left = [['email'], ['Ana@Example.com']];
  const right = [['email', 'company'], ['ana@example.com', 'Ruiz Studio']];
  const out = M.merge(left, right, { leftKey: 0, rightKey: 0, carry: [1], ignoreCase: false });
  assert.strictEqual(out.matched, 0);
});

test('never matches on an empty key', () => {
  const left = [['email'], ['']];
  const right = [['email', 'company'], ['', 'Should not join']];
  const out = M.merge(left, right, { leftKey: 0, rightKey: 0, carry: [1] });
  assert.strictEqual(out.matched, 0);
  assert.strictEqual(out.blankKeys, 1);
});

test('reports a key that appears twice in the second file', () => {
  const left = [['email'], ['ana@example.com']];
  const right = [['email', 'company'], ['ana@example.com', 'First'], ['ana@example.com', 'Second']];
  const out = M.merge(left, right, { leftKey: 0, rightKey: 0, carry: [1] });
  assert.deepStrictEqual(out.duplicateKeys, ['ana@example.com']);
  assert.strictEqual(out.rows[1][1], 'First');
});

test('renames a column that would otherwise appear twice', () => {
  const left = [['email', 'country'], ['ana@example.com', 'Spain']];
  const right = [['email', 'country'], ['ana@example.com', 'ES']];
  const out = M.merge(left, right, { leftKey: 0, rightKey: 0, carry: [1] });
  assert.deepStrictEqual(out.headers, ['email', 'country', 'country (second file)']);
});

test('keeps a left row longer than the header', () => {
  const left = [['a', 'b'], ['1', '2', 'extra']];
  const right = [['a', 'c'], ['1', 'yes']];
  const out = M.merge(left, right, { leftKey: 0, rightKey: 0, carry: [1] });
  assert.deepStrictEqual(out.rows[1], ['1', '2', 'extra', 'yes']);
});

test('normalises the key the way the options ask', () => {
  assert.strictEqual(M.normalizeKey('  Ana  ', {}), 'ana');
  assert.strictEqual(M.normalizeKey('  Ana  ', { ignoreCase: false }), 'Ana');
  assert.strictEqual(M.normalizeKey('Ana  Ruiz', { ignoreSpaces: true }), 'ana ruiz');
});

test('reads header names and fills in the unnamed ones', () => {
  assert.deepStrictEqual(M.headerNames([['id', '', 'amount']]), ['id', 'column 2', 'amount']);
});

test('counts how many values a column actually has', () => {
  assert.strictEqual(M.valueCount([['a'], ['1'], [''], ['3']], 0), 2);
});

test('reads a UTF-16 file the way Excel writes one for Arabic', () => {
  const text = '\u0627\u0644\u0627\u0633\u0645';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xFF; bytes[1] = 0xFE;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xFF;
    bytes[3 + i * 2] = code >> 8;
  }
  const out = M.decodeBytes(bytes);
  assert.strictEqual(out.encoding, 'utf-16le');
  assert.strictEqual(out.text, text);
});

test('still guesses Windows-1256 for a page of Arabic bytes', () => {
  const out = M.decodeBytes(new Uint8Array([0xE3, 0xCD, 0xE3, 0xCF]));
  assert.strictEqual(out.encoding, 'windows-1256');
  assert.strictEqual(out.text, '\u0645\u062D\u0645\u062F');
});

console.log('\n' + passed + ' checks passed');
