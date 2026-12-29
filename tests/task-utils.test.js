import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createTaskClientId,
  dedupeTasks,
  getTaskIdentityQuery,
  removeTaskByIdentity,
} from '../src/lib/taskUtils.js';

test('client task IDs are collision-resistant and retain the TSK prefix', () => {
  const first = createTaskClientId();
  const second = createTaskClientId();
  assert.match(first, /^TSK-\d+-[a-z0-9]+$/i);
  assert.match(second, /^TSK-\d+-[a-z0-9]+$/i);
  assert.notEqual(first, second);
});

test('task dedupe removes duplicate business IDs and Mongo IDs', () => {
  const tasks = [
    { id: 'TSK-1', _id: 'mongo-1', candidateName: 'test' },
    { id: 'TSK-1', _id: 'mongo-2', candidateName: 'test duplicate' },
    { id: 'TSK-2', _id: 'mongo-3', candidateName: 'other' },
    { id: 'TSK-3', _id: 'mongo-3', candidateName: 'same mongo record' },
  ];
  const result = dedupeTasks(tasks);
  assert.equal(result.length, 2);
  assert.deepEqual(result.map(task => task.id), ['TSK-1', 'TSK-2']);
});

test('delete by Mongo ID removes only the intended duplicate', () => {
  const tasks = [
    { id: 'TSK-2944', _id: 'mongo-1', candidateName: 'test' },
    { id: 'TSK-2944', _id: 'mongo-2', candidateName: 'test duplicate' },
  ];
  const result = removeTaskByIdentity(tasks, { id: 'TSK-2944', _id: 'mongo-1' });
  assert.equal(result.length, 1);
  assert.equal(result[0]._id, 'mongo-2');
});

test('delete by task ID remains compatible with older callers', () => {
  const tasks = [{ id: 'TSK-2944' }, { id: 'TSK-2945' }];
  const result = removeTaskByIdentity(tasks, { id: 'TSK-2944' });
  assert.deepEqual(result.map(task => task.id), ['TSK-2945']);
});

test('task identity query supports both public IDs and Mongo IDs', () => {
  assert.deepEqual(getTaskIdentityQuery('TSK-2944', false), { id: 'TSK-2944' });
  assert.deepEqual(getTaskIdentityQuery('mongo-1', true), {
    $or: [{ id: 'mongo-1' }, { _id: 'mongo-1' }],
  });
});
