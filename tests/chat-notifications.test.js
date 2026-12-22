import test from 'node:test';
import assert from 'node:assert/strict';

import {
  formatUnreadCount,
  getChatMessagePreview,
  getMentionContext,
  getMentionInsertText,
  getMentionSuggestions,
  insertMention,
  isAllMembersMention,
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

test('mention context detects an active @ query and ignores email addresses', () => {
  assert.deepEqual(getMentionContext('hello @ru', 9), { start: 6, end: 9, query: 'ru' });
  assert.equal(getMentionContext('hello @rudra ', 13), null);
  assert.equal(getMentionContext('mail rudra.p@example.com', 24), null);
});

test('mention suggestions match names, codes, and initials', () => {
  const rohan = { id: 'u-rohan-01', name: 'Rohan Soni', codeName: 'RS', email: 'rohan@example.com' };
  const currentUserId = 'u-current';
  const suggestions = getMentionSuggestions([user, rohan], currentUserId, 'rs');
  assert.deepEqual(suggestions.map(item => item.id), [rohan.id]);
  assert.deepEqual(getMentionSuggestions([user, rohan], currentUserId, 'rp').map(item => item.id), [user.id]);
  assert.deepEqual(getMentionSuggestions([user, rohan], currentUserId, 'rud').map(item => item.id), [user.id]);
  assert.equal(getMentionSuggestions([user, rohan], user.id, '').some(item => item.id === user.id), false);
});

test('selecting a mention replaces only the active query', () => {
  const context = getMentionContext('hello @ru', 9);
  assert.equal(insertMention('hello @ru', context, user), 'hello @Rudra Patel ');
});

test('@all inserts a group-wide mention and matches only the complete keyword', () => {
  const allMembers = { isAllMembers: true };
  const context = getMentionContext('@al', 3);
  assert.equal(getMentionInsertText(allMembers), '@all ');
  assert.equal(insertMention('@al', context, allMembers), '@all ');
  assert.equal(isAllMembersMention({ text: '@all please review' }), true);
  assert.equal(isAllMembersMention({ text: 'hello @ALL,' }), true);
  assert.equal(isAllMembersMention({ text: '@allergy please review' }), false);
  assert.equal(isAllMembersMention({ text: 'email a@all.com' }), false);
});
