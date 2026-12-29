export const getTaskId = (task) => String(task?.id || '');

export const getTaskMongoId = (task) => String(task?._id || '');

export const isSameTask = (left, right) => {
  const leftId = getTaskId(left);
  const rightId = getTaskId(right);
  const leftMongoId = getTaskMongoId(left);
  const rightMongoId = getTaskMongoId(right);
  return Boolean(
    (leftMongoId && rightMongoId && leftMongoId === rightMongoId) ||
    (leftId && rightId && leftId === rightId)
  );
};

export const dedupeTasks = (tasks) => {
  const result = [];
  (Array.isArray(tasks) ? tasks : []).forEach(task => {
    if (!task) return;
    const existingIndex = result.findIndex(existing => isSameTask(existing, task));
    if (existingIndex === -1) {
      result.push(task);
    } else {
      result[existingIndex] = { ...task, ...result[existingIndex] };
    }
  });
  return result;
};

export const removeTaskByIdentity = (tasks, target) => {
  const normalized = typeof target === 'object' && target !== null
    ? target
    : { id: target, _id: '' };
  const taskId = String(normalized.id || normalized.taskId || '');
  const mongoId = String(normalized._id || '');

  return (Array.isArray(tasks) ? tasks : []).filter(task => {
    const currentId = getTaskId(task);
    const currentMongoId = getTaskMongoId(task);
    if (mongoId) {
      if (currentMongoId) return currentMongoId !== mongoId;
      return currentId !== taskId;
    }
    return currentId !== taskId && currentMongoId !== taskId;
  });
};

export const getTaskIdentityQuery = (targetId, isObjectId) => {
  const value = String(targetId || '');
  return isObjectId ? { $or: [{ id: value }, { _id: value }] } : { id: value };
};

export const createTaskClientId = () => {
  const timestamp = Date.now();
  const random = globalThis.crypto?.randomUUID?.()
    || `${timestamp}-${Math.random().toString(36).slice(2)}`;
  return `TSK-${timestamp}-${random.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16)}`;
};
