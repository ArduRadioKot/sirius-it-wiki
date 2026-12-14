const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('student-account.js', 'utf8');
function summary(marks) {
  const saved = { journal: { value: marks, group: 'ИОП-ИТ-26/1', at: 1 } };
  const context = {
    localStorage: { getItem: key => key === 'sirius-lk' ? JSON.stringify(saved) : null },
    location: { hash: '#/' }, navigator: { userAgent: '' },
    document: {}, addEventListener() {}, console,
  };
  context.window = context;
  vm.runInNewContext(source, context);
  return context.SiriusStudentAccount.summary();
}
const mark = (grade, subject = 'Математика') => ({ grade, subject, absent: null, date: '2026-12-15' });
const averages = value => JSON.parse(JSON.stringify(value.averages));

test('one mark out of 100 cannot change ordinary marks, even within the same subject', () => {
  const before = summary([mark(5), mark(4)]);
  const after = summary([mark(100), mark(5), mark(4)]);
  assert.equal(after.average, 4.5);
  assert.equal(after.tone(5), before.tone(5));
  assert.equal(after.tone(4), before.tone(4));
  assert.deepEqual(averages(after), [
    { scale: 5, average: 4.5, count: 2 }, { scale: 100, average: 100, count: 1 },
  ]);
  assert.equal(after.tone(100), 'a');
  assert.equal(after.recent[0].grade, 100);
});

test('five-, ten- and hundred-point marks have separate averages and colours', () => {
  const value = summary([mark(0), mark(5), mark(8, 'Физика'), mark(10, 'Физика'), mark(40, 'История'), mark(90, 'История'), mark(null)]);
  assert.deepEqual(averages(value), [
    { scale: 5, average: 2.5, count: 2 }, { scale: 10, average: 9, count: 2 }, { scale: 100, average: 65, count: 2 },
  ]);
  assert.equal(value.tone(0), 'd');
  assert.equal(value.tone(10), 'a');
  assert.equal(value.tone(40), 'd');
  assert.equal(value.tone(90), 'a');
});

test('an all-hundred-point journal and an empty journal keep valid summaries', () => {
  assert.deepEqual(averages(summary([mark(40), mark(90)])), [{ scale: 100, average: 65, count: 2 }]);
  const empty = summary([mark(null)]);
  assert.equal(empty.average, null);
  assert.deepEqual(averages(empty), []);
});
