export const SEQUENTIAL_TASK_ID_REGEX = /^TSK-(\d{1,6})$/i;

export const parseSequentialTaskNumber = (value) => {
  const match = SEQUENTIAL_TASK_ID_REGEX.exec(String(value || '').trim());
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
};

export const isValidSequentialTaskId = (value) => parseSequentialTaskNumber(value) !== null;

export const formatSequentialTaskId = (seqNum) => `TSK-${seqNum}`;

export const getMaxSequentialTaskNumber = (records, minBaseline = 1000) => {
  let maxSeq = minBaseline;
  (Array.isArray(records) ? records : []).forEach((rec) => {
    if (!rec) return;
    const candidates = typeof rec === 'string'
      ? [rec]
      : [
          rec.id,
          rec.taskId,
          typeof rec.id === 'string' && rec.id.startsWith('fb-task-') ? rec.id.slice('fb-task-'.length) : '',
        ];
    candidates.forEach((raw) => {
      const seq = parseSequentialTaskNumber(raw);
      if (seq !== null && seq > maxSeq) {
        maxSeq = seq;
      }
    });
  });
  return maxSeq;
};

export const getTaskId = (task) => String(task?.id || '');

export const getTaskMongoId = (task) => String(task?._id || '');

export const isSameTask = (left, right) => {
  const leftId = getTaskId(left);
  const rightId = getTaskId(right);
  const leftMongoId = getTaskMongoId(left);
  const rightMongoId = getTaskMongoId(right);
  const leftTempId = String(left?._tempId || '');
  const rightTempId = String(right?._tempId || '');
  return Boolean(
    (leftMongoId && rightMongoId && leftMongoId === rightMongoId) ||
    (leftId && rightId && leftId === rightId) ||
    (leftTempId && rightTempId && leftTempId === rightTempId) ||
    (leftTempId && rightId && leftTempId === rightId) ||
    (rightTempId && leftId && rightTempId === leftId)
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

export const createTaskTempId = () => {
  const timestamp = Date.now();
  const random = globalThis.crypto?.randomUUID?.()
    || `${timestamp}-${Math.random().toString(36).slice(2)}`;
  return `TMP-${timestamp}-${random.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)}`;
};

export const compactTaskForList = (task) => {
  if (!task || typeof task !== 'object') return task;
  const copy = { ...task };
  delete copy.description;
  delete copy.notes;
  delete copy.outcomeAuditTrail;
  delete copy.timeline;
  if (Array.isArray(copy.attachments)) {
    copy.attachments = copy.attachments.map((att) => {
      if (!att || typeof att !== 'object') return att;
      const { dataUrl, ...rest } = att;
      return rest;
    });
  }
  return copy;
};

export const compactTasksForStorage = (tasks) => (
  Array.isArray(tasks) ? tasks.filter(Boolean).map(compactTaskForList) : []
);

export const normalizeSearchText = (value) => (
  String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
);

export const buildTaskSearchableText = (task, options = {}) => {
  if (!task || typeof task !== 'object') return '';
  const {
    mirageActive = false,
    displayTitle = '',
    displayType = '',
    displayStatus = '',
    formattedRound = '',
    formattedDate = '',
  } = options;

  const fields = [
    task.id,
    task.candidateId,
    task.candidateName,
    task.candidateEmail,
    task.title,
    displayTitle,
    task.position,
    mirageActive ? '' : task.companyName,
    task.techPerson,
    task.codeName,
    task.assigneeId,
    task.status,
    displayStatus,
    task.interviewOutcome,
    task.assignedSrName,
    task.recruiterName,
    task.creatorName,
    task.createdByName,
    task.teamName,
    task.taskType,
    displayType,
    task.interviewRound,
    task.interview_round,
    formattedRound,
    mirageActive ? '' : task.remark,
    mirageActive ? '' : task.completionRemark,
    task.tseNote?.text,
    task.date,
    task.dueDate,
    task.interviewDateTime ? String(task.interviewDateTime).slice(0, 10) : '',
    formattedDate,
  ];

  return normalizeSearchText(fields.filter(Boolean).join(' '));
};

export const matchesTaskSearch = (task, rawQuery, options = {}) => {
  const query = normalizeSearchText(rawQuery);
  if (!query) return true;
  const searchable = buildTaskSearchableText(task, options);
  if (!searchable) return false;
  const tokens = query.split(' ').filter(Boolean);
  return tokens.every((token) => searchable.includes(token));
};

export const scoreTaskSearchMatch = (task, rawQuery, options = {}) => {
  const query = normalizeSearchText(rawQuery);
  if (!query) return 1;
  if (!matchesTaskSearch(task, query, options)) return -1;

  const idNorm = normalizeSearchText(task?.id);
  const candNorm = normalizeSearchText(task?.candidateName);
  const titleNorm = normalizeSearchText(options.displayTitle || task?.title);

  if (idNorm === query || candNorm === query || titleNorm === query) return 100;
  if (candNorm.startsWith(query) || idNorm.startsWith(query) || titleNorm.startsWith(query)) return 75;
  if (candNorm.includes(query)) return 50;
  return 25;
};
