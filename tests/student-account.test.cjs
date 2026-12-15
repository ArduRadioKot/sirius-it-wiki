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

function safariAccount() {
  const events = {}, store = new Map(), sent = [];
  const opener = { postMessage: (message, origin) => sent.push({ ...message, origin }) };
  const context = {
    localStorage: {
      getItem: key => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
      removeItem: key => store.delete(key),
    },
    location: { hash: '#/study/account' }, navigator: { userAgent: 'iPhone' }, opener,
    addEventListener: (name, callback) => { events[name] = callback; },
    document: {
      createElement(tag) {
        assert.equal(tag, 'template');
        const template = {};
        template.content = { querySelectorAll: () => [{ getAttribute: () => template.innerHTML }] };
        return template;
      },
    },
  };
  context.window = context;
  vm.runInNewContext(source, context);
  return { events, store, sent, opener, account: context.SiriusStudentAccount };
}

test('Safari can request a transfer without waiting for a background tab timer', () => {
  const { events, sent, opener, store, account } = safariAccount();
  const origin = 'https://lks.siriusuniversity.ru';
  assert.deepEqual(sent, [{ type: 'sirius-lk-ready', origin }]);
  const discipline = { discipline: 'Алгебра', grades: [5, 4, 100].map(grade_as_long => ({ grade_as_long })) };
  const grades = { 2026: { '2026-12-15': { disciplines: [discipline] } } };
  const journal = JSON.stringify({ fingerprint: { name: 'journal-list' }, serverMemo: { data: { grades } } });
  const data = { type: 'sirius-lk', pages: { journal } };
  events.message({ data, origin: 'https://other.example', source: opener });
  assert.equal(account.summary(), null);
  events.message({ data, origin, source: opener });
  assert.deepEqual(sent.at(-1), { type: 'sirius-lk-done', ok: true, origin });
  assert.deepEqual(averages(account.summary()).map(item => item.average), [4.5, 100]);
  const saved = store.get('sirius-lk');
  assert.equal(JSON.parse(saved).journal.value.length, 3);
  events.message({ data: { ...data, pages: { journal: 'login page' } }, origin, source: opener });
  assert.equal(sent.at(-1).ok, false);
  assert.equal(store.get('sirius-lk'), saved);
});

test('existing Safari tab picks up a saved journal and its removal in another tab', () => {
  const { events, account } = safariAccount();
  const key = 'sirius-lk';
  const newValue = JSON.stringify({ journal: { value: [mark(5), mark(4), mark(100)] } });
  events.storage({ key, newValue });
  assert.deepEqual(averages(account.summary()).map(item => item.average), [4.5, 100]);
  events.storage({ key, newValue: 'invalid' });
  assert.equal(account.summary().average, 4.5);
  events.storage({ key, newValue: null });
  assert.equal(account.summary(), null);
});
