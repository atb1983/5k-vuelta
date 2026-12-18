import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTimeInput, arrivalSplitSeconds, linkArrivalToRunner } from './field-timing.js';

test('parseTimeInput accepts mm:ss, h:mm:ss and plain seconds', () => {
  assert.equal(parseTimeInput('18:30'), 1110);
  assert.equal(parseTimeInput('1:05'), 65);
  assert.equal(parseTimeInput('1:02:03'), 3723);
  assert.equal(parseTimeInput('90'), 90);
  assert.equal(parseTimeInput(''), null);
  assert.equal(parseTimeInput('18:99'), null);
  assert.equal(parseTimeInput('abc'), null);
  assert.equal(parseTimeInput('-5'), null);
});

test('arrivalSplitSeconds returns the gap from the previous arrival', () => {
  assert.equal(arrivalSplitSeconds(11, 7), 4);
  assert.equal(arrivalSplitSeconds(7, 0), 7);
  assert.equal(arrivalSplitSeconds(5, 9), 0);
  assert.equal(arrivalSplitSeconds(undefined, 3), 0);
});

test('linkArrivalToRunner assigns the earliest pending arrival only once', () => {
  const finishers = [
    { position: 1, runnerId: '', timeSeconds: 7, tokenCode: '', isUnknown: true },
    { position: 2, runnerId: '', timeSeconds: 10, tokenCode: '', isUnknown: true },
  ];
  const first = linkArrivalToRunner(finishers, 'A100', '5KVERDE:A100');
  assert.ok(first.assigned);
  assert.equal(first.assigned.position, 1);
  assert.equal(first.assigned.splitSeconds, 7);
  assert.equal(first.finishers[0].runnerId, 'A100');
  assert.equal(first.finishers[0].isUnknown, false);
  assert.equal(first.finishers[0].tokenCode, '5KVERDE:A100');
  assert.equal(first.finishers[1].runnerId, '');

  const second = linkArrivalToRunner(first.finishers, 'B200');
  assert.equal(second.assigned.position, 2);
  assert.equal(second.assigned.splitSeconds, 3);
  assert.equal(second.finishers[1].runnerId, 'B200');

  const none = linkArrivalToRunner(second.finishers, 'C300');
  assert.equal(none.assigned, null);
  assert.equal(linkArrivalToRunner(finishers, '').assigned, null);
});

test('linkArrivalToRunner skips arrivals marked as noQr', () => {
  const finishers = [
    { position: 1, runnerId: '', timeSeconds: 7, tokenCode: '', isUnknown: true, noQr: true },
    { position: 2, runnerId: '', timeSeconds: 10, tokenCode: '', isUnknown: true },
  ];
  const res = linkArrivalToRunner(finishers, 'A100');
  assert.equal(res.assigned.position, 2);
  assert.equal(res.finishers[0].runnerId, '');
  assert.equal(res.finishers[0].noQr, true);
  assert.equal(res.finishers[1].runnerId, 'A100');
});
