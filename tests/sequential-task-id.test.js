import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseSequentialTaskNumber,
  isValidSequentialTaskId,
  formatSequentialTaskId,
  getMaxSequentialTaskNumber,
  createTaskTempId,
  isSameTask,
  dedupeTasks,
} from '../src/lib/taskUtils.js';

test('sequential task ID validation distinguishes short TSK-XXXX from long timestamp IDs', () => {
  assert.equal(isValidSequentialTaskId('TSK-1001'), true);
  assert.equal(isValidSequentialTaskId('TSK-2047'), true);
  assert.equal(parseSequentialTaskNumber('TSK-2047'), 2047);
  assert.equal(formatSequentialTaskId(2048), 'TSK-2048');

  assert.equal(isValidSequentialTaskId('TSK-1798577324632-91ed9e3d51734537'), false);
  assert.equal(isValidSequentialTaskId('TSK-1798577324632'), false);
  assert.equal(isValidSequentialTaskId('TMP-1798577324632-abcd'), false);
  assert.equal(parseSequentialTaskNumber('TSK-1798577324632-91ed9e3d51734537'), null);
});

test('getMaxSequentialTaskNumber ignores long non-sequential IDs and inspects both tasks and feedbacks', () => {
  const mixedRecords = [
    { id: 'TSK-1001' },
    { id: 'TSK-2047' },
    { id: 'TSK-1798570674949-0f01e733ec7e45ac' },
    { id: 'TSK-1798577324632' },
    { id: 'fb-task-TSK-2049', taskId: 'TSK-2049' },
  ];

  assert.equal(getMaxSequentialTaskNumber(mixedRecords, 1000), 2049);
  assert.equal(getMaxSequentialTaskNumber([], 1000), 1000);
});

test('createTaskTempId reconciles cleanly with server sequential ID via _tempId without duplicates', () => {
  const tempId = createTaskTempId();
  assert.match(tempId, /^TMP-\d+-[a-z0-9]+$/i);

  const optimisticTask = {
    id: tempId,
    _tempId: tempId,
    _optimistic: true,
    candidateName: 'Aarav',
  };
  const serverTask = {
    _id: 'mongo-2050',
    id: 'TSK-2050',
    _tempId: tempId,
    _optimistic: false,
    candidateName: 'Aarav',
  };

  assert.equal(isSameTask(optimisticTask, serverTask), true);

  const deduped = dedupeTasks([serverTask, optimisticTask]);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].id, 'TSK-2050');
});
