import React, { createContext, useContext, useMemo, useState, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import {
  USERS,
  INITIAL_TASKS,
  INITIAL_INTERVIEWS,
  INITIAL_NOTIFICATIONS,
  INITIAL_EVENTS,
  INITIAL_FEEDBACK_RECORDS,
  TECH_SUPPORT_TEAM,
  ROLES,
  MARKETING_TEAMS,
  POC_USERS_BY_TEAM,
  roleIsMarketing,
  getTseCodeName,
  getTsmCodeName,
  filterAuthorizedData,
  mapTaskToInterview,
  sanitizeForIdentityPrivacy,
  anonymizeInterview,
  getUserById,
  getTseId,
  TSE_IDS,
  TSM_IDS,
  getTseRealName,
  isExternalRecord,
  resolveMarketingTeamId,
  resolveMarketingTeamName,
} from '../data/mockData';
import { DEFAULT_AVATAR } from '../data/avatars';
import { createTaskTempId, dedupeTasks, isSameTask, isValidSequentialTaskId, removeTaskByIdentity, compactTasksForStorage } from '../lib/taskUtils';

const fetchWithTimeout = async (url, options = {}, timeoutMs = 25000) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
};

const persistTasksToStorage = (tasksList) => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('ttt_tasks', JSON.stringify(compactTasksForStorage(tasksList)));
  } catch (e) {}
};

const AppCtx = createContext(null);

export const AppProvider = ({ children }) => {
  const [currentRole, setCurrentRole] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('ttt_session_role') || null;
    }
    return null;
  });
  const [currentUserId, setCurrentUserId] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('ttt_session_user_id') || null;
    }
    return null;
  });
  const [tasks, setTasks] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('ttt_tasks');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed.map(t => {
              if (isExternalRecord(t)) {
                return {
                  ...t,
                  isExternal: true,
                  taskSource: 'external',
                  taskClassification: 'External',
                  teamId: 'external',
                  teamName: 'External',
                  teamLeadId: 'u-manpatel-01',
                  assignedSrId: 'u-manpatel-01',
                  assignedSrName: 'Manpatel',
                  externalCreator: t.externalCreator || 'Manpatel',
                  externalCreatorId: t.externalCreatorId || 'u-manpatel-01',
                  creatorName: t.creatorName || 'Manpatel',
                  createdById: t.createdById || 'u-manpatel-01',
                  recruiterName: t.recruiterName || 'Manpatel',
                };
              }
              return t;
            });
          }
        }
      } catch (e) {}
    }
    return INITIAL_TASKS;
  });
  const [interviews, setInterviews] = useState(INITIAL_INTERVIEWS);
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);
  const [events, setEvents] = useState(INITIAL_EVENTS);
  const [users, setUsers] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('ttt_users');
        if (saved) {
          const parsed = JSON.parse(saved);
          const hasOldFake = Array.isArray(parsed) && parsed.some(u =>
            u.email === 'aarav.mehta@netbounce.io' ||
            u.name === 'Aarav Mehta' ||
            u.name === 'Amber' ||
            u.id === 'u-mgmt-aarav'
          );
          if (hasOldFake) {
            localStorage.setItem('ttt_users', JSON.stringify(USERS));
            return USERS;
          }
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed.filter(u =>
              u.name !== 'Hemant Desai' &&
              u.id !== 'u-1795645061682'
            );
          }
        }
      } catch (e) {
        console.warn('Failed to parse saved users:', e);
      }
    }
    return USERS;
  });

  // Cross-tab synchronization for users
  React.useEffect(() => {
    const handleStorage = (e) => {
      if (e.key === 'ttt_users' && e.newValue) {
        try {
          setUsers(JSON.parse(e.newValue));
        } catch (err) { }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const [feedbacks, setFeedbacks] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('ttt_feedbacks');
        if (saved) {
          const parsed = JSON.parse(saved);
          const hasOldFake = Array.isArray(parsed) && parsed.some(f =>
            f.id === 'fb-101' ||
            f.candidateName === 'Candidate A' ||
            f.candidateEmail === 'candidate.a@example.com'
          );
          if (hasOldFake) {
            localStorage.setItem('ttt_feedbacks', JSON.stringify(INITIAL_FEEDBACK_RECORDS));
            return INITIAL_FEEDBACK_RECORDS;
          }
            const cleaned = parsed.map(f => {
              let item = { ...f };
              if (item.techSupport === 'Abhishek' || (item.employeeName && item.employeeName.toLowerCase().includes('harit'))) {
                item = {
                  ...item,
                  techSupport: 'Abhishek',
                  employeeName: 'Harit verma',
                  techSupportId: 'TSE-NB-001',
                  techSupportEmail: 'nbtech1@netbounceplacement.com',
                };
              }
              const cName = (item.candidateName || '').toLowerCase().trim();
              if (cName.includes('samanvi arcot') || cName.includes('mayuri kate')) {
                item = {
                  ...item,
                  teamId: 'team-shivam',
                  teamName: 'Team Shivam',
                  teamLeadId: 'u-1791911115518',
                };
              }
              return item;
            });
            return cleaned;
        }
      } catch (e) {
        console.warn('Failed to parse saved feedbacks:', e);
      }
    }
    return INITIAL_FEEDBACK_RECORDS;
  });

  // Cross-tab synchronization for feedbacks (e.g. candidate submitting in separate tab)
  React.useEffect(() => {
    const handleStorage = (e) => {
      if (e.key === 'ttt_feedbacks' && e.newValue) {
        try {
          setFeedbacks(JSON.parse(e.newValue));
        } catch (err) { }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const [slaTickets, setSlaTickets] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('ttt_sla_tickets');
        if (saved) return JSON.parse(saved);
      } catch (e) {}
    }
    return [];
  });

  const [dbConnected, setDbConnected] = useState(false);
  const [sessionUser, setSessionUser] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('ttt_session_user');
        return raw ? JSON.parse(raw) : null;
      } catch (e) {}
    }
    return null;
  });
  const deletedTaskIdsRef = useRef(new Set());
  const deletingTaskIdsRef = useRef(new Set());
  const deletedUserIdsRef = useRef(new Set(['u-1795645061682']));
  const isFetchingRef = useRef(false);
  const fetchSeqRef = useRef(0);
  const lastAppliedTaskSeqRef = useRef(0);
  const pollCountRef = useRef(0);
  const syncBusRef = useRef(null);
  const recentlyUpdatedTaskMap = useRef(new Map());
  const recentlyUpdatedUserMap = useRef(new Map());

  // Global Authoritative Feature Flag: Candidate Saga (backend is source of truth)
  const [candidateSagaEnabled, setCandidateSagaEnabled] = useState(true);
  const [featureFlagsLoaded, setFeatureFlagsLoaded] = useState(false);

  // Mirage Security Session (strictly Management & Man Patel external_user ONLY)
  const [mirageTriggerToken, setMirageTriggerToken] = useState(null);
  const [mirageModalOpen, setMirageModalOpen] = useState(false);
  const [mirageSession, setMirageSession] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = sessionStorage.getItem('ttt_mirage_session');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.token && parsed.expiresAt && Date.now() < parsed.expiresAt) {
            return parsed;
          }
          sessionStorage.removeItem('ttt_mirage_session');
        }
      } catch (e) {}
    }
    return null;
  });

  // Real-Time Event Dispatcher and State Updater
  const handleIncomingRealtimeEvent = useCallback((event) => {
    if (!event || !event.type) return;
    const { type, payload } = event;

    if (typeof type === 'string' && type.startsWith('CHAT_') && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ttt-chat-realtime', { detail: event }));
    }

    if (type === 'TASK_CREATED') {
      if (!payload || !payload.id) return;
      if (deletedTaskIdsRef.current.has(String(payload.id))) return;
      const normalized = isExternalRecord(payload) ? {
        ...payload,
        isExternal: true,
        taskSource: 'external',
        taskClassification: 'External',
        teamId: 'external',
        teamName: 'External',
        teamLeadId: 'u-manpatel-01',
        assignedSrId: 'u-manpatel-01',
        assignedSrName: 'Manpatel',
        externalCreator: payload.externalCreator || 'Manpatel',
        externalCreatorId: payload.externalCreatorId || 'u-manpatel-01',
        creatorName: payload.creatorName || 'Manpatel',
        createdById: payload.createdById || 'u-manpatel-01',
        recruiterName: payload.recruiterName || 'Manpatel',
      } : payload;

      if (normalized._tempId) {
        recentlyUpdatedTaskMap.current.delete(String(normalized._tempId));
      }
      [normalized.id, normalized._id].filter(Boolean).forEach(value => {
        const key = String(value);
        const existing = recentlyUpdatedTaskMap.current.get(key);
        recentlyUpdatedTaskMap.current.set(key, {
          patch: { ...(existing?.patch || {}), ...normalized, _optimistic: false },
          timestamp: Date.now(),
        });
      });

      setTasks(prev => {
        const existing = prev.find(task => isSameTask(task, normalized));
        if (existing) {
          const updated = dedupeTasks(prev.map(task => isSameTask(task, normalized) ? { ...task, ...normalized, _optimistic: false } : task));
          persistTasksToStorage(updated);
          return updated;
        }
        const updated = dedupeTasks([normalized, ...prev]);
        persistTasksToStorage(updated);
        return updated;
      });

      if (normalized._tempId) {
        const oldFbId = `fb-task-${normalized._tempId}`;
        const realFbId = `fb-task-${normalized.id}`;
        setFeedbacks(prev => prev.map(f => (
          (f.id === oldFbId || f.taskId === normalized._tempId)
            ? { ...f, id: realFbId, taskId: normalized.id }
            : f
        )));
        setNotifications(prev => prev.map(n => (
          n.taskId === normalized._tempId
            ? {
                ...n,
                taskId: normalized.id,
                message: String(n.message || '')
                  .replace(normalized._tempId, normalized.id)
                  .replace('Pending ID:', `${normalized.id}:`),
              }
            : n
        )));
      }
    } else if (type === 'TASK_UPDATED' || type === 'TASK_UNASSIGNED') {
      if (!payload || !payload.id) return;
      if (deletedTaskIdsRef.current.has(String(payload.id))) return;
      [payload.id, payload._id].filter(Boolean).forEach(value => {
        const key = String(value);
        const existing = recentlyUpdatedTaskMap.current.get(key);
        recentlyUpdatedTaskMap.current.set(key, {
          patch: { ...(existing?.patch || {}), ...payload },
          timestamp: Date.now(),
        });
      });
      setTasks(prev => {
        const updated = prev.map(t => (t.id === payload.id || (payload._id && t._id === payload._id) ? { ...t, ...payload } : t));
        persistTasksToStorage(updated);
        return updated;
      });
    } else if (type === 'TASK_DELETED') {
      if (!payload || (!payload.id && !payload._id && !payload.taskId)) return;
      const taskId = payload.taskId || payload.id;
      deletedTaskIdsRef.current.add(String(taskId));
      if (payload.id) deletedTaskIdsRef.current.add(String(payload.id));
      if (payload._id) deletedTaskIdsRef.current.add(String(payload._id));
      [taskId, payload.id, payload._id].filter(Boolean).forEach(value => {
        recentlyUpdatedTaskMap.current.delete(String(value));
      });
      setTasks(prev => {
        const updated = removeTaskByIdentity(prev, { id: taskId, _id: payload._id || '' });
        persistTasksToStorage(updated);
        return updated;
      });
    } else if (type === 'FEEDBACK_CREATED') {
      if (!payload || !payload.id) return;
      setFeedbacks(prev => {
        if (prev.some(f => f.id === payload.id)) {
          return prev.map(f => (f.id === payload.id ? { ...f, ...payload } : f));
        }
        const updated = [payload, ...prev];
        try { localStorage.setItem('ttt_feedbacks', JSON.stringify(updated)); } catch (e) {}
        return updated;
      });
    } else if (type === 'FEEDBACK_UPDATED') {
      if (!payload || !payload.id) return;
      setFeedbacks(prev => {
        const updated = prev.map(f => (f.id === payload.id ? { ...f, ...payload } : f));
        try { localStorage.setItem('ttt_feedbacks', JSON.stringify(updated)); } catch (e) {}
        return updated;
      });
    } else if (type === 'USER_CREATED') {
      if (!payload || !payload.id) return;
      setUsers(prev => {
        if (prev.some(u => u.id === payload.id || (payload.email && u.email === payload.email))) {
          return prev.map(u => (u.id === payload.id || (payload.email && u.email === payload.email) ? { ...u, ...payload } : u));
        }
        const updated = [payload, ...prev];
        try { localStorage.setItem('ttt_users', JSON.stringify(updated)); } catch (e) {}
        return updated;
      });
    } else if (type === 'USER_UPDATED') {
      if (!payload) return;
      setUsers(prev => {
        const updated = prev.map(u => {
          const isMatch = (payload.id && u.id === payload.id) || (payload._id && String(u._id) === String(payload._id));
          return isMatch ? { ...u, ...payload } : u;
        });
        try { localStorage.setItem('ttt_users', JSON.stringify(updated)); } catch (e) {}
        return updated;
      });
    } else if (type === 'USER_DELETED') {
      if (!payload) return;
      if (payload.id) deletedUserIdsRef.current.add(String(payload.id));
      if (payload._id) deletedUserIdsRef.current.add(String(payload._id));
      setUsers(prev => {
        const updated = prev.filter(u => u.id !== payload.id && String(u._id || '') !== String(payload._id || ''));
        try { localStorage.setItem('ttt_users', JSON.stringify(updated)); } catch (e) {}
        return updated;
      });
    } else if (type === 'FEATURE_FLAG_UPDATED') {
      if (payload && typeof payload.candidate_saga_enabled === 'boolean') {
        setCandidateSagaEnabled(payload.candidate_saga_enabled);
        setFeatureFlagsLoaded(true);
      }
    }
  }, []);

  // Cross-Tab BroadcastChannel Connection
  React.useEffect(() => {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        const channel = new BroadcastChannel('ttt_realtime_sync_bus');
        syncBusRef.current = channel;
        const onMsg = (e) => {
          if (e.data && e.data.type) {
            handleIncomingRealtimeEvent(e.data);
          }
        };
        channel.addEventListener('message', onMsg);
        return () => {
          channel.removeEventListener('message', onMsg);
          channel.close();
        };
      } catch (e) {}
    }
  }, [handleIncomingRealtimeEvent]);

  // Server-Sent Events (SSE) Live Stream Connection
  React.useEffect(() => {
    let eventSource = null;
    let reconnectTimeout = null;
    let isMounted = true;

    const connectSSE = () => {
      try {
        eventSource = new EventSource('/api/realtime/stream');

        eventSource.onopen = () => {
          setDbConnected(true);
        };

        eventSource.onmessage = (event) => {
          try {
            if (!event.data || event.data.startsWith(':')) return;
            const parsed = JSON.parse(event.data);
            handleIncomingRealtimeEvent(parsed);
          } catch (e) {}
        };

        eventSource.onerror = () => {
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
          if (isMounted) {
            clearTimeout(reconnectTimeout);
            reconnectTimeout = setTimeout(connectSSE, 4000);
          }
        };
      } catch (err) {
        if (isMounted) {
          clearTimeout(reconnectTimeout);
          reconnectTimeout = setTimeout(connectSSE, 5000);
        }
      }
    };

    connectSSE();

    return () => {
      isMounted = false;
      clearTimeout(reconnectTimeout);
      if (eventSource) {
        eventSource.close();
      }
    };
  }, [handleIncomingRealtimeEvent]);

  // Live Sync with MongoDB Atlas Backend (Mumbai Region)
  const resolvedCurrentTeamId = useMemo(() => resolveMarketingTeamId(sessionUser || users.find(u => u.id === currentUserId)), [sessionUser, users, currentUserId]);

  React.useEffect(() => {
    const fetchLiveData = async (force = false) => {
      if (!force && isFetchingRef.current) return;
      if (!force && typeof document !== 'undefined' && document.hidden) return;
      isFetchingRef.current = true;
      const requestSeq = ++fetchSeqRef.current;
      try {
        pollCountRef.current = (pollCountRef.current || 0) + 1;
        const shouldFetchSecondary = force || (pollCountRef.current % 3 === 1);
        const isAuthenticated = Boolean(currentRole && currentUserId);

        const activeUserObj = sessionUser || users.find(u => u.id === currentUserId || u.email === currentUserId);
        const activeUserId = activeUserObj?.id || activeUserObj?._id || currentUserId || '';
        const activeTeamId = resolveMarketingTeamId(activeUserObj) || resolvedCurrentTeamId || '';
        const activeTeamName = resolveMarketingTeamName(activeTeamId, activeUserObj) || '';

        const scopeParams = new URLSearchParams();
        if (currentRole) scopeParams.set('role', currentRole);
        if (activeUserId) scopeParams.set('userId', String(activeUserId));
        if (activeTeamId) scopeParams.set('teamId', activeTeamId);
        if (activeTeamName) scopeParams.set('teamName', activeTeamName);
        const scopeQs = scopeParams.toString() ? `?${scopeParams.toString()}` : '';
        const request = (url, timeoutMs = 15000) => fetchWithTimeout(url, {}, timeoutMs).catch(() => null);

        const processFlags = async () => {
          const res = await request('/api/feature-flags');
          if (!res?.ok) return;
          const flagsData = await res.json();
          if (flagsData && typeof flagsData.candidate_saga_enabled === 'boolean') {
            setCandidateSagaEnabled(flagsData.candidate_saga_enabled);
            setFeatureFlagsLoaded(true);
          }
        };

        const processHealth = async () => {
          if (dbConnected && !shouldFetchSecondary) return;
          const res = await request('/api/health');
          if (!res?.ok) return;
          const healthData = await res.json();
          if (healthData.database === 'connected') setDbConnected(true);
        };

        const processTasks = async () => {
          if (!isAuthenticated) return;
          const res = await request(`/api/tasks${scopeQs}`, 25000);
          if (!res?.ok) return;
          if (requestSeq < lastAppliedTaskSeqRef.current) return;
          const liveTasks = await res.json();
          if (!Array.isArray(liveTasks)) return;
          if (requestSeq < lastAppliedTaskSeqRef.current) return;
          lastAppliedTaskSeqRef.current = requestSeq;
          const normalizedTasks = dedupeTasks(liveTasks
            .filter(t => !deletedTaskIdsRef.current.has(String(t.id)) && !deletedTaskIdsRef.current.has(String(t._id || '')) && !deletingTaskIdsRef.current.has(String(t.id)) && !deletingTaskIdsRef.current.has(String(t._id || '')))
            .map(t => {
              if (isExternalRecord(t)) {
                return {
                  ...t,
                  isExternal: true,
                  taskSource: 'external',
                  taskClassification: 'External',
                  teamId: 'external',
                  teamName: 'External',
                  teamLeadId: 'u-manpatel-01',
                  assignedSrId: 'u-manpatel-01',
                  assignedSrName: 'Manpatel',
                  externalCreator: t.externalCreator || 'Manpatel',
                  externalCreatorId: t.externalCreatorId || 'u-manpatel-01',
                  creatorName: t.creatorName || 'Manpatel',
                  createdById: t.createdById || 'u-manpatel-01',
                  recruiterName: t.recruiterName || 'Manpatel',
                };
              }
              return t;
            }));

          setTasks(prev => {
            const now = Date.now();
            const getRecent = (task) => {
              for (const key of [task?.id, task?._id].filter(Boolean)) {
                const recent = recentlyUpdatedTaskMap.current.get(String(key));
                if (recent && (now - recent.timestamp < 30000)) return recent;
              }
              return null;
            };
            const recentLocalTasks = (prev || [])
              .filter(pt => {
                if (normalizedTasks.some(lt => isSameTask(lt, pt))) return false;
                if (deletedTaskIdsRef.current.has(String(pt.id)) || deletedTaskIdsRef.current.has(String(pt._id || ''))) return false;
                if (deletingTaskIdsRef.current.has(String(pt.id)) || deletingTaskIdsRef.current.has(String(pt._id || ''))) return false;
                return isExternalRecord(pt) || pt._optimistic || Boolean(getRecent(pt));
              })
              .map(pt => {
                const recent = getRecent(pt);
                return recent ? { ...pt, ...recent.patch } : pt;
              });

            // Protect recent mutations without allowing stale polling to erase them.
            const protectedTasks = normalizedTasks.map(serverTask => {
              const recent = getRecent(serverTask);
              return recent ? { ...serverTask, ...recent.patch } : serverTask;
            });
            const merged = dedupeTasks([...recentLocalTasks, ...protectedTasks]);
            persistTasksToStorage(merged);
            return merged;
          });
        };

        const processFeedbacks = async () => {
          if (!isAuthenticated) return;
          const res = await request(`/api/feedbacks${scopeQs}`, 20000);
          if (!res?.ok) return;
          const liveFeedbacks = await res.json();
          if (!Array.isArray(liveFeedbacks)) return;
          const normalized = liveFeedbacks.map(f => {
            if (isExternalRecord(f)) {
              return {
                ...f,
                isExternal: true,
                taskSource: 'external',
                taskClassification: 'External',
                teamId: 'external',
                teamName: 'External',
                teamLeadId: 'u-manpatel-01',
                assignedSrId: 'u-manpatel-01',
                assignedSrName: 'Manpatel',
                externalCreator: f.externalCreator || 'Manpatel',
                externalCreatorId: f.externalCreatorId || 'u-manpatel-01',
              };
            }
            const cName = (f.candidateName || '').toLowerCase().trim();
            if (cName.includes('samanvi arcot') || cName.includes('mayuri kate')) {
              return {
                ...f,
                teamId: 'team-shivam',
                teamName: 'Team Shivam',
                teamLeadId: 'u-1791911115518',
              };
            }
            return f;
          });
          setFeedbacks(prev => {
            const liveIds = new Set(normalized.map(lf => String(lf.id)));
            const recentLocalExtFb = (prev || []).filter(pf =>
              !liveIds.has(String(pf.id)) && isExternalRecord(pf)
            );
            const mergedFb = [...recentLocalExtFb, ...normalized];
            try {
              localStorage.setItem('ttt_feedbacks', JSON.stringify(mergedFb));
            } catch (e) { }
            return mergedFb;
          });
        };

        const processUsers = async () => {
          const res = await request(`/api/users${scopeQs}`);
          if (!res?.ok) return;
          const liveUsers = await res.json();
          if (!Array.isArray(liveUsers) || liveUsers.length === 0) return;
          const filteredUsers = liveUsers.filter(u =>
            !deletedUserIdsRef.current.has(String(u.id)) &&
            !deletedUserIdsRef.current.has(String(u._id)) &&
            !deletedUserIdsRef.current.has(String(u.empId)) &&
            !deletedUserIdsRef.current.has(String(u.tttNbId))
          );
          setUsers(prev => {
            const savedAvatar = typeof window !== 'undefined' ? localStorage.getItem('ttt_user_avatar') : null;
            const nowTs = Date.now();
            const merged = filteredUsers.map(lu => {
              const lockKey = String(lu.id || lu._id || '');
              const lock = recentlyUpdatedUserMap.current.get(lockKey);
              if (lock && (nowTs - lock.timestamp < 20000)) {
                const lockedUser = prev.find(p => p.id === lu.id || String(p._id) === String(lu._id));
                if (lockedUser) return lockedUser;
              }
              const existing = prev.find(p => p.id === lu.id || p._id === lu._id || p.email === lu.email);
              let avatar = lu.avatar || existing?.avatar;
              if (!avatar && savedAvatar && (lu.id === currentUserId || lu.id === 'u-shashank-01' || lu.email === 'shashank.m@netbounceplacement.com')) {
                avatar = savedAvatar;
              }
              return { ...existing, ...lu, avatar: avatar || lu.avatar || DEFAULT_AVATAR };
            });
            try {
              localStorage.setItem('ttt_users', JSON.stringify(merged));
            } catch (e) { }
            return merged;
          });
        };

        const processSla = async () => {
          const res = await request(`/api/sla-tickets${scopeQs}`);
          if (!res?.ok) return;
          const liveSla = await res.json();
          if (!Array.isArray(liveSla)) return;
          const seen = new Set();
          const uniqueSla = [];
          liveSla.forEach(t => {
            const key = t.interviewId || t.candidateName?.toLowerCase().trim() || t.id;
            if (!seen.has(key)) {
              seen.add(key);
              uniqueSla.push(t);
            }
          });
          setSlaTickets(uniqueSla);
          try {
            localStorage.setItem('ttt_sla_tickets', JSON.stringify(uniqueSla));
          } catch (e) {}
        };

        await Promise.allSettled([
          processTasks(),
          processFeedbacks(),
          processFlags(),
          processHealth(),
          ...(shouldFetchSecondary ? [processUsers(), processSla()] : []),
        ]);
      } catch (err) {
        console.warn('Backend server offline, falling back to local storage/state:', err);
      } finally {
        if (requestSeq === fetchSeqRef.current) {
          isFetchingRef.current = false;
        }
      }
    };

    fetchLiveData(true);
    const pollInterval = setInterval(() => fetchLiveData(false), 12000);
    const handleFocus = () => {
      fetchLiveData(true);
    };
    const handleVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        fetchLiveData(true);
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleFocus);
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      clearInterval(pollInterval);
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleFocus);
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [dbConnected, currentRole, currentUserId, resolvedCurrentTeamId]);

  // Sync feedbacks to localStorage whenever changed
  const updateFeedbacksWithStorage = useCallback((updater) => {
    setFeedbacks(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('ttt_feedbacks', JSON.stringify(next));
        } catch (err) { }
      }
      return next;
    });
  }, []);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [userAvatar, setUserAvatar] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('ttt_user_avatar') || DEFAULT_AVATAR;
    }
    return DEFAULT_AVATAR;
  });

  const currentUser = useMemo(() => {
    if (!currentUserId && !sessionUser) return null;
    const match = (u) =>
      u && (
        (currentUserId && (
          u.id === currentUserId ||
          String(u._id || '') === String(currentUserId) ||
          u.empId === currentUserId ||
          u.tttNbId === currentUserId ||
          (u.email && u.email.toLowerCase() === String(currentUserId).toLowerCase()) ||
          (u.name && u.name.toLowerCase() === String(currentUserId).toLowerCase())
        )) ||
        (sessionUser && (
          u.id === sessionUser.id ||
          String(u._id || '') === String(sessionUser._id) ||
          (u.email && sessionUser.email && u.email.toLowerCase() === String(sessionUser.email).toLowerCase()) ||
          (u.empId && sessionUser.empId && u.empId === sessionUser.empId)
        ))
      );
    const found = (users || []).find(match) || (USERS || []).find(match) || sessionUser || getUserById(currentUserId) || null;
    if (!found) return null;
    const canonicalTeamId = resolveMarketingTeamId(found);
    if (canonicalTeamId && found.role === 'marketing_tl' && found.teamId !== canonicalTeamId) {
      return {
        ...found,
        teamId: canonicalTeamId,
        teamName: resolveMarketingTeamName(canonicalTeamId, found) || found.teamName,
      };
    }
    return found;
  }, [currentUserId, sessionUser, users]);

  const updateUserAvatar = useCallback((url) => {
    setUserAvatar(url);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('ttt_user_avatar', url);
      } catch (e) {}
    }

    const targetId = currentUserId || currentUser?.id;
    const targetEmail = currentUser?.email;

    setUsers(prev => {
      const updated = prev.map(u => {
        const isMatch = (targetId && (u.id === targetId || u.empId === targetId || u.tttNbId === targetId)) ||
          (targetEmail && u.email?.toLowerCase() === targetEmail.toLowerCase()) ||
          (!targetId && (u.id === 'u-shashank-01' || u.email === 'shashank.m@netbounceplacement.com'));
        if (isMatch) {
          return { ...u, avatar: url };
        }
        return u;
      });
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('ttt_users', JSON.stringify(updated));
        } catch (e) {}
      }
      return updated;
    });

    const syncId = targetId || currentUser?.empId || currentUser?.tttNbId || 'u-shashank-01';
    if (syncId) {
      fetch(`/api/users/${syncId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatar: url }),
      }).catch(err => console.warn('Failed to sync avatar update to server:', err));
    }

    toast.success('Profile avatar updated!');
  }, [currentUserId, currentUser]);

  const [theme] = useState('light');

  React.useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('dark');
    }
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('ttt_theme');
        localStorage.setItem('ttt_theme', 'light');
      } catch (e) {}
    }
  }, []);

  const toggleTheme = useCallback(() => {
    // Dark mode disabled by project requirements
  }, []);

  const loginAs = useCallback((roleId, userIdentifier, explicitUser = null) => {
    let user = explicitUser;
    if (!user && userIdentifier) {
      const match = (u) =>
        u && (
          u.id === userIdentifier ||
          String(u._id || '') === String(userIdentifier) ||
          u.empId === userIdentifier ||
          u.tttNbId === userIdentifier ||
          (u.email && u.email.toLowerCase() === String(userIdentifier).toLowerCase()) ||
          (u.name && u.name.toLowerCase() === String(userIdentifier).toLowerCase())
        );
      user = (users || []).find(match) || (USERS || []).find(match);
    } else if (!user && !userIdentifier) {
      user = (users || []).find(u => u.role === roleId) || (USERS || []).find(u => u.role === roleId);
    }

    if (!user) {
      toast.error('User account could not be found.');
      return;
    }

    // Ensure user is present in memory and localStorage
    setUsers(prev => {
      const exists = prev.some(u => u.id === user.id || (u.email && u.email === user.email) || (u.empId && u.empId === user.empId));
      if (!exists) {
        const next = [user, ...prev];
        if (typeof window !== 'undefined') {
          try { localStorage.setItem('ttt_users', JSON.stringify(next)); } catch (e) {}
        }
        return next;
      }
      return prev;
    });

    const canonicalTeam = resolveMarketingTeamId(user);
    const normalizedUser = canonicalTeam && user.role === 'marketing_tl'
      ? { ...user, teamId: canonicalTeam, teamName: resolveMarketingTeamName(canonicalTeam, user) || user.teamName }
      : user;

    // Clear previous session cached records so another team's tasks/feedbacks never leak across logins
    if (currentUserId && currentUserId !== (normalizedUser.email || normalizedUser.id || normalizedUser._id)) {
      recentlyUpdatedTaskMap.current.clear();
      setTasks([]);
      setFeedbacks([]);
      setSlaTickets([]);
      setNotifications([]);
      if (typeof window !== 'undefined') {
        try {
          localStorage.removeItem('ttt_tasks');
          localStorage.removeItem('ttt_feedbacks');
          localStorage.removeItem('ttt_sla_tickets');
        } catch (e) {}
      }
    }

    const finalRole = normalizedUser.role || roleId;
    const finalUserId = normalizedUser.email || normalizedUser.id || normalizedUser._id || normalizedUser.empId;
    setCurrentRole(finalRole);
    setCurrentUserId(finalUserId);
    setSessionUser(normalizedUser);

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('ttt_session_role', finalRole);
        localStorage.setItem('ttt_session_user_id', String(finalUserId));
        localStorage.setItem('ttt_session_user', JSON.stringify(normalizedUser));
      } catch (e) {}
    }

    if (normalizedUser?.avatar) {
      setUserAvatar(normalizedUser.avatar);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('ttt_user_avatar', normalizedUser.avatar);
        } catch (e) {}
      }
    }
    toast.success(`Signed in as ${normalizedUser?.name || ROLES[finalRole]?.label || finalRole}`);
  }, [users, currentUserId]);

  const logout = useCallback(() => {
    setCurrentRole(null);
    setCurrentUserId(null);
    setSessionUser(null);
    setMirageSession(null);
    setMirageTriggerToken(null);
    setMirageModalOpen(false);
    setTasks([]);
    setFeedbacks([]);
    setSlaTickets([]);
    setNotifications([]);
    recentlyUpdatedTaskMap.current.clear();
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('ttt_session_role');
        localStorage.removeItem('ttt_session_user_id');
        localStorage.removeItem('ttt_session_user');
        localStorage.removeItem('ttt_tasks');
        localStorage.removeItem('ttt_feedbacks');
        localStorage.removeItem('ttt_sla_tickets');
        sessionStorage.removeItem('ttt_mirage_session');
      } catch (e) {}
    }
    toast.info('Signed out successfully.');
  }, []);

  // Strictly ONLY Management and Man Patel (external_user) can access Mirage (NOT upper_management)
  const isMirageAuthorized = currentRole === 'management' || currentRole === 'external_user';
  const mirageUnlocked = Boolean(
    isMirageAuthorized &&
    mirageSession?.token &&
    mirageSession?.expiresAt &&
    Date.now() < mirageSession.expiresAt
  );

  // Auto-lock Mirage when session expires or role is unauthorized (NEVER touches candidateSagaEnabled!)
  React.useEffect(() => {
    if (!isMirageAuthorized && mirageSession) {
      setMirageSession(null);
      setMirageTriggerToken(null);
      setMirageModalOpen(false);
      try { sessionStorage.removeItem('ttt_mirage_session'); } catch (e) {}
      return;
    }
    if (!mirageSession || !mirageSession.expiresAt) return;
    const remaining = mirageSession.expiresAt - Date.now();
    if (remaining <= 0) {
      setMirageSession(null);
      try { sessionStorage.removeItem('ttt_mirage_session'); } catch (e) {}
      toast.info('Mirage session expired due to inactivity. Re-authentication required.');
      return;
    }
    const timer = setTimeout(() => {
      setMirageSession(null);
      try { sessionStorage.removeItem('ttt_mirage_session'); } catch (e) {}
      toast.info('Mirage session expired due to inactivity. Re-authentication required.');
    }, remaining);
    return () => clearTimeout(timer);
  }, [mirageSession, isMirageAuthorized]);

  const verifyMirageTrigger = useCallback(async (phrase) => {
    if (!isMirageAuthorized || !currentUser) return { matched: false };
    try {
      const res = await fetch('/api/mirage/verify-trigger', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id || currentUser._id || currentUserId || '',
          'x-user-email': currentUser.email || '',
          'x-user-role': currentRole || '',
        },
        body: JSON.stringify({
          phrase,
          userId: currentUser.id || currentUser._id || currentUserId || '',
          userEmail: currentUser.email || '',
          userRole: currentRole || '',
        }),
      });
      if (!res.ok) return { matched: false };
      const data = await res.json();
      if (data?.matched && data?.triggerToken) {
        setMirageTriggerToken(data.triggerToken);
        setMirageModalOpen(true);
        return { matched: true };
      }
      return { matched: false };
    } catch (err) {
      return { matched: false };
    }
  }, [isMirageAuthorized, currentUser, currentUserId, currentRole]);

  const unlockMirage = useCallback(async (password) => {
    if (!isMirageAuthorized || !currentUser) {
      return { ok: false, error: 'Access denied.' };
    }
    try {
      const res = await fetch('/api/mirage/unlock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id || currentUser._id || currentUserId || '',
          'x-user-email': currentUser.email || '',
          'x-user-role': currentRole || '',
        },
        body: JSON.stringify({
          triggerToken: mirageTriggerToken,
          password,
          userId: currentUser.id || currentUser._id || currentUserId || '',
          userEmail: currentUser.email || '',
          userRole: currentRole || '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.unlocked) {
        return { ok: false, error: data?.error || 'Access denied. Invalid secondary security password.' };
      }
      const nextSession = {
        token: data.mirageToken,
        expiresAt: data.expiresAt,
        unlocked: true,
      };
      setMirageSession(nextSession);
      setMirageTriggerToken(null);
      setMirageModalOpen(false);
      if (typeof data.candidate_saga_enabled === 'boolean') {
        setCandidateSagaEnabled(data.candidate_saga_enabled);
      }
      try {
        sessionStorage.setItem('ttt_mirage_session', JSON.stringify(nextSession));
      } catch (e) {}
      toast.success('Mirage security system unlocked.');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: 'Failed to reach authentication server.' };
    }
  }, [isMirageAuthorized, currentUser, currentUserId, currentRole, mirageTriggerToken]);

  const lockMirage = useCallback(async (silent = false) => {
    const token = mirageSession?.token;
    setMirageSession(null);
    setMirageTriggerToken(null);
    setMirageModalOpen(false);
    try { sessionStorage.removeItem('ttt_mirage_session'); } catch (e) {}
    if (token && currentUser) {
      fetch('/api/mirage/lock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-mirage-token': token,
          'x-user-id': currentUser.id || currentUser._id || currentUserId || '',
          'x-user-email': currentUser.email || '',
          'x-user-role': currentRole || '',
        },
        body: JSON.stringify({ mirageToken: token }),
      }).catch(() => {});
    }
    if (!silent) {
      toast.info('Mirage session locked.');
    }
  }, [mirageSession, currentUser, currentUserId, currentRole]);

  const toggleCandidateSaga = useCallback(async (nextEnabled) => {
    if (!isMirageAuthorized || !mirageSession?.token || !currentUser) {
      toast.error('Mirage authentication required.');
      return { ok: false, error: 'Mirage authentication required.' };
    }
    const prevVal = candidateSagaEnabled;
    // Optimistic update while awaiting authoritative backend write
    setCandidateSagaEnabled(nextEnabled);
    try {
      const res = await fetch('/api/mirage/feature-flag', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-mirage-token': mirageSession.token,
          'x-user-id': currentUser.id || currentUser._id || currentUserId || '',
          'x-user-email': currentUser.email || '',
          'x-user-role': currentRole || '',
        },
        body: JSON.stringify({
          feature: 'candidate_saga_enabled',
          enabled: nextEnabled,
          userId: currentUser.id || currentUser._id || currentUserId || '',
          userEmail: currentUser.email || '',
          userRole: currentRole || '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCandidateSagaEnabled(prevVal);
        if (res.status === 401) {
          setMirageSession(null);
          try { sessionStorage.removeItem('ttt_mirage_session'); } catch (e) {}
        }
        toast.error(data?.error || 'Failed to save Candidate Saga configuration.');
        return { ok: false, error: data?.error };
      }
      setCandidateSagaEnabled(Boolean(data.candidate_saga_enabled));
      setFeatureFlagsLoaded(true);
      syncBusRef.current?.postMessage({
        type: 'FEATURE_FLAG_UPDATED',
        payload: { candidate_saga_enabled: Boolean(data.candidate_saga_enabled) },
      });
      if (data.expiresAt) {
        const refreshed = { ...mirageSession, expiresAt: data.expiresAt };
        setMirageSession(refreshed);
        try { sessionStorage.setItem('ttt_mirage_session', JSON.stringify(refreshed)); } catch (e) {}
      }
      toast.success(`Mirage Mode globally switched ${!nextEnabled ? 'ON (Stealth Active)' : 'OFF (Normal Mode)'}.`);
      return { ok: true, candidate_saga_enabled: Boolean(data.candidate_saga_enabled) };
    } catch (err) {
      setCandidateSagaEnabled(prevVal);
      toast.error('Network error while saving feature configuration. State restored.');
      return { ok: false, error: 'Network error' };
    }
  }, [isMirageAuthorized, mirageSession, currentUser, currentUserId, currentRole, candidateSagaEnabled]);

  const fetchMirageAuditLogs = useCallback(async () => {
    if (!isMirageAuthorized || !mirageSession?.token || !currentUser) return [];
    try {
      const res = await fetch('/api/mirage/audit-logs', {
        headers: {
          'x-mirage-token': mirageSession.token,
          'x-user-id': currentUser.id || currentUser._id || currentUserId || '',
          'x-user-email': currentUser.email || '',
          'x-user-role': currentRole || '',
        },
      });
      if (res.status === 401) {
        setMirageSession(null);
        try { sessionStorage.removeItem('ttt_mirage_session'); } catch (e) {}
        return [];
      }
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch (err) {
      return [];
    }
  }, [isMirageAuthorized, mirageSession, currentUser, currentUserId, currentRole]);

  const addUser = useCallback(async (newUser) => {
    // 1. Instant optimistic local update
    setUsers(prev => {
      const updated = [newUser, ...prev.filter(u => u.id !== newUser.id && u.email !== newUser.email)];
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('ttt_users', JSON.stringify(updated));
        } catch (e) {}
      }
      return updated;
    });

    // 2. Active sync to backend API with authoritative return
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-role': currentRole || 'management'
        },
        body: JSON.stringify({ ...newUser, requesterRole: currentRole || 'management' }),
      });
      if (res.ok) {
        const saved = await res.json();
        const normalized = { ...saved, id: saved.id || String(saved._id) };
        recentlyUpdatedUserMap.current.set(String(normalized.id), { timestamp: Date.now() });
        setUsers(prev => {
          const merged = prev.map(u => (u.id === newUser.id || u.email === newUser.email) ? { ...u, ...normalized } : u);
          try { localStorage.setItem('ttt_users', JSON.stringify(merged)); } catch (e) {}
          return merged;
        });
      } else {
        const errData = await res.json().catch(() => ({}));
        toast.error(errData.error || 'Failed to save new user to database.');
        return { ok: false };
      }
    } catch (err) {
      console.warn('Failed to sync new user to server:', err);
      toast.error('Server connection failed while saving user.');
      return { ok: false };
    }

    const roleName = ROLES[newUser.role]?.label || newUser.role;
    toast.success(`User "${newUser.name}" provisioned as ${roleName}!`);
    return { ok: true };
  }, [currentRole]);

  const updateUser = useCallback(async (userId, updatedData) => {
    const lockId = String(userId || updatedData?.previousId || '');
    if (lockId) {
      recentlyUpdatedUserMap.current.set(lockId, { timestamp: Date.now() });
    }

    // 1. Active sync to MongoDB Atlas backend first / in parallel with optimistic state
    setUsers(prev => {
      const updated = prev.map(u => {
        if (u.id === userId || u._id === userId || u.empId === userId || u.tttNbId === userId || (updatedData.previousEmail && u.email === updatedData.previousEmail)) {
          return { ...u, ...updatedData };
        }
        return u;
      });
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('ttt_users', JSON.stringify(updated));
        } catch (e) {}
      }
      return updated;
    });

    if (updatedData.avatar && (userId === currentUserId || (currentUser && (userId === currentUser.id || userId === currentUser._id || userId === currentUser.empId || userId === currentUser.tttNbId)))) {
      setUserAvatar(updatedData.avatar);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('ttt_user_avatar', updatedData.avatar);
        } catch (e) {}
      }
    }

    try {
      const res = await fetch(`/api/users/${encodeURIComponent(userId)}`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-role': currentRole || 'management'
        },
        body: JSON.stringify({ ...updatedData, requesterRole: currentRole || 'management' }),
      });
      if (res.ok) {
        const saved = await res.json();
        const normalized = { ...saved, id: saved.id || String(saved._id) };
        recentlyUpdatedUserMap.current.set(String(normalized.id), { timestamp: Date.now() });
        setUsers(prev => {
          const merged = prev.map(u => (
            u.id === userId ||
            u._id === userId ||
            u.id === normalized.id ||
            (updatedData.previousEmail && u.email === updatedData.previousEmail)
          ) ? { ...u, ...normalized } : u);
          try { localStorage.setItem('ttt_users', JSON.stringify(merged)); } catch (e) {}
          return merged;
        });

        // Update sessionUser if editing own profile
        if (currentUser && (currentUser.id === normalized.id || String(currentUser._id) === String(normalized._id))) {
          setSessionUser(normalized);
          try { localStorage.setItem('ttt_session_user', JSON.stringify(normalized)); } catch (e) {}
        }

        toast.success('User updated successfully in database!');
        return { ok: true, user: normalized };
      } else {
        const errData = await res.json().catch(() => ({}));
        toast.error(errData.error || 'Failed to update user in database.');
        return { ok: false, error: errData.error };
      }
    } catch (err) {
      console.warn('Failed to sync user update to server:', err);
      toast.error('Server unreachable while saving user changes.');
      return { ok: false };
    }
  }, [currentUserId, currentUser, currentRole]);

  const deleteUser = useCallback((userId) => {
    deletedUserIdsRef.current.add(String(userId));
    setUsers(prev => {
      const updated = prev.filter(u => u.id !== userId && u._id !== userId && u.empId !== userId && u.tttNbId !== userId);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('ttt_users', JSON.stringify(updated));
        } catch (e) {}
      }
      return updated;
    });

    // Sync deletion to MongoDB Atlas backend
    fetch(`/api/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    }).catch(err => console.warn('Failed to delete user on server:', err));

    toast.success('User deleted successfully from database and roster.');
  }, []);

  const addTask = useCallback((task) => {
    const providedSeqId = task.id && isValidSequentialTaskId(task.id) ? String(task.id) : '';
    const tempId = createTaskTempId();
    const id = providedSeqId || tempId;
    const candidateId = task.candidateId || (providedSeqId ? `CND-${providedSeqId.replace(/^TSK-/i, '')}` : `CND-${tempId}`);
    const assignee = getUserById(task.assigneeId);
    const creator = currentUser;
    const candidateName = task.candidateName || 'Candidate';
    const taskType = task.taskType || 'Interview';
    const date = task.date || new Date().toISOString().slice(0, 10);
    const isTaskExt = Boolean(
      task.isExternal === true ||
      task.taskSource === 'external' ||
      task.taskClassification === 'External' ||
      task.teamId === 'external' ||
      (task.teamName || '').toLowerCase() === 'external' ||
      currentRole === 'external_user' ||
      (currentUser?.name || '').toLowerCase() === 'manpatel' ||
      task.createdById === 'u-manpatel-01' ||
      task.externalCreator === 'Manpatel'
    );

    const srOwner = task.assignedSrId ? (users || []).find(u => u.id === task.assignedSrId || u.empId === task.assignedSrId) : null;
    const inferredTeamId = srOwner
      ? resolveMarketingTeamId(srOwner)
      : ((currentRole === 'marketing_tl' || currentRole === 'marketing_sr') ? resolveMarketingTeamId(currentUser) : '');
    const assignedTeam = isTaskExt
      ? { id: 'external', name: 'External', leadId: 'u-manpatel-01', leadName: 'Manpatel' }
      : (MARKETING_TEAMS.find(t => t.id === task.teamId || t.name === task.teamName)
          || MARKETING_TEAMS.find(t => t.id === inferredTeamId)
          || (inferredTeamId ? { id: inferredTeamId, name: resolveMarketingTeamName(inferredTeamId, currentUser) || inferredTeamId, leadId: currentUser?.id || '' } : { id: task.teamId || '', name: task.teamName || '', leadId: task.teamLeadId || '', leadName: task.teamLeadName || '' }));
    const codeName = assignee?.codeName || getTseCodeName(assignee?.name);

    const newTask = {
      ...task,
      id,
      _tempId: tempId,
      _optimistic: true,
      candidateId,
      date,
      dueDate: date,
      createdAt: date,
      techPerson: isTaskExt ? (task.techPerson || 'Unassigned') : (assignee?.name || task.techPerson || 'Unassigned'),
      codeName: isTaskExt ? (task.codeName || 'Unassigned') : codeName,
      candidateName,
      title: `${candidateName} — ${taskType}${task.companyName ? ` (${task.companyName})` : ''}`,
      position: task.position || 'Software Engineer',
      companyName: task.companyName || '',
      taskType,
      interviewRound: taskType === 'Interview' ? (task.interviewRound || task.interview_round || null) : null,
      interview_round: taskType === 'Interview' ? (task.interview_round || task.interviewRound || null) : null,
      interviewDateTime: task.interviewDateTime || '',
      interviewOutcome: task.interviewOutcome || null,
      duration: task.duration || '30 mins',
      status: task.status || 'Pending',
      remark: task.remark || '',
      description: task.description || '',
      notes: task.notes || '',
      teamId: isTaskExt ? 'external' : assignedTeam.id,
      teamName: isTaskExt ? 'External' : assignedTeam.name,
      teamLeadId: isTaskExt ? 'u-manpatel-01' : assignedTeam.leadId,
      assignedSrId: isTaskExt ? 'u-manpatel-01' : (task.assignedSrId || ''),
      assignedSrName: isTaskExt ? (currentUser?.name || 'Manpatel') : (task.assignedSrName || ''),
      assignedSrEmail: isTaskExt ? (currentUser?.email || 'manpatel@external.com') : (task.assignedSrEmail || ''),
      pocId: isTaskExt ? 'u-manpatel-01' : (task.assignedSrId || task.pocId || ''),
      recruiterName: isTaskExt ? (currentUser?.name || 'Manpatel') : (task.assignedSrName || task.recruiterName || assignedTeam.name),
      isExternal: isTaskExt,
      taskSource: isTaskExt ? 'external' : 'internal',
      taskClassification: isTaskExt ? 'External' : 'Internal',
      externalCreator: isTaskExt ? (currentUser?.name || 'Manpatel') : '',
      externalCreatorId: isTaskExt ? (currentUser?.id || 'u-manpatel-01') : '',
      creatorName: isTaskExt ? (currentUser?.name || 'Manpatel') : (creator?.name || ''),
      createdByName: isTaskExt ? (currentUser?.name || 'Manpatel') : (creator?.name || ''),
      createdByEmail: isTaskExt ? (currentUser?.email || 'manpatel@external.com') : (creator?.email || ''),
      creatorEmail: isTaskExt ? (currentUser?.email || 'manpatel@external.com') : (creator?.email || ''),
      createdById: isTaskExt ? (currentUser?.id || 'u-manpatel-01') : (creator?.id || ''),
      completionRemark: '',
      assigneeId: isTaskExt ? '' : (assignee?.id || task.assigneeId),
      timeline: [
        { at: date, event: isTaskExt ? 'Submitted for TM Technical Assignment' : (assignee?.name ? `Assigned to ${assignee.name} for ${taskType}` : `Created as unassigned for ${taskType}`), by: creator?.name || (isTaskExt ? 'Manpatel' : 'TM') },
      ],
      attachments: Array.isArray(task.attachments) ? task.attachments : [],
    };

    setTasks(prev => {
      if (prev.some(task => isSameTask(task, newTask))) return prev;
      const updated = [newTask, ...prev];
      persistTasksToStorage(updated);
      return updated;
    });
    syncBusRef.current?.postMessage({ type: 'TASK_CREATED', payload: newTask });

    // Also auto-create linked feedback session for Marketing/External console
    const matchingTse = TECH_SUPPORT_TEAM.find(t =>
      (codeName && t.supportName.toLowerCase() === codeName.toLowerCase()) ||
      (assignee?.name && t.employeeName.toLowerCase().includes(assignee.name.toLowerCase())) ||
      (assignee?.name && t.supportName.toLowerCase() === assignee.name.toLowerCase()) ||
      (assignee?.id && (t.id === assignee.id || TSE_IDS[assignee.id] === t.id)) ||
      (assignee?.empId && t.id === assignee.empId)
    );

    const resolvedOfficialId = matchingTse?.id || (codeName && TSE_IDS[codeName]) || assignee?.empId || assignee?.tttNbId || (codeName && TSM_IDS[codeName]) || (assignee?.name && TSM_IDS[assignee.name]) || '';
    const resolvedCodeName = matchingTse?.supportName || codeName || assignee?.codeName || assignee?.name || (task.techPerson && task.techPerson !== 'Unassigned' ? task.techPerson : 'Unassigned');
    const resolvedRealName = matchingTse?.employeeName || getTseRealName(resolvedCodeName) || assignee?.name || '';
    const resolvedEmail = matchingTse?.email || assignee?.email || '';

    const linkedFeedback = {
      id: `fb-task-${id}`,
      taskId: id,
      date,
      techSupport: resolvedCodeName,
      techSupportId: resolvedOfficialId,
      techSupportEmail: resolvedEmail,
      employeeName: resolvedRealName,
      candidateName,
      candidateEmail: task.candidateEmail || '',
      recruiterName: isTaskExt ? (currentUser?.name || 'Manpatel') : (task.assignedSrName || task.recruiterName || assignedTeam.name),
      pocId: isTaskExt ? 'u-manpatel-01' : (task.assignedSrId || task.pocId || ''),
      teamId: isTaskExt ? 'external' : assignedTeam.id,
      teamLeadId: isTaskExt ? 'u-manpatel-01' : assignedTeam.leadId,
      teamName: isTaskExt ? 'External' : assignedTeam.name,
      jobRole: task.position || 'Software Engineer',
      company: task.companyName || '',
      round: taskType,
      techSupportType: taskType,
      isExternal: isTaskExt,
      taskSource: isTaskExt ? 'external' : 'internal',
      externalCreator: isTaskExt ? (currentUser?.name || 'Manpatel') : '',
      externalCreatorId: isTaskExt ? (currentUser?.id || 'u-manpatel-01') : '',
      timestamp: new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
      candidateFeedback: {
        submitted: false,
        performanceRating: null,
        experienceRating: null,
        comments: '',
        timestamp: null,
      },
      marketingReview: null,
    };
    updateFeedbacksWithStorage(prev => [linkedFeedback, ...prev]);

    // Save in MongoDB Atlas (Mumbai) — let backend assign authoritative sequential TSK-XXXX ID
    recentlyUpdatedTaskMap.current.set(String(id), { patch: newTask, timestamp: Date.now() });
    const postPayload = { ...newTask, _tempId: tempId };
    if (!providedSeqId) {
      delete postPayload.id;
      if (String(postPayload.candidateId || '').startsWith('CND-TMP-')) {
        delete postPayload.candidateId;
      }
    }
    delete postPayload._optimistic;

    fetchWithTimeout('/api/tasks?role=' + (isTaskExt ? 'external_user' : ''), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-role': isTaskExt ? 'external_user' : (currentRole || ''),
        'x-user-id': String(currentUser?.id || currentUser?._id || currentUser?.email || ''),
        ...(currentUser?.email ? { 'x-user-email': currentUser.email } : {}),
      },
      body: JSON.stringify(postPayload),
    }, 20000)
      .then(async res => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const error = new Error(data?.error || 'Task could not be created.');
          error.code = data?.code;
          throw error;
        }
        return data;
      })
      .then((data) => {
        const savedTask = { ...newTask, ...data?.task, _optimistic: false };
        recentlyUpdatedTaskMap.current.delete(String(id));
        recentlyUpdatedTaskMap.current.delete(String(tempId));
        [savedTask.id, savedTask._id].filter(Boolean).forEach(value => {
          recentlyUpdatedTaskMap.current.set(String(value), { patch: savedTask, timestamp: Date.now() });
        });
        setTasks(prev => {
          const updated = dedupeTasks(prev.map(task => (
            task.id === id || task._tempId === tempId || isSameTask(task, savedTask)
              ? { ...task, ...savedTask, _optimistic: false }
              : task
          )));
          persistTasksToStorage(updated);
          return updated;
        });
        const resolvedTaskId = savedTask.id || id;
        const resolvedFbId = `fb-task-${resolvedTaskId}`;
        const tempFbId = `fb-task-${id}`;
        updateFeedbacksWithStorage(prev => prev.map(f => (
          (f.id === tempFbId || f.taskId === id || f.taskId === tempId)
            ? { ...f, id: resolvedFbId, taskId: resolvedTaskId }
            : f
        )));
        setNotifications(prev => prev.map(n => (
          (n.taskId === id || n.taskId === tempId)
            ? {
                ...n,
                taskId: resolvedTaskId,
                message: String(n.message || '')
                  .replace(id, resolvedTaskId)
                  .replace('Pending ID:', `${resolvedTaskId}:`),
              }
            : n
        )));
        toast.success(`Task ${resolvedTaskId} created successfully.`);
        const sp = new URLSearchParams();
        if (currentRole) sp.set('role', currentRole);
        if (currentUser?.id) sp.set('userId', String(currentUser.id));
        const ct = resolveMarketingTeamId(currentUser);
        if (ct) sp.set('teamId', ct);
        fetch(`/api/feedbacks${sp.toString() ? `?${sp.toString()}` : ''}`)
          .then(res => res.json())
          .then(list => {
            if (Array.isArray(list) && list.length > 0) {
              setFeedbacks(list);
              try { localStorage.setItem('ttt_feedbacks', JSON.stringify(list)); } catch (e) { }
            }
          })
          .catch(() => { });
      })
      .catch((err) => {
        console.warn('Network or server error while posting task:', err);
        recentlyUpdatedTaskMap.current.delete(String(id));
        recentlyUpdatedTaskMap.current.delete(String(tempId));
        setTasks(prev => {
          const updated = prev.filter(task => !((task.id === id || task._tempId === tempId) && task._optimistic));
          persistTasksToStorage(updated);
          return updated;
        });
        updateFeedbacksWithStorage(prev => prev.filter(f => f.id !== `fb-task-${id}` && f.taskId !== tempId));
        toast.error(`Task creation failed: ${err.message}`);
      });

    setNotifications(prev => [{
      id: `n-${Date.now()}`,
      type: 'task',
      title: 'New task created',
      message: `${providedSeqId || 'Pending ID'}: ${candidateName} (${taskType}) ${assignee?.name ? `assigned to ${assignee.name}` : 'created as unassigned'}`,
      time: 'just now',
      read: false,
      taskId: id,
      teamId: newTask.teamId,
      teamName: newTask.teamName,
      teamLeadId: newTask.teamLeadId,
      assignedSrId: newTask.assignedSrId,
      assignedSrName: newTask.assignedSrName,
      assigneeId: newTask.assigneeId,
      isExternal: newTask.isExternal,
    }, ...prev]);
    return newTask;
  }, [currentUser, currentRole, users, updateFeedbacksWithStorage]);

  const updateTask = useCallback((id, patch, note) => {
    const resolvedId = (id && id !== 'undefined') ? id : (patch?.id || patch?._id || '');
    if (!resolvedId) {
      console.warn('updateTask called without valid taskId:', { id, patch });
      return;
    }

    // Lock this task locally so background polling never reverts the user's immediate action
    const existingLock = recentlyUpdatedTaskMap.current.get(String(resolvedId));
    recentlyUpdatedTaskMap.current.set(String(resolvedId), {
      patch: { ...(existingLock?.patch || {}), ...patch },
      timestamp: Date.now(),
    });

    setTasks(prev => {
      const updatedList = prev.map(t => {
        if (t.id !== resolvedId && t._id !== resolvedId) return t;
        const updated = { ...t, ...patch };
        if (note) {
          updated.timeline = [
            ...(t.timeline || []),
            { at: new Date().toISOString().slice(0, 10), event: note, by: currentUser?.name || 'System' },
          ];
        }
        return updated;
      });
      persistTasksToStorage(updatedList);
      return updatedList;
    });
    syncBusRef.current?.postMessage({ type: 'TASK_UPDATED', payload: { id: resolvedId, ...patch } });

    // Persist to MongoDB Atlas via PUT endpoint
    fetchWithTimeout(`/api/tasks/${resolvedId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-user-role': currentRole || '',
        'x-user-id': String(currentUser?.id || currentUser?._id || currentUser?.email || ''),
        ...(currentUser?.email ? { 'x-user-email': currentUser.email } : {}),
      },
      body: JSON.stringify(patch),
    }, 20000)
      .then(async res => {
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error || 'Task could not be updated.');
        return data;
      })
      .then(serverUpdated => {
        if (serverUpdated && (serverUpdated.id || serverUpdated._id)) {
          [resolvedId, serverUpdated.id, serverUpdated._id].filter(Boolean).forEach(value => {
            const key = String(value);
            const existing = recentlyUpdatedTaskMap.current.get(key);
            recentlyUpdatedTaskMap.current.set(key, {
              patch: { ...(existing?.patch || {}), ...serverUpdated },
              timestamp: Date.now(),
            });
          });
          // Reconcile with authoritative server response
          setTasks(prev => {
            const updated = prev.map(t => (t.id === serverUpdated.id || (serverUpdated._id && t._id === serverUpdated._id)) ? { ...t, ...serverUpdated } : t);
            persistTasksToStorage(updated);
            return updated;
          });
        }
      })
      .catch((err) => {
        console.warn('Failed to sync task update to server:', err);
        const key = String(resolvedId);
        const existing = recentlyUpdatedTaskMap.current.get(key);
        if (existing) {
          recentlyUpdatedTaskMap.current.set(key, { ...existing, timestamp: Date.now() });
        }
      });

    // Sync date and key attributes to linked feedback in state
    if (patch.date || patch.interviewDateTime || patch.candidateName || patch.companyName || patch.position) {
      updateFeedbacksWithStorage(prev => prev.map(f => {
        if (f.taskId === resolvedId || f.id === `fb-task-${resolvedId}`) {
          const newDate = patch.date || (patch.interviewDateTime ? patch.interviewDateTime.slice(0, 10) : f.date);
          return {
            ...f,
            date: newDate,
            candidateName: patch.candidateName || f.candidateName,
            company: patch.companyName || f.company,
            jobRole: patch.position || f.jobRole,
          };
        }
        return f;
      }));
    }

    toast.success(note || 'Task updated.');
  }, [currentUser, currentRole, updateFeedbacksWithStorage]);

  const assignMarketingSr = useCallback((taskId, srUser) => {
    if (!srUser) return;
    if (currentRole === 'tse') {
      toast.error('TE cannot assign or change Senior Recruiter.');
      return;
    }
    const currentTask = (tasks || []).find(t => t.id === taskId);
    if (currentRole === 'tsm' && currentTask && (currentTask.assignedSrId || currentTask.assignedSrName)) {
      toast.error('Senior Recruiter is already assigned and locked for TM.');
      return;
    }
    const patch = {
      assignedSrId: srUser.id,
      assignedSrName: srUser.name,
      assignedSrEmail: srUser.email,
      pocId: srUser.id,
      recruiterName: srUser.name,
    };
    updateTask(taskId, patch, `Assigned to Senior Recruiter ${srUser.name} by ${currentUser?.name || 'Marketing TL'}`);
  }, [currentUser, currentRole, tasks, updateTask]);

  const reassignTask = useCallback((id, newAssigneeId) => {
    const newUser = users.find(u => u.id === newAssigneeId) || getUserById(newAssigneeId);
    if (!newUser) return;

    // Resolve code name, real name, and authoritative official TE or TM ID
    const matchingTse = TECH_SUPPORT_TEAM.find(t =>
      t.id === newUser.id ||
      t.id === newUser.empId ||
      t.supportName.toLowerCase() === (newUser.codeName || newUser.name || '').toLowerCase() ||
      t.employeeName.toLowerCase().includes((newUser.name || '').toLowerCase())
    );

    const codeName = matchingTse?.supportName || newUser.codeName || newUser.name;
    const realName = matchingTse?.employeeName || newUser.name || codeName;
    const officialId = matchingTse?.id || newUser.empId || newUser.tttNbId || TSE_IDS[newUser.id] || TSE_IDS[codeName] || TSE_IDS[realName] || TSM_IDS[codeName] || TSM_IDS[realName] || '';
    const email = matchingTse?.email || newUser.email || '';

    const patch = {
      assigneeId: newAssigneeId,
      techPerson: codeName,
      codeName: codeName,
      techPersonId: officialId,
    };

    updateTask(id, patch, `Reassigned to ${codeName} (${realName})`);

    // Synchronously sync to linked feedback record in state
    updateFeedbacksWithStorage(prev => prev.map(f => {
      if (f.taskId === id || f.id === `fb-task-${id}`) {
        return {
          ...f,
          techSupport: codeName,
          techSupportId: officialId,
          employeeName: realName,
          codeName: codeName,
          techSupportEmail: email,
        };
      }
      return f;
    }));
  }, [users, tasks, updateTask, updateFeedbacksWithStorage]);

  const changeTaskStatus = useCallback((id, status, completionRemark) => {
    const patch = { status };
    if (completionRemark) {
      patch.completionRemark = completionRemark;
      patch.remark = completionRemark;
    }
    const note = status === 'Done' && completionRemark
      ? `Task marked as Done by ${currentUser?.name || 'TE'}: ${completionRemark}`
      : `Status changed to ${status}`;
    updateTask(id, patch, note);
  }, [currentUser, updateTask]);

  const deleteTask = useCallback(async (taskOrId) => {
    const task = typeof taskOrId === 'object' && taskOrId !== null ? taskOrId : null;
    const id = String(task?.id || (task ? '' : taskOrId) || '');
    const mongoId = String(task?._id || '');
    const targetId = mongoId || id;
    if (!targetId || [id, mongoId, targetId].some(value => value && deletingTaskIdsRef.current.has(String(value)))) return;
    [id, mongoId, targetId].filter(Boolean).forEach(value => deletingTaskIdsRef.current.add(String(value)));

    try {
      const res = await fetchWithTimeout(`/api/tasks/${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
        headers: {
          'x-user-role': currentRole || '',
          'x-user-id': String(currentUser?.id || currentUser?._id || currentUser?.email || ''),
          ...(currentUser?.email ? { 'x-user-email': currentUser.email } : {}),
        },
      }, 20000);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Task could not be deleted.');

      const deletedId = String(data?.id || id);
      const deletedMongoId = String(data?._id || mongoId || '');
      [id, deletedId, targetId, deletedMongoId].filter(Boolean).forEach(value => {
        deletedTaskIdsRef.current.add(String(value));
        recentlyUpdatedTaskMap.current.delete(String(value));
      });
      setTasks(prev => {
        const updated = removeTaskByIdentity(prev, { id: deletedId || id, _id: deletedMongoId });
        persistTasksToStorage(updated);
        return updated;
      });
      syncBusRef.current?.postMessage({
        type: 'TASK_DELETED',
        payload: { id: deletedId || id, taskId: id, _id: deletedMongoId },
      });
      toast.success(`Task ${id} deleted successfully. Linked feedback preserved.`);
    } catch (err) {
      console.warn('Failed to delete task on server:', err);
      toast.error(`Task deletion failed: ${err.message}`);
    } finally {
      [id, mongoId, targetId].filter(Boolean).forEach(value => deletingTaskIdsRef.current.delete(String(value)));
    }
  }, [currentUser, currentRole]);

  const unassignTask = useCallback((id) => {
    const unassignPatch = {
      assigneeId: '',
      techPerson: 'Unassigned',
      codeName: 'Unassigned',
      techPersonId: '',
    };
    updateTask(id, unassignPatch, `TE unassigned by ${currentUser?.name || 'TM'}. Task ready for reassignment.`);
    fetchWithTimeout(`/api/tasks/${id}/unassign`, {
      method: 'PUT',
      headers: { 
        'Content-Type': 'application/json',
        'x-user-role': currentRole || '',
        'x-user-id': String(currentUser?.id || currentUser?._id || currentUser?.email || ''),
        ...(currentUser?.email ? { 'x-user-email': currentUser.email } : {}),
      },
      body: JSON.stringify({ by: currentUser?.name || 'TM', currentRole: currentRole || '' }),
    }, 20000).catch(err => console.warn('Failed to unassign task on server:', err));
    toast.success(`Task ${id} has been unassigned.`);
  }, [currentUser, currentRole, updateTask]);

  const addMarketingReview = useCallback((feedbackId, reviewData) => {
    if (currentRole === 'marketing_tl') {
      toast.error('Marketing TL is not authorized to submit internal TE reviews.');
      return;
    }

    updateFeedbacksWithStorage(prev => prev.map(item => {
      if (item.id !== feedbackId) return item;
      return {
        ...item,
        marketingReview: {
          reviewed: true,
          ...reviewData,
          reviewedBy: reviewData.reviewedBy || currentUser?.name || 'Marketing Reviewer',
          timestamp: reviewData.timestamp || new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
        },
      };
    }));

    // Update in MongoDB Atlas
    fetch(`/api/feedbacks/${feedbackId}/marketing`, {
      method: 'PUT',
      headers: { 
        'Content-Type': 'application/json',
        'x-user-role': currentRole || '',
      },
      body: JSON.stringify({ ...reviewData, role: currentRole }),
    }).catch(() => { });

    toast.success('Marketing Review saved successfully.');
  }, [currentRole, currentUser, updateFeedbacksWithStorage]);

  const submitInterviewFeedback = useCallback((interviewId, feedback) => {
    const rawOutcome = feedback.decision || feedback.outcome || null;
    const newStatus = feedback.stage || (
      ['Cleared', 'Passed', 'Moved to Next Round', 'Offer Received', 'Selected'].includes(rawOutcome)
        ? 'Cleared'
        : (rawOutcome === 'Rejected' || rawOutcome === 'Failed') ? 'Rejected' : 'Hold'
    );

    const isRejectedOrHold = ['Rejected', 'Hold'].includes(newStatus);
    const finalOutcome = isRejectedOrHold ? null : rawOutcome;
    const outcome = finalOutcome || rawOutcome;

    // 1. Update task in MongoDB & App state
    const taskId = interviewId;
    const isDone = ['Cleared', 'Rejected', 'Hold', 'Interview Completed - Feedback Received', 'Interview Completed - Feedback Pending', 'Selected', 'Offer Released', 'Joined'].includes(newStatus) ||
                   ['Cleared', 'Rejected', 'Selected', 'Offer Released', 'Joined'].includes(rawOutcome);
    const isRescheduled = newStatus === 'Interview Rescheduled' || newStatus === 'Rescheduled';

    updateTask(taskId, {
      interviewOutcome: finalOutcome,
      interviewStatus: newStatus,
      status: isDone ? 'Done' : (isRescheduled ? 'Reschedule' : 'Pending'),
      completionRemark: feedback.remarks || `Interview evaluation: ${newStatus}`,
    }, `Interview status updated by ${currentUser?.name || 'Reviewer'}: ${newStatus}`);

    // 2. Also record in feedbacks state and /api/feedbacks
    const fbId = `fb-task-${taskId}`;
    if (currentRole !== 'marketing_tl' && (feedback.technical || feedback.overall)) {
      addMarketingReview(fbId, {
        technical: feedback.technical,
        communication: feedback.communication,
        overallRating: feedback.overall,
        feedbackRemarks: feedback.remarks,
        decision: outcome,
        reviewerName: currentUser?.name || 'Reviewer',
      });
    } else {
      updateFeedbacksWithStorage(prev => prev.map(f => {
        if (f.taskId === taskId || f.id === fbId) {
          return {
            ...f,
            interviewOutcome: outcome,
            decision: outcome,
          };
        }
        return f;
      }));
    }

    // 3. Update local standalone interview state if any
    setInterviews(prev => prev.map(iv => {
      if (iv.id !== interviewId) return iv;
      return { ...iv, feedback, feedbackSubmitted: true, status: newStatus, interviewOutcome: outcome };
    }));

    const targetTask = (tasks || []).find(t => t.id === interviewId || t.id === taskId);
    setNotifications(prev => [{
      id: `n-${Date.now()}`,
      type: 'interview',
      title: 'Interview updated',
      message: `${interviewId}: ${newStatus} (${outcome})`,
      time: 'just now',
      read: false,
      taskId: targetTask?.id || taskId,
      teamId: targetTask?.teamId,
      teamName: targetTask?.teamName,
      teamLeadId: targetTask?.teamLeadId,
      assignedSrId: targetTask?.assignedSrId,
      assignedSrName: targetTask?.assignedSrName,
      assigneeId: targetTask?.assigneeId,
      isExternal: targetTask?.isExternal,
    }, ...prev]);
    toast.success('Interview status and outcome updated successfully.');
  }, [currentUser, currentRole, updateTask, addMarketingReview, updateFeedbacksWithStorage]);

  const updateInterviewStatus = useCallback((id, status) => {
    let patch = { interviewStatus: status };
    if (status === 'Cleared') {
      patch.status = 'Done';
      patch.interviewOutcome = 'Selected';
    } else if (status === 'Rejected') {
      patch.status = 'Done';
      patch.interviewOutcome = 'Rejected';
    } else if (status === 'Hold') {
      patch.status = 'Done';
      patch.interviewOutcome = 'On Hold';
    } else if (status === 'Interview Completed - Feedback Received') {
      patch.status = 'Done';
    } else if (status === 'Interview Completed - Feedback Pending') {
      patch.status = 'Done';
    } else if (status === 'Interview Rescheduled' || status === 'Rescheduled' || status === 'Reschedule') {
      patch.status = 'Reschedule';
      patch.interviewOutcome = null;
    } else if (status === 'Scheduled') {
      patch.status = 'Pending';
      patch.interviewOutcome = null;
    }
    updateTask(id, patch, `Interview status changed to ${status}`);
    setInterviews(prev => prev.map(iv => iv.id === id ? { ...iv, status } : iv));
    toast.success(`Interview moved to ${status}`);
  }, [updateTask]);

  const markNotificationRead = useCallback((id) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  }, []);

  const markAllRead = useCallback(() => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    toast.success('All notifications marked as read.');
  }, []);

  // Milestone 6: Strict 24-Hour SLA Ticket Management & Auto-Escalation
  const addSlaTicket = useCallback((ticketData) => {
    const id = ticketData.id || `SLA-${Date.now()}`;
    const createdAt = ticketData.createdAt || new Date().toISOString();
    const deadline = ticketData.deadline || new Date(new Date(createdAt).getTime() + 24 * 60 * 60 * 1000).toISOString();
    const isOverdue = ticketData.status !== 'Resolved' && new Date(deadline) < new Date();

    const newTicket = {
      ...ticketData,
      id,
      ticketNumber: ticketData.ticketNumber || `TKT-${Math.floor(1000 + Math.random() * 9000)}`,
      status: ticketData.status || 'Open',
      slaHours: 24,
      deadline,
      isOverdue,
      createdAt,
      actionTaken: ticketData.actionTaken || '',
      resolutionDetails: ticketData.resolutionDetails || '',
    };

    setSlaTickets(prev => {
      const exists = prev.some(t => t.id === id || (t.interviewId && t.interviewId === newTicket.interviewId));
      if (exists) return prev;
      const updated = [newTicket, ...prev];
      try { localStorage.setItem('ttt_sla_tickets', JSON.stringify(updated)); } catch (e) {}
      return updated;
    });

    fetch('/api/sla-tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newTicket),
    }).catch(() => {});

    toast.error(`⚠️ Low Rating Escalation (24h SLA): Ticket ${newTicket.ticketNumber} created for TM resolution.`);
    return newTicket;
  }, []);

  const updateSlaTicket = useCallback((ticketId, patch) => {
    setSlaTickets(prev => {
      const updated = prev.map(t => t.id === ticketId ? { ...t, ...patch } : t);
      try { localStorage.setItem('ttt_sla_tickets', JSON.stringify(updated)); } catch (e) {}
      return updated;
    });

    fetch(`/api/sla-tickets/${ticketId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }).catch(() => {});

    toast.success('SLA Ticket updated successfully.');
  }, []);

  const updateInterviewOutcome = useCallback((taskId, outcome) => {
    if (!taskId || taskId === 'undefined') return;
    const currentTask = (tasks || []).find(t => t.id === taskId || t._id === taskId);
    const resolvedId = currentTask?.id || taskId;
    const oldOutcome = currentTask?.interviewOutcome || 'Unset';
    const auditEntry = {
      changedBy: currentUser?.name || 'User',
      changedById: currentUser?.id,
      role: currentRole,
      at: new Date().toISOString(),
      oldValue: oldOutcome,
      newValue: outcome,
    };
    const auditTrail = [...(currentTask?.outcomeAuditTrail || []), auditEntry];

    setTasks(prev => {
      const updated = prev.map(t => (t.id === resolvedId || t._id === resolvedId) ? { ...t, interviewOutcome: outcome, outcomeAuditTrail: auditTrail } : t);
      persistTasksToStorage(updated);
      return updated;
    });
    setInterviews(prev => prev.map(iv => (iv.id === resolvedId || iv._id === resolvedId) ? { ...iv, interviewOutcome: outcome, outcomeAuditTrail: auditTrail } : iv));

    fetch(`/api/tasks/${resolvedId}/outcome`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ outcome, outcomeAuditTrail: auditTrail }),
    }).catch(() => {});

    toast.success(`Interview outcome recorded: ${outcome}`);
  }, [tasks, currentUser, currentRole]);

  // Milestone 2: 30-Minute Interview Reminder Monitor for TE
  React.useEffect(() => {
    if (currentRole !== 'tse' || !currentUser) return;

    const checkUpcomingReminders = () => {
      const now = new Date();
      tasks.forEach(t => {
        if (t.taskType === 'Interview' && t.interviewDateTime && (t.assigneeId === currentUser.id || t.techPerson === currentUser.name)) {
          const target = new Date(t.interviewDateTime);
          const diffMin = Math.round((target.getTime() - now.getTime()) / (1000 * 60));
          if (diffMin >= 0 && diffMin <= 30 && !t._reminderNotified) {
            toast.error(`⏰ INTERVIEW REMINDER: Candidate session with ${t.candidateName} starts in ${diffMin} minutes!`, {
              duration: 8000,
            });
            t._reminderNotified = true;
          }
        }
      });
    };

    checkUpcomingReminders();
    const interval = setInterval(checkUpcomingReminders, 60000);
    return () => clearInterval(interval);
  }, [currentRole, currentUser, tasks]);

  const submitCandidateFeedback = useCallback((feedbackId, feedbackData) => {
    if (!candidateSagaEnabled) {
      toast.error('This form is no longer accepting responses.');
      return;
    }
    const rawTaskId = String(feedbackId).replace('fb-task-', '');

    // Sync candidate feedback to tasks state
    setTasks(prev => prev.map(t => {
      if (String(t.id) !== rawTaskId) return t;
      return {
        ...t,
        candidateFeedback: {
          submitted: true,
          ...feedbackData,
          timestamp: feedbackData.timestamp || new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
        },
      };
    }));

    // Sync candidate feedback to feedbacks state
    updateFeedbacksWithStorage(prev => {
      const exists = prev.some(item => item.id === feedbackId || (item.taskId && String(item.taskId) === rawTaskId));
      if (exists) {
        return prev.map(item => {
          if (item.id !== feedbackId && (!item.taskId || String(item.taskId) !== rawTaskId)) return item;
          return {
            ...item,
            candidateFeedback: {
              submitted: true,
              ...feedbackData,
              timestamp: feedbackData.timestamp || new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
            },
          };
        });
      }

      // If feedback record wasn't pre-created in feedbacks list, synthesize and append it
      const linkedTask = (tasks || []).find(t => String(t.id) === rawTaskId);
      const assignedUserId = linkedTask?.assigneeId;
      const matchingTse = TECH_SUPPORT_TEAM.find(item =>
        item.id === assignedUserId ||
        TSE_IDS[assignedUserId] === item.id ||
        (linkedTask?.codeName && item.supportName.toLowerCase() === linkedTask.codeName.toLowerCase()) ||
        (linkedTask?.techPerson && item.employeeName.toLowerCase().includes(linkedTask.techPerson.toLowerCase()))
      );

      const isExt = Boolean(linkedTask?.isExternal || feedbackData.isExternal);
      const newRecord = {
        id: feedbackId,
        taskId: rawTaskId,
        date: linkedTask?.date || new Date().toISOString().slice(0, 10),
        techSupport: matchingTse?.supportName || linkedTask?.codeName || 'Abhishek',
        techSupportId: matchingTse?.id || 'TSE-NB-001',
        techSupportEmail: matchingTse?.email || 'nbtech1@netbounceplacement.com',
        employeeName: matchingTse?.employeeName || 'Harit verma',
        candidateName: linkedTask?.candidateName || feedbackData.candidateName || 'Candidate',
        candidateEmail: linkedTask?.candidateEmail || feedbackData.candidateEmail || '',
        recruiterName: linkedTask?.assignedSrName || (isExt ? (feedbackData.externalCreator || linkedTask?.externalCreator || 'Manpatel') : 'Senior Recruiter'),
        teamName: linkedTask?.teamName || (isExt ? 'External' : 'Team Mukesh'),
        jobRole: linkedTask?.position || 'Software Engineer',
        company: linkedTask?.companyName || linkedTask?.company || '',
        round: linkedTask?.taskType || 'Interview',
        techSupportType: linkedTask?.taskType || 'Interview',
        isExternal: isExt,
        taskSource: isExt ? 'external' : 'internal',
        taskClassification: isExt ? 'External' : 'Internal',
        externalCreator: isExt ? (feedbackData.externalCreator || linkedTask?.externalCreator || 'Manpatel') : '',
        externalCreatorId: isExt ? (feedbackData.externalCreatorId || linkedTask?.externalCreatorId || 'u-manpatel-01') : '',
        candidateFeedback: {
          submitted: true,
          ...feedbackData,
          timestamp: feedbackData.timestamp || new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
        },
        marketingReview: null,
      };

      return [newRecord, ...prev];
    });

    // Auto-escalate if rating <= 3 stars with strict 24-hour SLA
    const rating = Number(feedbackData.performanceRating) || Number(feedbackData.experienceRating) || 5;
    if (rating <= 3) {
      const session = feedbacks.find(f => f.id === feedbackId);
      const matchingUser = users.find(u =>
        u.id === session?.techSupportId ||
        u.empId === session?.techSupportId ||
        u.tttNbId === session?.techSupportId ||
        u.name === session?.employeeName ||
        u.name === session?.techSupport ||
        u.codeName === session?.techSupport
      );
      const matchingTse = TECH_SUPPORT_TEAM.find(t =>
        t.id === session?.techSupportId ||
        t.supportName.toLowerCase() === (session?.techSupport || '').toLowerCase() ||
        t.employeeName.toLowerCase().includes((session?.employeeName || '').toLowerCase())
      );
      const tseCodeName = matchingUser?.codeName || matchingTse?.supportName || session?.techSupport || 'TE-ID';
      const tseRealName = matchingUser?.name || matchingTse?.employeeName || session?.employeeName || session?.techSupport || 'TE';
      const tsmUser = users.find(u => u.role === 'tsm' && (matchingUser?.teamId ? u.teamId === matchingUser.teamId : true)) || users.find(u => u.role === 'tsm');
      const responsibleTsm = tsmUser?.name || 'Tech Support Manager';
      const responsibleTsmId = tsmUser?.id || 'u-tsm-01';

      addSlaTicket({
        candidateName: session?.candidateName || feedbackData.candidateName || 'Candidate',
        companyName: session?.company || 'Client Assessment',
        interviewId: feedbackId,
        techSupport: tseRealName,
        techSupportId: session?.techSupportId || tseCodeName,
        tseCodeName,
        tseRealName,
        rating,
        comments: feedbackData.comments || 'Low rating logged by candidate (<= 3 stars).',
        slaHours: 24,
        responsibleTsm,
        responsibleTsmId,
      });
    }

    // Update in MongoDB Atlas
    fetch(`/api/feedbacks/${feedbackId}/candidate`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(feedbackData),
    }).catch(() => { });

    toast.success('Candidate feedback updated successfully.');
  }, [updateFeedbacksWithStorage, feedbacks, tasks, users, addSlaTicket]);

  const addSagaFeedback = useCallback((newRecord) => {
    if (!candidateSagaEnabled) {
      toast.error('This form is no longer accepting responses.');
      return;
    }
    updateFeedbacksWithStorage(prev => [newRecord, ...prev]);

    // Auto-escalate if rating <= 3 stars with strict 24-hour SLA
    const cRating = Number(newRecord.candidateFeedback?.performanceRating) || Number(newRecord.candidateFeedback?.experienceRating) || 5;
    if (cRating <= 3) {
      const matchingUser = users.find(u =>
        u.id === newRecord.techSupportId ||
        u.empId === newRecord.techSupportId ||
        u.tttNbId === newRecord.techSupportId ||
        u.name === newRecord.employeeName ||
        u.name === newRecord.techSupport ||
        u.codeName === newRecord.techSupport
      );
      const matchingTse = TECH_SUPPORT_TEAM.find(t =>
        t.id === newRecord.techSupportId ||
        t.supportName.toLowerCase() === (newRecord.techSupport || '').toLowerCase() ||
        t.employeeName.toLowerCase().includes((newRecord.employeeName || '').toLowerCase())
      );
      const tseCodeName = matchingUser?.codeName || matchingTse?.supportName || newRecord.techSupport || 'TE-ID';
      const tseRealName = matchingUser?.name || matchingTse?.employeeName || newRecord.employeeName || newRecord.techSupport || 'TE';
      const tsmUser = users.find(u => u.role === 'tsm' && (matchingUser?.teamId ? u.teamId === matchingUser.teamId : true)) || users.find(u => u.role === 'tsm');
      const responsibleTsm = tsmUser?.name || 'Tech Support Manager';
      const responsibleTsmId = tsmUser?.id || 'u-tsm-01';

      addSlaTicket({
        candidateName: newRecord.candidateName || 'Candidate',
        companyName: newRecord.company || 'Client Assessment',
        interviewId: newRecord.id,
        techSupport: tseRealName,
        techSupportId: newRecord.techSupportId || tseCodeName,
        tseCodeName,
        tseRealName,
        rating: cRating,
        comments: newRecord.candidateFeedback?.comments || 'Low rating submitted in Candidate SAGA.',
        slaHours: 24,
        responsibleTsm,
        responsibleTsmId,
      });
    }

    // Save in MongoDB Atlas
    fetch('/api/feedbacks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newRecord),
    }).catch(() => { });

    toast.success(`Feedback recorded successfully.`);
  }, [updateFeedbacksWithStorage, users, addSlaTicket]);

  const createPendingFeedbackLink = useCallback((newRecord) => {
    if (!candidateSagaEnabled) {
      return;
    }
    if (currentRole === 'tsm' || currentRole === 'tse') {
      toast.error('TM is not authorized to generate candidate feedback links.');
      return;
    }

    updateFeedbacksWithStorage(prev => [newRecord, ...prev]);

    // Save in MongoDB Atlas
    fetch('/api/feedbacks', {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'x-user-role': currentRole || '',
      },
      body: JSON.stringify({ ...newRecord, callerRole: currentRole }),
    }).catch(() => { });

    toast.success(`Feedback link created for ${newRecord.candidateName || 'Candidate'}`);
  }, [currentRole, updateFeedbacksWithStorage]);

  // Centrally Scoped Datasets Enforcing Role-Based Visibility, Team Isolation & Identity Privacy
  const scopedTasks = useMemo(() => {
    return filterAuthorizedData(tasks, currentUser, currentRole, users, tasks);
  }, [tasks, currentUser, currentRole, users]);

  // Derive all interview records dynamically from tasks + feedbacks + standalone interviews
  const rawInterviews = useMemo(() => {
    const taskInterviews = (tasks || [])
      .filter(t => t.taskType === 'Interview' || t.category === 'Interview' || Boolean(t.interviewDateTime))
      .map(t => mapTaskToInterview(t, feedbacks))
      .filter(Boolean);

    const existingIds = new Set(taskInterviews.map(i => i.id));
    const extraInterviews = (interviews || []).filter(i => !existingIds.has(i.id));

    return [...taskInterviews, ...extraInterviews];
  }, [tasks, feedbacks, interviews]);

  const scopedInterviews = useMemo(() => {
    return filterAuthorizedData(rawInterviews, currentUser, currentRole, users, tasks);
  }, [rawInterviews, currentUser, currentRole, users, tasks]);

  const scopedFeedbacks = useMemo(() => {
    if (!candidateSagaEnabled) return [];
    return filterAuthorizedData(feedbacks, currentUser, currentRole, users, tasks);
  }, [feedbacks, currentUser, currentRole, candidateSagaEnabled, users, tasks]);

  const scopedEvents = useMemo(() => {
    return filterAuthorizedData(events, currentUser, currentRole, users, tasks);
  }, [events, currentUser, currentRole, users, tasks]);

  const scopedNotifications = useMemo(() => {
    return filterAuthorizedData(notifications, currentUser, currentRole, users, tasks);
  }, [notifications, currentUser, currentRole, users, tasks]);

  const scopedSlaTickets = useMemo(() => {
    if (!slaTickets || slaTickets.length === 0) return [];
    const enriched = slaTickets.map(ticket => {
      const linkedTaskId = ticket.taskId || (ticket.interviewId && String(ticket.interviewId).startsWith('fb-task-') ? String(ticket.interviewId).replace('fb-task-', '') : null);
      const fb = (feedbacks || []).find(f => f.id === ticket.interviewId || (linkedTaskId && String(f.taskId) === String(linkedTaskId)));
      const t = linkedTaskId ? (tasks || []).find(task => String(task.id) === String(linkedTaskId)) : null;
      return {
        ...ticket,
        taskId: linkedTaskId || fb?.taskId,
        teamId: ticket.teamId || t?.teamId || fb?.teamId,
        teamName: ticket.teamName || t?.teamName || fb?.teamName,
        teamLeadId: ticket.teamLeadId || t?.teamLeadId || fb?.teamLeadId,
        assignedSrId: ticket.assignedSrId || t?.assignedSrId || fb?.assignedSrId || fb?.pocId,
        pocId: ticket.pocId || t?.pocId || fb?.pocId,
        assignedSrName: ticket.assignedSrName || t?.assignedSrName || fb?.assignedSrName,
        recruiterName: ticket.recruiterName || t?.recruiterName || fb?.recruiterName,
        isExternal: ticket.isExternal ?? t?.isExternal ?? fb?.isExternal,
        taskSource: ticket.taskSource || t?.taskSource || fb?.taskSource,
      };
    });
    return filterAuthorizedData(enriched, currentUser, currentRole, users, tasks);
  }, [slaTickets, feedbacks, tasks, users, currentUser, currentRole]);

  const canAccessUnscopedRaw = currentRole === 'management' || currentRole === 'upper_management' || currentRole === 'tsm';

  const value = {
    currentRole,
    currentUser,
    users,
    addUser,
    updateUser,
    deleteUser,
    setUsers,
    tasks: scopedTasks,
    rawTasks: canAccessUnscopedRaw ? tasks : scopedTasks,
    interviews: scopedInterviews,
    visibleInterviews: scopedInterviews,
    feedbacks: scopedFeedbacks,
    rawFeedbacks: !candidateSagaEnabled ? [] : (canAccessUnscopedRaw ? feedbacks : scopedFeedbacks),
    theme,
    toggleTheme,
    userAvatar,
    updateUserAvatar,
    notifications: scopedNotifications,
    unreadCount: scopedNotifications.filter(n => !n.read).length,
    events: scopedEvents,
    dbConnected,
    setFeedbacks,
    addMarketingReview,
    submitCandidateFeedback,
    addSagaFeedback,
    createPendingFeedbackLink,
    sidebarCollapsed,
    cmdOpen,
    setCmdOpen,
    setSidebarCollapsed,
    loginAs,
    logout,
    addTask,
    updateTask,
    reassignTask,
    changeTaskStatus,
    deleteTask,
    unassignTask,
    assignMarketingSr,
    submitInterviewFeedback,
    updateInterviewStatus,
    markNotificationRead,
    markAllRead,
    setEvents,
    slaTickets: scopedSlaTickets,
    addSlaTicket,
    updateSlaTicket,
    updateInterviewOutcome,
    candidateSagaEnabled,
    featureFlagsLoaded,
    isMirageAuthorized,
    mirageUnlocked,
    mirageSessionExpiresAt: mirageSession?.expiresAt || null,
    mirageModalOpen,
    setMirageModalOpen,
    verifyMirageTrigger,
    unlockMirage,
    lockMirage,
    toggleCandidateSaga,
    fetchMirageAuditLogs,
  };

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
};

export const useApp = () => {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
};
