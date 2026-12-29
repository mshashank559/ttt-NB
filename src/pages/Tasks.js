import React, { useEffect, useMemo, useState, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Plus, Search, UserRound, Calendar as CalIcon, Clock, Building2, Briefcase, FileText, StickyNote, MessageSquare, ShieldAlert, CheckCircle2, Sparkles, Lock, Paperclip, UploadCloud, X, File, Download, Eye, Trash2, UserMinus, AlertTriangle, Pencil, Globe, History } from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import { PageHeader, StatusBadge, TaskTypeBadge, SectionCard, EmptyState, Pagination } from '../components/common';
import { TASK_TYPES, TASK_STATUSES, MARKETING_TEAMS, getTseCodeName, getTsmCodeName, roleIsMarketing, getInterviewTimingMeta, sortTasksByInterviewPriority, getTaskScheduleMeta, getSmartTseRecommendations, INTERVIEW_OUTCOMES, TSE_IDS, getTseId, getTseRealName, checkTseAvailability, parseDurationMinutes, isExternalRecord, isExcludedFromTseAssign, formatDisplayTaskType, formatDisplayTaskTitle, formatInterviewText, resolveMarketingTeamId, resolveMarketingTeamName, doesRecordBelongToTeam, isTeCodeOnlyViewUser, getTseCodeOnlyLabel } from '../data/mockData';
import { matchesTaskSearch } from '../lib/taskUtils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '../components/ui/sheet';

const roleCanCreate = (r) => r === 'tsm' || r === 'management' || r === 'marketing_tl' || r === 'marketing_sr' || r === 'recruiter' || r === 'external_user';
const roleCanEditAny = (r) => r === 'tsm' || r === 'management';

const fetchTaskDetails = async (task, currentRole, currentUser) => {
  if (!task || task._optimistic) return task;
  const targetId = task?.id || task?._id;
  if (!targetId) return task;
  const headers = {
    'x-user-role': currentRole || '',
    'x-user-id': String(currentUser?.id || currentUser?._id || currentUser?.email || ''),
  };
  if (currentUser?.email) headers['x-user-email'] = currentUser.email;
  const response = await fetch(`/api/tasks/${encodeURIComponent(targetId)}`, { headers });
  if (!response.ok) throw new Error(`Task details could not be loaded (${response.status}).`);
  const data = await response.json();
  return { ...task, ...(data?.task || data) };
};

export const INTERVIEW_ROUNDS = [
  { value: 'technical_session_1', label: 'Technical Session 1' },
  { value: 'technical_session_2', label: 'Technical Session 2' },
  { value: 'technical_session_3', label: 'Technical Session 3' },
  { value: 'behavioral_session', label: 'Behavioral Session' },
];

export const formatInterviewRound = (val) => {
  if (!val) return '—';
  const clean = String(val).trim();
  const match = INTERVIEW_ROUNDS.find(r => r.value === clean || r.label.toLowerCase() === clean.toLowerCase());
  return match ? match.label : clean.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
};

export function to24HourTime(timeStr, period = 'AM') {
  if (!timeStr) return '10:00';
  const clean = String(timeStr).trim();
  const matchPeriod = clean.match(/(am|pm)/i);
  let resolvedPeriod = matchPeriod ? matchPeriod[0].toUpperCase() : (period || 'AM');
  let timeOnly = clean.replace(/(am|pm)/i, '').trim();

  const parts = timeOnly.split(':');
  let h = parseInt(parts[0], 10);
  let m = parseInt(parts[1] || '0', 10);
  if (isNaN(h)) h = 10;
  if (isNaN(m)) m = 0;

  if (resolvedPeriod === 'PM') {
    if (h < 12) h += 12;
  } else if (resolvedPeriod === 'AM') {
    if (h === 12) h = 0;
  }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function to12HourParts(timeStr, defaultPeriod = 'AM') {
  if (!timeStr) return { time: '10:00', period: defaultPeriod };
  const clean = String(timeStr).trim();
  const matchPeriod = clean.match(/(am|pm)/i);
  if (matchPeriod) {
    const p = matchPeriod[0].toUpperCase();
    const t = clean.replace(/(am|pm)/i, '').trim();
    return { time: t, period: p };
  }
  const parts = clean.split(':');
  let h = parseInt(parts[0], 10);
  let m = parseInt(parts[1] || '0', 10);
  if (isNaN(h)) return { time: '10:00', period: defaultPeriod };
  if (isNaN(m)) m = 0;

  let period = defaultPeriod;
  if (h >= 12) {
    period = 'PM';
    if (h > 12) h -= 12;
  } else if (h === 0) {
    h = 12;
    period = 'AM';
  }
  return {
    time: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
    period,
  };
}

export function formatTiming12(timeStr, period = 'AM') {
  if (!timeStr) return '';
  const parsed = to12HourParts(timeStr, period);
  return `${parsed.time} ${parsed.period}`;
}

export function calculateTimeRangeDuration(startTime, endTime, startPeriod = 'AM', endPeriod = 'AM') {
  if (!startTime || !endTime) return '30 mins';
  const start24 = to24HourTime(startTime, startPeriod);
  const end24 = to24HourTime(endTime, endPeriod);
  const [sh, sm] = start24.split(':').map(Number);
  const [eh, em] = end24.split(':').map(Number);
  let startMins = sh * 60 + sm;
  let endMins = eh * 60 + em;
  let diff = endMins - startMins;
  if (diff < 0) diff += 24 * 60;
  if (diff <= 0) return '30 mins';
  if (diff % 60 === 0) {
    const hrs = diff / 60;
    return `${hrs} hr${hrs > 1 ? 's' : ''}`;
  }
  if (diff > 60) {
    const hrs = Math.floor(diff / 60);
    const mins = diff % 60;
    return `${hrs} hr${hrs > 1 ? 's' : ''}${mins > 0 ? ` ${mins} mins` : ''}`;
  }
  return `${diff} mins`;
}

export function formatEstTime(timeStr, period) {
  if (!timeStr) return '';
  if (period) {
    return formatTiming12(timeStr, period);
  }
  const clean = String(timeStr).trim();
  if (/(am|pm)/i.test(clean)) return clean;
  const parts = clean.split(':');
  if (parts.length < 2) return clean;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (isNaN(h) || isNaN(m)) return clean;
  const p = h >= 12 ? 'PM' : 'AM';
  const displayH = h % 12 === 0 ? 12 : h % 12;
  return `${String(displayH).padStart(2, '0')}:${String(m).padStart(2, '0')} ${p}`;
}

export function calculateMinutesDiff(startTime, endTime, startPeriod, endPeriod) {
  if (!startTime || !endTime) return null;
  const start24 = to24HourTime(startTime, startPeriod || 'AM');
  const end24 = to24HourTime(endTime, endPeriod || 'AM');
  const [sh, sm] = start24.split(':').map(Number);
  const [eh, em] = end24.split(':').map(Number);
  if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return null;
  let startMins = sh * 60 + sm;
  let endMins = eh * 60 + em;
  let diff = endMins - startMins;
  if (diff < 0) diff += 24 * 60; // overnight
  return diff > 0 ? diff : null;
}

export function formatMinutesTo12(totalMinutes) {
  const norm = ((totalMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
  const h24 = Math.floor(norm / 60);
  const m = norm % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatTaskDuration(t) {
  if (!t) return 'Not scheduled';

  // 1. Direct startTime and endTime
  if (t.startTime && t.endTime) {
    const s12 = formatTiming12(t.startTime, t.startPeriod || 'AM');
    const e12 = formatTiming12(t.endTime, t.endPeriod || 'AM');
    const diff = calculateMinutesDiff(t.startTime, t.endTime, t.startPeriod, t.endPeriod) || 30;
    return `${s12} – ${e12} (${diff} min)`;
  }

  // 2. Parsable timing range string e.g. "10:00 AM - 10:30 AM EST" or "10:00 AM – 11:00 AM"
  if (t.timing) {
    const match = t.timing.match(/(\d{1,2}:\d{2}\s*(?:AM|PM|am|pm)?)\s*[-–]\s*(\d{1,2}:\d{2}\s*(?:AM|PM|am|pm)?)/);
    if (match) {
      const p1 = to12HourParts(match[1]);
      const p2 = to12HourParts(match[2]);
      const s12 = `${p1.time} ${p1.period}`;
      const e12 = `${p2.time} ${p2.period}`;
      const diff = calculateMinutesDiff(p1.time, p2.time, p1.period, p2.period) || 30;
      return `${s12} – ${e12} (${diff} min)`;
    }
  }

  // 3. interviewDateTime with duration
  if (t.interviewDateTime && (t.taskType === 'Interview' || t.category === 'Interview')) {
    const timePart = t.interviewDateTime.includes('T') ? t.interviewDateTime.split('T')[1].slice(0, 5) : '';
    if (timePart) {
      const p1 = to12HourParts(timePart);
      const s12 = `${p1.time} ${p1.period}`;
      let diff = 30;
      if (t.duration) {
        const dStr = String(t.duration).toLowerCase();
        if (dStr.includes('hr')) {
          const hrs = parseFloat(dStr) || 1;
          diff = Math.round(hrs * 60);
        } else {
          const m = parseInt(dStr, 10);
          if (!isNaN(m) && m > 0) diff = m;
        }
      }
      const [sh, sm] = to24HourTime(p1.time, p1.period).split(':').map(Number);
      const endTotalMins = sh * 60 + sm + diff;
      const e12 = formatMinutesTo12(endTotalMins);
      return `${s12} – ${e12} (${diff} min)`;
    }
  }

  // 4. Single time provided for interview
  if (t.time && (t.taskType === 'Interview' || t.category === 'Interview')) {
    const p1 = to12HourParts(t.time);
    const s12 = `${p1.time} ${p1.period}`;
    const diff = 30;
    const [sh, sm] = to24HourTime(p1.time, p1.period).split(':').map(Number);
    const e12 = formatMinutesTo12(sh * 60 + sm + diff);
    return `${s12} – ${e12} (${diff} min)`;
  }

  return 'Not scheduled';
}

export function formatDateDisplay(dateStr) {
  if (!dateStr || dateStr === '—') return '—';
  const clean = String(dateStr).trim();
  if (/^[A-Za-z]{3}\s+\d{1,2}/.test(clean)) return clean;
  const matchIso = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (matchIso) {
    const year = matchIso[1];
    const month = parseInt(matchIso[2], 10) - 1;
    const day = parseInt(matchIso[3], 10);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    if (month >= 0 && month < 12) {
      return `${months[month]} ${day}, ${year}`;
    }
  }
  const matchDmy = clean.match(/^(\d{2})-(\d{2})-(\d{4})/);
  if (matchDmy) {
    const day = parseInt(matchDmy[1], 10);
    const month = parseInt(matchDmy[2], 10) - 1;
    const year = matchDmy[3];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    if (month >= 0 && month < 12) {
      return `${months[month]} ${day}, ${year}`;
    }
  }
  return clean;
}

export function formatTaskDate(t) {
  if (!t) return '—';
  const isInterview = t.taskType === 'Interview' || t.category === 'Interview';
  if (isInterview) {
    const rawDate = t.date || t.dueDate || (t.interviewDateTime ? t.interviewDateTime.slice(0, 10) : '');
    return formatDateDisplay(rawDate);
  }

  // Non-interview tasks: TAC, TQC, JDC, Demo, RUC
  const from = t.fromDate || t.dateFrom || t.date || '';
  const to = t.toDate || t.dateTo || t.dueDate || '';
  if (from && to && from !== to) {
    const fStr = formatDateDisplay(from);
    const tStr = formatDateDisplay(to);
    return `${fStr} – ${tStr}`;
  }
  return formatDateDisplay(from || to || t.date || '—');
}

export function formatInterviewTimingDisplay(t) {
  return formatTaskDuration(t);
}

const COMMON_INTERVIEW_TIMES = [
  '08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '01:00', '01:30', '02:00', '02:30', '03:00', '03:30',
  '04:00', '04:30', '05:00', '05:30', '06:00', '06:30', '07:00', '07:30',
  '08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
];

const TimeWithAmPmInput = ({
  id,
  testId,
  label,
  value,
  period,
  onChangeTime,
  onChangePeriod,
  required = false,
}) => {
  return (
    <div>
      <datalist id="common-interview-times">
        {COMMON_INTERVIEW_TIMES.map((t, idx) => (
          <option key={`${t}-${idx}`} value={t} />
        ))}
      </datalist>
      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
        <Clock size={12} className="text-blue-600" />
        <span>{label}</span>
        {required && <span className="text-rose-500">*</span>}
      </label>
      <div className="mt-1.5 flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <Input
            id={id}
            type="text"
            data-testid={testId}
            placeholder="10:00"
            list="common-interview-times"
            value={value}
            onChange={e => onChangeTime(e.target.value)}
            className="bg-white border-slate-300 text-slate-900 text-xs font-semibold h-9 px-2.5 pr-7 w-full shadow-sm"
          />
          <Clock size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        </div>
        <div className="inline-flex rounded-lg border border-slate-300 p-0.5 bg-slate-100 shrink-0 shadow-inner">
          <button
            type="button"
            onClick={() => onChangePeriod('AM')}
            className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-all ${
              (period || 'AM') === 'AM'
                ? 'bg-[#1416c1] text-white shadow-sm ring-1 ring-blue-700'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
            }`}
          >
            AM
          </button>
          <button
            type="button"
            onClick={() => onChangePeriod('PM')}
            className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-all ${
              period === 'PM'
                ? 'bg-[#1416c1] text-white shadow-sm ring-1 ring-blue-700'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
            }`}
          >
            PM
          </button>
        </div>
      </div>
    </div>
  );
};

const CreateTaskModal = ({ open, onOpenChange }) => {
  const { users, addTask, tasks, feedbacks, currentRole, currentUser, candidateSagaEnabled } = useApp();
  const mirageActive = !candidateSagaEnabled;
  const tseUsers = users.filter(u => (u.role === 'tse' || u.role === 'tsm') && !isExcludedFromTseAssign(u));
  const teCodeOnly = isTeCodeOnlyViewUser(currentUser);
  const canViewRealName = !teCodeOnly && ['tsm', 'management', 'upper_management'].includes(currentRole);
  const todayStr = new Date().toISOString().slice(0, 10);

  const isMarketingUser = roleIsMarketing(currentRole) || currentRole === 'marketing_tl' || currentRole === 'marketing_sr';
  const isMarketingSrUser = currentRole === 'marketing_sr' || currentRole === 'recruiter';
  const isExternalUser = currentRole === 'external_user' || (currentUser?.name || '').toLowerCase() === 'manpatel';

  const userTeamId = resolveMarketingTeamId(currentUser);
  const initialTeam = (userTeamId && MARKETING_TEAMS.find(t => t.id === userTeamId))
    || (userTeamId ? { id: userTeamId, name: resolveMarketingTeamName(userTeamId, currentUser) || userTeamId, leadId: currentUser?.id || '', leadName: currentUser?.name || '' } : MARKETING_TEAMS[0]);

  const [attachments, setAttachments] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [allowTseOverride, setAllowTseOverride] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const prevOpenRef = useRef(false);

  const [form, setForm] = useState({
    date: todayStr,
    fromDate: todayStr,
    toDate: todayStr,
    startTime: '10:00',
    startPeriod: 'AM',
    endTime: '10:30',
    endPeriod: 'AM',
    timing: '10:00 AM - 10:30 AM EST',
    assigneeId: '',
    duration: '30 mins',
    taskType: 'Interview',
    interviewDateTime: `${todayStr}T10:00`,
    candidateName: '',
    position: '',
    companyName: '',
    status: 'Pending',
    teamId: isExternalUser ? 'external' : initialTeam.id,
    teamName: isExternalUser ? 'External' : initialTeam.name,
    teamLeadId: isExternalUser ? (currentUser?.id || 'u-manpatel-01') : initialTeam.leadId,
    assignedSrId: isExternalUser ? (currentUser?.id || 'u-manpatel-01') : '',
    assignedSrName: isExternalUser ? (currentUser?.name || 'Manpatel') : '',
    assignedSrEmail: isExternalUser ? (currentUser?.email || 'manpatel@external.com') : '',
    recruiterName: isExternalUser ? (currentUser?.name || 'Manpatel') : '',
    remark: '',
    description: '',
    notes: '',
  });

  const handleStartTimeChange = (newStartTime) => {
    let cleanVal = newStartTime;
    let period = form.startPeriod || 'AM';
    if (/(am|pm)/i.test(newStartTime)) {
      period = newStartTime.match(/(am|pm)/i)[0].toUpperCase();
      cleanVal = newStartTime.replace(/(am|pm)/i, '').trim();
    }
    const parts = cleanVal.split(':');
    if (parts.length >= 2) {
      const h = parseInt(parts[0], 10);
      if (!isNaN(h) && h >= 12 && h < 24) {
        period = 'PM';
        const displayH = h === 12 ? 12 : h - 12;
        cleanVal = `${String(displayH).padStart(2, '0')}:${parts[1].slice(0, 2)}`;
      } else if (!isNaN(h) && h === 0) {
        period = 'AM';
        cleanVal = `12:${parts[1].slice(0, 2)}`;
      }
    }
    setForm(prev => {
      const dur = calculateTimeRangeDuration(cleanVal, prev.endTime, period, prev.endPeriod || 'AM');
      const timingStr = `${formatTiming12(cleanVal, period)} - ${formatTiming12(prev.endTime, prev.endPeriod || 'AM')} EST`;
      const time24 = to24HourTime(cleanVal, period);
      const ivDt = prev.date ? `${prev.date}T${time24}` : '';
      return {
        ...prev,
        startTime: cleanVal,
        startPeriod: period,
        duration: dur,
        timing: timingStr,
        interviewDateTime: ivDt,
      };
    });
  };

  const handleStartPeriodChange = (newPeriod) => {
    setForm(prev => {
      const dur = calculateTimeRangeDuration(prev.startTime, prev.endTime, newPeriod, prev.endPeriod || 'AM');
      const timingStr = `${formatTiming12(prev.startTime, newPeriod)} - ${formatTiming12(prev.endTime, prev.endPeriod || 'AM')} EST`;
      const time24 = to24HourTime(prev.startTime, newPeriod);
      const ivDt = prev.date ? `${prev.date}T${time24}` : '';
      return {
        ...prev,
        startPeriod: newPeriod,
        duration: dur,
        timing: timingStr,
        interviewDateTime: ivDt,
      };
    });
  };

  const handleEndTimeChange = (newEndTime) => {
    let cleanVal = newEndTime;
    let period = form.endPeriod || 'AM';
    if (/(am|pm)/i.test(newEndTime)) {
      period = newEndTime.match(/(am|pm)/i)[0].toUpperCase();
      cleanVal = newEndTime.replace(/(am|pm)/i, '').trim();
    }
    const parts = cleanVal.split(':');
    if (parts.length >= 2) {
      const h = parseInt(parts[0], 10);
      if (!isNaN(h) && h >= 12 && h < 24) {
        period = 'PM';
        const displayH = h === 12 ? 12 : h - 12;
        cleanVal = `${String(displayH).padStart(2, '0')}:${parts[1].slice(0, 2)}`;
      } else if (!isNaN(h) && h === 0) {
        period = 'AM';
        cleanVal = `12:${parts[1].slice(0, 2)}`;
      }
    }
    setForm(prev => {
      const dur = calculateTimeRangeDuration(prev.startTime, cleanVal, prev.startPeriod || 'AM', period);
      const timingStr = `${formatTiming12(prev.startTime, prev.startPeriod || 'AM')} - ${formatTiming12(cleanVal, period)} EST`;
      return {
        ...prev,
        endTime: cleanVal,
        endPeriod: period,
        duration: dur,
        timing: timingStr,
      };
    });
  };

  const handleEndPeriodChange = (newPeriod) => {
    setForm(prev => {
      const dur = calculateTimeRangeDuration(prev.startTime, prev.endTime, prev.startPeriod || 'AM', newPeriod);
      const timingStr = `${formatTiming12(prev.startTime, prev.startPeriod || 'AM')} - ${formatTiming12(prev.endTime, newPeriod)} EST`;
      return {
        ...prev,
        endPeriod: newPeriod,
        duration: dur,
        timing: timingStr,
      };
    });
  };

  const handleDateChange = (newDate) => {
    setForm(prev => {
      const time24 = to24HourTime(prev.startTime, prev.startPeriod || 'AM');
      return {
        ...prev,
        date: newDate,
        fromDate: newDate,
        toDate: newDate,
        interviewDateTime: prev.startTime ? `${newDate}T${time24}` : `${newDate}T10:00`,
      };
    });
  };

  // Dynamic Senior Recruiters mapped strictly to the selected/owned team
  const availableSrs = useMemo(() => {
    const targetTeamId = form.teamId || initialTeam.id;
    return (users || []).filter(u =>
      u.role === 'marketing_sr' &&
      u.status !== 'Inactive' &&
      u.name !== 'Hemant Desai' &&
      (!targetTeamId || resolveMarketingTeamId(u) === targetTeamId)
    );
  }, [users, form.teamId, initialTeam.id]);

  // Real-Time TE Availability Engine (Formula: existing_start < requested_end && existing_end > requested_start)
  const tseAvailabilityMap = useMemo(() => {
    if (form.taskType !== 'Interview' || !form.interviewDateTime) {
      const map = {};
      tseUsers.forEach(u => {
        map[u.id] = { available: true, conflicts: [] };
      });
      return map;
    }
    const map = {};
    tseUsers.forEach(u => {
      map[u.id] = checkTseAvailability(u.id, form.interviewDateTime, form.duration, tasks);
    });
    return map;
  }, [form.taskType, form.interviewDateTime, form.duration, tseUsers, tasks]);

  const selectedTseAvailability = useMemo(() => {
    if (!form.assigneeId || form.taskType !== 'Interview' || !form.interviewDateTime) {
      return { available: true, conflicts: [] };
    }
    return tseAvailabilityMap[form.assigneeId] || { available: true, conflicts: [] };
  }, [form.assigneeId, form.taskType, form.interviewDateTime, tseAvailabilityMap]);

  // Sync team & clear inputs ONLY when modal transitions from closed to open
  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setAttachments([]);
      setAllowTseOverride(false);
      submittingRef.current = false;
      setIsSubmitting(false);
      setForm({
        date: todayStr,
        fromDate: todayStr,
        toDate: todayStr,
        startTime: '10:00',
        startPeriod: 'AM',
        endTime: '10:30',
        endPeriod: 'AM',
        timing: '10:00 AM - 10:30 AM EST',
        assigneeId: '',
        duration: '30 mins',
        taskType: 'Interview',
        interviewRound: '',
        interviewDateTime: `${todayStr}T10:00`,
        candidateName: '',
        position: '',
        companyName: '',
        status: 'Pending',
        teamId: isExternalUser ? 'external' : initialTeam.id,
        teamName: isExternalUser ? 'External' : initialTeam.name,
        teamLeadId: isExternalUser ? (currentUser?.id || 'u-manpatel-01') : initialTeam.leadId,
        assignedSrId: isExternalUser ? (currentUser?.id || 'u-manpatel-01') : (isMarketingSrUser ? (currentUser?.id || '') : ''),
        assignedSrName: isExternalUser ? (currentUser?.name || 'Manpatel') : (isMarketingSrUser ? (currentUser?.name || '') : ''),
        assignedSrEmail: isExternalUser ? (currentUser?.email || 'manpatel@external.com') : (isMarketingSrUser ? (currentUser?.email || '') : ''),
        recruiterName: isExternalUser ? (currentUser?.name || 'Manpatel') : (isMarketingSrUser ? (currentUser?.name || '') : ''),
        remark: '',
        description: '',
        notes: '',
      });
    }
    prevOpenRef.current = open;
  }, [open, isMarketingUser, isMarketingSrUser, isExternalUser, initialTeam, currentUser, todayStr, tseUsers]);

  // Multi-format File Upload Handler (Feature 2)
  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const allowedExts = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.png', '.jpg', '.jpeg', '.webp', '.txt'];
    const maxFileSize = 10 * 1024 * 1024; // 10MB per file

    const validFiles = [];
    for (const f of files) {
      const ext = '.' + f.name.split('.').pop().toLowerCase();
      if (!allowedExts.includes(ext)) {
        toast.error(`"${f.name}" format is not supported. Supported: PDF, DOC/DOCX, XLS/XLSX, CSV, PNG, JPG, JPEG, WEBP, TXT.`);
        continue;
      }
      if (f.size > maxFileSize) {
        toast.error(`"${f.name}" exceeds the 10MB limit (${(f.size / (1024 * 1024)).toFixed(1)}MB).`);
        continue;
      }
      validFiles.push(f);
    }

    if (validFiles.length === 0) return;

    const formData = new FormData();
    validFiles.forEach(f => formData.append('files', f));
    formData.append('uploadedBy', currentUser?.name || 'TM');

    setIsUploading(true);
    let uploadedSuccessfully = false;

    // 1. Attempt backend upload to server
    try {
      const res = await fetch('/api/tasks/upload-attachments', {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        if (data.attachments && data.attachments.length > 0) {
          setAttachments(prev => [...prev, ...data.attachments]);
          toast.success(`Attached ${data.attachments.length} file${data.attachments.length > 1 ? 's' : ''}`);
          uploadedSuccessfully = true;
        }
      }
    } catch (apiErr) {
      console.warn('Backend upload fallback activated:', apiErr);
    }

    // 2. Client-side Data URL fallback (Zero failure guarantee for Mann / external users)
    if (!uploadedSuccessfully) {
      try {
        const fallbackAttachments = await Promise.all(
          validFiles.map(file => new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (ev) => {
              resolve({
                id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
                name: file.name,
                originalName: file.name,
                size: file.size,
                mimeType: file.type || 'application/octet-stream',
                path: ev.target.result,
                dataUrl: ev.target.result,
                uploadedAt: new Date().toISOString(),
                uploadedBy: currentUser?.name || 'Manpatel',
              });
            };
            reader.readAsDataURL(file);
          }))
        );

        setAttachments(prev => [...prev, ...fallbackAttachments]);
        toast.success(`Attached ${fallbackAttachments.length} file${fallbackAttachments.length > 1 ? 's' : ''}`);
      } catch (fallbackErr) {
        toast.error('Failed to process attachment.');
      }
    }

    setIsUploading(false);
    e.target.value = '';
  };

  const removeAttachment = (attId) => {
    setAttachments(prev => prev.filter(a => a.id !== attId));
  };

  // Candidate Prior History
  const priorHistory = useMemo(() => {
    if (!form.candidateName.trim()) return [];
    const q = form.candidateName.trim().toLowerCase();
    const pastTasks = (tasks || []).filter(t => (t.candidateName || '').toLowerCase() === q);
    const pastFeedbacks = (feedbacks || []).filter(f => (f.candidateName || '').toLowerCase() === q);
    return pastTasks.map(t => {
      const fb = pastFeedbacks.find(f => f.taskId === t.id || f.candidateName?.toLowerCase() === q);
      const rating = fb?.candidateFeedback?.performanceRating || fb?.candidateFeedback?.experienceRating;
      return {
        date: t.date || t.dueDate,
        techPerson: (roleIsMarketing(currentRole) || teCodeOnly) ? getTseCodeOnlyLabel(t.techPerson || t.techPersonId || t.assigneeId) : t.techPerson,
        companyName: t.companyName,
        status: t.status,
        rating,
      };
    });
  }, [form.candidateName, tasks, feedbacks, currentRole]);

  // Smart TE Advisory Recommendations: Upper Management, Management, and TM only
  const canViewTseAdvisory = ['tsm', 'management', 'upper_management'].includes(currentRole);

  const recommendations = useMemo(() => {
    if (!canViewTseAdvisory) return [];
    return getSmartTseRecommendations(form.candidateName, tasks, feedbacks, tseUsers);
  }, [form.candidateName, tasks, feedbacks, tseUsers, canViewTseAdvisory]);

  const handleTeamChange = (teamId) => {
    const selectedTeam = MARKETING_TEAMS.find(t => t.id === teamId) || MARKETING_TEAMS[0];
    setForm(prev => ({
      ...prev,
      teamId: selectedTeam.id,
      teamName: selectedTeam.name,
      teamLeadId: selectedTeam.leadId,
      assignedSrId: '',
      assignedSrName: '',
      assignedSrEmail: '',
    }));
  };

  const resetForm = () => {
    setAttachments([]);
    setAllowTseOverride(false);
    submittingRef.current = false;
    setIsSubmitting(false);
    setForm({
      date: todayStr,
      fromDate: todayStr,
      toDate: todayStr,
      startTime: '10:00',
      startPeriod: 'AM',
      endTime: '10:30',
      endPeriod: 'AM',
      timing: '10:00 AM - 10:30 AM EST',
      assigneeId: '',
      duration: '30 mins',
      taskType: 'Interview',
      interviewRound: '',
      interviewDateTime: `${todayStr}T10:00`,
      candidateName: '',
      position: '',
      companyName: '',
      status: 'Pending',
      teamId: isExternalUser ? 'external' : initialTeam.id,
      teamName: isExternalUser ? 'External' : initialTeam.name,
      teamLeadId: isExternalUser ? (currentUser?.id || 'u-manpatel-01') : initialTeam.leadId,
      assignedSrId: isExternalUser ? (currentUser?.id || 'u-manpatel-01') : (isMarketingSrUser ? (currentUser?.id || '') : ''),
      assignedSrName: isExternalUser ? (currentUser?.name || 'Manpatel') : (isMarketingSrUser ? (currentUser?.name || '') : ''),
      assignedSrEmail: isExternalUser ? (currentUser?.email || 'manpatel@external.com') : (isMarketingSrUser ? (currentUser?.email || '') : ''),
      recruiterName: isExternalUser ? (currentUser?.name || 'Manpatel') : (isMarketingSrUser ? (currentUser?.name || '') : ''),
      remark: '',
      description: '',
      notes: '',
    });
  };

  const submit = () => {
    if (submittingRef.current) return;
    if (!form.candidateName.trim()) {
      toast.error('Please enter the candidate name');
      return;
    }

    if (form.taskType === 'Interview') {
      if (!form.interviewRound) {
        toast.error('Please select an Interview Round before proceeding.');
        return;
      }
      if (!form.date) {
        toast.error('Please select Interview Date (EST)');
        return;
      }
      if (!form.startTime || !form.endTime) {
        toast.error('Please select Start Time and End Time (EST)');
        return;
      }
    } else {
      if (!form.fromDate && !form.date) {
        toast.error('Please select the Task Date');
        return;
      }
    }

    const calculatedDuration = form.taskType === 'Interview'
      ? (calculateTimeRangeDuration(form.startTime, form.endTime, form.startPeriod || 'AM', form.endPeriod || 'AM') || '30 mins')
      : (form.fromDate && form.toDate && form.fromDate !== form.toDate ? `${form.fromDate} to ${form.toDate}` : (form.duration || 'Full Day'));

    const calculatedTiming = form.taskType === 'Interview' && form.startTime && form.endTime
      ? `${formatTiming12(form.startTime, form.startPeriod || 'AM')} - ${formatTiming12(form.endTime, form.endPeriod || 'AM')} EST`
      : '';

    const time24 = to24HourTime(form.startTime, form.startPeriod || 'AM');
    const interviewDateTime = form.taskType === 'Interview' && form.date && form.startTime
      ? `${form.date}T${time24}`
      : '';

    // Availability validation guard
    if (form.taskType === 'Interview' && !isMarketingUser && form.assigneeId && !selectedTseAvailability.available && !allowTseOverride) {
      toast.error('The selected TE is occupied during this time window. Please select an available TE or authorize emergency override.');
      return;
    }

    const selectedTse = tseUsers.find(u => u.id === form.assigneeId);
    const taskDate = form.taskType === 'Interview' ? form.date : (form.fromDate || form.date);
    const taskDueDate = form.taskType === 'Interview' ? form.date : (form.toDate || form.date);

    submittingRef.current = true;
    setIsSubmitting(true);
    addTask({
      ...form,
      interviewRound: form.taskType === 'Interview' ? form.interviewRound : null,
      interview_round: form.taskType === 'Interview' ? form.interviewRound : null,
      date: taskDate,
      dueDate: taskDueDate,
      fromDate: form.fromDate || taskDate,
      toDate: form.toDate || taskDueDate,
      startTime: form.taskType === 'Interview' ? form.startTime : '',
      startPeriod: form.taskType === 'Interview' ? (form.startPeriod || 'AM') : '',
      endTime: form.taskType === 'Interview' ? form.endTime : '',
      endPeriod: form.taskType === 'Interview' ? (form.endPeriod || 'AM') : '',
      timing: calculatedTiming,
      duration: calculatedDuration,
      assigneeId: (isMarketingUser || isExternalUser) ? '' : (selectedTse?.id || ''),
      techPerson: (isMarketingUser || isExternalUser) ? 'Unassigned' : (selectedTse?.name || 'Unassigned'),
      codeName: (isMarketingUser || isExternalUser) ? 'Unassigned' : (selectedTse?.codeName || (selectedTse?.name ? getTseCodeName(selectedTse?.name) : 'Unassigned')),
      assignedSrId: isExternalUser ? (currentUser?.id || 'u-manpatel-01') : (form.assignedSrId || ''),
      assignedSrName: isExternalUser ? (currentUser?.name || 'Manpatel') : (form.assignedSrName || ''),
      assignedSrEmail: isExternalUser ? (currentUser?.email || 'manpatel@external.com') : (form.assignedSrEmail || ''),
      recruiterName: isExternalUser ? (currentUser?.name || 'Manpatel') : (form.assignedSrName || ''),
      createdById: currentUser?.id || (isExternalUser ? 'u-manpatel-01' : ''),
      createdByName: currentUser?.name || (isExternalUser ? 'Manpatel' : ''),
      createdByEmail: currentUser?.email || (isExternalUser ? 'manpatel@external.com' : ''),
      creatorEmail: currentUser?.email || (isExternalUser ? 'manpatel@external.com' : ''),
      creatorName: currentUser?.name || (isExternalUser ? 'Manpatel' : ''),
      isExternal: isExternalUser,
      taskSource: isExternalUser ? 'external' : 'internal',
      taskClassification: isExternalUser ? 'External' : 'Internal',
      externalCreator: isExternalUser ? (currentUser?.name || 'Manpatel') : '',
      externalCreatorId: isExternalUser ? (currentUser?.id || 'u-manpatel-01') : '',
      teamId: isExternalUser ? 'external' : form.teamId,
      teamName: isExternalUser ? 'External' : form.teamName,
      title: `${form.candidateName.trim()} — ${form.taskType}${form.companyName ? ` (${form.companyName.trim()})` : ''}`,
      category: form.taskType,
      interviewDateTime,
      attachments: attachments || [],
    });
    onOpenChange(false);
    resetForm();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-white border-slate-200 text-slate-900 max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl" data-testid="create-task-modal">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <DialogTitle className="text-slate-900 text-lg">
              {isExternalUser ? 'Create External Candidate Task' : 'Create New Task / Candidate Record'}
            </DialogTitle>
            {isExternalUser && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-teal-50 text-teal-700 border border-teal-300">
                EXTERNAL WORKFLOW
              </span>
            )}
          </div>
          <DialogDescription className="text-slate-500 text-xs">
            {isExternalUser
              ? 'External task created by Manpatel. Will be automatically routed to TM for TE assignment.'
              : isMarketingUser
              ? `Create task under ${initialTeam.name} (${initialTeam.leadName}). All Senior Recruiters mapped dynamically from DB.`
              : 'Assign candidate task with Marketing Team Lead ownership & designated Tech Support Engineer.'}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
          {isExternalUser ? (
            <div className="md:col-span-2 p-3.5 rounded-xl bg-teal-50/80 border border-teal-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold">
                  <Globe size={16} />
                </div>
                <div>
                  <div className="text-xs font-bold text-teal-950">External Task Creator: Manpatel</div>
                  <div className="text-[11px] text-teal-700 font-medium">Automatic Routing: Enters TM Task Queue for TE Assignment</div>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 border border-teal-300">
                External Pipeline
              </span>
            </div>
          ) : (
            <>
              {/* Step 1: Marketing Team Lead */}
              <div className="md:col-span-1">
                <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <span>Marketing Team Lead</span>
                  <span className="text-rose-500">*</span>
                </label>
                {isMarketingUser ? (
                  <div className="mt-1.5 h-10 px-3.5 rounded-lg bg-slate-100 border border-slate-300 text-slate-900 text-xs font-bold flex items-center justify-between">
                    <span>{initialTeam.name} ({initialTeam.leadName})</span>
                    <span className="text-[10px] text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                      Your Team
                    </span>
                  </div>
                ) : (
                  <Select value={form.teamId} onValueChange={handleTeamChange}>
                    <SelectTrigger data-testid="task-form-team" className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white">
                      <SelectValue placeholder="Select Marketing Team" />
                    </SelectTrigger>
                    <SelectContent className="bg-white border-slate-200 text-slate-900">
                      {MARKETING_TEAMS.map(team => (
                        <SelectItem key={team.id} value={team.id}>
                          {team.name} ({team.leadName})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Step 2: Senior Recruiter (Marketing SR) mapped dynamically from DB */}
              <div className="md:col-span-1">
                <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <span>Senior Recruiter (Marketing SR)</span>
                  <span className="text-rose-500">*</span>
                </label>
                <Select
                  value={form.assignedSrId}
                  onValueChange={(srId) => {
                    const srUser = availableSrs.find(u => u.id === srId);
                    setForm(prev => ({
                      ...prev,
                      assignedSrId: srId,
                      assignedSrName: srUser?.name || '',
                      assignedSrEmail: srUser?.email || '',
                      recruiterName: srUser?.name || '',
                    }));
                  }}
                >
                  <SelectTrigger data-testid="task-form-sr" className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white text-xs">
                    <SelectValue placeholder="Select Senior Recruiter" />
                  </SelectTrigger>
                  <SelectContent className="bg-white border-slate-200 text-slate-900 max-h-56">
                    {availableSrs.map(sr => (
                      <SelectItem key={sr.id} value={sr.id}>
                        {sr.name} ({sr.empId || sr.tttNbId || 'SR'})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-slate-500 mt-1 font-medium">
                  {availableSrs.length > 0
                    ? `Mapped from DB (${availableSrs.length} SRs in ${form.teamName || initialTeam.name})`
                    : 'No SRs registered in this team yet'}
                </p>
              </div>
            </>
          )}

          {/* Task Type */}
          <div className="md:col-span-2">
            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Task (Type)</label>
            <Select
              value={form.taskType}
              onValueChange={v => setForm(prev => ({
                ...prev,
                taskType: v,
                interviewRound: '', // Reset whenever task type changes (mandatory for interview, null for non-interview)
                interviewDateTime: v === 'Interview' ? (prev.date && prev.startTime ? `${prev.date}T${to24HourTime(prev.startTime, prev.startPeriod || 'AM')}` : prev.interviewDateTime) : '',
              }))}
            >
              <SelectTrigger data-testid="task-form-type" className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white">
                <SelectValue placeholder="Select task type" />
              </SelectTrigger>
              <SelectContent className="bg-white border-slate-200 text-slate-900">
                {TASK_TYPES.map(t => (
                  <SelectItem key={t} value={t}>{formatDisplayTaskType(t, mirageActive)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Secondary Dependent Interview Round Dropdown (Requirement: Only for Interview tasks) */}
          {form.taskType === 'Interview' && (
            <div className="md:col-span-2">
              <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <span>{mirageActive ? 'MOCK INTERVIEW ROUND' : 'INTERVIEW ROUND'}</span>
                <span className="text-rose-500">*</span>
              </label>
              <Select
                value={form.interviewRound}
                onValueChange={v => setForm(prev => ({ ...prev, interviewRound: v }))}
              >
                <SelectTrigger data-testid="task-form-interview-round" className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white text-xs font-medium">
                  <SelectValue placeholder={mirageActive ? "Select Mock Interview Round" : "Select Interview Round"} />
                </SelectTrigger>
                <SelectContent className="bg-white border-slate-200 text-slate-900">
                  {INTERVIEW_ROUNDS.map(r => (
                    <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Conditional Date / Time Inputs */}
          {form.taskType === 'Interview' ? (
            /* Interview: Date + Start Time + End Time (EST) */
            <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-blue-50/50 border border-blue-200">
              <div>
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <CalIcon size={12} className="text-blue-600" />
                  <span>{mirageActive ? 'Mock Interview Date (EST)' : 'Interview Date (EST)'}</span>
                  <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="date"
                  data-testid="task-form-interview-date"
                  value={form.date}
                  onChange={e => handleDateChange(e.target.value)}
                  className="mt-1.5 bg-white border-slate-300 text-slate-900 text-xs font-medium"
                />
              </div>
              <TimeWithAmPmInput
                id="task-form-start-time"
                testId="task-form-start-time"
                label="Start Time (EST)"
                value={form.startTime}
                period={form.startPeriod || 'AM'}
                onChangeTime={handleStartTimeChange}
                onChangePeriod={handleStartPeriodChange}
                required
              />
              <TimeWithAmPmInput
                id="task-form-end-time"
                testId="task-form-end-time"
                label="End Time (EST)"
                value={form.endTime}
                period={form.endPeriod || 'AM'}
                onChangeTime={handleEndTimeChange}
                onChangePeriod={handleEndPeriodChange}
                required
              />
              <div className="sm:col-span-3 flex items-center justify-between text-[11px] pt-1 border-t border-blue-200/60 font-semibold text-blue-900">
                <span>Reflected Timing: <strong>{form.timing || `${formatTiming12(form.startTime, form.startPeriod || 'AM')} - ${formatTiming12(form.endTime, form.endPeriod || 'AM')} EST`}</strong></span>
                <span className="text-slate-600 font-normal">Calculated Duration: <strong>{form.duration || '30 mins'}</strong></span>
              </div>
            </div>
          ) : (
            /* Non-Interview: From Date — To Date (No Time) */
            <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <CalIcon size={12} className="text-slate-600" />
                  <span>From Date</span>
                  <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="date"
                  data-testid="task-form-from-date"
                  value={form.fromDate || form.date}
                  onChange={e => setForm(prev => ({ ...prev, fromDate: e.target.value, date: e.target.value }))}
                  className="mt-1.5 bg-white border-slate-300 text-slate-900 text-xs font-medium"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <CalIcon size={12} className="text-slate-600" />
                  <span>To Date</span>
                  <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="date"
                  data-testid="task-form-to-date"
                  value={form.toDate || form.date}
                  onChange={e => setForm(prev => ({ ...prev, toDate: e.target.value }))}
                  className="mt-1.5 bg-white border-slate-300 text-slate-900 text-xs font-medium"
                />
              </div>
              <div className="sm:col-span-2 text-[11px] text-slate-500 font-medium">
                Scheduled session date range · Time is not required for {form.taskType} tasks.
              </div>
            </div>
          )}

          {/* Tech Person (TE) - Only visible when NOT Marketing TL / SR and NOT External User */}
          {!isMarketingUser && !isExternalUser && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Tech Person (TE)</label>
                {selectedTseAvailability && (
                  <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full border ${
                    selectedTseAvailability.available
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                      : 'bg-rose-50 text-rose-700 border-rose-300 animate-pulse'
                  }`}>
                    {selectedTseAvailability.available ? '🟢 Available' : '🔴 Occupied'}
                  </span>
                )}
              </div>
              <Select value={form.assigneeId} onValueChange={v => setForm(prev => ({ ...prev, assigneeId: v }))}>
                <SelectTrigger data-testid="task-form-assignee" className="bg-slate-50 border-slate-300 text-slate-900 focus:bg-white">
                  <SelectValue placeholder="Select TE" />
                </SelectTrigger>
                <SelectContent className="bg-white border-slate-200 text-slate-900 max-h-56">
                  {tseUsers.map(u => {
                    const codeName = u.codeName || u.name;
                    const realName = getTseRealName(u.name) || getTseRealName(u.id);
                    const avail = tseAvailabilityMap[u.id];
                    const isOccupied = avail && !avail.available;
                    const displayName = teCodeOnly
                      ? `${getTseCodeOnlyLabel(codeName)}${u.role === 'tsm' ? ' [TM]' : ''}`
                      : (canViewRealName && realName && realName.toLowerCase() !== codeName.toLowerCase()
                      ? `${codeName} (${realName})${u.role === 'tsm' ? ' [TM]' : ''}`
                      : (u.role === 'tsm' ? `${codeName} [TM]` : codeName));

                    return (
                      <SelectItem key={u.id} value={u.id} disabled={isOccupied && !allowTseOverride}>
                        <div className="flex items-center justify-between w-full gap-2 text-xs">
                          <span className="font-semibold">{displayName}</span>
                          {isOccupied ? (
                            <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.2 rounded border border-rose-200">
                              🔴 {avail.conflicts[0]?.timeWindowFormatted || 'Occupied'}
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                              🟢 Available
                            </span>
                          )}
                        </div>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>

              {/* Conflict Alert Box with Emergency Override */}
              {!selectedTseAvailability.available && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-950 text-xs mt-1.5 space-y-1">
                  <div className="font-bold flex items-center gap-1.5 text-rose-800">
                    <AlertTriangle size={13} className="text-rose-600 shrink-0" />
                    <span>Slot Conflict Detected</span>
                  </div>
                  <p className="text-[11px] text-rose-800">
                    Already scheduled with <strong>{selectedTseAvailability.conflicts[0]?.candidateName}</strong> ({selectedTseAvailability.conflicts[0]?.timeWindowFormatted}).
                  </p>
                  <label className="flex items-center gap-2 pt-1 text-[11px] font-semibold text-rose-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowTseOverride}
                      onChange={(e) => setAllowTseOverride(e.target.checked)}
                      className="rounded text-rose-600 focus:ring-rose-500"
                    />
                    <span>Authorize Emergency Override / Concurrent Session</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Candidate Name */}
          <div className="md:col-span-2">
            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Candidate Name</label>
            <Input
              data-testid="task-form-candidate"
              value={form.candidateName}
              onChange={e => setForm(prev => ({ ...prev, candidateName: e.target.value }))}
              placeholder="e.g. Shubhangi Mishra"
              className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white"
            />
          </div>

          {/* Candidate Prior History Preview (Milestone 4 & 7) */}
          {priorHistory.length > 0 && (
            <div className="md:col-span-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="text-xs font-bold text-slate-800 flex items-center justify-between mb-1.5">
                <span className="flex items-center gap-1.5">
                  <Briefcase size={13} className="text-blue-600" />
                  Past Candidate Engagements ({priorHistory.length})
                </span>
                <span className="text-[11px] text-slate-500">Historical Tracking</span>
              </div>
              <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1 custom-scrollbar">
                {priorHistory.map((h, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs bg-white p-2 rounded-lg border border-slate-200 shadow-2xs">
                    <div>
                      {!mirageActive && <span className="font-semibold text-slate-900">{h.companyName}</span>}
                      <span className="text-slate-500">{!mirageActive ? ' · ' : ''}{h.date} · TE: </span>
                      <span className="font-medium text-blue-700">{h.techPerson}</span>
                    </div>
                    <div>
                      {h.rating ? (
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-bold">
                          ⭐ {h.rating}/5
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                          {h.status}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Smart TE Advisory Recommendations: Upper Management, Management, and TM */}
          {recommendations.length > 0 && canViewTseAdvisory && (
            <div className="md:col-span-2 p-3 bg-gradient-to-r from-blue-50/70 via-indigo-50/40 to-amber-50/70 border border-blue-200 rounded-2xl space-y-2.5 shadow-2xs" data-testid="tse-advisory-panel">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Sparkles size={14} className="text-amber-500 fill-amber-500 shrink-0" />
                  <span>Smart TE Advisory Recommendation</span>
                  <span className="text-[10px] font-bold text-blue-700 bg-blue-100/80 px-2 py-0.5 rounded-full border border-blue-200">
                    Ranked by Capacity & Feedback
                  </span>
                </div>
                <span className="text-[10px] font-medium text-slate-500">
                  {teCodeOnly ? 'Official TE IDs only' : (canViewRealName ? 'Authorized: Code Name & Real Name visible' : 'Code Names only')}
                </span>
              </div>

              <div className="space-y-2 pt-0.5 max-h-[225px] overflow-y-auto pr-1.5 custom-scrollbar">
                {recommendations.map((rec, i) => {
                  const isTopPick = i === 0 && rec.isRecommended;
                  const isSelected = form.assigneeId === rec.tseId;

                  return (
                    <div
                      key={rec.tseId || i}
                      className={`p-2.5 rounded-xl border transition-all ${
                        isSelected
                          ? 'bg-blue-50/90 border-blue-500 ring-2 ring-blue-500/20 shadow-xs'
                          : rec.isRecommended
                            ? 'bg-white border-slate-200 hover:border-blue-300 hover:shadow-xs'
                            : 'bg-rose-50/60 border-rose-200 text-rose-950'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0 space-y-1">
                          {/* TOP: Code Name + Real Name (Upper Mgmt / Mgmt / TM) + Official ID + Badges */}
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-900 text-xs">
                              {teCodeOnly ? rec.officialId : rec.codeName}
                            </span>
                            {canViewRealName && rec.realName && rec.realName.toLowerCase() !== rec.codeName.toLowerCase() && (
                              <span className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                                {rec.realName}
                              </span>
                            )}
                            <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                              {rec.officialId}
                            </span>
                            {isTopPick && (
                              <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full flex items-center gap-1">
                                🏆 Best Fit
                              </span>
                            )}
                            {rec.isWarning && (
                              <span className="text-[10px] font-bold text-rose-800 bg-rose-100 border border-rose-300 px-2 py-0.5 rounded-full flex items-center gap-1">
                                ⚠️ Caution: Low Past Rating
                              </span>
                            )}
                          </div>

                          {/* USKE NICHE: KA BEST (Capacity, Workload, Readiness) */}
                          <div className="text-[11px] text-slate-700 flex items-center gap-1.5 font-medium">
                            <span className="text-emerald-700 font-bold shrink-0">⚡ Best Match:</span>
                            <span className="text-slate-800 font-medium">{rec.bestRationale}</span>
                          </div>

                          {/* USKE NICHE: AS PER FEEDBACK (Candidate previous ratings / track record) */}
                          <div className="text-[11px] text-slate-600 flex items-center gap-1.5">
                            <span className="text-purple-700 font-bold shrink-0">📝 As Per Feedback:</span>
                            <span className="text-slate-700">{rec.feedbackRationale}</span>
                          </div>
                        </div>

                        {/* SELECT BUTTON */}
                        <button
                          type="button"
                          onClick={() => setForm(prev => ({ ...prev, assigneeId: rec.tseId }))}
                          className={`shrink-0 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-blue-600 text-white shadow-xs'
                              : 'bg-white hover:bg-blue-600 hover:text-white text-slate-800 border border-slate-300 shadow-2xs'
                          }`}
                        >
                          {isSelected ? '✓ Selected' : `Select ${rec.codeName}`}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Position */}
          <div>
            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Position</label>
            <Input
              data-testid="task-form-position"
              value={form.position}
              onChange={e => setForm(prev => ({ ...prev, position: e.target.value }))}
              placeholder="e.g. Data Scientist, SWE, Data Analyst"
              className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white"
            />
          </div>

          {/* Company Name */}
          {!mirageActive && (
            <div>
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Company Name</label>
              <Input
                data-testid="task-form-company"
                value={form.companyName}
                onChange={e => setForm(prev => ({ ...prev, companyName: e.target.value }))}
                placeholder="e.g. Google, Apple, Amazon"
                className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white"
              />
            </div>
          )}

          {/* Status */}
          <div>
            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Status</label>
            <Select value={form.status} onValueChange={v => setForm(prev => ({ ...prev, status: v }))}>
              <SelectTrigger data-testid="task-form-status" className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white">
                <SelectValue placeholder="Select status" />
              </SelectTrigger>
              <SelectContent className="bg-white border-slate-200 text-slate-900">
                {TASK_STATUSES.map(s => (
                  <SelectItem key={s} value={s}>{formatInterviewText(s, mirageActive)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Remark */}
          {!mirageActive && (
            <div className="md:col-span-2">
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Remark</label>
              <Input
                data-testid="task-form-remark"
                value={form.remark}
                onChange={e => setForm(prev => ({ ...prev, remark: e.target.value }))}
                placeholder="e.g. Candidate has started by himself, Available after 4 pm"
                className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white"
              />
            </div>
          )}

          {/* Description */}
          <div className="md:col-span-2">
            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Description</label>
            <Textarea
              data-testid="task-form-desc"
              value={form.description}
              onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
              rows={3}
              className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white resize-none"
              placeholder="Add candidate assessment details, questions or runbook steps..."
            />
          </div>

          {/* Additional Note */}
          <div className="md:col-span-2">
            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Additional Note</label>
            <Textarea
              data-testid="task-form-notes"
              value={form.notes}
              onChange={e => setForm(prev => ({ ...prev, notes: e.target.value }))}
              rows={2}
              className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white resize-none"
              placeholder="Add internal handover notes, additional instructions..."
            />
          </div>

          {/* Attachments Upload Section (Feature 2) */}
          <div className="md:col-span-2 p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Paperclip size={13} className="text-blue-600" />
                <span>Task Attachments</span>
                <span className="text-[10px] text-slate-500 font-normal lowercase">(PDF, Word, Excel, CSV, Images, Text · Max 10MB each)</span>
              </label>
              <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                {attachments.length} attached
              </span>
            </div>

            {/* Dropzone / Upload Trigger */}
            <label className="flex flex-col items-center justify-center p-3.5 border-2 border-dashed border-slate-300 hover:border-blue-500 bg-white hover:bg-blue-50/30 rounded-xl transition-all cursor-pointer group select-none">
              <input
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg,.webp,.txt"
                onChange={handleFileUpload}
                className="hidden"
                disabled={isUploading}
              />
              <UploadCloud size={22} className="text-slate-400 group-hover:text-blue-600 transition-colors" />
              <span className="text-xs font-semibold text-slate-700 group-hover:text-blue-700 mt-1">
                {isUploading ? 'Uploading files to storage...' : 'Click or Drag files to attach (Resume, JD, Runbook)'}
              </span>
              <span className="text-[10px] text-slate-400 mt-0.5">
                Supported formats: PDF, DOC/DOCX, XLS/XLSX, CSV, PNG, JPG, JPEG, WEBP, TXT
              </span>
            </label>

            {/* Uploaded File Cards */}
            {attachments.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 max-h-40 overflow-y-auto pr-1">
                {attachments.map(att => (
                  <div key={att.id} className="flex items-center justify-between p-2 rounded-lg bg-white border border-slate-200 text-xs shadow-2xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="h-7 w-7 rounded-md bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                        <FileText size={14} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate max-w-[170px]" title={att.originalName}>
                          {att.originalName}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {(att.size / 1024).toFixed(1)} KB
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeAttachment(att.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer shrink-0"
                      title="Remove attachment"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t border-slate-200">
          <button
            onClick={() => onOpenChange(false)}
            className="h-9 px-4 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 text-sm hover:bg-slate-200 font-medium transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            data-testid="task-form-submit"
            onClick={submit}
            disabled={isSubmitting}
            className="btn-primary h-9 px-5 rounded-lg text-sm font-medium cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            Create Task
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

const EditTaskModal = ({ task, open, onOpenChange }) => {
  const { users, updateTask, currentRole, currentUser, candidateSagaEnabled } = useApp();
  const mirageActive = !candidateSagaEnabled;
  const tseUsers = users.filter(u => (u.role === 'tse' || u.role === 'tsm') && !isExcludedFromTseAssign(u));
  const teCodeOnly = isTeCodeOnlyViewUser(currentUser);
  const canViewRealName = !teCodeOnly && ['tsm', 'management', 'upper_management'].includes(currentRole);
  const canAssignTse = ['tsm', 'management', 'upper_management'].includes(currentRole);
  const isMarketingUser = roleIsMarketing(currentRole) || currentRole === 'marketing_tl' || currentRole === 'marketing_sr';

  const [attachments, setAttachments] = useState([]);
  const [isUploading, setIsUploading] = useState(false);

  const [form, setForm] = useState({
    candidateName: '',
    companyName: '',
    position: '',
    taskType: 'Interview',
    duration: '30 mins',
    date: '',
    fromDate: '',
    toDate: '',
    startTime: '10:00',
    startPeriod: 'AM',
    endTime: '10:30',
    endPeriod: 'AM',
    timing: '',
    interviewDateTime: '',
    teamId: 'team-mukesh',
    teamName: 'Team Mukesh',
    teamLeadId: 'u-1791911058812',
    assignedSrId: '',
    assignedSrName: '',
    assignedSrEmail: '',
    assigneeId: '',
    remark: '',
    description: '',
    notes: '',
    status: 'Pending',
  });

  const availableSrs = useMemo(() => {
    const targetTeamId = form.teamId || resolveMarketingTeamId(currentUser) || '';
    return (users || []).filter(u =>
      u.role === 'marketing_sr' &&
      u.status !== 'Inactive' &&
      u.name !== 'Hemant Desai' &&
      (!targetTeamId || resolveMarketingTeamId(u) === targetTeamId)
    );
  }, [users, form.teamId, currentUser]);

  const prevTaskIdRef = useRef(null);
  const prevEditOpenRef = useRef(false);

  useEffect(() => {
    if (task && open && (!prevEditOpenRef.current || prevTaskIdRef.current !== task.id)) {
      prevTaskIdRef.current = task.id;
      setAttachments(Array.isArray(task.attachments) ? task.attachments : []);
      const taskDate = task.date || task.dueDate || (task.interviewDateTime ? task.interviewDateTime.slice(0, 10) : '');
      const rawStart = task.startTime || (task.interviewDateTime && task.interviewDateTime.includes('T') ? task.interviewDateTime.split('T')[1].slice(0, 5) : '10:00');
      const rawEnd = task.endTime || '10:30';
      const parsedStart = to12HourParts(rawStart, task.startPeriod || 'AM');
      const parsedEnd = to12HourParts(rawEnd, task.endPeriod || 'AM');
      const extractedTiming = task.timing || (parsedStart.time && parsedEnd.time ? `${formatTiming12(parsedStart.time, parsedStart.period)} - ${formatTiming12(parsedEnd.time, parsedEnd.period)} EST` : '');

      setForm({
        candidateName: task.candidateName || '',
        companyName: task.companyName || '',
        position: task.position || '',
        taskType: task.taskType || 'Interview',
        interviewRound: task.interviewRound || task.interview_round || '',
        duration: task.duration || '30 mins',
        date: taskDate,
        fromDate: task.fromDate || task.dateFrom || taskDate,
        toDate: task.toDate || task.dateTo || task.dueDate || taskDate,
        startTime: parsedStart.time,
        startPeriod: parsedStart.period,
        endTime: parsedEnd.time,
        endPeriod: parsedEnd.period,
        timing: extractedTiming,
        interviewDateTime: task.interviewDateTime || '',
        teamId: task.teamId || resolveMarketingTeamId(task) || resolveMarketingTeamId(currentUser) || '',
        teamName: task.teamName || resolveMarketingTeamName(task.teamId || resolveMarketingTeamId(task) || resolveMarketingTeamId(currentUser)) || '',
        teamLeadId: task.teamLeadId || '',
        assignedSrId: task.assignedSrId || task.pocId || '',
        assignedSrName: task.assignedSrName || task.recruiterName || '',
        assignedSrEmail: task.assignedSrEmail || '',
        assigneeId: task.assigneeId || '',
        remark: task.remark || '',
        description: task.description || '',
        notes: task.notes || '',
        status: task.status || 'Pending',
      });
    }
    prevEditOpenRef.current = open;
    if (!open) {
      prevTaskIdRef.current = null;
    }
  }, [task?.id, open]);

  const handleStartTimeChange = (newStartTime) => {
    let cleanVal = newStartTime;
    let period = form.startPeriod || 'AM';
    if (/(am|pm)/i.test(newStartTime)) {
      period = newStartTime.match(/(am|pm)/i)[0].toUpperCase();
      cleanVal = newStartTime.replace(/(am|pm)/i, '').trim();
    }
    const parts = cleanVal.split(':');
    if (parts.length >= 2) {
      const h = parseInt(parts[0], 10);
      if (!isNaN(h) && h >= 12 && h < 24) {
        period = 'PM';
        const displayH = h === 12 ? 12 : h - 12;
        cleanVal = `${String(displayH).padStart(2, '0')}:${parts[1].slice(0, 2)}`;
      } else if (!isNaN(h) && h === 0) {
        period = 'AM';
        cleanVal = `12:${parts[1].slice(0, 2)}`;
      }
    }
    setForm(prev => {
      const dur = calculateTimeRangeDuration(cleanVal, prev.endTime, period, prev.endPeriod || 'AM');
      const timingStr = `${formatTiming12(cleanVal, period)} - ${formatTiming12(prev.endTime, prev.endPeriod || 'AM')} EST`;
      const time24 = to24HourTime(cleanVal, period);
      const ivDt = prev.date ? `${prev.date}T${time24}` : '';
      return {
        ...prev,
        startTime: cleanVal,
        startPeriod: period,
        duration: dur,
        timing: timingStr,
        interviewDateTime: ivDt,
      };
    });
  };

  const handleStartPeriodChange = (newPeriod) => {
    setForm(prev => {
      const dur = calculateTimeRangeDuration(prev.startTime, prev.endTime, newPeriod, prev.endPeriod || 'AM');
      const timingStr = `${formatTiming12(prev.startTime, newPeriod)} - ${formatTiming12(prev.endTime, prev.endPeriod || 'AM')} EST`;
      const time24 = to24HourTime(prev.startTime, newPeriod);
      const ivDt = prev.date ? `${prev.date}T${time24}` : '';
      return {
        ...prev,
        startPeriod: newPeriod,
        duration: dur,
        timing: timingStr,
        interviewDateTime: ivDt,
      };
    });
  };

  const handleEndTimeChange = (newEndTime) => {
    let cleanVal = newEndTime;
    let period = form.endPeriod || 'AM';
    if (/(am|pm)/i.test(newEndTime)) {
      period = newEndTime.match(/(am|pm)/i)[0].toUpperCase();
      cleanVal = newEndTime.replace(/(am|pm)/i, '').trim();
    }
    const parts = cleanVal.split(':');
    if (parts.length >= 2) {
      const h = parseInt(parts[0], 10);
      if (!isNaN(h) && h >= 12 && h < 24) {
        period = 'PM';
        const displayH = h === 12 ? 12 : h - 12;
        cleanVal = `${String(displayH).padStart(2, '0')}:${parts[1].slice(0, 2)}`;
      } else if (!isNaN(h) && h === 0) {
        period = 'AM';
        cleanVal = `12:${parts[1].slice(0, 2)}`;
      }
    }
    setForm(prev => {
      const dur = calculateTimeRangeDuration(prev.startTime, cleanVal, prev.startPeriod || 'AM', period);
      const timingStr = `${formatTiming12(prev.startTime, prev.startPeriod || 'AM')} - ${formatTiming12(cleanVal, period)} EST`;
      return {
        ...prev,
        endTime: cleanVal,
        endPeriod: period,
        duration: dur,
        timing: timingStr,
      };
    });
  };

  const handleEndPeriodChange = (newPeriod) => {
    setForm(prev => {
      const dur = calculateTimeRangeDuration(prev.startTime, prev.endTime, prev.startPeriod || 'AM', newPeriod);
      const timingStr = `${formatTiming12(prev.startTime, prev.startPeriod || 'AM')} - ${formatTiming12(prev.endTime, newPeriod)} EST`;
      return {
        ...prev,
        endPeriod: newPeriod,
        duration: dur,
        timing: timingStr,
      };
    });
  };

  const handleDateChange = (newDate) => {
    setForm(prev => {
      const time24 = to24HourTime(prev.startTime, prev.startPeriod || 'AM');
      return {
        ...prev,
        date: newDate,
        fromDate: newDate,
        toDate: newDate,
        interviewDateTime: prev.startTime ? `${newDate}T${time24}` : `${newDate}T10:00`,
      };
    });
  };

  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    const validFiles = files.filter(f => f.size <= 10 * 1024 * 1024);
    if (files.length > validFiles.length) {
      toast.error('Some files exceeded the 10MB limit and were skipped.');
    }
    if (validFiles.length === 0) return;

    const formData = new FormData();
    validFiles.forEach(f => formData.append('files', f));
    formData.append('uploadedBy', currentUser?.name || currentRole);

    setIsUploading(true);
    let uploadedSuccessfully = false;

    // 1. Attempt backend upload to server
    try {
      const res = await fetch('/api/tasks/upload-attachments', {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        if (data.attachments && data.attachments.length > 0) {
          setAttachments(prev => [...prev, ...data.attachments]);
          toast.success(`Attached ${data.attachments.length} file${data.attachments.length > 1 ? 's' : ''}`);
          uploadedSuccessfully = true;
        }
      }
    } catch (apiErr) {
      console.warn('Backend upload fallback activated:', apiErr);
    }

    // 2. Client-side Data URL fallback
    if (!uploadedSuccessfully) {
      try {
        const fallbackAttachments = await Promise.all(
          validFiles.map(file => new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (ev) => {
              resolve({
                id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
                name: file.name,
                originalName: file.name,
                size: file.size,
                mimeType: file.type || 'application/octet-stream',
                path: ev.target.result,
                dataUrl: ev.target.result,
                uploadedAt: new Date().toISOString(),
                uploadedBy: currentUser?.name || currentRole,
              });
            };
            reader.readAsDataURL(file);
          }))
        );

        setAttachments(prev => [...prev, ...fallbackAttachments]);
        toast.success(`Attached ${fallbackAttachments.length} file${fallbackAttachments.length > 1 ? 's' : ''}`);
      } catch (fallbackErr) {
        toast.error('Failed to process attachment.');
      }
    }

    setIsUploading(false);
    e.target.value = '';
  };

  const removeAttachment = (attId) => {
    setAttachments(prev => prev.filter(a => a.id !== attId));
  };

  const handleTeamChange = (teamId) => {
    const selectedTeam = MARKETING_TEAMS.find(t => t.id === teamId) || MARKETING_TEAMS[0];
    setForm(prev => ({
      ...prev,
      teamId: selectedTeam.id,
      teamName: selectedTeam.name,
      teamLeadId: selectedTeam.leadId,
      assignedSrId: '',
      assignedSrName: '',
      assignedSrEmail: '',
    }));
  };

  const submit = () => {
    if (!form.candidateName.trim()) {
      toast.error('Please enter the candidate name');
      return;
    }

    if (form.taskType === 'Interview') {
      if (!form.interviewRound) {
        toast.error('Please select an Interview Round before proceeding.');
        return;
      }
      if (!form.date) {
        toast.error('Please select Interview Date (EST)');
        return;
      }
      if (!form.startTime || !form.endTime) {
        toast.error('Please select Start Time and End Time (EST)');
        return;
      }
    } else {
      if (!form.fromDate && !form.date) {
        toast.error('Please select the Task Date');
        return;
      }
    }

    const calculatedDuration = form.taskType === 'Interview'
      ? (calculateTimeRangeDuration(form.startTime, form.endTime, form.startPeriod || 'AM', form.endPeriod || 'AM') || form.duration || '30 mins')
      : (form.fromDate && form.toDate && form.fromDate !== form.toDate ? `${form.fromDate} to ${form.toDate}` : (form.duration || 'Full Day'));

    const calculatedTiming = form.taskType === 'Interview' && form.startTime && form.endTime
      ? `${formatTiming12(form.startTime, form.startPeriod || 'AM')} - ${formatTiming12(form.endTime, form.endPeriod || 'AM')} EST`
      : '';

    const time24 = to24HourTime(form.startTime, form.startPeriod || 'AM');
    const interviewDateTime = form.taskType === 'Interview' && form.date && form.startTime
      ? `${form.date}T${time24}`
      : '';

    const taskDate = form.taskType === 'Interview' ? form.date : (form.fromDate || form.date);
    const taskDueDate = form.taskType === 'Interview' ? form.date : (form.toDate || form.date);

    const selectedTse = canAssignTse ? tseUsers.find(u => u.id === form.assigneeId) : null;
    const assignedTeam = MARKETING_TEAMS.find(t => t.id === form.teamId) || MARKETING_TEAMS[0];

    const patch = {
      candidateName: form.candidateName.trim(),
      companyName: form.companyName.trim(),
      position: form.position.trim(),
      taskType: form.taskType,
      interviewRound: form.taskType === 'Interview' ? form.interviewRound : null,
      interview_round: form.taskType === 'Interview' ? form.interviewRound : null,
      duration: calculatedDuration,
      timing: calculatedTiming,
      startTime: form.taskType === 'Interview' ? form.startTime : '',
      startPeriod: form.taskType === 'Interview' ? (form.startPeriod || 'AM') : '',
      endTime: form.taskType === 'Interview' ? form.endTime : '',
      endPeriod: form.taskType === 'Interview' ? (form.endPeriod || 'AM') : '',
      fromDate: form.fromDate || taskDate,
      toDate: form.toDate || taskDueDate,
      date: taskDate,
      dueDate: taskDueDate,
      interviewDateTime,
      teamId: assignedTeam.id,
      teamName: assignedTeam.name,
      teamLeadId: assignedTeam.leadId,
      assignedSrId: form.assignedSrId || '',
      assignedSrName: form.assignedSrName || '',
      assignedSrEmail: form.assignedSrEmail || '',
      recruiterName: form.assignedSrName || task.recruiterName || assignedTeam.name,
      remark: form.remark,
      description: form.description,
      notes: form.notes,
      status: form.status,
      title: `${form.candidateName.trim()} — ${form.taskType}${form.companyName ? ` (${form.companyName.trim()})` : ''}`,
      attachments,
    };

    if (canAssignTse && form.assigneeId) {
      patch.assigneeId = selectedTse?.id || form.assigneeId;
      patch.techPerson = selectedTse?.name || task.techPerson;
      patch.codeName = selectedTse?.codeName || (selectedTse?.name ? getTseCodeName(selectedTse.name) : task.codeName);
    }

    updateTask(task.id, patch, `Task details edited by ${currentUser?.name || currentRole}`);
    toast.success('Task details updated successfully!');
    onOpenChange(false);
  };

  if (!task) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-white border-slate-200 text-slate-900 max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl" data-testid="edit-task-modal">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-blue-50 text-blue-600 border border-blue-200">
              <Pencil size={16} />
            </span>
            <DialogTitle className="text-slate-900 text-lg">Edit Task Details ({task.id})</DialogTitle>
          </div>
          <DialogDescription className="text-slate-500 text-xs">
            Correct any information entered during task creation (Candidate, Company, Role, Slot timing, Notes, Attachments).
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
          {Boolean(task?.isExternal || task?.taskSource === 'external' || currentRole === 'external_user') ? (
            <div className="md:col-span-2 p-3.5 rounded-xl bg-teal-50/80 border border-teal-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold">
                  <Globe size={16} />
                </div>
                <div>
                  <div className="text-xs font-bold text-teal-950">External Client Workflow (Manpatel)</div>
                  <div className="text-[11px] text-teal-700 font-medium">External pipeline task routed directly to TM queue</div>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 border border-teal-300">
                External Pipeline
              </span>
            </div>
          ) : (
            <>
              {/* Marketing Team Lead */}
              <div className="md:col-span-1">
                <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <span>Marketing Team Lead</span>
                  <span className="text-rose-500">*</span>
                </label>
                {isMarketingUser && currentRole !== 'management' && currentRole !== 'upper_management' ? (
                  <div className="mt-1.5 h-10 px-3.5 rounded-lg bg-slate-100 border border-slate-300 text-slate-900 text-xs font-bold flex items-center justify-between">
                    <span>{form.teamName || 'Marketing Team'}</span>
                    <span className="text-[10px] text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                      Assigned Team
                    </span>
                  </div>
                ) : (
                  <Select value={form.teamId} onValueChange={handleTeamChange}>
                    <SelectTrigger data-testid="edit-task-form-team" className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white text-xs">
                      <SelectValue placeholder="Select Marketing Team" />
                    </SelectTrigger>
                    <SelectContent className="bg-white border-slate-200 text-slate-900">
                      {MARKETING_TEAMS.map(team => (
                        <SelectItem key={team.id} value={team.id}>
                          {team.name} ({team.leadName})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Senior Recruiter */}
              <div className="md:col-span-1">
                <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <span>Senior Recruiter (Marketing SR)</span>
                  <span className="text-rose-500">*</span>
                </label>
                <Select
                  value={form.assignedSrId}
                  onValueChange={(srId) => {
                    const srUser = availableSrs.find(u => u.id === srId);
                    setForm(prev => ({
                      ...prev,
                      assignedSrId: srId,
                      assignedSrName: srUser?.name || '',
                      assignedSrEmail: srUser?.email || '',
                    }));
                  }}
                >
                  <SelectTrigger data-testid="edit-task-form-sr" className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white text-xs">
                    <SelectValue placeholder="Select Senior Recruiter" />
                  </SelectTrigger>
                  <SelectContent className="bg-white border-slate-200 text-slate-900 max-h-56">
                    {availableSrs.map(sr => (
                      <SelectItem key={sr.id} value={sr.id}>
                        {sr.name} ({sr.empId || sr.tttNbId || 'SR'})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-slate-500 mt-1 font-medium">
                  {form.assignedSrName ? `Assigned: ${form.assignedSrName}` : 'Select responsible Senior Recruiter'}
                </p>
              </div>
            </>
          )}

          {/* Task Type */}
          <div className="md:col-span-2">
            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Task (Type)</label>
            <Select
              value={form.taskType}
              onValueChange={v => setForm(prev => ({
                ...prev,
                taskType: v,
                interviewRound: v === 'Interview' ? prev.interviewRound : '',
                interviewDateTime: v === 'Interview' ? (prev.date && prev.startTime ? `${prev.date}T${to24HourTime(prev.startTime, prev.startPeriod || 'AM')}` : prev.interviewDateTime) : '',
              }))}
            >
              <SelectTrigger data-testid="edit-task-form-type" className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white text-xs">
                <SelectValue placeholder="Select task type" />
              </SelectTrigger>
              <SelectContent className="bg-white border-slate-200 text-slate-900">
                {TASK_TYPES.map(t => (
                  <SelectItem key={t} value={t}>{formatDisplayTaskType(t, mirageActive)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Dependent Interview Round Dropdown in Edit Task Modal */}
          {form.taskType === 'Interview' && (
            <div className="md:col-span-2">
              <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <span>{mirageActive ? 'MOCK INTERVIEW ROUND' : 'INTERVIEW ROUND'}</span>
                <span className="text-rose-500">*</span>
              </label>
              <Select
                value={form.interviewRound}
                onValueChange={v => setForm(prev => ({ ...prev, interviewRound: v }))}
              >
                <SelectTrigger data-testid="edit-task-form-interview-round" className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white text-xs font-medium">
                  <SelectValue placeholder={mirageActive ? "Select Mock Interview Round" : "Select Interview Round"} />
                </SelectTrigger>
                <SelectContent className="bg-white border-slate-200 text-slate-900">
                  {INTERVIEW_ROUNDS.map(r => (
                    <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Conditional Date / Time Inputs for Edit Task Modal */}
          {form.taskType === 'Interview' ? (
            /* Interview: Date + Start Time + End Time (EST) */
            <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-blue-50/50 border border-blue-200">
              <div>
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <CalIcon size={12} className="text-blue-600" />
                  <span>{mirageActive ? 'Mock Interview Date (EST)' : 'Interview Date (EST)'}</span>
                  <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="date"
                  data-testid="edit-task-form-interview-date"
                  value={form.date}
                  onChange={e => handleDateChange(e.target.value)}
                  className="mt-1.5 bg-white border-slate-300 text-slate-900 text-xs font-medium"
                />
              </div>
              <TimeWithAmPmInput
                id="edit-task-form-start-time"
                testId="edit-task-form-start-time"
                label="Start Time (EST)"
                value={form.startTime}
                period={form.startPeriod || 'AM'}
                onChangeTime={handleStartTimeChange}
                onChangePeriod={handleStartPeriodChange}
                required
              />
              <TimeWithAmPmInput
                id="edit-task-form-end-time"
                testId="edit-task-form-end-time"
                label="End Time (EST)"
                value={form.endTime}
                period={form.endPeriod || 'AM'}
                onChangeTime={handleEndTimeChange}
                onChangePeriod={handleEndPeriodChange}
                required
              />
              <div className="sm:col-span-3 flex items-center justify-between text-[11px] pt-1 border-t border-blue-200/60 font-semibold text-blue-900">
                <span>Reflected Timing: <strong>{form.timing || `${formatTiming12(form.startTime, form.startPeriod || 'AM')} - ${formatTiming12(form.endTime, form.endPeriod || 'AM')} EST`}</strong></span>
                <span className="text-slate-600 font-normal">Calculated Duration: <strong>{form.duration || '30 mins'}</strong></span>
              </div>
            </div>
          ) : (
            /* Non-Interview: From Date — To Date (No Time) */
            <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <CalIcon size={12} className="text-slate-600" />
                  <span>From Date</span>
                  <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="date"
                  data-testid="edit-task-form-from-date"
                  value={form.fromDate || form.date}
                  onChange={e => setForm(prev => ({ ...prev, fromDate: e.target.value, date: e.target.value }))}
                  className="mt-1.5 bg-white border-slate-300 text-slate-900 text-xs font-medium"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <CalIcon size={12} className="text-slate-600" />
                  <span>To Date</span>
                  <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="date"
                  data-testid="edit-task-form-to-date"
                  value={form.toDate || form.date}
                  onChange={e => setForm(prev => ({ ...prev, toDate: e.target.value }))}
                  className="mt-1.5 bg-white border-slate-300 text-slate-900 text-xs font-medium"
                />
              </div>
              <div className="sm:col-span-2 text-[11px] text-slate-500 font-medium">
                Scheduled session date range · Time is not required for {form.taskType} tasks.
              </div>
            </div>
          )}

          {/* Status */}
          <div>
            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Status</label>
            <Select value={form.status} onValueChange={v => setForm(prev => ({ ...prev, status: v }))}>
              <SelectTrigger data-testid="edit-task-form-status" className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white text-xs">
                <SelectValue placeholder="Select status" />
              </SelectTrigger>
              <SelectContent className="bg-white border-slate-200 text-slate-900">
                {TASK_STATUSES.map(s => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Candidate Name */}
          <div className="md:col-span-2">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <span>Candidate Name</span>
              <span className="text-rose-500">*</span>
            </label>
            <Input
              data-testid="edit-task-form-candidate"
              value={form.candidateName}
              onChange={e => setForm(prev => ({ ...prev, candidateName: e.target.value }))}
              placeholder="e.g. Navya Sadineni, Rohit Adike"
              className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white text-sm"
            />
          </div>

          {/* Position */}
          <div>
            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Position</label>
            <Input
              data-testid="edit-task-form-position"
              value={form.position}
              onChange={e => setForm(prev => ({ ...prev, position: e.target.value }))}
              placeholder="e.g. Clinical Data Analyst, SWE"
              className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white text-xs"
            />
          </div>

          {/* Company Name */}
          {!mirageActive && (
            <div>
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Company Name</label>
              <Input
                data-testid="edit-task-form-company"
                value={form.companyName}
                onChange={e => setForm(prev => ({ ...prev, companyName: e.target.value }))}
                placeholder="e.g. Google, Unlearn, Morning star"
                className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white text-xs"
              />
            </div>
          )}

          {/* Tech Person (TE) - Only if TM / Management */}
          {canAssignTse && (
            <div className="md:col-span-2 space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Tech Person (TE)</label>
              <Select value={form.assigneeId} onValueChange={v => setForm(prev => ({ ...prev, assigneeId: v }))}>
                <SelectTrigger data-testid="edit-task-form-assignee" className="bg-slate-50 border-slate-300 text-slate-900 focus:bg-white text-xs">
                  <SelectValue placeholder="Select TE" />
                </SelectTrigger>
                <SelectContent className="bg-white border-slate-200 text-slate-900 max-h-56">
                  {tseUsers.map(u => {
                    const codeName = u.codeName || u.name;
                    const realName = getTseRealName(u.name) || getTseRealName(u.id);
                    const displayName = teCodeOnly
                      ? `${getTseCodeOnlyLabel(codeName)}${u.role === 'tsm' ? ' [TM]' : ''}`
                      : (canViewRealName && realName && realName.toLowerCase() !== codeName.toLowerCase()
                      ? `${codeName} (${realName})${u.role === 'tsm' ? ' [TM]' : ''}`
                      : (u.role === 'tsm' ? `${codeName} [TM]` : codeName));

                    return (
                      <SelectItem key={u.id} value={u.id}>
                        {displayName}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Remark */}
          {!mirageActive && (
            <div className="md:col-span-2">
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Remark / Comment</label>
              <Input
                data-testid="edit-task-form-remark"
                value={form.remark}
                onChange={e => setForm(prev => ({ ...prev, remark: e.target.value }))}
                placeholder="e.g. Candidate available after 4 pm"
                className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white text-xs"
              />
            </div>
          )}

          {/* Description */}
          <div className="md:col-span-2">
            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Description</label>
            <Textarea
              data-testid="edit-task-form-desc"
              value={form.description}
              onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
              rows={2}
              className="mt-1.5 bg-slate-50 border-slate-300 text-slate-900 focus:bg-white resize-none text-xs"
              placeholder="Add candidate assessment details or runbook steps..."
            />
          </div>

          {/* Attachments Section */}
          <div className="md:col-span-2 p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Paperclip size={13} className="text-blue-600" />
                <span>Task Attachments</span>
              </label>
              <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                {attachments.length} attached
              </span>
            </div>

            <label className="flex flex-col items-center justify-center p-3 border-2 border-dashed border-slate-300 hover:border-blue-500 bg-white rounded-xl transition-all cursor-pointer">
              <input
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg,.webp,.txt"
                onChange={handleFileUpload}
                className="hidden"
                disabled={isUploading}
              />
              <UploadCloud size={20} className="text-slate-400 group-hover:text-blue-600" />
              <span className="text-xs font-semibold text-slate-700 mt-1">
                {isUploading ? 'Uploading files...' : 'Click to add files (Resume, JD, Notes)'}
              </span>
            </label>

            {attachments.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 max-h-36 overflow-y-auto pr-1">
                {attachments.map(att => (
                  <div key={att.id} className="flex items-center justify-between p-2 rounded-lg bg-white border border-slate-200 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText size={14} className="text-blue-600 shrink-0" />
                      <span className="font-semibold text-slate-900 truncate max-w-[160px]" title={att.originalName}>
                        {att.originalName}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeAttachment(att.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer shrink-0"
                      title="Remove attachment"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t border-slate-200">
          <button
            onClick={() => onOpenChange(false)}
            className="h-9 px-4 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 text-sm hover:bg-slate-200 font-medium transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            data-testid="edit-task-form-submit"
            onClick={submit}
            className="btn-primary h-9 px-5 rounded-lg text-sm font-medium cursor-pointer"
          >
            Save Changes
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

/** Renders plain note text with URLs turned into clickable links. */
const renderTseNoteContent = (text) => {
  const parts = String(text || '').split(/(https?:\/\/[^\s<>"']+)/g);
  return parts.map((part, i) =>
    /^https?:\/\//i.test(part)
      ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline break-all hover:text-blue-800">{part}</a>
      : <React.Fragment key={i}>{part}</React.Fragment>
  );
};

const TaskDrawer = ({ task, onClose }) => {
  const { tasks, users, reassignTask, changeTaskStatus, assignMarketingSr, currentRole, currentUser, updateInterviewOutcome, unassignTask, deleteTask, updateTask, candidateSagaEnabled } = useApp();
  const mirageActive = !candidateSagaEnabled;
  const teCodeOnly = isTeCodeOnlyViewUser(currentUser);
  const canViewRealName = !teCodeOnly && ['tsm', 'management', 'upper_management'].includes(currentRole);
  const assignee = users.find(u => u.id === task?.assigneeId);
  const creator = users.find(u => u.id === task?.createdById);
  const tseUsers = (users || []).filter(u => (u.role === 'tse' || u.role === 'tsm') && !isExcludedFromTseAssign(u));
  const canUpdateStatus = ['management', 'upper_management', 'marketing_tl', 'marketing_sr', 'tsm', 'tse', 'admin'].includes(currentRole) || roleCanEditAny(currentRole) || task?.assigneeId === currentUser?.id;
  const canReassignTseInDrawer = ['management', 'upper_management', 'tsm'].includes(currentRole);
  const [completionRemark, setCompletionRemark] = useState(task?.completionRemark || task?.remark || '');
  const [selectedStatus, setSelectedStatus] = useState(task?.status || 'Pending');
  const [tseNoteDraft, setTseNoteDraft] = useState(task?.tseNote?.text || '');
  const [tseNoteEditing, setTseNoteEditing] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // "Note for TSE": written by the assigned TSE, read-only for TM / Management / Upper Management
  const canEditTseNote = currentRole === 'tse' && (
    task?.assigneeId === currentUser?.id ||
    (task?.techPerson && task.techPerson === (currentUser?.codeName || currentUser?.name))
  );

  // Candidate TE Work History memo for TM / Management
  const candidateTseHistory = useMemo(() => {
    if (!task?.candidateName) return [];
    const targetName = task.candidateName.toLowerCase().trim();
    const matched = (tasks || []).filter(t => {
      if (!t.candidateName) return false;
      if (t.candidateName.toLowerCase().trim() !== targetName) return false;
      const hasTse = Boolean(
        (t.assigneeId && t.assigneeId !== 'Unassigned') ||
        (t.techPerson && t.techPerson !== 'Unassigned' && t.techPerson !== 'Code Name Unassigned') ||
        (t.codeName && t.codeName !== 'Unassigned' && t.codeName !== 'Code Name Unassigned')
      );
      return hasTse;
    });

    return [...matched].sort((a, b) => {
      const dateA = new Date(a.date || a.dueDate || 0).getTime();
      const dateB = new Date(b.date || b.dueDate || 0).getTime();
      return dateB - dateA;
    });
  }, [task?.candidateName, tasks]);

  useEffect(() => {
    if (task) {
      setCompletionRemark(task.completionRemark || task.remark || '');
      setSelectedStatus(task.status || 'Pending');
      setTseNoteDraft(task.tseNote?.text || '');
      setTseNoteEditing(false);
    }
  }, [task]);

  const eligibleSrs = useMemo(() => {
    const taskTeamId = task?.teamId || resolveMarketingTeamId(task) || (roleIsMarketing(currentRole) ? resolveMarketingTeamId(currentUser) : '');
    const allSrs = (users || []).filter(u =>
      u.role === 'marketing_sr' &&
      u.status !== 'Inactive' &&
      u.name !== 'Hemant Desai'
    );
    const teamSrs = taskTeamId
      ? allSrs.filter(u => resolveMarketingTeamId(u) === taskTeamId)
      : allSrs;
    return teamSrs.length > 0 ? teamSrs : (roleIsMarketing(currentRole) ? [] : allSrs);
  }, [users, task, currentRole, currentUser]);

  const handleCopyFeedbackLink = (t) => {
    if (['tsm', 'tse'].includes(currentRole)) {
      toast.error('TM is not authorized to generate Candidate feedback links.');
      return;
    }
    const origin = window.location.origin;
    const pathname = window.location.pathname;
    const isExt = Boolean(t.isExternal || t.taskSource === 'external' || t.taskClassification === 'External');
    const recruiter = isExt ? (t.externalCreator || 'Manpatel') : (t.assignedSrName || t.recruiterName || 'Marketing SR');

    // Authoritative TE lookup
    const assigneeUser = (users || []).find(u => u.id === t.assigneeId || u.empId === t.assigneeId || u.tttNbId === t.assigneeId) ||
                         (users || []).find(u => u.name?.toLowerCase() === (t.techPerson || '').toLowerCase());
    const tseCodeName = assigneeUser?.codeName || assigneeUser?.name || t.techPerson || 'Technical Support';
    const officialTseId = assigneeUser?.empId || assigneeUser?.tttNbId || TSE_IDS[tseCodeName] || t.assigneeId || 'TTT-NB-TSE';
    const jobRole = t.position || 'Software Engineer';

    const link = `${origin}${pathname}#/candidate-saga?id=fb-task-${t.id}&external=${isExt}&recruiter=${encodeURIComponent(recruiter)}&tseId=${encodeURIComponent(officialTseId)}&tseName=${encodeURIComponent(tseCodeName)}&candidate=${encodeURIComponent(t.candidateName || '')}&company=${encodeURIComponent(t.companyName || '')}&type=${encodeURIComponent(t.taskType || 'Interview')}&technology=${encodeURIComponent(jobRole)}&role=${encodeURIComponent(jobRole)}`;

    try {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(link);
      }
    } catch (e) {}

    // Track link generation
    const targetTaskId = t.id || t._id;
    if (targetTaskId) {
      fetch(`/api/tasks/${targetTaskId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feedbackLinkGenerated: true, feedbackLinkUrl: link }),
      }).catch(() => {});
    }

    if (isExt) {
      toast.success(`External Unbranded Feedback Link generated & copied for ${t.candidateName || 'Candidate'}!`);
    } else {
      toast.success(`Feedback Link generated & copied! Recruiter: ${recruiter} • TE: ${teCodeOnly ? officialTseId : `${tseCodeName} (${officialTseId})`} • Role: ${jobRole}`);
    }
  };

  if (!task) return null;

  const timingMeta = task.interviewDateTime ? getInterviewTimingMeta(task.interviewDateTime) : null;

  return (
    <Sheet open={!!task} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="bg-white border-l border-slate-200 text-slate-900 w-full sm:max-w-xl p-0 shadow-2xl" data-testid="task-drawer">
        <SheetHeader className="p-5 border-b border-slate-200 bg-slate-50/60">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="mono text-xs text-blue-600 font-semibold">{task.id}</div>
              <SheetTitle className="text-slate-900 mt-1 text-lg font-bold leading-tight">
                {mirageActive ? (task.candidateName || formatDisplayTaskTitle(task, true)) : (task.candidateName || task.title)}
              </SheetTitle>
              <div className="mt-2.5 flex items-center gap-2 flex-wrap">
                <TaskTypeBadge value={task.taskType || task.category} />
                <StatusBadge value={task.status} />
                {!mirageActive && task.companyName && (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700 font-medium flex items-center gap-1">
                    <Building2 size={11} className="text-slate-500" />
                    {task.companyName}
                  </span>
                )}
                {task.interviewOutcome && (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-purple-100 border border-purple-200 text-purple-800 font-bold flex items-center gap-1">
                    🎯 {task.interviewOutcome}
                  </span>
                )}
                {(task.isExternal || task.taskSource === 'external' || task.taskClassification === 'External') && (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-300 text-teal-800 font-extrabold flex items-center gap-1 shadow-2xs">
                    <Globe size={11} className="text-teal-600" />
                    EXTERNAL TASK
                  </span>
                )}
              </div>
            </div>
          </div>
        </SheetHeader>

        <div className="p-5 space-y-5 overflow-y-auto h-[calc(100vh-140px)]">
          {/* Milestone 2: EST Interview Timing & Urgent Priority Alert Banner */}
          {timingMeta && (
            <div className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${
              timingMeta.isUrgent
                ? 'bg-rose-50 border-rose-300 text-rose-950 font-bold shadow-xs'
                : timingMeta.isElevated
                ? 'bg-amber-50 border-amber-300 text-amber-950 font-semibold shadow-xs'
                : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}>
              <div className="flex items-center gap-2">
                <Clock size={16} className={timingMeta.isUrgent ? 'text-rose-600 animate-pulse' : 'text-blue-600'} />
                <div>
                  <div className="font-bold">{mirageActive ? 'Mock Interview Schedule (EST)' : 'Interview Schedule (EST)'}</div>
                  <div className="text-[11px] opacity-90">{timingMeta.estFormatted}</div>
                </div>
              </div>
              <div className="text-right">
                {timingMeta.isUrgent && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold uppercase tracking-wider animate-pulse">
                    🚨 URGENT (&lt;30m)
                  </span>
                )}
                {timingMeta.isElevated && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold uppercase tracking-wider">
                    ⚡ PRIORITY (&lt;60m)
                  </span>
                )}
                {!timingMeta.isUrgent && !timingMeta.isElevated && (
                  <span className="text-slate-600 text-[11px]">Scheduled</span>
                )}
              </div>
            </div>
          )}

          {/* Step 3: Senior Recruiter (Marketing SR) Assignment */}
          {(() => {
            const isAssigned = Boolean(task.assignedSrId || task.assignedSrName);
            const isTechRole = currentRole === 'tsm' || currentRole === 'tse';
            const canChangeSr = currentRole === 'marketing_tl' || currentRole === 'management' || currentRole === 'upper_management';

            // If user is TM or TE and SR is assigned -> Show LOCKED view!
            if (isTechRole && isAssigned) {
              return (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-slate-700 font-bold flex items-center gap-1.5">
                      <UserRound size={13} className="text-blue-600" />
                      <span>Senior Recruiter (Marketing SR)</span>
                    </label>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-bold border border-slate-300 flex items-center gap-1">
                      <Lock size={10} />
                      Locked (Assigned)
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-slate-200 shadow-2xs">
                    <div className="flex items-center gap-2">
                      <div className="h-7 w-7 rounded-full bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center text-xs font-bold">
                        {(task.assignedSrName || 'SR').charAt(0)}
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900">{task.assignedSrName}</div>
                        <div className="text-[11px] text-slate-500">{task.teamName || 'Marketing Team'}</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-500 flex items-center gap-1">
                      <Lock size={10} /> Read-only for {currentRole === 'tsm' ? 'TM' : 'TE'}
                    </span>
                  </div>
                </div>
              );
            }

            // If user is TM or TE and NOT assigned
            if (isTechRole && !isAssigned) {
              return (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-slate-700 font-bold flex items-center gap-1.5">
                      <UserRound size={13} className="text-blue-600" />
                      <span>Senior Recruiter (Marketing SR)</span>
                    </label>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold border border-amber-300">
                      Awaiting Assignment
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-dashed border-slate-300 text-xs text-slate-500 italic flex items-center justify-between">
                    <span>No SR assigned yet</span>
                    <span className="text-[11px] text-amber-600 font-medium">To be assigned by Marketing TL</span>
                  </div>
                </div>
              );
            }

            // If user can change SR (Marketing TL or Management)
            if (canChangeSr) {
              return (
                <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-blue-950 font-bold flex items-center gap-1.5">
                      <UserRound size={13} className="text-blue-600" />
                      <span>Assign Senior Recruiter (Marketing SR)</span>
                    </label>
                    {task.assignedSrName ? (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold border border-blue-300">
                        Assigned: {task.assignedSrName}
                      </span>
                    ) : (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold border border-amber-300 animate-pulse">
                        SR Unassigned
                      </span>
                    )}
                  </div>
                  <Select
                    value={task.assignedSrId || ''}
                    onValueChange={srId => {
                      const srUser = eligibleSrs.find(u => u.id === srId);
                      if (srUser && assignMarketingSr) {
                        assignMarketingSr(task.id, srUser);
                      }
                    }}
                  >
                    <SelectTrigger data-testid="task-assign-sr" className="bg-white border-blue-300 text-slate-900 h-9">
                      <SelectValue placeholder={task.assignedSrName ? `Current: ${task.assignedSrName}` : "Select Senior Recruiter (SR)..."} />
                    </SelectTrigger>
                    <SelectContent className="bg-white border-slate-200 text-slate-900">
                      {eligibleSrs.map(sr => (
                        <SelectItem key={sr.id} value={sr.id}>
                          {sr.name} {sr.teamName ? `(${sr.teamName})` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              );
            }

            return null;
          })()}

          {/* Quick info grid */}
          <div className="grid grid-cols-2 gap-3.5 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1 flex items-center gap-1.5">
                <CalIcon size={12} className="text-blue-600" /> Date
              </div>
              <div className="text-sm font-semibold text-slate-900 mono">{task.date || task.dueDate}</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1 flex items-center gap-1.5">
                <Clock size={12} className="text-blue-600" /> Duration
              </div>
              <div className="text-sm font-semibold text-slate-900">{task.duration || '—'}</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1 flex items-center gap-1.5">
                <UserRound size={12} className="text-blue-600" /> {roleIsMarketing(currentRole) ? 'Tech ID' : 'Tech Person (TE)'}
              </div>
              <div className="text-sm font-semibold text-slate-900">
                {roleIsMarketing(currentRole)
                  ? (assignee?.empId || assignee?.tttNbId || task.techPersonId || task.assigneeId || 'TE-ID')
                  : (() => {
                      const isUnassigned = (!task.assigneeId || task.assigneeId === 'Unassigned') &&
                        (!task.techPerson || task.techPerson === 'Unassigned' || task.techPerson === 'Code Name Unassigned') &&
                        (!task.codeName || task.codeName === 'Unassigned' || task.codeName === 'Code Name Unassigned') &&
                        !assignee;
                      if (isUnassigned) {
                        return <span className="text-slate-400 italic font-normal text-xs">Unassigned</span>;
                      }
                      const cName = (task.codeName && task.codeName !== 'Code Name Unassigned' && task.codeName !== 'Unassigned' ? task.codeName : '') ||
                        assignee?.codeName ||
                        (task.techPerson && task.techPerson !== 'Unassigned' && task.techPerson !== 'Code Name Unassigned' ? getTseCodeName(task.techPerson) : '') ||
                        (assignee?.name ? getTseCodeName(assignee.name) : '') ||
                        task.techPerson ||
                        'TE';
                      const cLabel = teCodeOnly ? getTseCodeOnlyLabel(cName) : cName;
                      const rName = getTseRealName(cName) ||
                        getTseRealName(task.techPerson) ||
                        getTseRealName(assignee?.name) ||
                        getTseRealName(task.assigneeId) ||
                        (assignee?.role === 'tse' ? assignee.name : '');
                      return (
                        <div>
                          <div className="font-bold text-slate-900 text-sm">{cLabel}</div>
                          {canViewRealName && rName && rName.toLowerCase() !== cName.toLowerCase() && (
                            <div className="text-xs text-slate-500 font-normal mt-0.5">
                              ({rName})
                            </div>
                          )}
                        </div>
                      );
                    })()}
              </div>
            </div>
            {(task.isExternal || currentRole === 'external_user') ? (
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1 flex items-center gap-1.5">
                  <Globe size={12} className="text-teal-600" /> Pipeline Source
                </div>
                <div className="text-sm font-semibold text-teal-800">External Client (Manpatel)</div>
              </div>
            ) : (
              <>
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1 flex items-center gap-1.5">
                    <Building2 size={12} className="text-blue-600" /> Marketing Team
                  </div>
                  <div className="text-sm font-semibold text-slate-900">{task.teamName || 'Team Mukesh'}</div>
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1 flex items-center gap-1.5">
                    <UserRound size={12} className="text-blue-600" /> Senior Recruiter (SR)
                  </div>
                  <div className="text-sm font-semibold text-slate-900">
                    {task.assignedSrName ? (
                      <span className="text-blue-700 font-bold">{task.assignedSrName}</span>
                    ) : (
                      <span className="text-amber-700 font-medium italic">Pending Assignment</span>
                    )}
                  </div>
                </div>
              </>
            )}
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1 flex items-center gap-1.5">
                <Briefcase size={12} className="text-blue-600" /> Position
              </div>
              <div className="text-sm font-semibold text-slate-900">{task.position || '—'}</div>
            </div>
            {!mirageActive && (
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1 flex items-center gap-1.5">
                  <Building2 size={12} className="text-blue-600" /> Company
                </div>
                <div className="text-sm font-semibold text-slate-900">{task.companyName || '—'}</div>
              </div>
            )}
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1 flex items-center gap-1.5">
                <UserRound size={12} className="text-blue-600" /> Created By
              </div>
              <div className="text-sm font-semibold text-slate-900">
                {roleIsMarketing(currentRole) ? (creator?.empId || creator?.tttNbId || 'TM-ID') : (creator?.name || 'TM')}
              </div>
            </div>

            {/* Interview Round */}
            {task.taskType === 'Interview' && (
              <div className="col-span-2 p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] uppercase tracking-wider text-blue-950 font-bold flex items-center gap-1.5">
                    <Sparkles size={12} className="text-blue-600" /> {mirageActive ? 'Mock Interview Round' : 'Interview Round'}
                  </div>
                  {task.interviewRound || task.interview_round ? (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold border border-blue-300">
                      Current: {formatInterviewRound(task.interviewRound || task.interview_round)}
                    </span>
                  ) : (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold border border-amber-300 animate-pulse">
                      Round Unassigned
                    </span>
                  )}
                </div>
                {roleCanEditAny(currentRole) || currentRole === 'management' || currentRole === 'tsm' || currentRole === 'marketing_tl' ? (
                  <Select
                    value={task.interviewRound || task.interview_round || ''}
                    onValueChange={(newRound) => {
                      const targetTaskId = task.id || task._id;
                      if (!targetTaskId) return;
                      updateTask(
                        targetTaskId,
                        { interviewRound: newRound, interview_round: newRound },
                        `Interview round updated to ${formatInterviewRound(newRound)}`
                      );
                      toast.success(`Round updated to ${formatInterviewRound(newRound)}!`);
                    }}
                  >
                    <SelectTrigger data-testid="task-drawer-change-round" className="bg-white border-blue-300 text-slate-900 h-9 text-xs font-semibold">
                      <SelectValue placeholder={mirageActive ? "Select Mock Interview Round..." : "Select Interview Round..."} />
                    </SelectTrigger>
                    <SelectContent className="bg-white border-slate-200 text-slate-900">
                      {INTERVIEW_ROUNDS.map(r => (
                        <SelectItem key={r.value} value={r.value}>
                          {r.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="text-sm font-bold text-blue-900 bg-white p-2 rounded-lg border border-blue-200">
                    {formatInterviewRound(task.interviewRound || task.interview_round)}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Remark */}
          {!mirageActive && task.remark && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-xs font-semibold text-amber-800 flex items-center gap-1.5 mb-1">
                <MessageSquare size={13} className="text-amber-600" /> Remark
              </div>
              <p className="text-xs text-amber-900 leading-relaxed font-medium">{task.remark}</p>
            </div>
          )}

          {/* Step 4: TE Completion Remarks (Visible to all) */}
          {!mirageActive && task.completionRemark && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-xs font-bold text-emerald-900 flex items-center gap-1.5 mb-1">
                <CheckCircle2 size={13} className="text-emerald-600" /> TE Completion Remarks (Visible to all)
              </div>
              <p className="text-xs text-emerald-950 font-medium leading-relaxed">{task.completionRemark}</p>
            </div>
          )}

          {/* Candidate TE Work History Box (TM, Upper Management, Management only) */}
          {canViewRealName && task?.candidateName && (
            <div className="rounded-xl border border-blue-200 bg-gradient-to-b from-blue-50/50 via-slate-50/30 to-white p-3.5 space-y-2.5 shadow-2xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-blue-100 text-blue-700">
                    <History size={13} className="stroke-[2.5]" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <span>Candidate TE Work History</span>
                      <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.2 rounded-full">
                        {candidateTseHistory.length}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 font-medium">
                      All TEs assigned to <span className="text-slate-800 font-semibold">{task.candidateName}</span>
                    </div>
                  </div>
                </div>
                <span className="text-[9px] uppercase tracking-wider font-extrabold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                  TM / Mgmt Roster
                </span>
              </div>

              {candidateTseHistory.length === 0 ? (
                <div className="p-2.5 rounded-lg bg-white border border-dashed border-slate-200 text-center text-xs text-slate-500">
                  No prior TE assignment records found for this candidate.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                        <th className="py-2 px-2.5">Assigned TE</th>
                        <th className="py-2 px-2.5">Date</th>
                        {!mirageActive && <th className="py-2 px-2.5">Company</th>}
                        <th className="py-2 px-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {candidateTseHistory.map((item, idx) => {
                        const assigneeObj = (users || []).find(u => u.id === item.assigneeId || u.empId === item.assigneeId || u.tttNbId === item.assigneeId);
                        const cName = (item.codeName && item.codeName !== 'Code Name Unassigned' && item.codeName !== 'Unassigned' ? item.codeName : '') ||
                          assigneeObj?.codeName ||
                          (item.techPerson && item.techPerson !== 'Unassigned' && item.techPerson !== 'Code Name Unassigned' ? getTseCodeName(item.techPerson) : '') ||
                          (assigneeObj?.name ? getTseCodeName(assigneeObj.name) : '') ||
                          item.techPerson ||
                          'TE';
                        const rName = getTseRealName(cName) ||
                          getTseRealName(item.techPerson) ||
                          getTseRealName(assigneeObj?.name) ||
                          getTseRealName(item.assigneeId) ||
                          (assigneeObj?.role === 'tse' ? assigneeObj.name : '');
                        const tseId = item.assigneeId?.startsWith('TSE-NB') 
                          ? item.assigneeId 
                          : (assigneeObj?.empId || assigneeObj?.tttNbId || getTseId(cName, item) || 'TE-ID');
                        const itemDate = item.date || item.dueDate || (item.interviewDateTime ? item.interviewDateTime.slice(0, 10) : '—');
                        const comp = item.companyName || item.company || '—';

                        return (
                          <tr key={item.id || idx} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-2 px-2.5 align-middle">
                              <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5 flex-wrap">
                                <span className="text-blue-700 font-mono text-[10px] bg-blue-50 px-1 py-0.5 rounded border border-blue-200">
                                  {tseId}
                                </span>
                                {!teCodeOnly && <span>{cName}</span>}
                              </div>
                              {canViewRealName && rName && rName.toLowerCase() !== cName.toLowerCase() && (
                                <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                                  Real: <span className="text-slate-800 font-semibold">{rName}</span>
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-2.5 align-middle font-mono text-[11px] text-slate-600 whitespace-nowrap">
                              {itemDate}
                            </td>
                            {!mirageActive && (
                              <td className="py-2 px-2.5 align-middle font-medium text-slate-800 text-xs">
                                {comp}
                              </td>
                            )}
                            <td className="py-2 px-2.5 align-middle text-right">
                              <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                item.status === 'Done' || item.status === 'Completed'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : item.status === 'Cancelled'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}>
                                {item.status || 'Pending'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Step 5: Automatically Enable Feedback Form Generation (only when Candidate Saga enabled) */}
          {candidateSagaEnabled && (
            ['tsm', 'tse'].includes(currentRole) ? (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles size={14} className="text-blue-500" />
                  <span className="font-semibold text-slate-800">Candidate Feedback Form</span>
                </div>
                <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-md border border-slate-200">
                  Managed by Marketing SR / TL
                </span>
              </div>
            ) : task.status === 'Done' ? (
              <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-100 border border-emerald-300 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                    <Sparkles size={14} className="text-emerald-600" />
                    <span>Candidate Feedback Form Generation</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase">
                    Ready
                  </span>
                </div>
                <p className="text-xs text-emerald-800">
                  Task is marked Done. {task.assignedSrName ? `Assigned SR (${task.assignedSrName})` : 'Assigned Senior Recruiter'} can now generate and share the candidate feedback link.
                </p>
                <button
                  type="button"
                  data-testid="generate-feedback-link-btn"
                  onClick={() => handleCopyFeedbackLink(task)}
                  className="w-full h-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer transition-all"
                >
                  <Sparkles size={13} /> Generate &amp; Copy Candidate Feedback Link
                </button>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock size={14} className="text-slate-400" />
                  <span>Candidate Feedback Link</span>
                </div>
                <span className="text-[11px] font-semibold text-slate-400 bg-slate-200/60 px-2 py-0.5 rounded-md">
                  Locked (Unlocks when TE marks Done)
                </span>
              </div>
            )
          )}

          {/* Description */}
          <div>
            <div className="text-xs uppercase tracking-wider text-slate-500 font-semibold mb-1.5 flex items-center gap-1.5">
              <FileText size={13} className="text-slate-500" /> Description
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
              {task.description || 'No description provided.'}
            </div>
          </div>

          {/* Additional Notes */}
          <div>
            <div className="text-xs uppercase tracking-wider text-slate-500 font-semibold mb-1.5 flex items-center gap-1.5">
              <StickyNote size={13} className="text-slate-500" /> Additional Note
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
              {task.notes || 'No additional notes recorded.'}
            </div>
          </div>

          {/* Note for TSE (written by assigned TSE, visible to TM / Management / Upper Management) */}
          <div>
            <div className="text-xs uppercase tracking-wider text-slate-500 font-semibold mb-1.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <StickyNote size={13} className="text-blue-600" /> Note for TSE
              </span>
              {canEditTseNote && !tseNoteEditing && (
                <button
                  type="button"
                  data-testid="tse-note-edit-btn"
                  onClick={() => { setTseNoteDraft(task.tseNote?.text || ''); setTseNoteEditing(true); }}
                  className="text-[10px] normal-case tracking-normal font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer"
                >
                  <Pencil size={10} /> {task.tseNote?.text ? 'Edit' : 'Add'}
                </button>
              )}
            </div>
            {canEditTseNote && tseNoteEditing ? (
              <div className="space-y-2">
                <Textarea
                  data-testid="tse-note-input"
                  value={tseNoteDraft}
                  onChange={e => setTseNoteDraft(e.target.value)}
                  placeholder="Write a note for TM / Management — message, link, anything..."
                  className="bg-white border-slate-300 text-xs min-h-[80px]"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="tse-note-save-btn"
                    onClick={() => {
                      const targetTaskId = task?.id || task?._id;
                      if (!targetTaskId) {
                        toast.error('Task ID missing.');
                        return;
                      }
                      updateTask(targetTaskId, {
                        tseNote: {
                          text: tseNoteDraft.trim(),
                          by: currentUser?.name || 'TE',
                          byId: currentUser?.id || '',
                          updatedAt: new Date().toISOString(),
                        },
                      });
                      setTseNoteEditing(false);
                    }}
                    className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors shadow-2xs"
                  >
                    Save Note
                  </button>
                  <button
                    type="button"
                    onClick={() => { setTseNoteDraft(task.tseNote?.text || ''); setTseNoteEditing(false); }}
                    className="px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-bold cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                  <span className="text-[10px] text-slate-400 ml-auto">Optional — visible to TM &amp; Management</span>
                </div>
              </div>
            ) : task.tseNote?.text ? (
              <div className="space-y-1">
                <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200 text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                  {renderTseNoteContent(task.tseNote.text)}
                </div>
                <div className="text-[10px] text-slate-500 flex items-center gap-1.5">
                  <Pencil size={9} />
                  <span>
                    {mirageActive ? 'TE' : (teCodeOnly ? getTseCodeOnlyLabel(task.tseNote.by) : (task.tseNote.by || 'TE'))}
                    {task.tseNote.updatedAt ? ` · ${formatDateDisplay(task.tseNote.updatedAt.slice(0, 10))}` : ''}
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-sm text-slate-400 italic">
                {canEditTseNote ? 'No note added yet — use the Add button above.' : 'No note added by TE.'}
              </div>
            )}
          </div>

          {/* Status & Assignee Controls with Mandatory Remarks on Done */}
          {canUpdateStatus && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className={`grid ${canReassignTseInDrawer ? 'grid-cols-2' : 'grid-cols-1'} gap-3`}>
                <div>
                  <label className="text-xs text-slate-600 font-semibold">Update Status</label>
                  <Select
                    value={selectedStatus}
                    onValueChange={v => {
                      setSelectedStatus(v);
                      const targetTaskId = task?.id || task?._id;
                      if (!targetTaskId) return;
                      changeTaskStatus(targetTaskId, v, completionRemark.trim());
                    }}
                  >
                    <SelectTrigger data-testid="task-change-status" className="mt-1 bg-white border-slate-300 text-slate-900 h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white border-slate-200 text-slate-900">
                      {TASK_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {canReassignTseInDrawer && (() => {
                  const isIv = task.taskType === 'Interview' || task.category === 'Interview';
                  const ivDateTime = task.interviewDateTime || (task.date && task.startTime ? `${task.date}T${to24HourTime(task.startTime, task.startPeriod || 'AM')}` : (task.date && task.timing ? `${task.date}T10:00` : null));

                  return (
                    <div>
                      <label className="text-xs text-slate-600 font-semibold">Reassign TE</label>
                      <Select
                        value={task.assigneeId}
                        onValueChange={v => {
                          if (isIv && ivDateTime) {
                            const chk = checkTseAvailability(v, ivDateTime, task.duration, tasks, task.id);
                            if (!chk.available) {
                              toast.error(`Cannot assign: TE is occupied in ${chk.conflicts[0]?.timeWindowFormatted || 'another interview'}`);
                              return;
                            }
                          }
                          reassignTask(task.id, v);
                        }}
                      >
                        <SelectTrigger data-testid="task-reassign" className="mt-1 bg-white border-slate-300 text-slate-900 h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-white border-slate-200 text-slate-900 max-h-64 min-w-[280px] z-50">
                          {tseUsers.map(u => {
                            const codeName = u.codeName || u.name;
                            const realName = getTseRealName(u.name) || getTseRealName(u.id);
                            const avail = (isIv && ivDateTime)
                              ? checkTseAvailability(u.id, ivDateTime, task.duration, tasks, task.id)
                              : { available: true, conflicts: [] };
                            const isOccupied = !avail.available;

                            return (
                              <SelectItem key={u.id} value={u.id} disabled={isOccupied} className="text-xs py-1.5">
                                <div className="flex items-center justify-between w-full gap-2.5">
                                  <div>
                                    <span className="font-bold">{teCodeOnly ? getTseCodeOnlyLabel(codeName) : codeName}</span>
                                    {canViewRealName && realName && realName.toLowerCase() !== codeName.toLowerCase() && (
                                      <span className="text-[11px] text-slate-500 ml-1.5 font-normal">({realName})</span>
                                    )}
                                  </div>
                                  {isOccupied ? (
                                    <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 shrink-0">
                                      🔴 {avail.conflicts[0]?.timeWindowFormatted || 'Occupied'}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 shrink-0">
                                      🟢 Available
                                    </span>
                                  )}
                                </div>
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    </div>
                  );
                })()}
              </div>

              {/* Completion remarks input - ONLY appears when status is changed from Pending to any other status */}
              {!mirageActive && (selectedStatus !== 'Pending' || task.status !== 'Pending') && (
                <div className="pt-2 border-t border-slate-200">
                  <label className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                    <span>TE Completion Remarks</span>
                    <span className="text-[10px] text-slate-500">Visible to all</span>
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <Input
                      data-testid="completion-remark-input"
                      value={completionRemark}
                      onChange={e => setCompletionRemark(e.target.value)}
                      placeholder="Enter candidate evaluation remarks & details..."
                      className="bg-white border-slate-300 text-xs h-9"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const targetStatus = selectedStatus;
                        const targetTaskId = task?.id || task?._id;
                        if (!targetTaskId) {
                          toast.error('Task ID missing.');
                          return;
                        }
                        changeTaskStatus(targetTaskId, targetStatus, completionRemark.trim());
                        toast.success(`Task status updated to ${targetStatus}!`);
                      }}
                      className="px-3.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shrink-0 cursor-pointer transition-colors shadow-2xs"
                    >
                      {selectedStatus === 'Done' ? 'Save Remarks' : selectedStatus === 'Pending' ? 'Mark Pending' : 'Save Status'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Milestone 6: Marketing TL & TM Interview Outcome Selection (ONLY visible when status is Done) */}
          {(task.status === 'Done' || selectedStatus === 'Done') && (currentRole === 'marketing_tl' || currentRole === 'tsm' || currentRole === 'management' || currentRole === 'upper_management') && (
            <div className="p-4 rounded-xl bg-purple-50/70 border border-purple-200">
              <label className="text-xs text-purple-900 font-bold block mb-1.5 flex items-center justify-between">
                <span>🎯 {mirageActive ? 'Mock Interview Outcome Decision' : 'Interview Outcome Decision'}</span>
                <span className="text-[10px] text-purple-600 font-normal">Marketing TL &amp; TM</span>
              </label>
              <Select
                value={task.interviewOutcome || ''}
                onValueChange={v => {
                  const targetTaskId = task?.id || task?._id;
                  if (targetTaskId && updateInterviewOutcome) {
                    updateInterviewOutcome(targetTaskId, v);
                  }
                }}
              >
                <SelectTrigger data-testid="task-interview-outcome" className="bg-white border-purple-300 text-slate-900 h-9">
                  <SelectValue placeholder="Mark Outcome (Passed, Failed, Next Round, Offer)" />
                </SelectTrigger>
                <SelectContent className="bg-white border-slate-200 text-slate-900">
                  {INTERVIEW_OUTCOMES.map(o => (
                    <SelectItem key={o} value={o}>{o}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Attachments Section in Drawer */}
          {task.attachments && task.attachments.length > 0 && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="text-xs uppercase tracking-wider text-slate-700 font-bold flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Paperclip size={13} className="text-blue-600" />
                  <span>Attachments ({task.attachments.length})</span>
                </span>
              </div>
              <div className="space-y-1.5">
                {task.attachments.map(att => (
                  <div key={att.id} className="flex items-center justify-between p-2 rounded-lg bg-white border border-slate-200 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText size={14} className="text-blue-600 shrink-0" />
                      <span className="font-medium text-slate-800 truncate max-w-[200px]" title={att.originalName}>
                        {att.originalName}
                      </span>
                    </div>
                    <a
                      href={att.dataUrl || (att.path && att.path.startsWith('data:') ? att.path : `${att.path}?download=1&name=${encodeURIComponent(att.originalName)}`)}
                      download={att.originalName}
                      className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Download size={11} />
                      <span>Download</span>
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Activity Timeline */}
          <div>
            <div className="text-xs uppercase tracking-wider text-slate-500 font-semibold mb-3">Activity timeline</div>
            <ol className="space-y-3 relative pl-4 border-l border-slate-200">
              {task.timeline?.map((ev, idx) => (
                <li key={idx} className="relative">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-blue-600 border-2 border-white" />
                  <div className="text-sm font-medium text-slate-800">{ev.event}</div>
                  <div className="text-xs text-slate-500">{ev.by} · {ev.at}</div>
                </li>
              ))}
            </ol>
          </div>

          {/* Action Controls (Unassign & Delete) */}
          {(() => {
            const canDeleteDrawerTask = Boolean(
              currentRole !== 'tse' && (
                roleCanEditAny(currentRole) ||
                currentRole === 'upper_management' ||
                currentRole === 'marketing_tl' ||
                (currentRole === 'external_user' && (isExternalRecord(task) || task?.createdById === currentUser?.id || task?.createdById === 'u-manpatel-01')) ||
                task?.createdById === currentUser?.id ||
                task?.assignedSrId === currentUser?.id ||
                task?.pocId === currentUser?.id
              )
            );

            if (!roleCanEditAny(currentRole) && !canDeleteDrawerTask) return null;

            return (
              <div className="pt-3 border-t border-slate-200 flex items-center gap-2">
                {roleCanEditAny(currentRole) && task.assigneeId && (
                  <button
                    type="button"
                    data-testid="drawer-btn-unassign-tse"
                    onClick={() => {
                      unassignTask && unassignTask(task.id);
                      onClose();
                    }}
                    className="flex-1 h-9 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <UserMinus size={14} />
                    <span>Unassign TE</span>
                  </button>
                )}
                {canDeleteDrawerTask && (
                  <button
                    type="button"
                    data-testid="drawer-btn-delete-task"
                    onClick={() => setDeleteConfirmOpen(true)}
                    className="flex-1 h-9 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 size={14} />
                    <span>Delete Task</span>
                  </button>
                )}
              </div>
            );
          })()}
        </div>

        {/* Delete Confirmation Dialog */}
        <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
          <DialogContent className="bg-white border-slate-200 text-slate-900 max-w-md shadow-2xl">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-rose-600 flex items-center gap-2">
                <Trash2 size={18} />
                <span>Delete Task Record</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-600 leading-relaxed pt-2">
                Are you sure you want to delete the record for candidate <strong>{task?.candidateName || task?.title || task?.id}</strong>?
                <br />
                <span className="text-rose-700 font-semibold block mt-1.5">
                  This candidate will be permanently deleted from the database. This action cannot be undone.
                </span>
                <span className="text-emerald-700 font-semibold block mt-1.5">
                  ✓ Linked candidate feedback and audit trail records will be safely preserved.
                </span>
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="drawer-confirm-delete-task-btn"
                onClick={() => {
                  deleteTask && deleteTask(task);
                  setDeleteConfirmOpen(false);
                  onClose();
                }}
                className="px-4 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 shadow-sm transition-colors cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </DialogContent>
        </Dialog>
      </SheetContent>
    </Sheet>
  );
};

// ----------------- ATTACHMENT VIEWER MODAL (Feature 3) -----------------
const AttachmentViewerModal = ({ task, open, onOpenChange }) => {
  const [selectedPreview, setSelectedPreview] = useState(null);

  useEffect(() => {
    if (!open) setSelectedPreview(null);
  }, [open]);

  if (!task) return null;
  const attachments = task.attachments || [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-white border-slate-200 text-slate-900 max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Paperclip size={18} className="text-blue-600" />
            <span>Task Attachments — {task.candidateName || task.title || task.id}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {attachments.length} attachment{attachments.length > 1 ? 's' : ''} available for candidate assessment
          </DialogDescription>
        </DialogHeader>

        {attachments.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No attachments uploaded for this task.
          </div>
        ) : (
          <div className="space-y-2.5 mt-3">
            {attachments.map(att => {
              const fileName = att.originalName || att.name || 'document';
              const ext = fileName.split('.').pop().toLowerCase();
              const isPreviewable = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'txt'].includes(ext);

              return (
                <div key={att.id} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100/70 transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                      <FileText size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-xs text-slate-900 truncate" title={fileName}>
                        {fileName}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {(att.size / 1024).toFixed(1)} KB · {att.uploadedAt ? new Date(att.uploadedAt).toLocaleDateString() : 'Attached'} · By {att.uploadedBy || 'TM'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isPreviewable && (
                      <button
                        type="button"
                        onClick={() => setSelectedPreview(att)}
                        className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-slate-200 text-blue-700 hover:bg-blue-50 transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Eye size={12} />
                        <span>Preview</span>
                      </button>
                    )}
                    <a
                      href={att.dataUrl || (att.path && att.path.startsWith('data:') ? att.path : `${att.path}?download=1&name=${encodeURIComponent(fileName)}`)}
                      download={fileName}
                      className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-[#0B1EE6] text-white hover:bg-blue-700 transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Download size={12} />
                      <span>Download</span>
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Inline Preview Window */}
        {selectedPreview && (
          <div className="mt-4 pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <span className="font-bold text-xs text-slate-800 truncate max-w-[80%]">
                Preview: {selectedPreview.originalName}
              </span>
              <button
                type="button"
                onClick={() => setSelectedPreview(null)}
                className="text-xs text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
              >
                Close Preview
              </button>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-900 overflow-hidden flex items-center justify-center min-h-[300px] max-h-[500px]">
              {['png', 'jpg', 'jpeg', 'webp'].includes((selectedPreview.originalName || '').split('.').pop().toLowerCase()) ? (
                <img
                  src={selectedPreview.path}
                  alt={selectedPreview.originalName}
                  className="max-h-[480px] max-w-full object-contain p-2"
                />
              ) : selectedPreview.originalName?.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={selectedPreview.path}
                  title="PDF Preview"
                  className="w-full h-[480px] border-none"
                />
              ) : (
                <iframe
                  src={selectedPreview.path}
                  title="Text Preview"
                  className="w-full h-[320px] bg-white border-none p-4 font-mono text-xs"
                />
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

// ----------------- DELETE TASK MODAL (Feature 4) -----------------
const DeleteTaskModal = ({ task, open, onOpenChange, onConfirm }) => {
  if (!task) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-white border-slate-200 text-slate-900 max-w-md shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-rose-600 flex items-center gap-2">
            <Trash2 size={18} />
            <span>Delete Task Record</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-600 leading-relaxed pt-2">
            Are you sure you want to delete the record for candidate <strong>{task.candidateName || task.title || task.id}</strong>?
            <br />
            <span className="text-rose-700 font-semibold block mt-1.5">
              This candidate will be permanently deleted from the database. This action cannot be undone.
            </span>
            <span className="text-emerald-700 font-semibold block mt-1.5">
              ✓ Linked candidate feedback and audit trail records will be safely preserved.
            </span>
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="confirm-delete-task-btn"
            onClick={() => {
              onConfirm(task);
              onOpenChange(false);
            }}
            className="px-4 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 shadow-sm transition-colors cursor-pointer"
          >
            Confirm Delete
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default function Tasks() {
  const { tasks, users, feedbacks, currentRole, currentUser, reassignTask, deleteTask, unassignTask, candidateSagaEnabled } = useApp();
  const mirageActive = !candidateSagaEnabled;
  const navigate = useNavigate();
  const location = useLocation();
  const [filters, setFilters] = useState({
    status: 'all',
    taskType: 'all',
    round: 'all',
    assignee: 'all',
    sr: 'all',
    team: 'all',
    workflow: currentRole === 'external_user' ? 'external' : 'all',
    q: '',
    date: '',
    dateFrom: '',
    dateTo: '',
  });
  const [createOpen, setCreateOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [activeTask, setActiveTask] = useState(null);

  // Modals for Attachments Viewer & Delete Confirmation
  const [selectedTaskForAttachments, setSelectedTaskForAttachments] = useState(null);
  const [attachmentViewerOpen, setAttachmentViewerOpen] = useState(false);
  const [selectedTaskForDelete, setSelectedTaskForDelete] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const openTaskWithDetails = async (task, openTask) => {
    try {
      const detailedTask = await fetchTaskDetails(task, currentRole, currentUser);
      openTask(detailedTask);
    } catch (err) {
      console.warn('Falling back to list task details:', err);
      openTask(task);
    }
  };

  const canManageTasks = currentRole === 'tsm' || currentRole === 'management' || currentRole === 'upper_management';
  const canEditTask = ['tsm', 'marketing_tl', 'marketing_sr', 'management', 'upper_management', 'external_user'].includes(currentRole);
  const canDeleteTask = (t) => {
    if (!t || currentRole === 'tse') return false;
    if (canManageTasks) return true;
    if (currentRole === 'marketing_tl') return true;
    if (currentRole === 'external_user') {
      return isExternalRecord(t) || t.createdById === currentUser?.id || t.createdById === 'u-manpatel-01';
    }
    const cId = currentUser?.id;
    const cName = (currentUser?.name || '').toLowerCase();
    return (
      t.createdById === cId ||
      t.assignedSrId === cId ||
      t.pocId === cId ||
      (t.creatorName && t.creatorName.toLowerCase() === cName) ||
      (t.recruiterName && t.recruiterName.toLowerCase() === cName) ||
      (t.assignedSrName && t.assignedSrName.toLowerCase() === cName)
    );
  };

  const tseUsers = useMemo(() => (users || []).filter(u => (u.role === 'tse' || u.role === 'tsm') && !isExcludedFromTseAssign(u)), [users]);
  const canAssignTse = ['tsm', 'management', 'upper_management'].includes(currentRole);
  const teCodeOnly = isTeCodeOnlyViewUser(currentUser);
  const canViewRealName = !teCodeOnly && ['tsm', 'management', 'upper_management'].includes(currentRole);

  const isMarketingTl = currentRole === 'marketing_tl';
  const tlTeam = resolveMarketingTeamId(currentUser);

  const dynamicTeams = useMemo(() => {
    const list = [{ id: 'all', label: 'All Teams' }];
    const tls = (users || []).filter(u => u.role === 'marketing_tl');
    tls.forEach(tl => {
      const tId = resolveMarketingTeamId(tl);
      const teamDisplayName = resolveMarketingTeamName(tId, tl) || tl.teamName || `Team ${(tl.name || '').split(' ')[0]}`;
      if (tId && !list.some(item => item.id === tId)) {
        list.push({
          id: tId,
          label: `${teamDisplayName} (${tl.name})`,
          shortLabel: teamDisplayName,
          tlId: tl.id,
          leadName: tl.name,
        });
      }
    });
    if (list.length === 1) {
      list.push(
        { id: 'team-mukesh', label: 'Team Mukesh (Mukesh Chaudhary)', shortLabel: 'Team Mukesh', leadName: 'Mukesh Chaudhary' },
        { id: 'team-shivam', label: 'Team Shivam (Shivam Barot)', shortLabel: 'Team Shivam', leadName: 'Shivam Barot' }
      );
    }
    return list;
  }, [users]);

  const selectedTeamMeta = useMemo(() => {
    return dynamicTeams.find(t => t.id === filters.team) || dynamicTeams[0];
  }, [dynamicTeams, filters.team]);

  const myTeamSrs = useMemo(() => {
    const activeTeam = isMarketingTl ? tlTeam : (filters.team !== 'all' ? filters.team : tlTeam);
    return (users || []).filter(u =>
      u.role === 'marketing_sr' &&
      (!activeTeam || resolveMarketingTeamId(u) === activeTeam)
    );
  }, [users, tlTeam, filters.team, isMarketingTl]);

  const isExternalTask = (t) => isExternalRecord(t);

  const isTaskMatchingTeam = (t) => {
    if (currentRole === 'external_user' || isExternalTask(t)) return currentRole === 'external_user' || !roleIsMarketing(currentRole);
    if (roleIsMarketing(currentRole)) return true; // Strictly scoped centrally via AppContext + server
    if (!filters.team || filters.team === 'all') return true;
    return doesRecordBelongToTeam(t, filters.team, users, tasks);
  };

  useEffect(() => {
    const sp = new URLSearchParams(location.search);
    if (sp.get('create') === '1') {
      setCreateOpen(true);
      navigate('/tasks', { replace: true });
      return;
    }
    const targetTaskId = sp.get('taskId');
    if (targetTaskId) {
      const match = (tasks || []).find(
        (t) => String(t.id) === targetTaskId || String(t._id || '') === targetTaskId
      );
      if (match) {
        openTaskWithDetails(match, setActiveTask);
        navigate('/tasks', { replace: true });
      }
    }
  }, [location.search, navigate, tasks]);

  const defaultWorkflowFilter = currentRole === 'external_user' ? 'external' : 'all';
  const hasActiveFilters = Boolean(
    filters.q.trim() ||
    filters.status !== 'all' ||
    filters.taskType !== 'all' ||
    filters.round !== 'all' ||
    filters.assignee !== 'all' ||
    filters.sr !== 'all' ||
    filters.team !== 'all' ||
    filters.workflow !== defaultWorkflowFilter ||
    filters.date
  );

  const resetFilters = () => setFilters({
    status: 'all',
    taskType: 'all',
    round: 'all',
    assignee: 'all',
    sr: 'all',
    team: 'all',
    workflow: defaultWorkflowFilter,
    q: '',
    date: '',
    dateFrom: '',
    dateTo: '',
  });

  const filtered = useMemo(() => {
    let base = tasks;
    if (currentRole === 'tse') {
      base = base.filter(t => {
        const isId = t.assigneeId === currentUser?.id ||
          t.interviewerId === currentUser?.id ||
          t.techSupportId === currentUser?.id ||
          t.techSupportId === currentUser?.empId ||
          t.techPersonId === currentUser?.id ||
          t.techPersonId === currentUser?.empId ||
          (currentUser?.codeName && (
            t.assigneeId === currentUser.codeName ||
            t.interviewerId === currentUser.codeName ||
            t.techSupportId === currentUser.codeName ||
            t.techPersonId === currentUser.codeName
          ));
        const isName = currentUser?.name && (
          (t.techPerson && t.techPerson.toLowerCase() === currentUser.name.toLowerCase()) ||
          (t.codeName && t.codeName.toLowerCase() === currentUser.name.toLowerCase()) ||
          (t.techSupport && t.techSupport.toLowerCase() === currentUser.name.toLowerCase()) ||
          (t.employeeName && t.employeeName.toLowerCase().includes(currentUser.name.toLowerCase()))
        );
        const isCode = currentUser?.codeName && (
          (t.techPerson && t.techPerson.toLowerCase() === currentUser.codeName.toLowerCase()) ||
          (t.codeName && t.codeName.toLowerCase() === currentUser.codeName.toLowerCase()) ||
          (t.techSupport && t.techSupport.toLowerCase() === currentUser.codeName.toLowerCase())
        );
        return isId || isName || isCode;
      });
    } else if (currentRole === 'external_user') {
      base = base.filter(t => isExternalTask(t));
    }
    return base.filter(t => {
      const isExt = isExternalTask(t);
      if (currentRole === 'external_user' && !isExt) return false;

      const matchStatus = filters.status === 'all' || t.status === filters.status;
      const matchType = filters.taskType === 'all' || t.taskType === filters.taskType;
      const matchRound = filters.round === 'all' || (t.interviewRound === filters.round || t.interview_round === filters.round);
      const matchAssignee = filters.assignee === 'all' || t.assigneeId === filters.assignee;
      const matchSr = !isMarketingTl || filters.sr === 'all' || t.assignedSrId === filters.sr;
      const matchQ = matchesTaskSearch(t, filters.q, {
        mirageActive,
        displayTitle: formatDisplayTaskTitle(t, mirageActive),
        displayType: formatDisplayTaskType(t.taskType, mirageActive),
        displayStatus: formatInterviewText(t.status, mirageActive),
        formattedRound: formatInterviewRound(t.interviewRound || t.interview_round),
        formattedDate: formatTaskDate(t),
      });
      const taskDate = (t.date || t.dueDate || (t.interviewDateTime ? t.interviewDateTime.slice(0, 10) : '') || '').slice(0, 10);
      const matchDate = !filters.date || (taskDate && taskDate === filters.date);
      const matchTeam = isTaskMatchingTeam(t);
      const matchWorkflow = filters.workflow === 'all' || (filters.workflow === 'external' ? isExt : !isExt);

      return matchStatus && matchType && matchRound && matchAssignee && matchSr && matchQ && matchDate && matchTeam && matchWorkflow;
    });
  }, [tasks, filters, currentRole, currentUser, isMarketingTl, users, mirageActive]);

  // Milestone 2: Automated Priority Sorting (Urgent & Elevated at the top)
  const sortedTasks = useMemo(() => {
    return sortTasksByInterviewPriority(filtered);
  }, [filtered]);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [filters]);

  const totalPages = Math.max(1, Math.ceil(sortedTasks.length / pageSize));
  const paginatedTasks = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedTasks.slice(start, start + pageSize);
  }, [sortedTasks, currentPage, pageSize]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={currentRole === 'tse' ? 'My Tasks' : currentRole === 'external_user' ? 'External Tasks' : 'Tasks'}
        subtitle={
          currentRole === 'tse'
            ? 'Your personal task queue — update status to keep your TM informed.'
            : currentRole === 'external_user'
            ? 'All external candidate tasks submitted for technical evaluation.'
            : 'All active work across your team from Task Sheet.'
        }
        actions={roleCanCreate(currentRole) ? (
          <button
            data-testid="create-task-btn"
            onClick={() => setCreateOpen(true)}
            className="btn-primary h-9 px-4 rounded-lg text-sm font-medium flex items-center gap-2"
          >
            <Plus size={14} /> Create Task
          </button>
        ) : null}
      />

      {/* Filters */}
      <SectionCard
        title="Filters"
        subtitle={`${sortedTasks.length} of ${tasks.length} tasks${filters.team !== 'all' ? ` (${selectedTeamMeta.shortLabel || selectedTeamMeta.label})` : ''}${filters.date ? ` (Date: ${filters.date})` : ''}`}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {/* Single Date Calendar Filter */}
            <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-xl px-2.5 py-1 shadow-xs hover:border-blue-600 focus-within:border-blue-600 transition-colors">
              <CalIcon size={13} className="text-slate-400 shrink-0" />
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider select-none">Date:</span>
              <input
                type="date"
                data-testid="task-filter-date"
                value={filters.date || ''}
                onChange={(e) => setFilters(prev => ({ ...prev, date: e.target.value }))}
                className="text-xs bg-transparent text-slate-800 outline-none font-medium cursor-pointer"
              />
            </div>

            {/* Clear Date Button */}
            {filters.date && (
              <button
                type="button"
                onClick={() => setFilters(prev => ({ ...prev, date: '' }))}
                className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 transition-colors cursor-pointer"
                title="Clear date filter"
              >
                <X size={12} />
                <span>Clear Date</span>
              </button>
            )}
            {hasActiveFilters && (
              <button
                type="button"
                data-testid="reset-all-filters-btn"
                onClick={resetFilters}
                className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-300 transition-colors cursor-pointer"
                title="Reset all filters and search"
              >
                <X size={12} />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative sm:col-span-2 lg:col-span-2">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              data-testid="task-filter-search"
              value={filters.q}
              onChange={e => setFilters({ ...filters, q: e.target.value })}
              placeholder={mirageActive ? "Search candidate, ID, position, tech person..." : "Search candidate, ID, company, position, tech person, note..."}
              className="pl-9 pr-8 bg-white border-slate-300 text-slate-900 placeholder:text-slate-400"
            />
            {filters.q && (
              <button
                type="button"
                onClick={() => setFilters(prev => ({ ...prev, q: '' }))}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded"
                title="Clear search"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Marketing TL / Team Filter for Upper Management, Management, TM, and other roles */}
          {/* Marketing TL / Team Filter - Strictly hidden for TE, External User, and team-isolated Marketing TL/SR roles */}
          {currentRole !== 'tse' && currentRole !== 'external_user' && !roleIsMarketing(currentRole) && (
            <Select
              value={filters.team}
              onValueChange={v => setFilters({ ...filters, team: v, sr: 'all' })}
            >
              <SelectTrigger data-testid="task-filter-team" className="bg-white border-slate-300 text-slate-900 font-semibold text-xs">
                <SelectValue placeholder="All Teams" />
              </SelectTrigger>
              <SelectContent className="bg-white border-slate-200 text-slate-900">
                {dynamicTeams.map(t => (
                  <SelectItem key={t.id} value={t.id} className="text-xs font-medium">
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Select value={filters.status} onValueChange={v => setFilters({ ...filters, status: v })}>
            <SelectTrigger data-testid="task-filter-status" className="bg-white border-slate-300 text-slate-900">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent className="bg-white border-slate-200 text-slate-900">
              <SelectItem value="all">All statuses</SelectItem>
              {TASK_STATUSES.map(s => <SelectItem key={s} value={s}>{formatInterviewText(s, mirageActive)}</SelectItem>)}
            </SelectContent>
          </Select>

          <Select value={filters.taskType} onValueChange={v => setFilters({ ...filters, taskType: v })}>
            <SelectTrigger data-testid="task-filter-type" className="bg-white border-slate-300 text-slate-900">
              <SelectValue placeholder="All task types" />
            </SelectTrigger>
            <SelectContent className="bg-white border-slate-200 text-slate-900">
              <SelectItem value="all">All task types</SelectItem>
              {TASK_TYPES.map(t => <SelectItem key={t} value={t}>{formatDisplayTaskType(t, mirageActive)}</SelectItem>)}
            </SelectContent>
          </Select>

          {/* Interview Round Filter */}
          <Select value={filters.round} onValueChange={v => setFilters({ ...filters, round: v })}>
            <SelectTrigger data-testid="task-filter-round" className="bg-white border-slate-300 text-slate-900 text-xs font-medium">
              <SelectValue placeholder="All Rounds" />
            </SelectTrigger>
            <SelectContent className="bg-white border-slate-200 text-slate-900">
              <SelectItem value="all">{mirageActive ? 'All Mock Interview Rounds' : 'All Interview Rounds'}</SelectItem>
              {INTERVIEW_ROUNDS.map(r => (
                <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          
          {/* Requirement 2: For Marketing TL, show Senior Recruiters filter instead of Tech Persons */}
          {isMarketingTl ? (
            <Select value={filters.sr} onValueChange={v => setFilters({ ...filters, sr: v })}>
              <SelectTrigger data-testid="task-filter-sr" className="bg-white border-slate-300 text-slate-900">
                <SelectValue placeholder="All Senior Recruiters" />
              </SelectTrigger>
              <SelectContent className="bg-white border-slate-200 text-slate-900">
                <SelectItem value="all">All Senior Recruiters</SelectItem>
                {myTeamSrs.map(sr => (
                  <SelectItem key={sr.id} value={sr.id}>
                    {sr.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : currentRole !== 'tse' && currentRole !== 'external_user' && (
            <Select value={filters.assignee} onValueChange={v => setFilters({ ...filters, assignee: v })}>
              <SelectTrigger data-testid="task-filter-assignee" className="bg-white border-slate-300 text-slate-900">
                <SelectValue placeholder="All Tech Persons" />
              </SelectTrigger>
              <SelectContent className="bg-white border-slate-200 text-slate-900">
                <SelectItem value="all">All Tech Persons</SelectItem>
                {users.filter(u => u.role === 'tse').map(u => (
                  <SelectItem key={u.id} value={u.id}>
                    {(roleIsMarketing(currentRole) || teCodeOnly) ? (u.empId || u.tttNbId || u.id) : u.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {/* Workflow Filter (All | Internal | External) - Strictly hidden for external_user and Marketing TL/SR */}
          {currentRole !== 'external_user' && !roleIsMarketing(currentRole) && (
            <Select value={filters.workflow} onValueChange={v => setFilters({ ...filters, workflow: v })}>
              <SelectTrigger data-testid="task-filter-workflow" className="bg-white border-slate-300 text-slate-900">
                <SelectValue placeholder="All Workflows" />
              </SelectTrigger>
              <SelectContent className="bg-white border-slate-200 text-slate-900">
                <SelectItem value="all">All Workflows</SelectItem>
                <SelectItem value="internal">Internal Tasks</SelectItem>
                <SelectItem value="external">External (Manpatel)</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>
      </SectionCard>

      {/* Task Queue Table */}
      <SectionCard title="Task queue">
        {sortedTasks.length === 0 ? (
          <EmptyState
            title="No tasks match"
            description={hasActiveFilters ? "Some filters or search terms may be hiding tasks." : "Try clearing a filter or create a new task."}
            action={hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
              >
                Reset All Filters
              </button>
            ) : null}
          />
        ) : (
          <div className="overflow-x-auto -mx-5 md:-mx-6">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 z-10">
                <tr className="text-left text-xs text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-4 font-semibold">Date</th>
                  <th className="py-3 px-4 font-semibold">Duration</th>
                  <th className="py-3 px-4 font-semibold">
                    {currentRole === 'external_user' ? 'Technical Support' : (isMarketingTl ? 'Pseudo Name' : (roleIsMarketing(currentRole) ? 'Tech ID' : 'Tech Person'))}
                  </th>
                  <th className="py-3 px-3 font-semibold">Task</th>
                  <th className="py-3 px-4 font-semibold">{mirageActive ? 'Mock Interview Round' : 'Interview Round'}</th>
                  <th className="py-3 px-4 font-semibold">Candidate Name</th>
                  <th className="py-3 px-4 font-semibold">Position</th>
                  {!mirageActive && <th className="py-3 px-4 font-semibold">Company name</th>}
                  <th className="py-3 px-4 font-semibold">Status / Outcome</th>
                  <th className="py-3 px-3 font-semibold">Attachments</th>
                  {!mirageActive && <th className="py-3 px-4 font-semibold">Comment</th>}
                  {candidateSagaEnabled && <th className="py-3 px-4 font-semibold">Candidate Feedback</th>}
                  <th className="py-3 px-4 font-semibold text-right">{currentRole === 'external_user' ? 'Assignment Status' : 'Assign TE'}</th>
                  {(canManageTasks || canEditTask || currentRole !== 'tse') && <th className="py-3 px-3 font-semibold text-right">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {paginatedTasks.map(t => {
                  const a = users.find(u => u.id === t.assigneeId);
                  const isMarketing = roleIsMarketing(currentRole);

                  // Robust check for unassigned status
                  const isUnassigned = (!t.assigneeId || t.assigneeId === 'Unassigned') &&
                    (!t.techPerson || t.techPerson === 'Unassigned' || t.techPerson === 'Code Name Unassigned') &&
                    (!t.codeName || t.codeName === 'Unassigned' || t.codeName === 'Code Name Unassigned') &&
                    !a;

                  let codeName = '';
                  let realName = '';

                  if (!isUnassigned) {
                    codeName = (t.codeName && t.codeName !== 'Code Name Unassigned' && t.codeName !== 'Unassigned' ? t.codeName : '') ||
                      a?.codeName ||
                      (t.techPerson && t.techPerson !== 'Unassigned' && t.techPerson !== 'Code Name Unassigned' ? getTseCodeName(t.techPerson) : '') ||
                      (a?.name ? getTseCodeName(a.name) : '') ||
                      t.techPerson ||
                      'TE';

                    realName = getTseRealName(codeName) ||
                      getTseRealName(t.techPerson) ||
                      getTseRealName(a?.name) ||
                      getTseRealName(t.assigneeId) ||
                      (a?.role === 'tse' ? a.name : '');
                  }

                  const techName = isUnassigned
                    ? (currentRole === 'external_user' ? 'Pending TM Assignment' : 'Unassigned')
                    : (isMarketingTl
                      ? codeName
                      : (isMarketing
                        ? (a?.empId || a?.tttNbId || t.techPersonId || t.assigneeId || 'TE-ID')
                        : currentRole === 'external_user'
                        ? 'Assigned Technical Engineer'
                        : teCodeOnly
                        ? getTseCodeOnlyLabel(codeName)
                        : codeName));
                  const timing = t.interviewDateTime ? getInterviewTimingMeta(t.interviewDateTime) : null;
                  const currentAssigneeId = t.assigneeId || tseUsers.find(u =>
                    (u.name && u.name.toLowerCase() === (t.techPerson || '').toLowerCase()) ||
                    (u.codeName && u.codeName.toLowerCase() === (t.techPerson || '').toLowerCase())
                  )?.id || '';

                  return (
                    <motion.tr
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      key={t.id}
                      data-testid={`task-row-${t.id}`}
                      onClick={() => openTaskWithDetails(t, setActiveTask)}
                      className={`border-b transition-colors cursor-pointer ${
                        timing?.isUrgent
                          ? 'bg-rose-50/70 border-rose-200 hover:bg-rose-100/70'
                          : timing?.isElevated
                          ? 'bg-amber-50/60 border-amber-200 hover:bg-amber-100/60'
                          : 'border-slate-100 hover:bg-slate-50'
                      }`}
                    >
                      {/* Date */}
                      <td className="py-3 px-4 text-xs text-slate-800 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 font-medium">
                          <CalIcon size={13} className="text-blue-600 shrink-0" />
                          <span>{formatTaskDate(t)}</span>
                          {getTaskScheduleMeta(t).tier === 2 && (
                            <span className="px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-700 border border-amber-300 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-700 text-[9px] font-bold">
                              OVERDUE
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Duration */}
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Clock size={13} className="text-slate-400 shrink-0" />
                          <span className={`font-semibold ${formatTaskDuration(t) === 'Not scheduled' ? 'text-slate-400 italic font-normal' : 'text-slate-900'}`}>
                            {formatTaskDuration(t)}
                          </span>
                          {timing?.isUrgent && (
                            <span className="px-1.5 py-0.2 rounded bg-rose-600 text-white text-[9px] font-black animate-pulse">
                              URGENT
                            </span>
                          )}
                          {timing?.isElevated && (
                            <span className="px-1 py-0.2 rounded bg-amber-500 text-white text-[9px] font-bold">
                              ELEVATED
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Tech Person / Pseudo Name */}
                      <td className="py-3 px-4 text-slate-900">
                        {isUnassigned ? (
                          <div className="flex items-center gap-2">
                            <span className="h-7 w-7 rounded-full bg-slate-100 text-slate-400 text-xs font-bold flex items-center justify-center shrink-0">
                              —
                            </span>
                            <div>
                              <div className="font-semibold whitespace-nowrap text-slate-500 text-xs italic">
                                Unassigned
                              </div>
                              {canManageTasks && (
                                <div className="text-[10px] text-blue-600 font-medium whitespace-nowrap">
                                  Assign via dropdown →
                                </div>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="h-7 w-7 rounded-full bg-blue-100 text-blue-700 text-[11px] font-bold flex items-center justify-center shrink-0">
                              {(techName || 'T').charAt(0).toUpperCase()}
                            </span>
                            <div>
                              <div className="font-semibold whitespace-nowrap text-slate-900 text-xs">
                                {techName}
                              </div>
                              {canViewRealName && realName && realName.toLowerCase() !== techName.toLowerCase() && (
                                <div className="text-[11px] text-slate-500 font-medium whitespace-nowrap mt-0.5">
                                  ({realName})
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </td>

                      {/* Task Type */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <TaskTypeBadge value={t.taskType || t.category} />
                      </td>

                      {/* Interview Round */}
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        {t.taskType === 'Interview' && (t.interviewRound || t.interview_round) ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                            {formatInterviewRound(t.interviewRound || t.interview_round)}
                          </span>
                        ) : (
                          <span className="text-slate-400 font-mono text-xs">—</span>
                        )}
                      </td>

                      {/* Candidate Name */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900">{mirageActive ? (t.candidateName || formatDisplayTaskTitle(t, true)) : (t.candidateName || t.title)}</span>
                          {(t.isExternal || t.taskSource === 'external' || t.taskClassification === 'External') && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-teal-50 text-teal-700 border border-teal-300 shadow-2xs">
                              <Globe size={9} /> EXTERNAL
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="mono text-[10px] text-blue-600 font-medium">
                            {t._optimistic && String(t.id || '').startsWith('TMP-') ? 'Assigning ID...' : (t.id || t._id)}
                          </span>
                          {(t.creatorName || t.externalCreator) && (
                            <span className="text-[10px] text-slate-400">
                              by {t.creatorName || t.externalCreator}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Position */}
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-[180px] truncate" title={t.position}>
                        {t.position || '—'}
                      </td>

                      {/* Company Name */}
                      {!mirageActive && (
                        <td className="py-3 px-4 text-xs font-semibold text-slate-800 whitespace-nowrap">
                          {t.companyName || '—'}
                        </td>
                      )}

                      {/* Status / Outcome */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="space-y-1">
                          <StatusBadge value={t.status} />
                          {t.interviewOutcome && (
                            <div>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                                🎯 {t.interviewOutcome}
                              </span>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Attachments Column (Feature 3) */}
                      <td className="py-3 px-3 whitespace-nowrap text-xs" onClick={(e) => e.stopPropagation()}>
                        {t.attachments && t.attachments.length > 0 ? (
                          <button
                            type="button"
                            data-testid={`task-attachments-btn-${t.id}`}
                            onClick={() => openTaskWithDetails(t, (detailedTask) => {
                              setSelectedTaskForAttachments(detailedTask);
                              setAttachmentViewerOpen(true);
                            })}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 hover:border-blue-300 transition-colors shadow-2xs cursor-pointer"
                            title="Click to view/download attachments"
                          >
                            <Paperclip size={12} className="text-blue-600" />
                            <span>{t.attachments.length} file{t.attachments.length > 1 ? 's' : ''}</span>
                          </button>
                        ) : (
                          <span className="text-slate-400 pl-3">—</span>
                        )}
                      </td>

                      {/* Comment (formerly Remark) */}
                      {!mirageActive && (
                        <td className="py-3 px-4 text-xs text-slate-600 max-w-[200px] truncate" title={t.remark}>
                          {t.remark ? (
                            <span className="text-amber-800 font-medium">{t.remark}</span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      )}

                      {/* Candidate Feedback */}
                      {candidateSagaEnabled && (() => {
                        const fb = (feedbacks || []).find(f => f.taskId === t.id || (t.candidateName && (f.candidateName || '').toLowerCase() === t.candidateName.toLowerCase()));
                        const closingComment = fb?.candidateFeedback?.closingComment || fb?.candidateClosingComment || fb?.candidateFeedback?.additionalFeedback;
                        return (
                          <td className="py-3 px-4 text-xs max-w-[220px]" title={closingComment || 'No feedback submitted yet'}>
                            {closingComment ? (
                              <span className="text-emerald-800 font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 line-clamp-2 block leading-relaxed">
                                💬 {closingComment}
                              </span>
                            ) : (
                              <span className="text-slate-400 italic">Pending</span>
                            )}
                          </td>
                        );
                      })()}

                      {/* Assign TE Dropdown with Dynamic Availability & Occupancy Check */}
                      <td className="py-3 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end">
                          {canAssignTse ? (() => {
                            const isIv = t.taskType === 'Interview' || t.category === 'Interview';
                            const ivDateTime = t.interviewDateTime || (t.date && t.startTime ? `${t.date}T${to24HourTime(t.startTime, t.startPeriod || 'AM')}` : (t.date && t.timing ? `${t.date}T10:00` : null));

                            return (
                              <Select
                                value={currentAssigneeId || undefined}
                                onValueChange={(val) => {
                                  if (val === 'UNASSIGN_TASK') {
                                    unassignTask(t.id);
                                  } else {
                                    if (isIv && ivDateTime) {
                                      const chk = checkTseAvailability(val, ivDateTime, t.duration, tasks, t.id);
                                      if (!chk.available) {
                                        toast.error(`Cannot assign: TE is occupied in ${chk.conflicts[0]?.timeWindowFormatted || 'another interview'}`);
                                        return;
                                      }
                                    }
                                    reassignTask(t.id, val);
                                  }
                                }}
                              >
                                <SelectTrigger
                                  data-testid={`task-assign-select-${t.id}`}
                                  className="h-9 text-xs bg-white border border-slate-300 rounded-full min-w-[250px] max-w-[340px] px-3.5 font-semibold text-slate-800 shadow-2xs focus:ring-2 focus:ring-blue-100 hover:border-blue-400 transition-all flex items-center justify-between cursor-pointer"
                                >
                                  <SelectValue placeholder="Assign Tech Person" />
                                </SelectTrigger>
                                <SelectContent className="bg-white border-slate-200 text-slate-900 max-h-64 min-w-[300px] z-50 shadow-xl rounded-xl">
                                  {canManageTasks && t.assigneeId && (
                                    <SelectItem value="UNASSIGN_TASK" className="text-amber-700 font-bold text-xs bg-amber-50/70 mb-1 border-b border-amber-200 rounded-lg">
                                      ⚠️ Unassign TE
                                    </SelectItem>
                                  )}
                                  {tseUsers.map(u => {
                                    const cName = u.codeName || u.name;
                                    const rName = getTseRealName(u.name) || getTseRealName(u.id);

                                    // Dynamic Availability Check:
                                    // Rule 1: For Interview tasks, check overlap collision against existing active tasks
                                    // Rule 2: For non-interview sessions (TAC, TQC, date-only), show as Available per Module 4
                                    const avail = (isIv && ivDateTime)
                                      ? checkTseAvailability(u.id, ivDateTime, t.duration, tasks, t.id)
                                      : { available: true, conflicts: [] };

                                    const isOccupied = !avail.available;

                                    return (
                                      <SelectItem
                                        key={u.id}
                                        value={u.id}
                                        disabled={isOccupied}
                                        className="text-xs py-1.5 cursor-pointer rounded-lg"
                                      >
                                        <div className="flex items-center justify-between w-full gap-2.5">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="font-bold text-slate-900">{teCodeOnly ? getTseCodeOnlyLabel(cName) : cName}</span>
                                            {canViewRealName && rName && rName.toLowerCase() !== cName.toLowerCase() && (
                                              <span className="text-[11px] text-slate-500 font-normal">({rName})</span>
                                            )}
                                            {u.role === 'tsm' && (
                                              <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                                                TM
                                              </span>
                                            )}
                                          </div>
                                          {isOccupied ? (
                                            <span
                                              className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200 shrink-0"
                                              title={`Conflicting Candidate: ${avail.conflicts[0]?.candidateName || 'Another session'} (${avail.conflicts[0]?.timeWindowFormatted || 'Occupied'})`}
                                            >
                                              🔴 {avail.conflicts[0]?.timeWindowFormatted || 'Occupied'}
                                            </span>
                                          ) : (
                                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 shrink-0">
                                              🟢 Available
                                            </span>
                                          )}
                                        </div>
                                      </SelectItem>
                                    );
                                  })}
                                </SelectContent>
                              </Select>
                            );
                          })() : (
                            <span className="text-xs text-slate-500 font-medium">{techName}</span>
                          )}
                        </div>
                      </td>

                      {/* Actions Column: Edit (Pencil), Unassign & Delete */}
                      {(canManageTasks || canEditTask || canDeleteTask(t)) && (
                        <td className="py-3 px-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            {canEditTask && (
                              <button
                                type="button"
                                title="Edit task details"
                                data-testid={`btn-edit-task-${t.id}`}
                                onClick={() => openTaskWithDetails(t, setEditingTask)}
                                className="p-1.5 rounded-lg text-blue-600 hover:text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer border border-blue-200/80 shadow-2xs"
                              >
                                <Pencil size={14} />
                              </button>
                            )}
                            {canManageTasks && t.assigneeId && (
                              <button
                                type="button"
                                title="Unassign TE from this task"
                                data-testid={`btn-unassign-task-${t.id}`}
                                onClick={() => unassignTask(t.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition-colors cursor-pointer"
                              >
                                <UserMinus size={14} />
                              </button>
                            )}
                            {canDeleteTask(t) && (
                              <button
                                type="button"
                                title="Delete task from queue"
                                data-testid={`btn-delete-task-${t.id}`}
                                onClick={() => {
                                  setSelectedTaskForDelete(t);
                                  setDeleteDialogOpen(true);
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={sortedTasks.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </SectionCard>

      <CreateTaskModal open={createOpen} onOpenChange={setCreateOpen} />
      <EditTaskModal task={editingTask} open={!!editingTask} onOpenChange={(open) => !open && setEditingTask(null)} />
      <TaskDrawer task={activeTask} onClose={() => setActiveTask(null)} />
      <AttachmentViewerModal
        task={selectedTaskForAttachments}
        open={attachmentViewerOpen}
        onOpenChange={setAttachmentViewerOpen}
      />
      <DeleteTaskModal
        task={selectedTaskForDelete}
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={(task) => deleteTask(task)}
      />
    </div>
  );
}
