import express from 'express';
import { createNetBounceOriginGuard } from './lib/netbounce-origin-guard.js';
import { compactTaskForList, formatSequentialTaskId, getMaxSequentialTaskNumber, getTaskIdentityQuery } from './src/lib/taskUtils.js';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import dns from 'dns';
import fs from 'fs';
import multer from 'multer';
import crypto from 'crypto';
import zlib from 'zlib';

// Fix Node.js Windows SRV DNS resolution only on Windows local environments
if (process.platform === 'win32') {
  try {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  } catch (e) { }
}

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// NetBounce Origin Guard – default OFF, enforce via NETBOUNCE_GATEWAY_ENFORCE
app.use(createNetBounceOriginGuard({ env: process.env }));

// Global MockData cache to prevent re-importing on every HTTP request
let _mockDataCache = null;
async function getMockData() {
  if (!_mockDataCache) {
    _mockDataCache = await import('./src/data/mockData.js');
  }
  return _mockDataCache;
}

// Shared warm snapshot caches (single-flight + version-guarded to avoid slow uncached Atlas scans)
const SNAPSHOT_TTL_MS = 30000;
let _tasksSnapshotCache = { data: null, timestamp: 0, promise: null, version: 0 };
let _feedbacksSnapshotCache = { data: null, timestamp: 0, promise: null, version: 0 };
let _usersSnapshotCache = { data: null, timestamp: 0, promise: null, version: 0 };

function invalidateTasksCache() {
  _tasksSnapshotCache.version += 1;
  _tasksSnapshotCache.data = null;
  _tasksSnapshotCache.timestamp = 0;
  _tasksSnapshotCache.promise = null;
}
function invalidateFeedbacksCache() {
  _feedbacksSnapshotCache.version += 1;
  _feedbacksSnapshotCache.data = null;
  _feedbacksSnapshotCache.timestamp = 0;
  _feedbacksSnapshotCache.promise = null;
}
function invalidateUsersCache() {
  _usersSnapshotCache.version += 1;
  _usersSnapshotCache.data = null;
  _usersSnapshotCache.timestamp = 0;
  _usersSnapshotCache.promise = null;
}

function sendCompressedJson(req, res, payload, statusCode = 200) {
  const json = JSON.stringify(payload);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Vary', 'Accept-Encoding');
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (json.length >= 1024 && /\bgzip\b/i.test(acceptEncoding)) {
    zlib.gzip(Buffer.from(json, 'utf8'), (err, compressed) => {
      if (err || res.headersSent) {
        if (!res.headersSent) res.status(statusCode).send(json);
        return;
      }
      res.setHeader('Content-Encoding', 'gzip');
      res.status(statusCode).send(compressed);
    });
    return;
  }
  res.status(statusCode).send(json);
}

async function getAllUsersSnapshot() {
  const now = Date.now();
  if (_usersSnapshotCache.data && (now - _usersSnapshotCache.timestamp < SNAPSHOT_TTL_MS)) {
    return _usersSnapshotCache.data;
  }
  if (_usersSnapshotCache.promise) {
    return _usersSnapshotCache.promise;
  }
  const fetchVersion = _usersSnapshotCache.version;
  _usersSnapshotCache.promise = User.find({})
    .sort({ createdAt: -1 })
    .lean()
    .then((users) => {
      const normalized = users.map((u) => ({
        ...u,
        id: u.id || String(u._id),
      }));
      if (_usersSnapshotCache.version === fetchVersion) {
        _usersSnapshotCache.data = normalized;
        _usersSnapshotCache.timestamp = Date.now();
      }
      return normalized;
    })
    .finally(() => {
      if (_usersSnapshotCache.promise) _usersSnapshotCache.promise = null;
    });
  return _usersSnapshotCache.promise;
}

async function getAllTasksSnapshot() {
  const now = Date.now();
  if (_tasksSnapshotCache.data && (now - _tasksSnapshotCache.timestamp < SNAPSHOT_TTL_MS)) {
    return _tasksSnapshotCache.data;
  }
  if (_tasksSnapshotCache.promise) {
    return _tasksSnapshotCache.promise;
  }
  const fetchVersion = _tasksSnapshotCache.version;
  _tasksSnapshotCache.promise = Task.find({})
    .select('-description -notes -outcomeAuditTrail -attachments.dataUrl -timeline')
    .sort({ createdAt: -1 })
    .lean()
    .then((tasks) => {
      const compacted = tasks.map(compactTaskForList);
      if (_tasksSnapshotCache.version === fetchVersion) {
        _tasksSnapshotCache.data = compacted;
        _tasksSnapshotCache.timestamp = Date.now();
      }
      return compacted;
    })
    .finally(() => {
      if (_tasksSnapshotCache.promise) _tasksSnapshotCache.promise = null;
    });
  return _tasksSnapshotCache.promise;
}

function upsertTaskInSnapshotCache(taskDoc) {
  if (!taskDoc) return;
  const compacted = compactTaskForList(taskDoc.toObject ? taskDoc.toObject() : taskDoc);
  _tasksSnapshotCache.version += 1;
  _tasksSnapshotCache.promise = null;
  if (!Array.isArray(_tasksSnapshotCache.data)) {
    _tasksSnapshotCache.data = null;
    _tasksSnapshotCache.timestamp = 0;
    return;
  }
  const targetId = String(compacted.id || '');
  const targetMongoId = String(compacted._id || '');
  let found = false;
  const next = _tasksSnapshotCache.data.map((existing) => {
    const same = (targetMongoId && String(existing._id || '') === targetMongoId) ||
      (targetId && String(existing.id || '') === targetId);
    if (same) {
      found = true;
      return { ...existing, ...compacted };
    }
    return existing;
  });
  _tasksSnapshotCache.data = found ? next : [compacted, ...next];
  _tasksSnapshotCache.timestamp = Date.now();
}

function removeTaskFromSnapshotCache(targetId, mongoId) {
  const idStr = String(targetId || '');
  const mongoStr = String(mongoId || '');
  _tasksSnapshotCache.version += 1;
  _tasksSnapshotCache.promise = null;
  if (!Array.isArray(_tasksSnapshotCache.data)) {
    _tasksSnapshotCache.data = null;
    _tasksSnapshotCache.timestamp = 0;
    return;
  }
  _tasksSnapshotCache.data = _tasksSnapshotCache.data.filter((existing) => {
    if (mongoStr && String(existing._id || '') === mongoStr) return false;
    if (idStr && (String(existing.id || '') === idStr || String(existing._id || '') === idStr)) return false;
    return true;
  });
  _tasksSnapshotCache.timestamp = Date.now();
}

async function getAllFeedbacksSnapshot() {
  const now = Date.now();
  if (_feedbacksSnapshotCache.data && (now - _feedbacksSnapshotCache.timestamp < SNAPSHOT_TTL_MS)) {
    return _feedbacksSnapshotCache.data;
  }
  if (_feedbacksSnapshotCache.promise) {
    return _feedbacksSnapshotCache.promise;
  }
  const fetchVersion = _feedbacksSnapshotCache.version;
  _feedbacksSnapshotCache.promise = Feedback.find({})
    .sort({ createdAt: -1 })
    .lean()
    .then((feedbacks) => {
      if (_feedbacksSnapshotCache.version === fetchVersion) {
        _feedbacksSnapshotCache.data = feedbacks;
        _feedbacksSnapshotCache.timestamp = Date.now();
      }
      return feedbacks;
    })
    .finally(() => {
      if (_feedbacksSnapshotCache.promise) _feedbacksSnapshotCache.promise = null;
    });
  return _feedbacksSnapshotCache.promise;
}

function upsertFeedbackInSnapshotCache(fbDoc) {
  if (!fbDoc) return;
  const cleanFb = fbDoc.toObject ? fbDoc.toObject() : fbDoc;
  _feedbacksSnapshotCache.version += 1;
  _feedbacksSnapshotCache.promise = null;
  if (!Array.isArray(_feedbacksSnapshotCache.data)) {
    _feedbacksSnapshotCache.data = null;
    _feedbacksSnapshotCache.timestamp = 0;
    return;
  }
  const targetId = String(cleanFb.id || '');
  const targetMongoId = String(cleanFb._id || '');
  let found = false;
  const next = _feedbacksSnapshotCache.data.map((existing) => {
    const same = (targetMongoId && String(existing._id || '') === targetMongoId) ||
      (targetId && String(existing.id || '') === targetId);
    if (same) {
      found = true;
      return { ...existing, ...cleanFb };
    }
    return existing;
  });
  _feedbacksSnapshotCache.data = found ? next : [cleanFb, ...next];
  _feedbacksSnapshotCache.timestamp = Date.now();
}

// -------------------------------------------------------------
// Real-Time SSE Stream & Instant Broadcast Engine
// -------------------------------------------------------------
const realtimeClients = new Set();

app.get('/api/realtime/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(`data: ${JSON.stringify({ type: 'CONNECTED', timestamp: Date.now() })}\n\n`);

  realtimeClients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch (e) {
      clearInterval(heartbeat);
      realtimeClients.delete(res);
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(heartbeat);
    realtimeClients.delete(res);
  });
});

function broadcastRealtime(type, payload) {
  if (!realtimeClients.size) return;
  const data = JSON.stringify({ type, payload, timestamp: Date.now() });
  const message = `data: ${data}\n\n`;
  realtimeClients.forEach(client => {
    try {
      client.write(message);
    } catch (err) {
      realtimeClients.delete(client);
    }
  });
}

// -------------------------------------------------------------
// File Uploads Configuration (Attachments)
// -------------------------------------------------------------
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const baseName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeUniqueName = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}-${baseName}${ext}`;
    cb(null, safeUniqueName);
  },
});

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'application/csv',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'text/plain',
];

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB per file limit
    files: 10,
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.png', '.jpg', '.jpeg', '.webp', '.txt'];
    if (allowedExts.includes(ext) || ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type ${ext} is not allowed. Supported formats: PDF, DOC/DOCX, XLS/XLSX, CSV, PNG, JPG, JPEG, WEBP, TXT.`));
    }
  },
});

// -------------------------------------------------------------
// MongoDB Connection with Auto-Reconnect & Resilient Retries
// -------------------------------------------------------------
let isConnecting = false;
const connectMongo = () => {
  if (isConnecting || mongoose.connection.readyState === 1) return;
  isConnecting = true;
  mongoose.connect(MONGODB_URI, {
    serverSelectionTimeoutMS: 30000,
    connectTimeoutMS: 30000,
  })
    .then(() => {
      isConnecting = false;
      console.log('✅ Connected to MongoDB Atlas (Mumbai Region - TTT-Database)');
      Task.init().catch(err => console.warn('⚠️ Task index initialization warning:', err.message));
      Feedback.init().catch(err => console.warn('⚠️ Feedback index initialization warning:', err.message));
      User.init().catch(err => console.warn('⚠️ User index initialization warning:', err.message));
      ensureTaskSequenceInitialized().catch(err => console.warn('⚠️ Task sequence initialization warning:', err.message));
      seedDatabaseIfEmpty();
    })
    .catch((err) => {
      isConnecting = false;
      console.error('❌ MongoDB Connection Error:', err.message, '- Retrying in 5 seconds...');
      setTimeout(connectMongo, 5000);
    });
};

mongoose.connection.on('disconnected', () => {
  console.warn('⚠️ MongoDB disconnected! Attempting reconnect in 5s...');
  setTimeout(connectMongo, 5000);
});

mongoose.connection.on('error', (err) => {
  console.error('⚠️ MongoDB connection error:', err.message);
});

connectMongo();

// -------------------------------------------------------------
// Mongoose Models
// -------------------------------------------------------------
const TaskSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  candidateId: String,
  date: String,
  dueDate: String,
  createdAt: String,
  techPerson: String,
  codeName: String,
  assigneeId: String,
  duration: String,
  taskType: String,
  candidateName: String,
  title: String,
  position: String,
  companyName: String,
  status: String,
  remark: String,
  priority: String,
  category: String,
  teamId: String,
  teamName: String,
  teamLeadId: String,
  pocId: String,
  recruiterName: String,
  assignedSrId: String,
  assignedSrName: String,
  assignedSrEmail: String,
  completionRemark: String,
  createdById: String,
  description: String,
  notes: String,
  tseNote: {
    text: { type: String, default: '' },
    by: { type: String, default: '' },
    byId: { type: String, default: '' },
    updatedAt: { type: String, default: '' },
  },
  interviewDateTime: String,
  interviewOutcome: String,
  interviewStatus: String,
  outcomeAuditTrail: Array,
  isUrgent: Boolean,
  isElevated: Boolean,
  timeline: Array,
  attachments: { type: Array, default: [] },
  isExternal: { type: Boolean, default: false },
  taskSource: { type: String, default: 'internal' },
  taskClassification: { type: String, default: 'Internal' },
  externalCreator: { type: String, default: '' },
  externalCreatorId: { type: String, default: '' },
  creatorName: { type: String, default: '' },
  createdByName: { type: String, default: '' },
  createdByEmail: { type: String, default: '' },
  creatorEmail: { type: String, default: '' },
  interviewRound: { type: String, default: null },
  interview_round: { type: String, default: null },
  feedbackLinkGenerated: { type: Boolean, default: false },
  feedbackLinkUrl: { type: String, default: '' },
}, { timestamps: true });

TaskSchema.index({ createdAt: -1 });
TaskSchema.index({ isExternal: 1, createdAt: -1 });
TaskSchema.index({ teamId: 1, createdAt: -1 });
TaskSchema.index({ assigneeId: 1, createdAt: -1 });
TaskSchema.index({ assignedSrId: 1, createdAt: -1 });
TaskSchema.index({ createdById: 1, createdAt: -1 });
TaskSchema.index({ status: 1, date: 1 });

const FeedbackSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  taskId: String,
  date: String,
  techSupport: String,
  techSupportId: String,
  techSupportEmail: String,
  employeeName: String,
  candidateName: String,
  candidateEmail: String,
  recruiterName: String,
  pocId: String,
  teamId: String,
  teamName: String,
  teamLeadId: String,
  codeName: String,
  jobRole: String,
  company: String,
  round: String,
  techSupportType: String,
  timestamp: String,
  isExternal: { type: Boolean, default: false },
  taskSource: { type: String, default: 'internal' },
  externalCreator: { type: String, default: '' },
  externalCreatorId: { type: String, default: '' },
  candidateFeedback: {
    submitted: { type: Boolean, default: false },
    performanceRating: Number,
    experienceRating: Number,
    comments: String,
    timestamp: String,
  },
  marketingReview: {
    reviewed: { type: Boolean, default: false },
    performance: Number,
    professionalism: Number,
    technicalKnowledge: Number,
    communication: Number,
    overallRating: Number,
    comments: String,
    reviewedBy: String,
    reviewerRole: String,
    timestamp: String,
  },
}, { timestamps: true });

FeedbackSchema.index({ createdAt: -1 });
FeedbackSchema.index({ taskId: 1 });
FeedbackSchema.index({ isExternal: 1, createdAt: -1 });
FeedbackSchema.index({ teamId: 1, createdAt: -1 });
FeedbackSchema.index({ pocId: 1, createdAt: -1 });

const SlaTicketSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  ticketNumber: String,
  candidateName: String,
  companyName: String,
  interviewId: String,
  techSupport: String,
  techSupportId: String,
  tseCodeName: String,
  tseRealName: String,
  rating: Number,
  comments: String,
  slaHours: { type: Number, default: 24 },
  deadline: String,
  isOverdue: { type: Boolean, default: false },
  responsibleTsm: { type: String, default: 'Tech Support Manager' },
  responsibleTsmId: String,
  status: { type: String, default: 'Open' }, // 'Open', 'In Follow-up', 'Resolved'
  actionTaken: { type: String, default: '' },
  resolutionDetails: { type: String, default: '' },
  resolvedAt: String,
}, { timestamps: true });

const UserSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  email: { type: String, required: true },
  role: { type: String, required: true },
  codeName: String,
  teamId: String,
  teamName: String,
  teamLeadId: String,
  dept: String,
  empId: String,
  tttNbId: String,
  avatar: { type: String, default: '' },
  password: { type: String, default: 'NetBounce@2026' },
  joined: String,
  marketingManagerId: String,
  marketingManagerName: String,
  status: { type: String, default: 'Active' },
}, { timestamps: true });

const Task = mongoose.model('Task', TaskSchema);
const Feedback = mongoose.model('Feedback', FeedbackSchema);
const User = mongoose.model('User', UserSchema);
const SlaTicket = mongoose.model('SlaTicket', SlaTicketSchema);

const CounterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, required: true, default: 1000 },
}, { timestamps: true });

const Counter = mongoose.model('Counter', CounterSchema);

let _taskSeqInitialized = false;
let _taskSeqInitPromise = null;

async function ensureTaskSequenceInitialized(forceRefresh = false) {
  if (_taskSeqInitialized && !forceRefresh) return;
  if (_taskSeqInitPromise && !forceRefresh) return _taskSeqInitPromise;
  _taskSeqInitPromise = (async () => {
    const taskIds = await Task.find({}, { id: 1 }).lean();
    const maxExistingSeq = getMaxSequentialTaskNumber(taskIds, 1000);
    await Counter.findOneAndUpdate(
      { _id: 'task_seq' },
      { $max: { seq: maxExistingSeq } },
      { upsert: true, returnDocument: 'after' }
    );
    _taskSeqInitialized = true;
  })().finally(() => {
    _taskSeqInitPromise = null;
  });
  return _taskSeqInitPromise;
}

async function getNextSequentialTaskId() {
  await ensureTaskSequenceInitialized();
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const counterDoc = await Counter.findOneAndUpdate(
      { _id: 'task_seq' },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: 'after' }
    ).lean();
    const candidateId = formatSequentialTaskId(counterDoc.seq);
    const [existingTask, existingFeedback] = await Promise.all([
      Task.exists({ id: candidateId }),
      Feedback.exists({ $or: [{ taskId: candidateId }, { id: `fb-task-${candidateId}` }] }),
    ]);
    if (!existingTask && !existingFeedback) {
      return candidateId;
    }
  }
  throw new Error('Unable to allocate unique sequential Task ID.');
}

// Global Persistent Feature Flag & Mirage Security Schemas
const SystemConfigSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: { type: mongoose.Schema.Types.Mixed, required: true },
  updatedById: String,
  updatedByName: String,
  updatedByRole: String,
}, { timestamps: true });

const MirageAuditLogSchema = new mongoose.Schema({
  actorId: String,
  actorName: String,
  actorRole: String,
  action: { type: String, required: true },
  previousState: mongoose.Schema.Types.Mixed,
  newState: mongoose.Schema.Types.Mixed,
  success: { type: Boolean, default: true },
  details: String,
  ip: String,
}, { timestamps: true });

const SystemConfig = mongoose.model('SystemConfig', SystemConfigSchema);
const MirageAuditLog = mongoose.model('MirageAuditLog', MirageAuditLogSchema);

// -------------------------------------------------------------
// MIRAGE SECURITY ENGINE (Management & Man Patel external_user ONLY)
// -------------------------------------------------------------
const MIRAGE_AUTHORIZED_ROLES = new Set(['management', 'external_user']);
const MIRAGE_SALT = process.env.MIRAGE_SALT || 'nb_mirage_salt_2026_v1';
const MIRAGE_TRIGGER_HASH = process.env.MIRAGE_TRIGGER_HASH || '593bd2fbc34d649df33dbb0fd1ef07983a47655470e091deaa52482762ef9a2daa5cee7f4c063dd4b20e3f157a825318c35693215d5d86a13f04ed96fa456223';
const MIRAGE_PASSWORD_HASH = process.env.MIRAGE_PASSWORD_HASH || '593bd2fbc34d649df33dbb0fd1ef07983a47655470e091deaa52482762ef9a2daa5cee7f4c063dd4b20e3f157a825318c35693215d5d86a13f04ed96fa456223';
const MIRAGE_HMAC_KEY = crypto.createHash('sha256').update((process.env.MONGODB_URI || 'ttt-nb-mirage-secret') + MIRAGE_SALT).digest();
const MIRAGE_SESSION_TTL_MS = Number(process.env.MIRAGE_SESSION_TTL_MS) || (20 * 60 * 1000); // 20 mins inactivity timeout

const mirageTriggerTokens = new Map(); // triggerToken -> { userId, expiresAt }
const mirageActiveSessions = new Map(); // mirageToken -> { userId, name, role, lastActivity, expiresAt }
const mirageRevokedTokens = new Set();
const mirageRateLimiter = new Map(); // key -> { count, resetAt, lockedUntil }

let _candidateSagaCache = { value: true, timestamp: 0 };

async function getCandidateSagaEnabled() {
  const now = Date.now();
  if (_candidateSagaCache.timestamp && (now - _candidateSagaCache.timestamp < 2000)) {
    return _candidateSagaCache.value;
  }
  try {
    let cfg = await SystemConfig.findOne({ key: 'candidate_saga_enabled' }).lean();
    if (!cfg) {
      cfg = await SystemConfig.create({
        key: 'candidate_saga_enabled',
        value: true,
        updatedById: 'system',
        updatedByName: 'System',
        updatedByRole: 'system',
      });
    }
    const enabled = cfg.value !== false;
    _candidateSagaCache = { value: enabled, timestamp: now };
    return enabled;
  } catch (err) {
    return _candidateSagaCache.value;
  }
}

function verifyMirageSecretHash(input, expectedHex) {
  try {
    if (!input || typeof input !== 'string') return false;
    const derived = crypto.scryptSync(input.trim(), MIRAGE_SALT, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch (e) {
    return false;
  }
}

function checkMirageRateLimit(key, maxAttempts = 5, windowMs = 5 * 60 * 1000) {
  const now = Date.now();
  let rec = mirageRateLimiter.get(key);
  if (!rec || now > rec.resetAt) {
    rec = { count: 0, resetAt: now + windowMs, lockedUntil: 0 };
  }
  if (rec.lockedUntil && now < rec.lockedUntil) {
    return { allowed: false, retryAfterSec: Math.ceil((rec.lockedUntil - now) / 1000) };
  }
  return { allowed: true, rec };
}

function recordMirageFailure(key, maxAttempts = 5, lockMs = 5 * 60 * 1000) {
  const now = Date.now();
  let rec = mirageRateLimiter.get(key);
  if (!rec || now > rec.resetAt) {
    rec = { count: 0, resetAt: now + 5 * 60 * 1000, lockedUntil: 0 };
  }
  rec.count += 1;
  if (rec.count >= maxAttempts) {
    rec.lockedUntil = now + lockMs;
  }
  mirageRateLimiter.set(key, rec);
}

function resetMirageRateLimit(key) {
  mirageRateLimiter.delete(key);
}

function signMiragePayload(payloadObj) {
  const body = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', MIRAGE_HMAC_KEY).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyMirageSignedToken(token) {
  try {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    const [body, sig] = token.split('.');
    const expectedSig = crypto.createHmac('sha256', MIRAGE_HMAC_KEY).update(body).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch (e) {
    return null;
  }
}

async function resolveMirageActor(req) {
  const rawUserId = req.headers['x-user-id'] || req.body?.userId || req.body?.actorId || '';
  const rawEmail = req.headers['x-user-email'] || req.body?.userEmail || '';
  const claimedRole = String(req.headers['x-user-role'] || req.body?.userRole || '').toLowerCase();

  let dbUser = null;
  if (rawUserId || rawEmail) {
    const cleanId = decodeURIComponent(String(rawUserId || '')).trim();
    const cleanEmail = String(rawEmail || '').trim().toLowerCase();
    dbUser = await User.findOne({
      $or: [
        ...(cleanId ? [{ id: cleanId }, { empId: cleanId }, { tttNbId: cleanId }, { email: cleanId.toLowerCase() }] : []),
        ...(cleanEmail ? [{ email: cleanEmail }] : []),
        ...(cleanId && mongoose.Types.ObjectId.isValid(cleanId) ? [{ _id: cleanId }] : []),
      ],
    }).lean();
  }

  if (!dbUser) return null;
  const role = String(dbUser.role || '').toLowerCase();
  if (!MIRAGE_AUTHORIZED_ROLES.has(role)) return null;
  if (claimedRole && claimedRole !== role) return null;
  return {
    id: dbUser.id || String(dbUser._id),
    name: dbUser.name,
    email: dbUser.email,
    role,
  };
}

async function writeMirageAudit(entry) {
  try {
    await MirageAuditLog.create(entry);
  } catch (e) {
    console.warn('Mirage audit write warning:', e.message);
  }
}

async function requireMirageSession(req, res, next) {
  try {
    const actor = await resolveMirageActor(req);
    if (!actor) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    const token = req.headers['x-mirage-token'] || req.query.mirageToken;
    if (!token || mirageRevokedTokens.has(token)) {
      return res.status(401).json({ error: 'Mirage session expired or locked. Please re-authenticate.' });
    }
    const decoded = verifyMirageSignedToken(token);
    if (!decoded || decoded.userId !== actor.id || decoded.role !== actor.role) {
      return res.status(401).json({ error: 'Mirage session expired or invalid. Please re-authenticate.' });
    }

    const now = Date.now();
    let sess = mirageActiveSessions.get(token);
    if (!sess) {
      // Allow token within issued window after restart if not explicitly locked
      if (!decoded.exp || now > decoded.exp) {
        return res.status(401).json({ error: 'Mirage session expired due to inactivity. Please re-authenticate.' });
      }
      sess = {
        userId: actor.id,
        name: actor.name,
        role: actor.role,
        lastActivity: now,
        expiresAt: decoded.exp,
      };
      mirageActiveSessions.set(token, sess);
    }

    if (now - sess.lastActivity > MIRAGE_SESSION_TTL_MS || now > sess.expiresAt) {
      mirageActiveSessions.delete(token);
      await writeMirageAudit({
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'SESSION_EXPIRED',
        success: true,
        details: 'Mirage session auto-locked after inactivity.',
        ip: req.ip,
      });
      return res.status(401).json({ error: 'Mirage session expired due to inactivity. Please re-authenticate.' });
    }

    // Slide inactivity window forward
    sess.lastActivity = now;
    sess.expiresAt = now + MIRAGE_SESSION_TTL_MS;
    mirageActiveSessions.set(token, sess);

    req.mirageActor = actor;
    req.mirageToken = token;
    req.mirageSession = sess;
    next();
  } catch (err) {
    res.status(500).json({ error: 'Security verification error.' });
  }
}

// -------------------------------------------------------------
// Auto-Seed Initial Data if Collections are Empty
// -------------------------------------------------------------
async function seedDatabaseIfEmpty() {
  try {
    const userCount = await User.countDocuments();
    if (userCount === 0) {
      const { USERS } = await import('./src/data/mockData.js');
      if (Array.isArray(USERS) && USERS.length > 0) {
        await User.insertMany(USERS);
        console.log(`✅ Provisioned ${USERS.length} authoritative members to MongoDB Atlas on initial empty collection.`);
      }
    } else {
      console.log(`✅ User collection already configured (${userCount} users). Preserving user modifications and deletions.`);
    }
    // Never rewrite existing task, feedback, team, or assignment records during reconnects.
  } catch (err) {
    console.error('⚠️ Seeding error:', err.message);
  }
}

// -------------------------------------------------------------
// REST API Routes
// -------------------------------------------------------------

// Health Check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    databaseName: 'TTT-Database',
    region: 'ap-south-1 (Mumbai)',
    timestamp: new Date().toISOString(),
  });
});

// Clean Reset Database Route (Purges business records, strictly preserves User Management)
app.post('/api/clean-reset-database', async (req, res) => {
  try {
    await Task.deleteMany({});
    await Feedback.deleteMany({});
    await SlaTicket.deleteMany({});

    // Ensure all real users exist
    const { USERS } = await import('./src/data/mockData.js');
    for (const u of USERS) {
      const exists = await User.findOne({ $or: [{ id: u.id }, { email: u.email }] });
      if (!exists) {
        await new User(u).save();
      }
    }
    const currentUsers = await User.find({});
    invalidateTasksCache();
    invalidateFeedbacksCache();
    invalidateUsersCache();
    res.json({
      success: true,
      message: 'Database cleaned! Fake business records removed. All user accounts and roles preserved.',
      users: currentUsers,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Manual Seed Route
app.post('/api/seed', async (req, res) => {
  try {
    const { INITIAL_TASKS, INITIAL_FEEDBACK_RECORDS } = await import('./src/data/mockData.js');
    await Task.deleteMany({});
    await Feedback.deleteMany({});
    if (INITIAL_TASKS.length > 0) await Task.insertMany(INITIAL_TASKS);
    if (INITIAL_FEEDBACK_RECORDS.length > 0) await Feedback.insertMany(INITIAL_FEEDBACK_RECORDS);
    invalidateTasksCache();
    invalidateFeedbacksCache();
    res.json({ success: true, message: 'Database reset & seeded successfully!' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


// ----------------- AUTH ENDPOINTS -----------------
app.post('/api/auth/login', async (req, res) => {
  try {
    const { identifier, password } = req.body || {};
    const cleanId = String(identifier || '').trim();
    if (!cleanId) {
      return res.status(400).json({ error: 'Please enter your ID or Email' });
    }

    const cleanIdLower = cleanId.toLowerCase();
    const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    // Query across email, empId, tttNbId, id, or name (case-insensitive)
    const user = await User.findOne({
      $or: [
        { email: { $regex: new RegExp(`^${escapeRegex(cleanIdLower)}$`, 'i') } },
        { empId: { $regex: new RegExp(`^${escapeRegex(cleanId)}$`, 'i') } },
        { tttNbId: { $regex: new RegExp(`^${escapeRegex(cleanId)}$`, 'i') } },
        { id: { $regex: new RegExp(`^${escapeRegex(cleanId)}$`, 'i') } },
        { name: { $regex: new RegExp(`^${escapeRegex(cleanId)}$`, 'i') } },
        { name: { $regex: new RegExp(`\\b${escapeRegex(cleanId)}\\b`, 'i') } },
        ...(cleanIdLower.includes('sivam') || cleanIdLower.includes('shivam') ? [
          { name: { $regex: /shivam/i } },
          { email: { $regex: /shivam/i } }
        ] : [])
      ]
    }).lean();

    if (!user) {
      return res.status(404).json({ error: 'No account found with this ID. Please check your credentials.' });
    }

    // Verify password if provided on user record
    const expectedPass = user.password || 'NetBounce@2026';
    if (password && expectedPass && expectedPass !== password) {
      return res.status(401).json({ error: 'Invalid Password. Please check your credentials.' });
    }

    const normalized = {
      ...user,
      id: user.id || String(user._id),
    };

    return res.status(200).json({
      success: true,
      user: normalized
    });
  } catch (err) {
    console.error('Error during /api/auth/login:', err);
    res.status(500).json({ error: 'Server authentication error: ' + err.message });
  }
});

// Helper: Resolve authoritative requester user & canonical marketing teamId
async function resolveRequesterContext(req, bodyOverride = null) {
  const role = (bodyOverride?.currentRole || req.query?.role || req.query?.requesterRole || req.headers?.['x-user-role'] || '').trim();
  const userId = String(bodyOverride?.currentUser?.id || bodyOverride?.currentUser?._id || req.query?.userId || req.headers?.['x-user-id'] || '').trim();
  const bodyUser = bodyOverride?.currentUser || null;

  const { resolveMarketingTeamId } = await getMockData();

  let dbUser = null;
  if (userId) {
    const cleanLower = userId.toLowerCase();
    const allUsers = await getAllUsersSnapshot().catch(() => []);
    dbUser = allUsers.find((u) => (
      u.id === userId ||
      u.empId === userId ||
      u.tttNbId === userId ||
      (u.email && u.email.toLowerCase() === cleanLower) ||
      (u._id && String(u._id) === userId)
    )) || null;
    if (!dbUser) {
      dbUser = await User.findOne({
        $or: [
          { id: userId },
          { empId: userId },
          { tttNbId: userId },
          { email: cleanLower },
          ...(mongoose.Types.ObjectId.isValid(userId) ? [{ _id: userId }] : []),
        ]
      }).lean();
    }
  }

  const effectiveUser = dbUser
    ? { ...bodyUser, ...dbUser, id: dbUser.id || String(dbUser._id) }
    : (bodyUser || (userId ? {
      id: userId,
      role,
      teamId: req.query?.teamId || req.headers?.['x-user-team-id'] || '',
      teamName: req.query?.teamName || '',
    } : null));

  const effectiveTeamId = resolveMarketingTeamId(effectiveUser);
  return { role, userId, effectiveUser, effectiveTeamId };
}

// ----------------- USERS ENDPOINTS -----------------
app.get('/api/users', async (req, res) => {
  try {
    const [{ role: requesterRole, effectiveTeamId }, allUsers] = await Promise.all([
      resolveRequesterContext(req),
      getAllUsersSnapshot(),
    ]);
    let normalized = allUsers.map((u) => ({ ...u, id: u.id || String(u._id) }));
    // TSM can ONLY view TSE and TSM users
    if (requesterRole === 'tsm') {
      normalized = normalized.filter((u) => u.role === 'tse' || u.role === 'tsm');
    }

    // Strict Marketing team isolation on user roster when requesterRole is marketing_tl / marketing_sr
    if ((requesterRole === 'marketing_tl' || requesterRole === 'marketing_sr') && effectiveTeamId) {
      const { resolveMarketingTeamId } = await getMockData();
      normalized = normalized.filter(u => {
        if (u.role === 'marketing_tl' || u.role === 'marketing_sr') {
          return resolveMarketingTeamId(u) === effectiveTeamId;
        }
        return true;
      });
    }

    sendCompressedJson(req, res, normalized);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/users', async (req, res) => {
  try {
    const userData = { ...req.body };
    const requesterRole = req.body.requesterRole || req.headers['x-user-role'];

    // TM can ONLY create TE and TM users
    if (requesterRole === 'tsm' && !['tse', 'tsm'].includes(userData.role)) {
      return res.status(403).json({ error: 'TM is only authorized to create credentials for TE and TM.' });
    }

    if (!userData.tttNbId && userData.empId) {
      userData.tttNbId = userData.empId;
    }
    if (!userData.empId && userData.tttNbId) {
      userData.empId = userData.tttNbId;
    }
    if (!userData.id) {
      userData.id = `u-${Date.now()}`;
    }

    const cleanEmail = userData.email?.toLowerCase().trim();
    const existing = await User.findOne({
      $or: [
        ...(cleanEmail ? [{ email: cleanEmail }] : []),
        ...(userData.id ? [{ id: userData.id }] : []),
        ...(userData.empId ? [{ empId: userData.empId }] : [])
      ]
    });

    let savedUser;
    if (existing) {
      savedUser = await User.findOneAndUpdate(
        { _id: existing._id },
        { $set: { ...userData, email: cleanEmail || existing.email } },
        { returnDocument: 'after' }
      );
    } else {
      const user = new User({
        ...userData,
        email: cleanEmail,
      });
      savedUser = await user.save();
    }

    const cleanUser = savedUser.toObject ? savedUser.toObject() : savedUser;
    cleanUser.id = cleanUser.id || String(cleanUser._id);
    invalidateUsersCache();

    try {
      broadcastRealtime('USER_CREATED', cleanUser);
    } catch (e) { }

    res.status(201).json(cleanUser);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/users/:id', async (req, res) => {
  try {
    const rawId = req.params.id;
    const userId = decodeURIComponent(rawId);
    const {
      requesterRole: bodyRequesterRole,
      previousEmail,
      previousId,
      _id,
      createdAt,
      updatedAt,
      __v,
      ...updateData
    } = req.body || {};

    if (updateData.empId && !updateData.tttNbId) {
      updateData.tttNbId = updateData.empId;
    }
    if (updateData.tttNbId && !updateData.empId) {
      updateData.empId = updateData.tttNbId;
    }
    if (updateData.email) {
      updateData.email = String(updateData.email).toLowerCase().trim();
    }
    if (updateData.name) {
      updateData.name = String(updateData.name).trim();
    }
    if (updateData.password !== undefined) {
      updateData.password = String(updateData.password).trim() || 'NetBounce@2026';
    }

    const requesterRole = bodyRequesterRole || req.headers['x-user-role'];
    const cleanPrevEmail = previousEmail ? String(previousEmail).toLowerCase().trim() : '';
    const cleanPrevId = previousId ? String(previousId).trim() : '';

    const orClauses = [
      { id: userId },
      { empId: userId },
      { tttNbId: userId },
      { email: userId.toLowerCase() },
      ...(mongoose.Types.ObjectId.isValid(userId) ? [{ _id: userId }] : []),
    ];
    if (cleanPrevId) {
      orClauses.push({ id: cleanPrevId }, { empId: cleanPrevId }, { tttNbId: cleanPrevId });
      if (mongoose.Types.ObjectId.isValid(cleanPrevId)) orClauses.push({ _id: cleanPrevId });
    }
    if (cleanPrevEmail) {
      orClauses.push({ email: cleanPrevEmail });
    }

    const userQuery = { $or: orClauses };
    const existingTarget = await User.findOne(userQuery);

    // TM (tsm) can ONLY update TE (tse) and TM (tsm) users, and cannot elevate to other roles
    if (requesterRole === 'tsm') {
      if (existingTarget && !['tse', 'tsm'].includes(existingTarget.role)) {
        return res.status(403).json({ error: 'TM is only authorized to edit TE and TM accounts.' });
      }
      if (updateData.role && !['tse', 'tsm'].includes(updateData.role)) {
        return res.status(403).json({ error: 'TM cannot assign roles other than TE or TM.' });
      }
    }

    // Prevent duplicate email conflict against DIFFERENT user records
    if (updateData.email) {
      const emailOwner = await User.findOne({
        email: updateData.email,
        ...(existingTarget ? { _id: { $ne: existingTarget._id } } : {}),
      }).lean();
      if (emailOwner) {
        return res.status(400).json({ error: 'Another user with this email/ID already exists.' });
      }
    }

    let user;
    if (existingTarget) {
      user = await User.findOneAndUpdate(
        { _id: existingTarget._id },
        { $set: updateData },
        { returnDocument: 'after' }
      );
    } else {
      const newDoc = new User({
        ...updateData,
        id: updateData.id || (userId.includes('@') ? `u-${Date.now()}` : userId),
        name: updateData.name || 'User',
        email: updateData.email || (userId.includes('@') ? userId.toLowerCase() : `${userId}@netbounceplacement.com`),
        role: updateData.role || 'tse',
        status: updateData.status || 'Active',
      });
      user = await newDoc.save();
    }

    const cleanUser = user.toObject ? user.toObject() : user;
    cleanUser.id = cleanUser.id || String(cleanUser._id);
    invalidateUsersCache();

    try {
      broadcastRealtime('USER_UPDATED', cleanUser);
    } catch (e) { }

    res.json(cleanUser);
  } catch (err) {
    console.error('Error updating user:', err);
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/users/:id', async (req, res) => {
  try {
    const rawId = req.params.id;
    const userId = decodeURIComponent(rawId);
    const requesterRole = req.query.requesterRole || req.query.role || req.headers['x-user-role'];

    const userQuery = {
      $or: [
        { id: userId },
        { empId: userId },
        { tttNbId: userId },
        { email: userId.toLowerCase() },
        ...(mongoose.Types.ObjectId.isValid(userId) ? [{ _id: userId }] : [])
      ]
    };

    // TM (tsm) can ONLY delete TE (tse) and TM (tsm) users
    if (requesterRole === 'tsm') {
      const targetUser = await User.findOne(userQuery);
      if (!targetUser || !['tse', 'tsm'].includes(targetUser.role)) {
        return res.status(403).json({ error: 'TM is only authorized to delete TE and TM accounts.' });
      }
    }

    const result = await User.findOneAndDelete(userQuery);
    if (result) {
      invalidateUsersCache();
      const cleanDeleted = result.toObject ? result.toObject() : result;
      try {
        broadcastRealtime('USER_DELETED', { id: cleanDeleted.id || String(cleanDeleted._id), _id: cleanDeleted._id, email: cleanDeleted.email });
      } catch (e) { }
    }
    res.json({ message: 'User deleted successfully', deleted: result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Valid Marketing Teams (Team Mukesh & Team Shivam)
const VALID_TEAMS = ['team-mukesh', 'team-shivam'];

// Manual sync route for Marketing SR users
app.post('/api/sync-marketing-srs', async (req, res) => {
  try {
    await syncMarketingSrUsersInternal();
    invalidateUsersCache();
    const srs = await User.find({ role: 'marketing_sr' });
    res.json({ success: true, count: srs.length, users: srs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------- TASKS ENDPOINTS -----------------
app.get('/api/tasks', async (req, res) => {
  try {
    const { role, userId } = req.query;
    const [
      allTasksSnapshot,
      allUsers,
      { sortTasksByInterviewPriority, TSE_CODE_NAMES, TSM_CODE_NAMES, doesRecordBelongToTeam, isExternalRecord },
      { effectiveUser, effectiveTeamId },
      sagaEnabled,
    ] = await Promise.all([
      getAllTasksSnapshot(),
      getAllUsersSnapshot(),
      getMockData(),
      resolveRequesterContext(req),
      getCandidateSagaEnabled(),
    ]);

    const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let tasks = allTasksSnapshot;

    if (role === 'tse' && userId) {
      const tseRegex = new RegExp(escapeRegex(userId), 'i');
      tasks = tasks.filter(
        (t) => t.assigneeId === userId || (t.techPerson && tseRegex.test(String(t.techPerson)))
      );
    } else if (role === 'marketing_tl') {
      tasks = effectiveTeamId
        ? tasks.filter((t) => t.isExternal !== true && doesRecordBelongToTeam(t, effectiveTeamId, allUsers))
        : [];
    } else if (role === 'marketing_sr' || role === 'recruiter') {
      if (!userId) {
        tasks = [];
      } else {
        const srUser = effectiveUser || allUsers.find((u) => (
          u.id === userId || u.empId === userId || u.tttNbId === userId || u.name === userId
        ));
        const userIdSet = new Set([String(userId)]);
        if (srUser) {
          [srUser.id, srUser._id && String(srUser._id), srUser.email, srUser.empId, srUser.tttNbId]
            .filter(Boolean)
            .forEach((value) => userIdSet.add(String(value)));
        }
        const namePatterns = [];
        if (!String(userId).includes('@')) namePatterns.push(String(userId));
        if (srUser?.name) {
          namePatterns.push(srUser.name.trim());
          const nameParts = srUser.name.trim().split(/\s+/);
          if (nameParts.length >= 2) {
            namePatterns.push(`${nameParts[0]} ${nameParts[nameParts.length - 1]}`);
          }
        }
        const uniqueNamePatterns = [...new Set(namePatterns.filter(Boolean))];
        const nameRegex = uniqueNamePatterns.length
          ? new RegExp(`^(?:${uniqueNamePatterns.map(escapeRegex).join('|')})$`, 'i')
          : null;
        const ownerEmail = srUser?.email || (String(userId).includes('@') ? String(userId) : '');
        const emailRegex = ownerEmail ? new RegExp(`^${escapeRegex(ownerEmail)}$`, 'i') : null;

        tasks = tasks.filter((t) => {
          if (t.isExternal === true || isExternalRecord(t)) return false;
          if (effectiveTeamId && !doesRecordBelongToTeam(t, effectiveTeamId, allUsers)) return false;
          const idMatch =
            (t.assignedSrId && userIdSet.has(String(t.assignedSrId))) ||
            (t.pocId && userIdSet.has(String(t.pocId))) ||
            (t.createdById && userIdSet.has(String(t.createdById)));
          if (idMatch) return true;
          const nameMatch = Boolean(nameRegex && (
            (t.creatorName && nameRegex.test(String(t.creatorName).trim())) ||
            (t.createdByName && nameRegex.test(String(t.createdByName).trim())) ||
            (t.recruiterName && nameRegex.test(String(t.recruiterName).trim())) ||
            (t.assignedSrName && nameRegex.test(String(t.assignedSrName).trim()))
          ));
          if (nameMatch) return true;
          return Boolean(emailRegex && (
            (t.assignedSrEmail && emailRegex.test(String(t.assignedSrEmail).trim())) ||
            (t.createdByEmail && emailRegex.test(String(t.createdByEmail).trim())) ||
            (t.creatorEmail && emailRegex.test(String(t.creatorEmail).trim()))
          ));
        });
      }
    } else if (role === 'external_user') {
      tasks = tasks.filter((t) => t.isExternal === true || isExternalRecord(t));
    }

    // Clone shallow objects before applying role/Mirage projection so cached snapshot never mutates
    const maskForMarketing = role === 'marketing_tl' || role === 'marketing_sr';
    tasks = tasks.map((item) => {
      const obj = { ...item };
      if (maskForMarketing) {
        const tseCode = obj.codeName || (TSE_CODE_NAMES && TSE_CODE_NAMES[obj.techPerson]) || 'Code Name Unassigned';
        obj.techPerson = tseCode;
        if (Array.isArray(obj.timeline)) {
          obj.timeline = obj.timeline.map((tl) => ({
            ...tl,
            by: (TSM_CODE_NAMES && TSM_CODE_NAMES[tl.by]) || (TSE_CODE_NAMES && TSE_CODE_NAMES[tl.by]) || tl.by,
          }));
        }
      }
      if (!sagaEnabled) {
        delete obj.candidateFeedback;
        delete obj.feedbackLinkGenerated;
        delete obj.feedbackLinkUrl;
      }
      return obj;
    });

    // Sort with Global Task Panel Sorting & Upcoming Task Prioritization engine
    tasks = sortTasksByInterviewPriority(tasks);

    sendCompressedJson(req, res, tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tasks', async (req, res) => {
  try {
    const taskData = req.body;
    const { candidateName } = taskData;

    if (!candidateName || !candidateName.trim()) {
      return res.status(400).json({ error: 'Candidate name is required.' });
    }

    // Interview Round validation and normalization
    const VALID_INTERVIEW_ROUNDS = ['technical_session_1', 'technical_session_2', 'technical_session_3', 'behavioral_session'];
    if (taskData.taskType === 'Interview') {
      const selectedRound = taskData.interviewRound || taskData.interview_round;
      if (!selectedRound || !VALID_INTERVIEW_ROUNDS.includes(selectedRound)) {
        return res.status(400).json({ error: 'Interview Round is mandatory for Interview tasks. Please select a valid round.' });
      }
      taskData.interviewRound = selectedRound;
      taskData.interview_round = selectedRound;
    } else {
      taskData.interviewRound = null;
      taskData.interview_round = null;
    }

    delete taskData._id;

    // Auto-classify External Tasks if created by Manpatel or external_user
    const isExternalReq =
      taskData.isExternal === true ||
      taskData.taskSource === 'external' ||
      taskData.taskClassification === 'External' ||
      taskData.externalCreator === 'Manpatel' ||
      taskData.creatorName === 'Manpatel' ||
      taskData.createdById === 'u-manpatel-01' ||
      req.headers['x-user-role'] === 'external_user' ||
      req.query.role === 'external_user';

    if (isExternalReq) {
      taskData.isExternal = true;
      taskData.taskSource = 'external';
      taskData.taskClassification = 'External';
      taskData.externalCreator = taskData.externalCreator || 'Manpatel';
      taskData.creatorName = taskData.creatorName || 'Manpatel';
      taskData.createdById = taskData.createdById || 'u-manpatel-01';
      taskData.externalCreatorId = taskData.externalCreatorId || 'u-manpatel-01';
      taskData.recruiterName = taskData.recruiterName || 'Manpatel';
      taskData.teamId = 'external';
      taskData.teamName = 'External';
      taskData.teamLeadId = 'u-manpatel-01';
      taskData.assignedSrId = taskData.assignedSrId || 'u-manpatel-01';
      taskData.assignedSrName = taskData.assignedSrName || 'Manpatel';
      taskData.assignedSrEmail = taskData.assignedSrEmail || 'manpatel@external.com';
    }

    if (!taskData.createdByName && taskData.creatorName) taskData.createdByName = taskData.creatorName;
    if (!taskData.createdByEmail && taskData.creatorEmail) taskData.createdByEmail = taskData.creatorEmail;
    if (!taskData.creatorEmail && taskData.createdByEmail) taskData.creatorEmail = taskData.createdByEmail;

    const clientTempId = String(
      taskData._tempId || (String(taskData.id || '').startsWith('TMP-') ? taskData.id : '') || ''
    ).trim();
    delete taskData._tempId;
    delete taskData._optimistic;

    // Always allocate the next atomic sequential Task ID on the server (ignoring legacy long/temp client IDs)
    let task = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      taskData.id = await getNextSequentialTaskId();
      const isAutoCandidateId =
        !taskData.candidateId ||
        /^CND-(?:TMP-|\d{7,})/i.test(String(taskData.candidateId).trim());
      if (isAutoCandidateId) {
        taskData.candidateId = `CND-${taskData.id.replace(/^TSK-/i, '')}`;
      }
      try {
        task = new Task(taskData);
        await task.save();
        break;
      } catch (saveErr) {
        if (saveErr.code === 11000 && attempt < 4) {
          continue;
        }
        throw saveErr;
      }
    }

    // Auto-create linked feedback session
    const feedbackId = `fb-task-${task.id}`;
    try {
      const existingFeedback = await Feedback.findOne({ id: feedbackId });
      if (!existingFeedback) {
        const { TECH_SUPPORT_TEAM, TSE_IDS, TSM_IDS, getTseRealName } = await getMockData();

        let assignedUser = null;
        if (task.assigneeId || task.techPerson || task.codeName) {
          assignedUser = await User.findOne({
            $or: [
              { id: task.assigneeId },
              { empId: task.assigneeId },
              { tttNbId: task.assigneeId },
              { name: task.techPerson },
              { codeName: task.codeName },
            ].filter(Boolean)
          });
        }

        const assignedTse = (TECH_SUPPORT_TEAM || []).find(t =>
          (task.codeName && t.supportName.toLowerCase() === task.codeName.toLowerCase()) ||
          (task.techPerson && t.supportName.toLowerCase() === task.techPerson.toLowerCase()) ||
          (task.techPerson && t.employeeName.toLowerCase().includes(task.techPerson.toLowerCase())) ||
          (task.assigneeId && (t.id === task.assigneeId || (TSE_IDS && TSE_IDS[task.assigneeId] === t.id))) ||
          (assignedUser && (t.id === assignedUser.empId || t.supportName.toLowerCase() === (assignedUser.codeName || assignedUser.name || '').toLowerCase()))
        );

        const resolvedCodeName = assignedTse?.supportName || assignedUser?.codeName || task.codeName || (task.techPerson && task.techPerson !== 'Unassigned' ? task.techPerson : 'Unassigned');
        const resolvedOfficialId = assignedTse?.id || assignedUser?.empId || assignedUser?.tttNbId || (TSE_IDS && TSE_IDS[resolvedCodeName]) || (TSM_IDS && TSM_IDS[resolvedCodeName]) || (task.assigneeId && TSE_IDS && TSE_IDS[task.assigneeId]) || (task.techPersonId && (task.techPersonId.startsWith('TSE-NB') || task.techPersonId.startsWith('TTT-NB')) ? task.techPersonId : '') || '';
        const resolvedRealName = assignedTse?.employeeName || assignedUser?.name || (getTseRealName ? getTseRealName(resolvedCodeName) : '') || (task.techPerson !== 'Unassigned' ? task.techPerson : '') || '';
        const resolvedEmail = assignedTse?.email || assignedUser?.email || '';

        const isShivam = task.teamId === 'team-shivam' || (task.teamName && task.teamName.includes('Shivam'));
        const fallbackLeadId = isShivam ? 'u-1791911115518' : '';
        const fallbackTeamName = isShivam ? 'Team Shivam' : (task.isExternal ? 'External' : '');

        const linkedFeedback = new Feedback({
          id: feedbackId,
          taskId: task.id,
          date: task.date || new Date().toISOString().slice(0, 10),
          techSupport: resolvedCodeName,
          techSupportId: resolvedOfficialId,
          techSupportEmail: resolvedEmail,
          employeeName: resolvedRealName,
          candidateName: task.candidateName || 'Candidate',
          candidateEmail: task.candidateEmail || '',
          recruiterName: task.assignedSrName || task.recruiterName || (task.isExternal ? 'Manpatel' : 'Marketing Team'),
          pocId: task.assignedSrId || task.pocId || (task.isExternal ? 'u-manpatel-01' : ''),
          teamId: task.teamId || (task.isExternal ? 'external' : (isShivam ? 'team-shivam' : '')),
          teamLeadId: task.teamLeadId || (task.isExternal ? 'u-manpatel-01' : fallbackLeadId),
          teamName: task.teamName || fallbackTeamName,
          jobRole: task.position || '',
          company: task.companyName || '',
          round: task.taskType || 'Interview',
          techSupportType: task.taskType || 'Interview',
          timestamp: new Date().toLocaleString('en-GB'),
          isExternal: Boolean(task.isExternal || task.taskSource === 'external'),
          taskSource: task.taskSource || (task.isExternal ? 'external' : 'internal'),
          externalCreator: task.externalCreator || (task.isExternal ? 'Manpatel' : ''),
          externalCreatorId: task.externalCreatorId || (task.isExternal ? 'u-manpatel-01' : ''),
          candidateFeedback: { submitted: false },
          marketingReview: null,
        });
        await linkedFeedback.save();
        upsertFeedbackInSnapshotCache(linkedFeedback);
      }
    } catch (fbErr) {
      console.warn('Auto feedback creation notice:', fbErr.message);
    }

    const cleanCreatedTask = task.toObject ? task.toObject() : task;
    const realtimePayload = clientTempId ? { ...cleanCreatedTask, _tempId: clientTempId } : cleanCreatedTask;
    upsertTaskInSnapshotCache(cleanCreatedTask);
    broadcastRealtime('TASK_CREATED', realtimePayload);
    res.status(201).json({
      task: realtimePayload,
      linkedFeedbackId: feedbackId,
      ...(clientTempId ? { clientTempId } : {}),
    });
  } catch (err) {
    console.error('Error creating task:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/tasks/:id', async (req, res) => {
  try {
    const targetId = req.params.id;
    const task = await Task.findOne(
      getTaskIdentityQuery(targetId, mongoose.Types.ObjectId.isValid(targetId))
    ).lean();
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const { role, effectiveUser } = await resolveRequesterContext(req);
    const currentRole = role || effectiveUser?.role || '';
    const [{ filterAuthorizedData }, allUsers, allTasks] = await Promise.all([
      getMockData(),
      getAllUsersSnapshot(),
      getAllTasksSnapshot(),
    ]);
    const authorized = filterAuthorizedData([task], effectiveUser, currentRole, allUsers, allTasks);
    if (!authorized.length) return res.status(403).json({ error: 'Unauthorized' });
    sendCompressedJson(req, res, authorized[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/tasks/:id', async (req, res) => {
  try {
    const targetId = req.params.id;
    if (!targetId || targetId === 'undefined') {
      return res.status(400).json({ error: 'Valid Task ID is required for update.' });
    }

    const callerRole = req.headers['x-user-role'] || req.body.currentRole || req.body.userRole;

    // Module 1 Security: Only TM, Management, Upper Management can assign/reassign TEs
    if (req.body.assigneeId !== undefined && callerRole && !['tsm', 'management', 'upper_management', 'admin'].includes(callerRole.toLowerCase())) {
      return res.status(403).json({ error: 'Unauthorized: Only TM, Management, and Upper Management can assign TEs.' });
    }

    // Enforce Candidate Saga global flag on feedback link generation
    if (req.body.feedbackLinkGenerated === true || req.body.feedbackLinkUrl) {
      const sagaEnabled = await getCandidateSagaEnabled();
      if (!sagaEnabled) {
        return res.status(403).json({ error: 'Requested action is unavailable.' });
      }
    }

    const taskQuery = mongoose.Types.ObjectId.isValid(targetId)
      ? { $or: [{ id: targetId }, { _id: targetId }] }
      : { id: targetId };

    // Module 3 & 8 Validation: Check interview slot conflict if assigning TSE to an Interview task
    if (req.body.assigneeId && req.body.assigneeId !== 'Unassigned' && req.body.assigneeId !== '') {
      const existingTask = await Task.findOne(taskQuery);
      const targetTaskType = req.body.taskType || existingTask?.taskType;
      const targetIvDt = req.body.interviewDateTime || existingTask?.interviewDateTime;
      const targetDur = req.body.duration || existingTask?.duration || '30 mins';

      if ((targetTaskType === 'Interview' || existingTask?.category === 'Interview') && targetIvDt && !req.body.allowTseOverride) {
        const reqStart = new Date(targetIvDt).getTime();
        if (!isNaN(reqStart)) {
          const durMins = parseDurationMinutes(targetDur);
          const reqEnd = reqStart + durMins * 60000;

          const conflict = await Task.findOne({
            id: { $ne: existingTask?.id || targetId },
            status: { $ne: 'Cancelled' },
            interviewDateTime: { $exists: true, $ne: '' },
            $or: [
              { assigneeId: req.body.assigneeId },
              { techPerson: { $regex: new RegExp(`^${req.body.assigneeId}$`, 'i') } },
              { codeName: { $regex: new RegExp(`^${req.body.assigneeId}$`, 'i') } }
            ]
          });

          if (conflict) {
            const conflictStart = new Date(conflict.interviewDateTime).getTime();
            const conflictDur = parseDurationMinutes(conflict.duration);
            const conflictEnd = conflictStart + conflictDur * 60000;

            if (conflictStart < reqEnd && conflictEnd > reqStart) {
              return res.status(409).json({
                error: `TE is already occupied in an interview for candidate "${conflict.candidateName || 'Another session'}" at this scheduled time.`,
                conflict: {
                  taskId: conflict.id,
                  candidateName: conflict.candidateName,
                  interviewDateTime: conflict.interviewDateTime,
                }
              });
            }
          }
        }
      }
    }

    // Normalize Interview Round if present or if taskType changed
    if (req.body.taskType && req.body.taskType !== 'Interview') {
      req.body.interviewRound = null;
      req.body.interview_round = null;
    } else if (req.body.interviewRound || req.body.interview_round) {
      const selectedRound = req.body.interviewRound || req.body.interview_round;
      const VALID_INTERVIEW_ROUNDS = ['technical_session_1', 'technical_session_2', 'technical_session_3', 'behavioral_session'];
      if (VALID_INTERVIEW_ROUNDS.includes(selectedRound)) {
        req.body.interviewRound = selectedRound;
        req.body.interview_round = selectedRound;
      }
    }

    const updated = await Task.findOneAndUpdate(taskQuery, req.body, { new: true });
    if (!updated) return res.status(404).json({ error: 'Task not found' });

    // Sync to linked feedback record when assignedSr, TSE assignment, position, or date changed
    const feedbackPatch = {};
    if (req.body.assignedSrName) feedbackPatch.recruiterName = req.body.assignedSrName;
    if (req.body.assignedSrId) feedbackPatch.pocId = req.body.assignedSrId;
    if (req.body.position) feedbackPatch.jobRole = req.body.position;
    if (req.body.companyName) feedbackPatch.company = req.body.companyName;
    if (req.body.candidateName) feedbackPatch.candidateName = req.body.candidateName;
    if (req.body.date) feedbackPatch.date = req.body.date;
    if (req.body.interviewDateTime) feedbackPatch.date = req.body.interviewDateTime.slice(0, 10);

    if (req.body.assigneeId || req.body.techPerson || req.body.codeName) {
      const { tseRealName, tseCodeName, tseOfficialId, tseEmail } = await resolveTseAndTsm(
        req.body.assigneeId || updated.assigneeId,
        req.body.techPerson || updated.techPerson
      );
      feedbackPatch.techSupport = tseCodeName;
      feedbackPatch.techSupportId = tseOfficialId;
      feedbackPatch.employeeName = tseRealName;
      feedbackPatch.codeName = tseCodeName;
      if (tseEmail) feedbackPatch.techSupportEmail = tseEmail;
    }

    if (Object.keys(feedbackPatch).length > 0) {
      const updatedFb = await Feedback.findOneAndUpdate(
        { $or: [{ id: `fb-task-${updated.id}` }, { taskId: updated.id }] },
        { $set: feedbackPatch },
        { new: true }
      );
      if (updatedFb) upsertFeedbackInSnapshotCache(updatedFb);
    }

    const cleanUpdated = updated.toObject ? updated.toObject() : updated;
    upsertTaskInSnapshotCache(cleanUpdated);
    broadcastRealtime('TASK_UPDATED', cleanUpdated);
    res.json(cleanUpdated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/tasks/:id/outcome', async (req, res) => {
  try {
    const targetId = req.params.id;
    if (!targetId || targetId === 'undefined') {
      return res.status(400).json({ error: 'Valid Task ID is required for updating outcome.' });
    }
    const { outcome, outcomeAuditTrail } = req.body;
    const taskQuery = mongoose.Types.ObjectId.isValid(targetId)
      ? { $or: [{ id: targetId }, { _id: targetId }] }
      : { id: targetId };
    const patch = { interviewOutcome: outcome };
    if (Array.isArray(outcomeAuditTrail) && outcomeAuditTrail.length > 0) {
      const existingDoc = await Task.findOne(taskQuery, 'outcomeAuditTrail').lean();
      const existingTrail = Array.isArray(existingDoc?.outcomeAuditTrail) ? existingDoc.outcomeAuditTrail : [];
      const merged = [...existingTrail];
      outcomeAuditTrail.forEach((entry) => {
        if (!entry) return;
        const dup = merged.some(
          (item) => item && item.at === entry.at && item.outcome === entry.outcome && item.by === entry.by
        );
        if (!dup) merged.push(entry);
      });
      patch.outcomeAuditTrail = merged;
    }
    const updated = await Task.findOneAndUpdate(taskQuery, { $set: patch }, { new: true });
    if (!updated) return res.status(404).json({ error: 'Task not found' });
    const cleanUpdated = updated.toObject ? updated.toObject() : updated;
    upsertTaskInSnapshotCache(cleanUpdated);
    broadcastRealtime('TASK_UPDATED', cleanUpdated);
    res.json(cleanUpdated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/tasks/:id', async (req, res) => {
  try {
    const targetId = req.params.id;
    const deleted = await Task.findOneAndDelete(
      getTaskIdentityQuery(targetId, mongoose.Types.ObjectId.isValid(targetId))
    );
    if (!deleted) return res.status(404).json({ error: 'Task not found' });
    removeTaskFromSnapshotCache(deleted.id || targetId, deleted._id);
    broadcastRealtime('TASK_DELETED', { id: deleted.id, _id: deleted._id });
    res.json({ success: true, id: deleted.id, _id: deleted._id, message: 'Task deleted successfully. Feedback and audit records preserved.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------- TASK ATTACHMENTS ENDPOINTS -----------------
app.post('/api/tasks/upload-attachments', upload.array('files', 10), (req, res) => {
  try {
    const files = req.files || [];
    const attachments = files.map(f => ({
      id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
      name: f.filename,
      originalName: f.originalname,
      size: f.size,
      mimeType: f.mimetype,
      path: `/api/attachments/${f.filename}`,
      uploadedAt: new Date().toISOString(),
      uploadedBy: req.body.uploadedBy || 'TSM',
    }));
    res.json({ success: true, count: attachments.length, attachments });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/attachments/:filename', (req, res) => {
  try {
    const safeFilename = path.basename(req.params.filename);
    const filePath = path.join(UPLOADS_DIR, safeFilename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Attachment file not found' });
    }

    const ext = path.extname(safeFilename).toLowerCase();
    const isDownload = req.query.download === '1' || req.query.download === 'true';
    const inlineExts = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.txt'];

    if (!isDownload && inlineExts.includes(ext)) {
      res.setHeader('Content-Disposition', 'inline');
      res.sendFile(filePath);
    } else {
      res.download(filePath, req.query.name || safeFilename);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------- TSE AVAILABILITY ENGINE -----------------
function parseDurationMinutes(dur) {
  if (!dur) return 30;
  const s = String(dur).toLowerCase();
  if (s.includes('hr') || s.includes('hour')) {
    const num = parseFloat(s) || 1;
    return Math.round(num * 60);
  }
  const match = s.match(/\d+/);
  return match ? parseInt(match[0], 10) : 30;
}

app.post('/api/tse/check-availability', async (req, res) => {
  try {
    const { tseId, interviewDateTime, duration, excludeTaskId } = req.body;
    if (!tseId || !interviewDateTime) {
      return res.json({ available: true, conflicts: [] });
    }

    const reqStart = new Date(interviewDateTime).getTime();
    if (isNaN(reqStart)) {
      return res.json({ available: true, conflicts: [] });
    }

    const durMins = parseDurationMinutes(duration);
    const reqEnd = reqStart + durMins * 60000;

    // Find active scheduled tasks for this TSE
    const tasks = await Task.find({
      status: { $ne: 'Cancelled' },
      interviewDateTime: { $exists: true, $ne: '' },
      $or: [
        { assigneeId: tseId },
        { techPerson: { $regex: new RegExp(`^${tseId}$`, 'i') } },
        { codeName: { $regex: new RegExp(`^${tseId}$`, 'i') } }
      ]
    });

    const conflicts = [];
    for (const t of tasks) {
      if (excludeTaskId && t.id === excludeTaskId) continue;
      const existStart = new Date(t.interviewDateTime).getTime();
      if (isNaN(existStart)) continue;
      const existDur = parseDurationMinutes(t.duration);
      const existEnd = existStart + existDur * 60000;

      // Overlap formula: existing_start < requested_end && existing_end > requested_start
      if (existStart < reqEnd && existEnd > reqStart) {
        conflicts.push({
          taskId: t.id,
          candidateName: t.candidateName || t.title,
          interviewDateTime: t.interviewDateTime,
          duration: t.duration || '30 mins',
          status: t.status,
          companyName: t.companyName || '',
        });
      }
    }

    res.json({ available: conflicts.length === 0, conflicts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// TM TE Unassign Endpoint
app.put('/api/tasks/:id/unassign', async (req, res) => {
  try {
    const callerRole = req.headers['x-user-role'] || req.body.currentRole || req.body.userRole;
    if (callerRole && !['tsm', 'management', 'upper_management', 'admin'].includes(callerRole.toLowerCase())) {
      return res.status(403).json({ error: 'Unauthorized: Only TM, Management, and Upper Management can unassign TEs.' });
    }

    const unassignPatch = {
      assigneeId: '',
      techPerson: 'Unassigned',
      codeName: 'Unassigned',
      techPersonId: '',
    };
    const targetId = req.params.id;
    if (!targetId || targetId === 'undefined') {
      return res.status(400).json({ error: 'Valid Task ID is required for unassign.' });
    }
    const taskQuery = mongoose.Types.ObjectId.isValid(targetId)
      ? { $or: [{ id: targetId }, { _id: targetId }] }
      : { id: targetId };
    const updated = await Task.findOneAndUpdate(
      taskQuery,
      {
        $set: unassignPatch,
        $push: {
          timeline: {
            at: new Date().toISOString().slice(0, 10),
            event: 'TE unassigned. Task ready for reassignment.',
            by: req.body.by || 'TM',
          }
        }
      },
      { returnDocument: 'after' }
    );
    if (!updated) return res.status(404).json({ error: 'Task not found' });
    const cleanUpdated = updated.toObject ? updated.toObject() : updated;
    upsertTaskInSnapshotCache(cleanUpdated);
    broadcastRealtime('TASK_UNASSIGNED', cleanUpdated);
    res.json(cleanUpdated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------- FEEDBACKS ENDPOINTS -----------------
app.get('/api/feedbacks', async (req, res) => {
  try {
    const { role, userId } = req.query;
    const [
      allFeedbacksSnapshot,
      allTasksSnapshot,
      allUsers,
      { TECH_SUPPORT_TEAM, TSE_IDS, TSM_IDS, getTseRealName, doesRecordBelongToTeam, isExternalRecord },
      { effectiveUser, effectiveTeamId },
      sagaEnabled,
    ] = await Promise.all([
      getAllFeedbacksSnapshot(),
      getAllTasksSnapshot(),
      getAllUsersSnapshot(),
      getMockData(),
      resolveRequesterContext(req),
      getCandidateSagaEnabled(),
    ]);

    const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let feedbacks = allFeedbacksSnapshot;

    if (role === 'tse' && userId) {
      const tseRegex = new RegExp(escapeRegex(userId), 'i');
      feedbacks = feedbacks.filter(
        (fb) => fb.techSupportId === userId || (fb.employeeName && tseRegex.test(String(fb.employeeName)))
      );
    } else if (role === 'marketing_sr' || role === 'recruiter') {
      if (!userId) {
        feedbacks = [];
      } else {
        const srUser = effectiveUser || allUsers.find((u) => (
          u.id === userId || u.empId === userId || u.tttNbId === userId || u.name === userId
        ));
        const userIdSet = new Set([String(userId)]);
        if (srUser) {
          if (srUser.id) userIdSet.add(String(srUser.id));
          if (srUser.empId) userIdSet.add(String(srUser.empId));
          if (srUser.tttNbId) userIdSet.add(String(srUser.tttNbId));
        }
        const namePatterns = [];
        if (srUser?.name) {
          namePatterns.push(srUser.name.trim());
          const nameParts = srUser.name.trim().split(/\s+/);
          if (nameParts.length >= 2) {
            namePatterns.push(`${nameParts[0]} ${nameParts[nameParts.length - 1]}`);
          }
        } else {
          namePatterns.push(String(userId));
        }
        const nameRegex = new RegExp(namePatterns.map(escapeRegex).join('|'), 'i');

        feedbacks = feedbacks.filter((fb) => {
          if (fb.isExternal === true) return false;
          return (
            (fb.pocId && userIdSet.has(String(fb.pocId))) ||
            (fb.assignedSrId && userIdSet.has(String(fb.assignedSrId))) ||
            (fb.recruiterName && nameRegex.test(String(fb.recruiterName))) ||
            (fb.assignedSrName && nameRegex.test(String(fb.assignedSrName)))
          );
        });
      }
    } else if (role === 'marketing_tl') {
      feedbacks = feedbacks.filter((fb) => fb.isExternal !== true);
    } else if (role === 'external_user') {
      feedbacks = feedbacks.filter((fb) => fb.isExternal === true);
    }

    const taskMap = new Map();
    allTasksSnapshot.forEach((t) => {
      if (t.id) taskMap.set(t.id, t);
    });

    feedbacks = feedbacks.map((fb) => {
      const obj = { ...fb };
      const rawTaskId = obj.taskId || (obj.id ? obj.id.replace('fb-task-', '') : '');
      const linkedTask = rawTaskId ? taskMap.get(rawTaskId) : null;

      if (linkedTask) {
        if (linkedTask.teamId) obj.teamId = linkedTask.teamId;
        if (linkedTask.teamName) obj.teamName = linkedTask.teamName;
        if (linkedTask.teamLeadId) obj.teamLeadId = linkedTask.teamLeadId;
        if (linkedTask.recruiterName) obj.recruiterName = linkedTask.recruiterName;
        if (linkedTask.assignedSrId) obj.pocId = linkedTask.assignedSrId;
        if (linkedTask.assignedSrId) obj.assignedSrId = linkedTask.assignedSrId;
        if (linkedTask.assignedSrName) obj.assignedSrName = linkedTask.assignedSrName;
        if (linkedTask.isExternal) obj.isExternal = true;
        if (linkedTask.taskSource) obj.taskSource = linkedTask.taskSource;

        const assignedName = linkedTask.techPerson || linkedTask.codeName;
        const matchingTse = TECH_SUPPORT_TEAM.find(t =>
          (assignedName && t.supportName.toLowerCase() === assignedName.toLowerCase()) ||
          (assignedName && t.employeeName.toLowerCase().includes(assignedName.toLowerCase())) ||
          (linkedTask.assigneeId && (t.id === linkedTask.assigneeId || TSE_IDS[linkedTask.assigneeId] === t.id))
        );
        if (matchingTse) {
          obj.techSupportId = matchingTse.id;
          obj.techSupport = matchingTse.supportName;
          obj.employeeName = matchingTse.employeeName;
          obj.techSupportEmail = matchingTse.email;
        } else if (linkedTask.techPersonId && linkedTask.techPersonId.startsWith('TSE-NB')) {
          obj.techSupportId = linkedTask.techPersonId;
          obj.techSupport = linkedTask.codeName || linkedTask.techPerson;
          obj.employeeName = getTseRealName(linkedTask.codeName || linkedTask.techPerson);
        }
      }

      // Enforce Samanvi Arcot & Mayuri Kate to Team Shivam
      const cand = (obj.candidateName || '').toLowerCase().trim();
      if (cand.includes('samanvi arcot') || cand.includes('mayuri kate')) {
        obj.teamId = 'team-shivam';
        obj.teamName = 'Team Shivam';
        obj.teamLeadId = 'u-1791911115518';
      }

      // Unify "Code Name Unassigned" or Harit Verma records into Abhishek (TSE-NB-001)
      if (
        obj.techSupport === 'Code Name Unassigned' ||
        obj.techSupportId === 'TSE-NB-001' ||
        (obj.employeeName && obj.employeeName.toLowerCase().includes('harit'))
      ) {
        obj.techSupport = 'Abhishek';
        obj.employeeName = 'Harit verma';
        obj.techSupportId = 'TSE-NB-001';
        obj.techSupportEmail = 'nbtech1@netbounceplacement.com';
      }

      // Sanitize identity privacy for Marketing roles: ONLY show IDs, never real names or aliases
      if (role === 'marketing_tl' || role === 'marketing_sr') {
        const safeId = obj.techSupportId || (obj.codeName && (TSE_IDS[obj.codeName] || TSM_IDS[obj.codeName])) || '';
        obj.techSupport = safeId;
        obj.employeeName = safeId;
        obj.codeName = safeId;
        obj.techSupportEmail = 'techsupport@netbounceplacement.com';
      }

      if (!sagaEnabled) {
        delete obj.candidateFeedback;
      }

      return obj;
    });

    // Strict Team Isolation Enforcement after linkedTask enrichment
    if (role === 'marketing_tl') {
      feedbacks = effectiveTeamId
        ? feedbacks.filter(fb => doesRecordBelongToTeam(fb, effectiveTeamId, allUsers, allTasksSnapshot))
        : [];
    } else if ((role === 'marketing_sr' || role === 'recruiter') && effectiveTeamId) {
      feedbacks = feedbacks.filter(fb => !isExternalRecord(fb) && doesRecordBelongToTeam(fb, effectiveTeamId, allUsers, allTasksSnapshot));
    }

    sendCompressedJson(req, res, feedbacks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Helper: Dynamically resolve TSE Code/Real Name and responsible TSM
async function resolveTseAndTsm(tseIdentifier, employeeName) {
  const { TECH_SUPPORT_TEAM, TSE_IDS, TSM_IDS } = await getMockData();

  let tseUser = null;
  if (tseIdentifier) {
    tseUser = await User.findOne({
      $or: [
        { id: tseIdentifier },
        { empId: tseIdentifier },
        { tttNbId: tseIdentifier },
        { name: tseIdentifier },
        { codeName: tseIdentifier },
      ],
    });
  }
  if (!tseUser && employeeName) {
    tseUser = await User.findOne({
      $or: [
        { name: employeeName },
        { codeName: employeeName },
        { id: employeeName },
        { empId: employeeName },
      ]
    });
  }

  const matchingTse = TECH_SUPPORT_TEAM.find(t =>
    (tseIdentifier && t.id === tseIdentifier) ||
    (tseIdentifier && TSE_IDS[tseIdentifier] === t.id) ||
    (tseIdentifier && t.supportName.toLowerCase() === tseIdentifier.toLowerCase()) ||
    (employeeName && t.employeeName.toLowerCase().includes(employeeName.toLowerCase())) ||
    (employeeName && t.supportName.toLowerCase() === employeeName.toLowerCase()) ||
    (tseUser && (t.id === tseUser.empId || t.supportName.toLowerCase() === (tseUser.codeName || tseUser.name || '').toLowerCase()))
  );

  const tseRealName = matchingTse?.employeeName || tseUser?.name || employeeName || tseIdentifier || '';
  const tseCodeName = matchingTse?.supportName || tseUser?.codeName || tseUser?.name || employeeName || 'Unassigned';
  const tseOfficialId = matchingTse?.id || tseUser?.empId || tseUser?.tttNbId || TSE_IDS[tseCodeName] || TSM_IDS[tseCodeName] || (tseIdentifier && (tseIdentifier.startsWith('TSE-NB') || tseIdentifier.startsWith('TTT-NB')) ? tseIdentifier : '') || '';
  const tseEmail = matchingTse?.email || tseUser?.email || '';

  let tsmUser = null;
  if (tseUser?.role === 'tsm') {
    tsmUser = tseUser;
  } else if (tseUser?.teamId) {
    tsmUser = await User.findOne({ role: 'tsm', teamId: tseUser.teamId });
  }
  if (!tsmUser) {
    tsmUser = await User.findOne({ role: 'tsm' });
  }
  const responsibleTsm = tsmUser?.name || 'Tech Support Manager';
  const responsibleTsmId = tsmUser?.id || 'u-tsm-01';

  return { tseUser, tseRealName, tseCodeName, tseOfficialId, tseEmail, responsibleTsm, responsibleTsmId };
}

app.post('/api/feedbacks', async (req, res) => {
  try {
    const sagaEnabled = await getCandidateSagaEnabled();
    if (!sagaEnabled) {
      return res.status(403).json({ error: 'Requested action is unavailable.' });
    }

    const callerRole = req.headers['x-user-role'] || req.body.callerRole;
    if (callerRole === 'tsm' || callerRole === 'tse') {
      return res.status(403).json({ error: 'TM is not authorized to generate candidate feedback links.' });
    }

    const feedback = new Feedback(req.body);
    await feedback.save();

    // Auto-create SLA Ticket if rating <= 3 stars with strict 24-hour SLA
    const cRating = feedback.candidateFeedback?.performanceRating || feedback.candidateFeedback?.experienceRating;
    if (cRating && Number(cRating) <= 3) {
      const existingTicket = await SlaTicket.findOne({ interviewId: feedback.id });
      if (!existingTicket) {
        const ticketId = `SLA-${Date.now()}`;
        const { tseRealName, tseCodeName, responsibleTsm, responsibleTsmId } = await resolveTseAndTsm(
          feedback.techSupportId || feedback.techSupport,
          feedback.employeeName
        );
        const deadline = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

        const slaTicket = new SlaTicket({
          id: ticketId,
          ticketNumber: `TKT-${Math.floor(1000 + Math.random() * 9000)}`,
          candidateName: feedback.candidateName || 'Candidate',
          companyName: feedback.company || 'Client',
          interviewId: feedback.id,
          techSupport: tseRealName,
          techSupportId: feedback.techSupportId || tseCodeName,
          tseCodeName,
          tseRealName,
          rating: Number(cRating),
          comments: feedback.candidateFeedback?.comments || 'Low rating logged on feedback creation.',
          slaHours: 24,
          deadline,
          responsibleTsm,
          responsibleTsmId,
          status: 'Open',
          actionTaken: '',
          resolutionDetails: '',
        });
        await slaTicket.save();
      }
    }

    upsertFeedbackInSnapshotCache(feedback);
    broadcastRealtime('FEEDBACK_CREATED', feedback);
    res.status(201).json(feedback);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Candidate Submission from Candidate SAGA Portal
app.put('/api/feedbacks/:id/candidate', async (req, res) => {
  try {
    const sagaEnabled = await getCandidateSagaEnabled();
    if (!sagaEnabled) {
      return res.status(403).json({ error: 'This form is no longer accepting responses.' });
    }

    const { performanceRating, experienceRating, comments } = req.body;
    const nowFormatted = new Date().toLocaleString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });

    const ratingNum = Number(performanceRating) || Number(experienceRating) || 5.0;

    const updateData = {
      'candidateFeedback.submitted': true,
      'candidateFeedback.performanceRating': ratingNum,
      'candidateFeedback.experienceRating': Number(experienceRating) || ratingNum,
      'candidateFeedback.comments': comments || 'Support session completed.',
      'candidateFeedback.timestamp': nowFormatted,
    };

    if (req.body.isExternal !== undefined) {
      updateData.isExternal = Boolean(req.body.isExternal);
      updateData.taskSource = req.body.taskSource || 'external';
      updateData.taskClassification = 'External';
      if (req.body.externalCreator) updateData.externalCreator = req.body.externalCreator;
      if (req.body.externalCreatorId) updateData.externalCreatorId = req.body.externalCreatorId;
    }

    const updated = await Feedback.findOneAndUpdate(
      { id: req.params.id },
      { $set: updateData },
      { new: true, upsert: true }
    );

    // Sync candidate feedback to linked Task document if applicable
    const rawTaskId = updated.taskId || (req.params.id.startsWith('fb-task-') ? req.params.id.replace('fb-task-', '') : null);
    if (rawTaskId) {
      await Task.findOneAndUpdate(
        { id: rawTaskId },
        {
          $set: {
            'candidateFeedback.submitted': true,
            'candidateFeedback.performanceRating': ratingNum,
            'candidateFeedback.experienceRating': Number(experienceRating) || ratingNum,
            'candidateFeedback.comments': comments || 'Support session completed.',
            'candidateFeedback.timestamp': nowFormatted,
          }
        }
      ).catch(() => { });
    }

    // Strict 24-Hour SLA Ticket creation if rating <= 3 stars
    if (ratingNum <= 3) {
      const existingTicket = await SlaTicket.findOne({ interviewId: req.params.id });
      if (!existingTicket) {
        const ticketId = `SLA-${Date.now()}`;
        const { tseRealName, tseCodeName, responsibleTsm, responsibleTsmId } = await resolveTseAndTsm(
          updated.techSupportId || updated.techSupport,
          updated.employeeName
        );
        const deadline = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

        const slaTicket = new SlaTicket({
          id: ticketId,
          ticketNumber: `TKT-${Math.floor(1000 + Math.random() * 9000)}`,
          candidateName: updated.candidateName || 'Candidate',
          companyName: updated.company || 'Client Assessment',
          interviewId: req.params.id,
          techSupport: tseRealName,
          techSupportId: updated.techSupportId || tseCodeName,
          tseCodeName,
          tseRealName,
          rating: ratingNum,
          comments: comments || 'Candidate reported unsatisfactory rating (3 stars or below).',
          slaHours: 24,
          deadline,
          responsibleTsm,
          responsibleTsmId,
          status: 'Open',
          actionTaken: '',
          resolutionDetails: '',
        });
        await slaTicket.save();
      }
    }

    upsertFeedbackInSnapshotCache(updated);
    broadcastRealtime('FEEDBACK_UPDATED', updated);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Marketing Review Submission
app.put('/api/feedbacks/:id/marketing', async (req, res) => {
  try {
    const callerRole = req.headers['x-user-role'] || req.body.role;
    if (callerRole === 'marketing_tl') {
      return res.status(403).json({ error: 'Marketing TL is not authorized to submit internal TE reviews.' });
    }

    const reviewData = req.body;
    const nowFormatted = new Date().toLocaleString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });

    const updateData = {
      marketingReview: {
        ...reviewData,
        reviewed: true,
        timestamp: nowFormatted,
      },
    };

    const updated = await Feedback.findOneAndUpdate(
      { id: req.params.id },
      { $set: updateData },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'Feedback record not found' });
    upsertFeedbackInSnapshotCache(updated);
    broadcastRealtime('FEEDBACK_UPDATED', updated);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------- SLA TICKETS ENDPOINTS (Milestone 6 - 24-Hour SLA) -----------------
app.get('/api/sla-tickets', async (req, res) => {
  try {
    const now = new Date();
    const { role, effectiveUser, effectiveTeamId } = await resolveRequesterContext(req);
    const tickets = await SlaTicket.find().sort({ createdAt: -1 }).lean();
    const seen = new Set();
    let unique = [];
    for (const t of tickets) {
      const obj = { ...t };
      const key = obj.interviewId || obj.candidateName?.toLowerCase().trim() || obj.id;
      if (!seen.has(key)) {
        seen.add(key);
        const isOverdue = obj.status !== 'Resolved' && Boolean(obj.deadline && new Date(obj.deadline) < now);
        obj.isOverdue = isOverdue;
        unique.push(obj);
      }
    }

    if (role && !['management', 'upper_management', 'tsm'].includes(role)) {
      const { filterAuthorizedData } = await getMockData();
      const [allUsers, allTasks, allFeedbacks] = await Promise.all([
        User.find({}, 'id _id empId tttNbId name email role teamId teamName teamLeadId').lean(),
        Task.find({}, 'id teamId teamName teamLeadId assignedSrId pocId createdById assignedSrName recruiterName candidateName isExternal taskSource').lean(),
        Feedback.find({}, 'id taskId teamId teamName teamLeadId pocId assignedSrId recruiterName assignedSrName candidateName isExternal taskSource').lean(),
      ]);
      const fbMap = new Map(allFeedbacks.map(f => [String(f.id), f]));
      const enriched = unique.map(ticket => {
        const fb = ticket.interviewId ? fbMap.get(String(ticket.interviewId)) : null;
        return {
          ...ticket,
          taskId: ticket.taskId || fb?.taskId || (ticket.interviewId && String(ticket.interviewId).startsWith('fb-task-') ? String(ticket.interviewId).replace('fb-task-', '') : undefined),
          teamId: ticket.teamId || fb?.teamId,
          teamName: ticket.teamName || fb?.teamName,
          teamLeadId: ticket.teamLeadId || fb?.teamLeadId,
          assignedSrId: ticket.assignedSrId || fb?.assignedSrId || fb?.pocId,
          pocId: ticket.pocId || fb?.pocId,
          recruiterName: ticket.recruiterName || fb?.recruiterName,
          assignedSrName: ticket.assignedSrName || fb?.assignedSrName,
          isExternal: ticket.isExternal ?? fb?.isExternal,
          taskSource: ticket.taskSource || fb?.taskSource,
        };
      });
      unique = filterAuthorizedData(
        enriched,
        effectiveUser || { role, teamId: effectiveTeamId },
        role,
        allUsers,
        allTasks
      );
    }

    res.json(unique);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sla-tickets', async (req, res) => {
  try {
    const data = req.body;
    if (data.interviewId) {
      const existing = await SlaTicket.findOne({ interviewId: data.interviewId });
      if (existing) return res.status(200).json(existing);
    }

    const ticketId = data.id || `SLA-${Date.now()}`;
    const deadline = data.deadline || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const newTicket = new SlaTicket({
      ...data,
      id: ticketId,
      ticketNumber: data.ticketNumber || `TKT-${Math.floor(1000 + Math.random() * 9000)}`,
      slaHours: 24,
      deadline,
    });
    await newTicket.save();
    res.status(201).json(newTicket);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/sla-tickets/:id', async (req, res) => {
  try {
    const patch = { ...req.body };
    if (patch.status === 'Resolved') {
      patch.isOverdue = false;
    }
    const updated = await SlaTicket.findOneAndUpdate(
      { id: req.params.id },
      { $set: patch },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'SLA Ticket not found' });
    invalidateTasksCache();
    const cleanUpdated = updated.toObject ? updated.toObject() : updated;
    broadcastRealtime('TASK_UPDATED', cleanUpdated);
    res.json(cleanUpdated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/sla-tickets/:id', async (req, res) => {
  try {
    const deleted = await SlaTicket.findOneAndDelete({ id: req.params.id });
    if (!deleted) return res.status(404).json({ error: 'SLA Ticket not found' });
    res.json({ message: 'Deleted SLA Ticket', id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// AI DIRECT DATABASE QUERY ENDPOINT (/api/ai/ask)
// -------------------------------------------------------------
app.post('/api/ai/ask', async (req, res) => {
  try {
    const { query, conversationHistory = [], currentRole, currentUser } = req.body;
    if (!query) return res.status(400).json({ error: 'Query is required' });

    const { role: reqRole, effectiveUser, effectiveTeamId } = await resolveRequesterContext(req, { currentRole, currentUser });
    const { filterAuthorizedData, resolveMarketingTeamId, roleIsMarketing } = await getMockData();

    // 1. Fetch live records straight from MongoDB Atlas
    const [rawTasks, rawFeedbacks, rawUsers] = await Promise.all([
      Task.find().lean(),
      Feedback.find().lean(),
      User.find().lean(),
    ]);

    const normalizedUsers = rawUsers.map(u => ({ ...u, id: u.id || String(u._id) }));

    // Strictly scope AI database snapshot to the caller's role & team (prevents Shivam <-> Mukesh or external leaks via AI)
    const canSeeAll = !reqRole || reqRole === 'management' || reqRole === 'upper_management' || reqRole === 'tsm';
    const tasks = canSeeAll
      ? rawTasks
      : filterAuthorizedData(rawTasks, effectiveUser, reqRole, normalizedUsers, rawTasks);
    const feedbacks = canSeeAll
      ? rawFeedbacks
      : filterAuthorizedData(rawFeedbacks, effectiveUser, reqRole, normalizedUsers, rawTasks);
    const users = (roleIsMarketing(reqRole) && effectiveTeamId)
      ? normalizedUsers.filter(u => (u.role === 'marketing_tl' || u.role === 'marketing_sr') ? resolveMarketingTeamId(u) === effectiveTeamId : true)
      : normalizedUsers;

    // 2. Aggregate statistics
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(t => t.status === 'Done').length;
    const pendingTasks = tasks.filter(t => t.status === 'Pending').length;
    const rescheduleTasks = tasks.filter(t => t.status === 'Reschedule').length;
    const cancelTasks = tasks.filter(t => t.status === 'Cancel').length;
    const notPossibleTasks = tasks.filter(t => t.status === 'Not Possible').length;
    const totalUsers = users.length;

    // TSE stats
    const tseBreakdown = {};
    tasks.forEach(t => {
      const name = t.techPerson || 'Unassigned';
      if (!tseBreakdown[name]) tseBreakdown[name] = { total: 0, done: 0, pending: 0, other: 0 };
      tseBreakdown[name].total += 1;
      if (t.status === 'Done') tseBreakdown[name].done += 1;
      else if (t.status === 'Pending') tseBreakdown[name].pending += 1;
      else tseBreakdown[name].other += 1;
    });

    // Feedback stats
    const totalFeedbacks = feedbacks.length;
    const submittedFeedbacks = feedbacks.filter(f => f.candidateFeedback?.submitted).length;
    const pendingFeedbacks = totalFeedbacks - submittedFeedbacks;
    const reviewedTseCount = feedbacks.filter(f => f.marketingReview?.reviewed).length;

    // Team breakdown (scoped)
    const mukeshTasks = tasks.filter(t => (t.teamName || '').toLowerCase().includes('mukesh')).length;
    const shivamTasks = tasks.filter(t => (t.teamName || '').toLowerCase().includes('shivam')).length;
    const teamBreakdownLine = canSeeAll
      ? `• Tasks by Team: Team Mukesh: ${mukeshTasks} | Team Shivam: ${shivamTasks}`
      : (effectiveTeamId === 'team-shivam'
        ? `• Scoped Team Tasks (Team Shivam): ${shivamTasks}`
        : effectiveTeamId === 'team-mukesh'
          ? `• Scoped Team Tasks (Team Mukesh): ${mukeshTasks}`
          : `• Scoped Tasks: ${totalTasks}`);

    const hideRealTeIdentity = roleIsMarketing(reqRole);
    const visibleRoster = users
      .filter(u => !(hideRealTeIdentity && (u.role === 'tse' || u.role === 'tsm')))
      .map(u => `  - ${u.name} (Role: ${u.role}, Dept: ${u.dept || 'Operations'}, ID: ${u.empId || u.tttNbId || u.id})`)
      .join('\n');

    // Construct live MongoDB Atlas Snapshot
    const dbSnapshot = `
--- LIVE MONGODB ATLAS DATABASE SNAPSHOT (Cluster: TTT-Database, Mumbai ap-south-1) ---
• Total Visible Members: ${totalUsers} active members in scope.
• Team Roster Members:
${visibleRoster}
• Total Tasks in Scope: ${totalTasks}
  - Done: ${completedTasks} | Pending: ${pendingTasks} | Reschedule: ${rescheduleTasks} | Cancel: ${cancelTasks} | Not Possible: ${notPossibleTasks}
${teamBreakdownLine}
• TE Task Breakdown:
${Object.entries(tseBreakdown).map(([name, s]) => `  - ${name}: Total ${s.total} (Done: ${s.done}, Pending: ${s.pending}, Other: ${s.other})`).join('\n')}
• Feedback & Evaluations:
  - Total Sessions: ${totalFeedbacks} | Candidate Submitted: ${submittedFeedbacks} | Pending Candidate: ${pendingFeedbacks}
  - Marketing TE Reviews Completed: ${reviewedTseCount}
• Sample Recent Tasks:
${tasks.slice(0, 15).map(t => `  - [${t.date}] Candidate: ${t.candidateName || 'N/A'} | TE: ${t.techPerson} | Company: ${t.companyName || t.company} | Type: ${t.taskType} | Status: ${t.status}${t.remark ? ` | Remark: ${t.remark}` : ''}`).join('\n')}
• Sample Feedback Records:
${feedbacks.slice(0, 10).map(f => `  - Candidate: ${f.candidateName} | TE: ${f.techSupport} (${f.techSupportId}) | Recruiter: ${f.recruiterName} (${f.teamName}) | Submitted: ${f.candidateFeedback?.submitted ? 'YES (Rating: ' + (f.candidateFeedback.performanceRating || 5) + '/5)' : 'NO (Pending)'}`).join('\n')}
----------------------------------------------------------------------------------------`;

    const apiKey = process.env.VITE_GROQ_API_KEY || process.env.GROQ_API_KEY || '';
    const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

    const qLower = (query || '').toLowerCase();
    if (
      qLower.includes('kaise bane') ||
      qLower.includes('kisne banaya') ||
      qLower.includes('who made') ||
      qLower.includes('who created') ||
      qLower.includes('who designed') ||
      qLower.includes('who built') ||
      qLower.includes('neural schema') ||
      qLower.includes('your creator') ||
      qLower.includes('your architecture') ||
      qLower.includes('how were you made') ||
      qLower.includes('how were you built') ||
      qLower.includes('how were you designed')
    ) {
      return res.json({
        answer: 'My neural schema and operational architecture have been designed and engineered by Shashank for the NetBounce Operations Platform.',
        model: 'nb-ai-core',
      });
    }

    const systemPrompt = `You are "NB AI", an advanced, highly intelligent conversational AI assistant (like ChatGPT), equipped with live real-time access to the NetBounce Operations database (MongoDB Atlas - Mumbai Cluster).

${dbSnapshot}

Operational Directives:
1. Conversational Intelligence (Like ChatGPT): You possess vast general intelligence across all domains—science, Mars, astronomy, general knowledge, business strategy, coding, and drafting communications. When asked general questions (e.g. "tell me about mars", "write an email", "what is photosynthesis"), answer naturally, thoroughly, and intelligently just like ChatGPT. DO NOT mention NetBounce or database metrics, and DO NOT add any preamble headers (like "NB AI – live connection...") when answering general, unrelated questions.
2. Answering NetBounce & Dashboard Inquiries: When the user asks about the NetBounce dashboard, team members, tasks, interviews, or ratings, answer PRECISELY and SPECIFICALLY to what was asked. DO NOT output a broad copy-paste dashboard template or dump all metrics. Answer only the exact question asked using the live MongoDB database snapshot above. For example, if asked "How many members are there?", answer "There are currently 19 active members in the roster." without reciting unrelated clear rates or overdue counts.
3. Identity & Neural Architecture: If asked who built, created, or designed you or about your neural schema (in English, Hindi, or any language), answer strictly in English:
   "My neural schema and operational architecture have been designed and engineered by Shashank for the NetBounce Operations Platform."
4. Tone & Salutation: NEVER use "Sir" or "Ma'am" under any circumstances. Address the user directly by name or friendly, polished professional tone.
5. Language: Always answer in English. Do not use Hindi or Hinglish.
6. Clean Formatting: Never use markdown asterisks (never use ** around words or bolding). Write in clean, legible text. Use neat bullet points (•) and line breaks when presenting multiple points.
7. Identity: Identify yourself as "NB AI".`;

    const messages = [
      { role: 'system', content: systemPrompt },
      ...conversationHistory.slice(-6).map(m => ({
        role: m.sender === 'user' ? 'user' : 'assistant',
        content: m.text,
      })),
      { role: 'user', content: query },
    ];

    let answer = 'No response generated.';
    try {
      const groqRes = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: 'openai/gpt-oss-120b',
          messages,
          temperature: 0.6,
          max_tokens: 800,
        }),
      });

      if (groqRes.ok) {
        const data = await groqRes.json();
        answer = data.choices?.[0]?.message?.content || answer;
      } else {
        const fallbackRes = await fetch(GROQ_API_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: 'openai/gpt-oss-20b',
            messages,
            temperature: 0.6,
            max_tokens: 800,
          }),
        });
        if (fallbackRes.ok) {
          const fbData = await fallbackRes.json();
          answer = fbData.choices?.[0]?.message?.content || answer;
        }
      }
    } catch (apiErr) {
      console.warn('Groq fetch error in backend:', apiErr);
    }

    res.json({
      answer,
      source: 'mongodb_atlas',
      database: 'TTT-Database',
      region: 'ap-south-1 (Mumbai)',
      totalTasks,
      totalFeedbacks,
    });
  } catch (err) {
    console.error('AI DB query error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ----------------- FEATURE FLAGS & MIRAGE SECURITY ENDPOINTS -----------------
app.get('/api/feature-flags', async (req, res) => {
  try {
    const candidate_saga_enabled = await getCandidateSagaEnabled();
    res.json({ candidate_saga_enabled });
  } catch (err) {
    res.json({ candidate_saga_enabled: true });
  }
});

// Public read endpoint for Candidate Saga form validation
app.get('/api/feedbacks/public/:id', async (req, res) => {
  try {
    const sagaEnabled = await getCandidateSagaEnabled();
    if (!sagaEnabled) {
      return res.status(404).json({ error: 'Not found' });
    }
    const fb = await Feedback.findOne({ id: req.params.id }).lean();
    res.json({ enabled: true, feedback: fb || null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Layer 1: Verify Secret Trigger via AI
app.post('/api/mirage/verify-trigger', async (req, res) => {
  try {
    const { phrase } = req.body || {};
    const actor = await resolveMirageActor(req);

    // Non-authorized users or empty phrase: silently return matched:false so AI answers normally
    if (!actor || !phrase || typeof phrase !== 'string') {
      return res.json({ matched: false });
    }

    const rateKey = `trigger:${actor.id}:${req.ip}`;
    const rl = checkMirageRateLimit(rateKey, 10, 5 * 60 * 1000);
    if (!rl.allowed) {
      return res.json({ matched: false });
    }

    const isValidTrigger = verifyMirageSecretHash(phrase, MIRAGE_TRIGGER_HASH);
    if (!isValidTrigger) {
      // Do NOT record normal AI conversation queries in audit logs; return matched:false cleanly
      return res.json({ matched: false });
    }

    resetMirageRateLimit(rateKey);
    const triggerNonce = crypto.randomBytes(24).toString('hex');
    const expiresAt = Date.now() + 2 * 60 * 1000; // 2 mins to enter Layer 2 password
    const triggerToken = signMiragePayload({
      nonce: triggerNonce,
      userId: actor.id,
      role: actor.role,
      exp: expiresAt,
    });
    mirageTriggerTokens.set(triggerToken, { userId: actor.id, expiresAt });

    await writeMirageAudit({
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'TRIGGER_VERIFIED',
      success: true,
      details: 'Layer 1 trigger verified for Mirage verification dialog.',
      ip: req.ip,
    });

    res.json({ matched: true, triggerToken });
  } catch (err) {
    res.json({ matched: false });
  }
});

// Layer 2: Verify Secondary Password & Unlock Mirage Session
app.post('/api/mirage/unlock', async (req, res) => {
  try {
    const { triggerToken, password } = req.body || {};
    const actor = await resolveMirageActor(req);

    if (!actor) {
      await writeMirageAudit({
        actorId: String(req.headers['x-user-id'] || 'unknown'),
        actorName: 'Unauthorized User',
        actorRole: String(req.headers['x-user-role'] || 'unknown'),
        action: 'UNLOCK_DENIED',
        success: false,
        details: 'Unauthorized role attempted to access Mirage.',
        ip: req.ip,
      });
      return res.status(403).json({ error: 'Access denied. Mirage is restricted to authorized users only.' });
    }

    const rateKey = `unlock:${actor.id}:${req.ip}`;
    const rl = checkMirageRateLimit(rateKey, 5, 5 * 60 * 1000);
    if (!rl.allowed) {
      await writeMirageAudit({
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'UNLOCK_RATE_LIMITED',
        success: false,
        details: `Rate limit exceeded. Cooldown active (${rl.retryAfterSec}s).`,
        ip: req.ip,
      });
      return res.status(429).json({
        error: `Too many failed attempts. Try again in ${rl.retryAfterSec} seconds.`,
      });
    }

    if (!password || !String(password).trim()) {
      return res.status(400).json({ error: 'Please enter your secondary security password.' });
    }

    // Verify Layer 1 trigger token
    const decodedTrigger = verifyMirageSignedToken(triggerToken);
    if (
      !decodedTrigger ||
      decodedTrigger.userId !== actor.id ||
      decodedTrigger.role !== actor.role ||
      Date.now() > decodedTrigger.exp
    ) {
      return res.status(401).json({ error: 'Security verification session expired. Re-initiate trigger via AI.' });
    }

    const isValidPassword = verifyMirageSecretHash(String(password), MIRAGE_PASSWORD_HASH);
    if (!isValidPassword) {
      recordMirageFailure(rateKey, 5, 5 * 60 * 1000);
      await writeMirageAudit({
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'UNLOCK_FAILED',
        success: false,
        details: 'Incorrect secondary security password entered.',
        ip: req.ip,
      });
      return res.status(401).json({ error: 'Access denied. Invalid secondary security password.' });
    }

    // Consume trigger token & reset failed counter
    mirageTriggerTokens.delete(triggerToken);
    resetMirageRateLimit(rateKey);

    const now = Date.now();
    const expiresAt = now + MIRAGE_SESSION_TTL_MS;
    const mirageToken = signMiragePayload({
      sid: crypto.randomBytes(16).toString('hex'),
      userId: actor.id,
      role: actor.role,
      iat: now,
      exp: expiresAt,
    });

    mirageActiveSessions.set(mirageToken, {
      userId: actor.id,
      name: actor.name,
      role: actor.role,
      lastActivity: now,
      expiresAt,
    });

    await writeMirageAudit({
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'UNLOCK_SUCCESS',
      success: true,
      details: 'Two-layer Mirage authentication succeeded.',
      ip: req.ip,
    });

    const candidate_saga_enabled = await getCandidateSagaEnabled();

    res.json({
      unlocked: true,
      mirageToken,
      expiresAt,
      ttlMs: MIRAGE_SESSION_TTL_MS,
      candidate_saga_enabled,
    });
  } catch (err) {
    res.status(500).json({ error: 'Security verification failed.' });
  }
});

// Keep active Mirage session alive on authorized interaction
app.post('/api/mirage/heartbeat', requireMirageSession, async (req, res) => {
  const candidate_saga_enabled = await getCandidateSagaEnabled();
  res.json({
    unlocked: true,
    expiresAt: req.mirageSession.expiresAt,
    ttlMs: MIRAGE_SESSION_TTL_MS,
    candidate_saga_enabled,
  });
});

// Manually lock Mirage session (NEVER modifies candidate_saga_enabled!)
app.post('/api/mirage/lock', async (req, res) => {
  try {
    const token = req.headers['x-mirage-token'] || req.body?.mirageToken;
    const actor = await resolveMirageActor(req);
    if (token) {
      mirageActiveSessions.delete(token);
      mirageRevokedTokens.add(token);
    }
    if (actor) {
      await writeMirageAudit({
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'MIRAGE_LOCKED',
        success: true,
        details: 'Mirage panel manually locked.',
        ip: req.ip,
      });
    }
    res.json({ locked: true });
  } catch (err) {
    res.json({ locked: true });
  }
});

// Toggle Candidate Saga Global Feature Flag (Persistent + Real-Time Broadcast)
app.put('/api/mirage/feature-flag', requireMirageSession, async (req, res) => {
  try {
    const { feature, enabled } = req.body || {};
    if (feature && feature !== 'candidate_saga_enabled') {
      return res.status(400).json({ error: 'Unsupported feature key.' });
    }
    if (typeof enabled !== 'boolean') {
      return res.status(400).json({ error: 'Boolean enabled state is required.' });
    }

    const previousState = await getCandidateSagaEnabled();

    await SystemConfig.findOneAndUpdate(
      { key: 'candidate_saga_enabled' },
      {
        $set: {
          key: 'candidate_saga_enabled',
          value: enabled,
          updatedById: req.mirageActor.id,
          updatedByName: req.mirageActor.name,
          updatedByRole: req.mirageActor.role,
        },
      },
      { returnDocument: 'after', upsert: true }
    );

    _candidateSagaCache = { value: enabled, timestamp: Date.now() };
    invalidateTasksCache();
    invalidateFeedbacksCache();

    await writeMirageAudit({
      actorId: req.mirageActor.id,
      actorName: req.mirageActor.name,
      actorRole: req.mirageActor.role,
      action: enabled ? 'CANDIDATE_SAGA_ENABLED' : 'CANDIDATE_SAGA_DISABLED',
      previousState,
      newState: enabled,
      success: true,
      details: `Candidate Saga globally switched ${enabled ? 'ON' : 'OFF'}. All data preserved.`,
      ip: req.ip,
    });

    broadcastRealtime('FEATURE_FLAG_UPDATED', {
      candidate_saga_enabled: enabled,
      updatedAt: Date.now(),
    });

    res.json({
      success: true,
      candidate_saga_enabled: enabled,
      previousState,
      expiresAt: req.mirageSession.expiresAt,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update global feature setting.' });
  }
});

// View Mirage Security Audit Logs
app.get('/api/mirage/audit-logs', requireMirageSession, async (req, res) => {
  try {
    const logs = await MirageAuditLog.find().sort({ createdAt: -1 }).limit(100).lean();
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch audit logs.' });
  }
});

// -------------------------------------------------------------
// NBChats — In-App Chat (messages in MongoDB, files on disk)
// -------------------------------------------------------------
const ChatMessageSchema = new mongoose.Schema({
  conversationId: { type: String, required: true, index: true },
  groupId: { type: String, index: true },
  senderId: { type: String, required: true },
  receiverId: { type: String, required: true },
  kind: { type: String, enum: ['text', 'file'], default: 'text' },
  text: { type: String, default: '' },
  fileName: { type: String, default: '' },
  filePath: { type: String, default: '' },
  fileSize: { type: Number, default: 0 },
  fileMime: { type: String, default: '' },
  readBy: { type: [String], default: [] },
}, { timestamps: true });

const ChatPresenceSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true },
  lastSeen: { type: Date, default: Date.now },
  typingWith: { type: String, default: '' },
}, { timestamps: true });

const ChatMessage = mongoose.model('ChatMessage', ChatMessageSchema);
const ChatPresence = mongoose.model('ChatPresence', ChatPresenceSchema);

const chatConversationId = (a, b) => [String(a), String(b)].sort().join('__');

// Chat-only uploads: images, docs, slides (NO video). 10MB per file.
const chatStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const baseName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    cb(null, `chat-${Date.now()}-${Math.random().toString(36).substring(2, 8)}-${baseName}${ext}`);
  },
});
const chatUpload = multer({
  storage: chatStorage,
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = ['.jpg', '.jpeg', '.png', '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.csv', '.txt'];
    if (allowedExts.includes(ext)) return cb(null, true);
    cb(new Error('File type not allowed for chat. Supported: JPG, PNG, PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, CSV, TXT.'));
  },
});

const cleanChatMessage = (m) => ({
  id: String(m._id),
  conversationId: m.conversationId,
  groupId: m.groupId || '',
  senderId: m.senderId,
  receiverId: m.receiverId,
  kind: m.kind,
  text: m.text,
  fileName: m.fileName,
  filePath: m.filePath,
  fileSize: m.fileSize,
  fileMime: m.fileMime,
  readBy: m.readBy || [],
  createdAt: m.createdAt,
});

app.get('/api/chat-files/:filename', (req, res) => {
  try {
    const safeFilename = path.basename(req.params.filename);
    if (!safeFilename.startsWith('chat-')) return res.status(404).json({ error: 'File not found' });
    const filePath = path.join(UPLOADS_DIR, safeFilename);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File not found' });
    const ext = path.extname(safeFilename).toLowerCase();
    const inlineExts = ['.pdf', '.png', '.jpg', '.jpeg', '.txt'];
    if (inlineExts.includes(ext) && req.query.download !== '1') {
      res.setHeader('Content-Disposition', 'inline');
      return res.sendFile(filePath);
    }
    res.download(filePath, req.query.name || safeFilename);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Presence heartbeat (online status + typing flag)
app.post('/api/chats/presence', async (req, res) => {
  try {
    const { userId, typingWith } = req.body || {};
    if (!userId) return res.status(400).json({ error: 'userId required' });
    const update = { lastSeen: new Date() };
    if (typeof typingWith === 'string') update.typingWith = typingWith;
    const previous = await ChatPresence.findOneAndUpdate(
      { userId },
      update,
      { upsert: true, new: false }
    );
    const previousTyping = previous?.typingWith || '';
    const typingChanged = typeof typingWith === 'string' && previousTyping !== typingWith;
    const wasOffline = !previous || Date.now() - new Date(previous.lastSeen).getTime() >= 90000;
    if (wasOffline || typingChanged) {
      broadcastRealtime('CHAT_PRESENCE', {
        userId,
        typingWith: update.typingWith ?? previousTyping,
      });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Presence snapshot for online status / typing indicators
app.get('/api/chats/presence', async (req, res) => {
  try {
    const presences = await ChatPresence.find().lean();
    res.json(presences.map(p => ({
      userId: p.userId,
      lastSeen: p.lastSeen,
      typingWith: p.typingWith || '',
    })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Messages between two users
app.get('/api/chats/messages', async (req, res) => {
  try {
    const { userId, with: otherId } = req.query;
    if (!userId || !otherId) return res.status(400).json({ error: 'userId and with required' });
    const conversationId = chatConversationId(userId, otherId);
    const messages = await ChatMessage.find({ conversationId }).sort({ createdAt: 1 }).limit(500).lean();
    res.json(messages.map(cleanChatMessage));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Send text message
app.post('/api/chats/messages', async (req, res) => {
  try {
    const { senderId, receiverId, text } = req.body || {};
    if (!senderId || !receiverId || !String(text || '').trim()) {
      return res.status(400).json({ error: 'senderId, receiverId and text required' });
    }
    const message = await ChatMessage.create({
      conversationId: chatConversationId(senderId, receiverId),
      senderId: String(senderId),
      receiverId: String(receiverId),
      kind: 'text',
      text: String(text).trim().slice(0, 4000),
      readBy: [String(senderId)],
    });
    broadcastRealtime('CHAT_MESSAGE', { conversationId: message.conversationId, senderId: message.senderId, receiverId: message.receiverId });
    res.json(cleanChatMessage(message));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Send file message
app.post('/api/chats/upload', chatUpload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'file required' });
    const { senderId, receiverId } = req.body || {};
    if (!senderId || !receiverId) return res.status(400).json({ error: 'senderId and receiverId required' });
    const message = await ChatMessage.create({
      conversationId: chatConversationId(senderId, receiverId),
      senderId: String(senderId),
      receiverId: String(receiverId),
      kind: 'file',
      fileName: req.file.originalname,
      filePath: `/api/chat-files/${req.file.filename}`,
      fileSize: req.file.size,
      fileMime: req.file.mimetype,
      readBy: [String(senderId)],
    });
    broadcastRealtime('CHAT_MESSAGE', { conversationId: message.conversationId, senderId: message.senderId, receiverId: message.receiverId });
    res.json(cleanChatMessage(message));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mark conversation as read by a user
app.post('/api/chats/read', async (req, res) => {
  try {
    const { userId, with: otherId } = req.body || {};
    if (!userId || !otherId) return res.status(400).json({ error: 'userId and with required' });
    const conversationId = chatConversationId(userId, otherId);
    const result = await ChatMessage.updateMany(
      { conversationId, senderId: String(otherId), readBy: { $ne: String(userId) } },
      { $addToSet: { readBy: String(userId) } }
    );
    if (result.modifiedCount > 0) {
      broadcastRealtime('CHAT_READ', { conversationId, readerId: String(userId) });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Left-panel conversation list for a user (last message + unread count)
app.get('/api/chats/conversations', async (req, res) => {
  try {
    const userId = String(req.query.userId || '');
    if (!userId) return res.status(400).json({ error: 'userId required' });
    const messages = await ChatMessage.find({ groupId: { $exists: false }, $or: [{ senderId: userId }, { receiverId: userId }] })
      .sort({ createdAt: -1 }).limit(1000).lean();
    const byConv = new Map();
    messages.forEach(m => {
      if (!byConv.has(m.conversationId)) byConv.set(m.conversationId, { lastMessage: m, recentMessages: [] });
      byConv.get(m.conversationId).recentMessages.push(m);
    });
    const unreadRows = byConv.size
      ? await ChatMessage.aggregate([
        {
          $match: {
            conversationId: { $in: [...byConv.keys()] },
            groupId: { $exists: false },
            receiverId: userId,
            senderId: { $ne: userId },
            readBy: { $ne: userId },
          },
        },
        { $group: { _id: '$conversationId', count: { $sum: 1 } } },
      ])
      : [];
    const unreadByConversation = new Map(unreadRows.map(row => [String(row._id), row.count]));
    const result = [];
    for (const [conversationId, entry] of byConv.entries()) {
      const last = entry.lastMessage;
      const otherId = last.senderId === userId ? last.receiverId : last.senderId;
      result.push({
        conversationId,
        otherUserId: otherId,
        lastMessage: cleanChatMessage(last),
        recentMessages: entry.recentMessages.slice(0, 20).map(cleanChatMessage),
        unreadCount: unreadByConversation.get(conversationId) || 0,
      });
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Live monitor: ALL conversations (for management / upper management / marketing TL)
app.get('/api/chats/monitor', async (req, res) => {
  try {
    const messages = await ChatMessage.find({ groupId: { $exists: false } }).sort({ createdAt: -1 }).limit(2000).lean();
    const byConv = new Map();
    messages.forEach(m => {
      if (!byConv.has(m.conversationId)) byConv.set(m.conversationId, m);
    });
    const result = [];
    for (const [conversationId, last] of byConv.entries()) {
      result.push({
        conversationId,
        participants: conversationId.split('__'),
        lastMessage: cleanChatMessage(last),
      });
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Messages of any conversation (monitor view)
app.get('/api/chats/monitor/:conversationId', async (req, res) => {
  try {
    const conversationId = String(req.params.conversationId);
    if (!conversationId.includes('__')) return res.status(400).json({ error: 'invalid conversationId' });
    const messages = await ChatMessage.find({ conversationId }).sort({ createdAt: 1 }).limit(500).lean();
    res.json(messages.map(cleanChatMessage));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// NBChats Groups — Management-created group chats
// Group messages live in ChatMessage with groupId set;
// 1-on-1 messages have no groupId field.
// -------------------------------------------------------------
const ChatGroupSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  pfpPath: { type: String, default: '' },
  createdById: { type: String, required: true },
  members: { type: [String], default: [] },
}, { timestamps: true });

const ChatGroup = mongoose.model('ChatGroup', ChatGroupSchema);

const groupConversationId = (groupId) => `group__${groupId}`;
const canManageGroups = (user) => !!user && ['management', 'upper_management'].includes(user.role);

const requireGroupManager = async (req, res, next) => {
  try {
    const { effectiveUser } = await resolveRequesterContext(req);
    if (!canManageGroups(effectiveUser)) {
      return res.status(403).json({ error: 'Only Management / Upper Management can manage groups' });
    }
    req.groupManager = effectiveUser;
    next();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

const cleanChatGroup = (g) => ({
  id: String(g._id),
  name: g.name,
  pfpPath: g.pfpPath || '',
  createdById: g.createdById,
  members: (g.members || []).map(String),
  memberCount: (g.members || []).length,
  createdAt: g.createdAt,
  updatedAt: g.updatedAt,
});

// List groups: managers see all, others see only groups they belong to
app.get('/api/chats/groups', async (req, res) => {
  try {
    const { effectiveUser } = await resolveRequesterContext(req);
    const filter = canManageGroups(effectiveUser)
      ? {}
      : { members: String(req.query.userId || '') };
    const groups = await ChatGroup.find(filter).sort({ updatedAt: -1 }).lean();
    const userId = String(req.query.userId || '');
    const groupIds = groups.map(group => String(group._id));
    const recentMessages = groupIds.length
      ? await ChatMessage.find({ groupId: { $in: groupIds } }).sort({ createdAt: -1 }).limit(500).lean()
      : [];
    const messagesByGroup = new Map();
    recentMessages.forEach(message => {
      const groupId = String(message.groupId);
      if (!messagesByGroup.has(groupId)) messagesByGroup.set(groupId, []);
      messagesByGroup.get(groupId).push(message);
    });
    const unreadRows = groupIds.length
      ? await ChatMessage.aggregate([
        {
          $match: {
            groupId: { $in: groupIds },
            senderId: { $ne: userId },
            readBy: { $ne: userId },
          },
        },
        { $group: { _id: '$groupId', count: { $sum: 1 } } },
      ])
      : [];
    const unreadByGroup = new Map(unreadRows.map(row => [String(row._id), row.count]));
    res.json(groups.map(group => {
      const groupId = String(group._id);
      const messages = messagesByGroup.get(groupId) || [];
      const isMember = (group.members || []).map(String).includes(userId);
      return {
        ...cleanChatGroup(group),
        lastMessage: messages[0] ? cleanChatMessage(messages[0]) : null,
        recentMessages: messages.slice(0, 20).map(cleanChatMessage),
        unreadCount: isMember ? (unreadByGroup.get(groupId) || 0) : 0,
      };
    }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create group (Management / Upper Management only)
app.post('/api/chats/groups', requireGroupManager, async (req, res) => {
  try {
    const { name, memberIds } = req.body || {};
    if (!String(name || '').trim()) return res.status(400).json({ error: 'Group name required' });
    const creatorId = String(req.groupManager.id || req.groupManager._id || '');
    const members = [...new Set(
      [creatorId, ...(Array.isArray(memberIds) ? memberIds.map(String) : [])].filter(Boolean)
    )];
    const group = await ChatGroup.create({
      name: String(name).trim().slice(0, 120),
      createdById: creatorId,
      members,
    });
    broadcastRealtime('CHAT_GROUPS', { action: 'created', groupId: String(group._id) });
    res.json(cleanChatGroup(group));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Set group profile picture (JPG/PNG only)
app.post('/api/chats/groups/:id/pfp', requireGroupManager, chatUpload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'file required' });
    const ext = path.extname(req.file.originalname).toLowerCase();
    if (!['.jpg', '.jpeg', '.png'].includes(ext)) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Only JPG/PNG images allowed for group profile picture' });
    }
    const group = await ChatGroup.findById(req.params.id);
    if (!group) {
      fs.unlink(req.file.path, () => {});
      return res.status(404).json({ error: 'Group not found' });
    }
    group.pfpPath = `/api/chat-files/${req.file.filename}`;
    await group.save();
    broadcastRealtime('CHAT_GROUPS', { action: 'updated', groupId: String(group._id) });
    res.json({ success: true, pfpPath: group.pfpPath });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add member
app.post('/api/chats/groups/:id/members', requireGroupManager, async (req, res) => {
  try {
    const { memberId } = req.body || {};
    if (!memberId) return res.status(400).json({ error: 'memberId required' });
    const group = await ChatGroup.findById(req.params.id);
    if (!group) return res.status(404).json({ error: 'Group not found' });
    await ChatGroup.updateOne({ _id: group._id }, { $addToSet: { members: String(memberId) } });
    broadcastRealtime('CHAT_GROUPS', { action: 'updated', groupId: String(group._id) });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Remove member
app.delete('/api/chats/groups/:id/members/:memberId', requireGroupManager, async (req, res) => {
  try {
    const group = await ChatGroup.findById(req.params.id);
    if (!group) return res.status(404).json({ error: 'Group not found' });
    await ChatGroup.updateOne({ _id: group._id }, { $pull: { members: String(req.params.memberId) } });
    broadcastRealtime('CHAT_GROUPS', { action: 'updated', groupId: String(group._id) });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete group + its messages
app.delete('/api/chats/groups/:id', requireGroupManager, async (req, res) => {
  try {
    const group = await ChatGroup.findById(req.params.id);
    if (!group) return res.status(404).json({ error: 'Group not found' });
    await ChatMessage.deleteMany({ groupId: String(group._id) });
    await ChatGroup.deleteOne({ _id: group._id });
    broadcastRealtime('CHAT_GROUPS', { action: 'deleted', groupId: String(group._id) });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Group messages (members only; managers can view any group)
app.get('/api/chats/groups/:id/messages', async (req, res) => {
  try {
    const userId = String(req.query.userId || '');
    const group = await ChatGroup.findById(req.params.id).lean();
    if (!group) return res.status(404).json({ error: 'Group not found' });
    const { effectiveUser } = await resolveRequesterContext(req);
    const isMember = (group.members || []).map(String).includes(userId);
    if (!isMember && !canManageGroups(effectiveUser)) {
      return res.status(403).json({ error: 'Not a group member' });
    }
    const messages = await ChatMessage.find({ groupId: String(group._id) }).sort({ createdAt: 1 }).limit(500).lean();
    res.json(messages.map(cleanChatMessage));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mark a group conversation as read without creating a notification record
app.post('/api/chats/groups/:id/read', async (req, res) => {
  try {
    const userId = String(req.body?.userId || req.query.userId || '');
    if (!userId) return res.status(400).json({ error: 'userId required' });
    const group = await ChatGroup.findById(req.params.id).lean();
    if (!group) return res.status(404).json({ error: 'Group not found' });
    const { effectiveUser } = await resolveRequesterContext(req);
    const isMember = (group.members || []).map(String).includes(userId);
    if (!isMember && !canManageGroups(effectiveUser)) {
      return res.status(403).json({ error: 'Not a group member' });
    }
    const result = await ChatMessage.updateMany(
      {
        groupId: String(group._id),
        senderId: { $ne: userId },
        readBy: { $ne: userId },
      },
      { $addToSet: { readBy: userId } }
    );
    if (result.modifiedCount > 0) {
      broadcastRealtime('CHAT_READ', { groupId: String(group._id), readerId: userId });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Send group text message (members only)
app.post('/api/chats/groups/:id/messages', async (req, res) => {
  try {
    const { senderId, text } = req.body || {};
    if (!senderId || !String(text || '').trim()) {
      return res.status(400).json({ error: 'senderId and text required' });
    }
    const group = await ChatGroup.findById(req.params.id);
    if (!group) return res.status(404).json({ error: 'Group not found' });
    if (!(group.members || []).map(String).includes(String(senderId))) {
      return res.status(403).json({ error: 'Not a group member' });
    }
    const message = await ChatMessage.create({
      conversationId: groupConversationId(group._id),
      groupId: String(group._id),
      senderId: String(senderId),
      receiverId: String(group._id),
      kind: 'text',
      text: String(text).trim().slice(0, 4000),
      readBy: [String(senderId)],
    });
    broadcastRealtime('CHAT_MESSAGE', {
      conversationId: message.conversationId,
      groupId: String(group._id),
      senderId: message.senderId,
    });
    res.json(cleanChatMessage(message));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start Express Server
app.listen(PORT, () => {
  console.log(`🚀 TTT-NB Backend Server running on http://localhost:${PORT}`);
});
