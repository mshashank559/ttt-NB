import test from 'node:test';
import assert from 'node:assert/strict';

import {
  formatUnreadCount,
  getChatMessagePreview,
  isMessageMentioned,
} from '../src/lib/chatNotifications.js';

const user = {
  id: 'u-rudra-01',
  name: 'Rudra Patel',
  codeName: 'Rudra',
  email: 'rudra.p@netbounceplacement.com',
  empId: 'TTT-NB-004',
};

test('unread badges use compact counts', () => {
  assert.equal(formatUnreadCount(0), '0');
  assert.equal(formatUnreadCount(1), '1');
  assert.equal(formatUnreadCount(9), '9');
  assert.equal(formatUnreadCount(10), '10+');
  assert.equal(formatUnreadCount(25), '10+');
});

test('group mentions match names, codes, IDs, and email aliases', () => {
  assert.equal(isMessageMentioned({ text: 'please review @Rudra' }, user), true);
  assert.equal(isMessageMentioned({ text: 'please review @Rudra Patel' }, user), true);
  assert.equal(isMessageMentioned({ text: 'please review @TTT-NB-004' }, user), true);
  assert.equal(isMessageMentioned({ text: 'please review @rudra.p@netbounceplacement.com' }, user), true);
  assert.equal(isMessageMentioned({ text: 'please review @SomeoneElse' }, user), false);
  assert.equal(isMessageMentioned({ text: 'Rudra is reviewing' }, user), false);
});

test('file messages have a readable notification preview', () => {
  assert.equal(getChatMessagePreview({ kind: 'file', fileName: 'report.pdf' }), 'Attachment: report.pdf');
  assert.equal(getChatMessagePreview({ kind: 'text', text: 'Hello' }), 'Hello');
});
