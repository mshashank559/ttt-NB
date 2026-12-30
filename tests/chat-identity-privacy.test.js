import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAT_TECH_ENGINEER_LABEL,
  getChatPeerLabel,
  getGroupMemberLabel,
  isChatTechEngineerOnlyViewer,
  isTechSupportChatPeer,
} from '../src/data/mockData.js';
import {
  getMentionInsertText,
  getMentionSuggestions,
} from '../src/lib/chatNotifications.js';

const tseUser = {
  id: 'u-tse-1',
  name: 'Harit verma',
  codeName: 'Abhishek',
  email: 'nbtech1@netbounceplacement.com',
  role: 'tse',
  empId: 'TSE-NB-001',
};

const tsmUser = {
  id: 'u-tsm-1',
  name: 'Aditya Mishra',
  codeName: 'Aditya',
  email: 'aditya.m@netbounceplacement.com',
  role: 'tsm',
  empId: 'TTT-NB-020',
};

const srPeer = {
  id: 'u-sr-2',
  name: 'Himanshu Barot',
  email: 'himanshu@netbounceplacement.com',
  role: 'marketing_sr',
  empId: 'TTT-NB-030',
};

test('SR, Marketing TL, and Upper Management Rudra & Shilp see only "Tech Engineer" in NBChats personal & group chats', () => {
  const restrictedViewers = [
    { id: 'v-sr', name: 'Riyen', role: 'marketing_sr', email: 'riyen@netbounceplacement.com' },
    { id: 'v-rec', name: 'Recruiter', role: 'recruiter', email: 'rec@netbounceplacement.com' },
    { id: 'v-tl', name: 'Shivam Barot', role: 'marketing_tl', email: 'shivam@netbounceplacement.com' },
    { id: 'v-rudra', name: 'Rudra Patel', role: 'upper_management', email: 'rudra.p@netbounceplacement.com' },
    { id: 'v-shilp', name: 'Shilp Patel', role: 'upper_management', email: 'shilp.p@netbounceplacement.com' },
  ];

  restrictedViewers.forEach((viewer) => {
    assert.equal(isChatTechEngineerOnlyViewer(viewer), true);
    assert.equal(getChatPeerLabel(viewer, tseUser), CHAT_TECH_ENGINEER_LABEL);
    assert.equal(getChatPeerLabel(viewer, tsmUser), CHAT_TECH_ENGINEER_LABEL);
    assert.equal(getGroupMemberLabel(viewer, tseUser), CHAT_TECH_ENGINEER_LABEL);
    assert.equal(getGroupMemberLabel(viewer, tsmUser), CHAT_TECH_ENGINEER_LABEL);
    assert.equal(getChatPeerLabel(viewer, srPeer), 'Himanshu Barot');
    assert.equal(getGroupMemberLabel(viewer, srPeer), 'Himanshu Barot');
  });
});

test('Other Upper Management, Management (including Shilp MM), TSM, and TSE retain existing chat views', () => {
  const dwijen = { id: 'v-dwijen', name: 'Dwijen Barot', role: 'upper_management', email: 'dwijen@netbounceplacement.com' };
  const shilpMgmt = { id: 'v-shilp-mm', name: 'Shilp Patel MM', role: 'management', email: 'shilp@netbounceplacement.com' };
  const tsmViewer = { id: 'v-tsm', name: 'Rohan', role: 'tsm', email: 'rohan@netbounceplacement.com' };
  const tseViewer = { id: 'v-tse', name: 'Kiran', role: 'tse', email: 'kiran@netbounceplacement.com' };

  assert.equal(isChatTechEngineerOnlyViewer(dwijen), false);
  assert.equal(isChatTechEngineerOnlyViewer(shilpMgmt), false);

  assert.equal(getChatPeerLabel(dwijen, tseUser), 'Harit verma');
  assert.equal(getChatPeerLabel(shilpMgmt, tsmUser), 'Aditya Mishra');
  assert.equal(getChatPeerLabel(tsmViewer, tseUser), 'Harit verma');
  assert.match(getGroupMemberLabel(dwijen, tseUser), /Harit verma.*Abhishek.*TSE-NB-001/);

  // TSE sees code name for other TS users and real name for SR
  assert.equal(getChatPeerLabel(tseViewer, tseUser), 'Abhishek');
  assert.equal(getChatPeerLabel(tseViewer, srPeer), 'Himanshu Barot');
});

test('Masked @ mentions never match TS real name, code name, email, or official ID', () => {
  const options = {
    isMasked: (u) => isTechSupportChatPeer(u),
    maskedLabel: CHAT_TECH_ENGINEER_LABEL,
  };
  const allUsers = [tseUser, tsmUser, srPeer];

  assert.deepEqual(getMentionSuggestions(allUsers, 'v-rudra', 'harit', options), []);
  assert.deepEqual(getMentionSuggestions(allUsers, 'v-rudra', 'abhishek', options), []);
  assert.deepEqual(getMentionSuggestions(allUsers, 'v-rudra', 'TSE-NB-001', options), []);
  assert.deepEqual(getMentionSuggestions(allUsers, 'v-rudra', 'TTT-NB-020', options), []);

  const techMatches = getMentionSuggestions(allUsers, 'v-rudra', 'tech', options);
  assert.equal(techMatches.length, 2);
  assert.equal(getMentionInsertText(tseUser, options), '@Tech Engineer ');
  assert.equal(getMentionInsertText(srPeer, options), '@Himanshu Barot ');
});
