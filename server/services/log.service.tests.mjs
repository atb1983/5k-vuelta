import test from 'node:test';
import assert from 'node:assert/strict';
import { logFiveKEvent } from './log.service.mjs';

test('5K operational logs redact runner ids, secrets, emails, tokens and coordinates', () => {
  const lines = [];
  const line = logFiveKEvent('auth.test_event', {
    editionNumber: 3,
    runnerId: 'runner-12345',
    nested: {
      email: 'secret@example.com',
      password: 'hunter2',
      token: 'tok-abc',
      note: 'contact secret@example.com at https://x.test/?token=topsecret or 38.986,-3.929',
      count: 2,
    },
  }, (entry) => lines.push(entry));
  assert.equal(lines.length, 1);
  assert.equal(lines[0], line);
  assert.ok(line.includes('[OPERATIONAL]'));
  assert.ok(line.includes('"event":"5kverde.auth.test_event"'));
  assert.ok(line.includes('"editionNumber":3'));
  assert.ok(line.includes('"count":2'));
  for (const leaked of ['runner-12345', 'secret@example.com', 'hunter2', 'tok-abc', 'topsecret', '38.986', '-3.929']) {
    assert.ok(!line.includes(leaked), `log leaked ${leaked}`);
  }
});
