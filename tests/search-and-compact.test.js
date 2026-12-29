import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compactTaskForList,
  compactTasksForStorage,
  normalizeSearchText,
  matchesTaskSearch,
  scoreTaskSearchMatch,
} from '../src/lib/taskUtils.js';

test('compactTaskForList strips heavy fields and base64 attachment dataUrl while preserving metadata', () => {
  const fullTask = {
    id: 'TSK-1001',
    candidateName: 'Ruthvik Varma  ',
    position: 'Java Developer',
    description: 'Huge rich description text',
    notes: 'Detailed handover notes',
    outcomeAuditTrail: [{ outcome: 'Next Round' }],
    timeline: [{ at: '2026-12-30', event: 'Created' }],
    attachments: [
      { id: 'att-1', originalName: 'resume.pdf', path: '/api/attachments/1.pdf', dataUrl: 'data:application/pdf;base64,AAAA' },
    ],
  };

  const compacted = compactTaskForList(fullTask);
  assert.equal(compacted.id, 'TSK-1001');
  assert.equal(compacted.candidateName, 'Ruthvik Varma  ');
  assert.equal('description' in compacted, false);
  assert.equal('notes' in compacted, false);
  assert.equal('outcomeAuditTrail' in compacted, false);
  assert.equal('timeline' in compacted, false);
  assert.deepEqual(compacted.attachments, [
    { id: 'att-1', originalName: 'resume.pdf', path: '/api/attachments/1.pdf' },
  ]);

  // Original object must remain untouched
  assert.equal(fullTask.description, 'Huge rich description text');
  assert.equal(compactTasksForStorage([fullTask]).length, 1);
});

test('matchesTaskSearch normalizes whitespace and searches extended task fields', () => {
  const task = {
    id: 'TSK-905',
    candidateName: 'Ruthvik   Varma  ',
    candidateId: 'CAND-44',
    candidateEmail: 'ruthvik@example.com',
    companyName: 'Acme Corp',
    position: 'Backend Engineer',
    creatorName: 'Shivam Barot',
    teamName: 'Team Shivam',
    interviewOutcome: 'Next Round',
    tseNote: { text: 'Need Kafka prep' },
    remark: 'Client urgent followup',
    date: '2026-12-30',
  };

  assert.equal(normalizeSearchText('  Ruthvik   Varma  '), 'ruthvik varma');
  assert.equal(matchesTaskSearch(task, 'ruthvik varma'), true);
  assert.equal(matchesTaskSearch(task, 'shivam   kafka'), true);
  assert.equal(matchesTaskSearch(task, 'cand-44'), true);
  assert.equal(matchesTaskSearch(task, 'next round'), true);
  assert.equal(matchesTaskSearch(task, 'acme urgent'), true);

  // Mirage stealth mode must not match hidden companyName or remark
  assert.equal(matchesTaskSearch(task, 'acme', { mirageActive: true }), false);
  assert.equal(matchesTaskSearch(task, 'urgent', { mirageActive: true }), false);
  assert.equal(matchesTaskSearch(task, 'ruthvik', { mirageActive: true }), true);
});

test('scoreTaskSearchMatch ranks exact and prefix matches above substring matches', () => {
  const exactCand = { id: 'TSK-10', candidateName: 'Kiran' };
  const prefixCand = { id: 'TSK-11', candidateName: 'Kiran Kumar' };
  const bodyMatch = { id: 'TSK-12', candidateName: 'Aarav Patel', position: 'Kiran Referral' };

  const sExact = scoreTaskSearchMatch(exactCand, 'kiran');
  const sPrefix = scoreTaskSearchMatch(prefixCand, 'kiran');
  const sBody = scoreTaskSearchMatch(bodyMatch, 'kiran');

  assert.ok(sExact > sPrefix);
  assert.ok(sPrefix > sBody);
  assert.equal(scoreTaskSearchMatch(bodyMatch, 'nonexistent-xyz'), -1);
});
