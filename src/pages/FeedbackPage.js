import React, { useMemo, useState, useEffect, useRef } from 'react';
import { Navigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Star, Search, Calendar as CalIcon, Building2, UserRound, Briefcase,
  CheckCircle2, Clock, MessageSquare, Filter, ChevronRight, ChevronLeft, X,
  ShieldCheck, AlertCircle, Sparkles, Award, ArrowUpRight, Check,
  Link2, Copy, ExternalLink, Share2, Send, Globe, Eye, FileText
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import { PageHeader, SectionCard, StatusBadge, Pagination } from '../components/common';
import { calculateOverallRating, TECH_SUPPORT_TEAM, ROLES, roleIsMarketing, TSE_IDS, TSM_IDS, getTseId, getTseRealName, isExternalRecord, getRecordTeamId, resolveMarketingTeamName, isTeCodeOnlyViewUser, getTseCodeOnlyLabel } from '../data/mockData';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../components/ui/dialog';
import { Textarea } from '../components/ui/textarea';

// Color badges for session types
const typeBadgeStyles = {
  TQC: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  RUC: 'bg-pink-500/15 text-pink-300 border-pink-500/30',
  JDC: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  TAC: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Demo: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  Others: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  Interview: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
};

// Premium Star Rating Renderer
export const StarDisplay = ({ score, state, max = 5, size = 15, showLabel = true }) => {
  if (state === 'NOT_RATED' || score === null || score === undefined) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800/80 text-slate-400 border border-white/5">
        <span className="h-1.5 w-1.5 rounded-full bg-slate-500" />
        Not Rated
      </span>
    );
  }

  const numeric = Number(score) || 0;

  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-0.5 text-amber-400">
        {[1, 2, 3, 4, 5].map((starIndex) => {
          const fillLevel = Math.max(0, Math.min(1, numeric - (starIndex - 1)));
          return (
            <div key={starIndex} className="relative inline-block">
              <Star size={size} className="text-slate-700" />
              {fillLevel > 0 && (
                <div
                  className="absolute top-0 left-0 overflow-hidden text-amber-400"
                  style={{ width: `${fillLevel * 100}%` }}
                >
                  <Star size={size} className="fill-amber-400 text-amber-400" />
                </div>
              )}
            </div>
          );
        })}
      </div>
      {showLabel && (
        <span className="text-xs font-semibold text-slate-200 tabular-nums">
          {numeric.toFixed(1)}
        </span>
      )}
    </div>
  );
};

// Interactive Star Rating Input for Forms
const InteractiveStarPicker = ({ value, onChange, label }) => {
  return (
    <div>
      <div className="text-xs uppercase tracking-wider text-slate-400 mb-1 font-medium">{label}</div>
      <div className="flex items-center gap-1.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => onChange(star)}
            className="p-1 hover:scale-110 transition-transform focus:outline-none"
          >
            <Star
              size={22}
              className={star <= value ? 'text-amber-400 fill-amber-400' : 'text-slate-600 hover:text-slate-400'}
            />
          </button>
        ))}
        <span className="ml-2 text-xs font-semibold text-slate-300 tabular-nums">{value} / 5</span>
      </div>
    </div>
  );
};

export const isCancelledOrRescheduled = (statusRaw, ivStatusRaw, outcomeRaw) => {
  const check = (val) => {
    const str = String(val || '').toLowerCase().trim();
    if (!str) return false;
    return (
      str.includes('cancel') ||
      str.includes('resched') ||
      str.includes('not possible') ||
      str.includes('not_possible')
    );
  };

  return check(statusRaw) || check(ivStatusRaw) || check(outcomeRaw);
};

export default function FeedbackPage() {
  const { feedbacks, addMarketingReview, submitCandidateFeedback, currentRole, currentUser, createPendingFeedbackLink, slaTickets, updateSlaTicket, tasks, users, candidateSagaEnabled } = useApp();
  const teCodeOnly = isTeCodeOnlyViewUser(currentUser);
  const canViewRealName = !teCodeOnly && ['upper_management', 'management', 'tsm'].includes(currentRole);
  const canViewTseReviewCol = ['upper_management', 'tsm', 'management', 'marketing_tl', 'marketing_sr'].includes(currentRole);
  const canSubmitReview = currentRole !== 'marketing_tl' && ['marketing_sr', 'recruiter', 'management', 'upper_management'].includes(currentRole);

  // Filters state
  const [search, setSearch] = useState('');
  const [selectedDate, setSelectedDate] = useState(''); // Single Date Calendar Filter
  const [candidateFeedbackFilter, setCandidateFeedbackFilter] = useState('all'); // 'all' | 'pending' | 'received'
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [workflowFilter, setWorkflowFilter] = useState('all'); // 'all' | 'internal' | 'external'

  // Drill-down states
  const [selectedTechSupport, setSelectedTechSupport] = useState(null); // { name, date }
  const [activeCandidateFeedback, setActiveCandidateFeedback] = useState(null); // record
  const [activeMarketingReviewModal, setActiveMarketingReviewModal] = useState(null); // record
  const [activeTseReviewModal, setActiveTseReviewModal] = useState(null); // TE Review for candidate record

  // Row-level Generated Link Modal State
  const [activeLinkModal, setActiveLinkModal] = useState(null); // { record, link }

  // Marketing review form state
  const [marketingForm, setMarketingForm] = useState({
    performance: 5,
    professionalism: 5,
    technicalKnowledge: 5,
    communication: 5,
    overallRating: 5,
    comments: '',
  });

  // Helper to build sharable candidate link with dynamic job role and authoritative TE ID
  const buildCandidateLink = (record) => {
    const origin = window.location.origin;
    const pathname = window.location.pathname;
    const isExt = Boolean(record.isExternal || record.taskSource === 'external' || record.taskClassification === 'External');
    const recruiter = isExt ? (record.externalCreator || 'Manpatel') : (record.recruiterName || 'Aditi Sharma');
    const tseId = record.techSupportId || '';
    const tseName = record.techSupport || '';
    const jobRole = record.jobRole || 'Software Engineer';
    return `${origin}${pathname}#/candidate-saga?id=${record.id}&external=${isExt}&recruiter=${encodeURIComponent(recruiter)}&tseId=${encodeURIComponent(tseId)}&tseName=${encodeURIComponent(tseName)}&candidate=${encodeURIComponent(record.candidateName || '')}&company=${encodeURIComponent(record.company || '')}&type=${encodeURIComponent(record.techSupportType || 'TQC')}&technology=${encodeURIComponent(jobRole)}&role=${encodeURIComponent(jobRole)}`;
  };

  const handleCopyLink = (url) => {
    try {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(url);
      }
      toast.success('Link copied to clipboard!');
    } catch (err) {
      toast.error('Failed to copy link');
    }
  };

  // 1-Click: Fetches DB details (recruiter name, TE name & official ID, candidate, company, role) directly from the row / linked task and generates link
  const handleGenerateAndCopyRowLink = (row) => {
    if (!candidateSagaEnabled) {
      return;
    }
    if (['tsm', 'tse'].includes(currentRole)) {
      toast.error('TM is not authorized to generate candidate feedback links.');
      return;
    }

    const linkedTask = (tasks || []).find(t => 
      t.id === row.taskId || 
      `fb-task-${t.id}` === row.id || 
      (row.candidateName && t.candidateName === row.candidateName)
    );

    // Authoritative TE / TM resolution from users & TECH_SUPPORT_TEAM
    const assignedUserId = linkedTask?.assigneeId || row.assigneeId || row.techSupportId;
    const assignedUser = (users || []).find(u => u.id === assignedUserId || u.empId === assignedUserId || u.tttNbId === assignedUserId) ||
                         (users || []).find(u => u.name?.toLowerCase() === (row.techSupport || linkedTask?.techPerson || '').toLowerCase() ||
                                                 (row.techSupport && u.codeName?.toLowerCase() === row.techSupport.toLowerCase()));

    const matchingTse = TECH_SUPPORT_TEAM.find(t =>
      t.id === assignedUserId ||
      (assignedUserId && TSE_IDS[assignedUserId] === t.id) ||
      (assignedUser && (assignedUser.codeName === t.supportName || assignedUser.empId === t.id)) ||
      (assignedUser && t.employeeName.toLowerCase().includes(assignedUser.name.toLowerCase())) ||
      t.supportName.toLowerCase() === (assignedUser?.codeName || row.techSupport || '').toLowerCase()
    );

    const tseCodeName = assignedUser?.codeName || matchingTse?.supportName || row.techSupport || assignedUser?.name || 'Unassigned';
    const officialTseId = matchingTse?.id || assignedUser?.empId || assignedUser?.tttNbId || (assignedUserId && (TSE_IDS[assignedUserId] || TSM_IDS[assignedUserId])) || TSE_IDS[tseCodeName] || TSM_IDS[tseCodeName] || row.techSupportId || '';
    const jobRole = linkedTask?.position || row.jobRole || 'Software Engineer';
    const recruiter = row.recruiterName || linkedTask?.assignedSrName || 'Senior Recruiter';
    const resolvedTeamId = getRecordTeamId(row, users, tasks) || getRecordTeamId(linkedTask, users, tasks);
    const team = row.teamName || linkedTask?.teamName || resolveMarketingTeamName(resolvedTeamId) || '';

    const link = buildCandidateLink({
      ...row,
      recruiterName: recruiter,
      techSupportId: officialTseId,
      techSupport: tseCodeName,
      jobRole,
    });

    try {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(link);
      }
    } catch (err) {}

    toast.success(`Feedback link generated & copied! Recruiter: ${recruiter} • TE: ${tseCodeName} (${officialTseId}) • Role: ${jobRole}`);
    setActiveLinkModal({
      record: {
        ...row,
        recruiterName: recruiter,
        teamName: team,
        techSupportId: officialTseId,
        techSupport: tseCodeName,
        jobRole,
      },
      link,
    });
  };

  // Left Join: Start with all candidate tasks from tasks (so every candidate requiring feedback appears),
  // joined strictly by unique taskId with feedbacks.
  const unifiedFeedbacks = useMemo(() => {
    const feedbackByTaskId = new Map();
    (feedbacks || []).forEach(f => {
      if (f.taskId) feedbackByTaskId.set(String(f.taskId), f);
      if (f.id && String(f.id).startsWith('fb-task-')) {
        feedbackByTaskId.set(String(f.id).replace('fb-task-', ''), f);
      }
    });

    // Track all task IDs in tasks so standaloneFeedbacks never duplicates or resurrects ANY task
    const allKnownTaskIds = new Set();
    (tasks || []).forEach(t => {
      if (t.id) allKnownTaskIds.add(String(t.id));
    });

    // Filter out cancelled and rescheduled interviews from feedback panel (unless candidate feedback was already submitted)
    const activeTasks = (tasks || []).filter(t => {
      if (isCancelledOrRescheduled(t.status, t.interviewStatus, t.interviewOutcome)) {
        const fb = feedbackByTaskId.get(String(t.id));
        if (!fb?.candidateFeedback?.submitted) {
          return false;
        }
      }
      return true;
    });

    const taskRows = activeTasks.map(t => {
      const fb = feedbackByTaskId.get(String(t.id));

      // Resolve assigned TE accurately from task & users without falling back to Abhishek
      const assignedUserId = t.assigneeId;
      const assignedUser = (users || []).find(u =>
        u.id === assignedUserId ||
        u.empId === assignedUserId ||
        u.tttNbId === assignedUserId ||
        (t.codeName && (u.codeName?.toLowerCase() === t.codeName.toLowerCase() || u.name?.toLowerCase() === t.codeName.toLowerCase())) ||
        (t.techPerson && (u.name?.toLowerCase() === t.techPerson.toLowerCase() || u.codeName?.toLowerCase() === t.techPerson.toLowerCase()))
      );

      const candidateCodeName = (t.codeName && t.codeName !== 'Code Name Unassigned' && t.codeName !== 'Unassigned') ? t.codeName : (assignedUser?.codeName || assignedUser?.name || '');
      const candidateRealName = (t.techPerson && t.techPerson !== 'Unassigned') ? t.techPerson : (assignedUser?.name || '');

      let matchingTse = TECH_SUPPORT_TEAM.find(item =>
        (assignedUserId && (item.id === assignedUserId || TSE_IDS[assignedUserId] === item.id)) ||
        (candidateCodeName && item.supportName.toLowerCase() === candidateCodeName.toLowerCase()) ||
        (candidateRealName && (item.employeeName.toLowerCase().includes(candidateRealName.toLowerCase()) || candidateRealName.toLowerCase().includes(item.employeeName.toLowerCase()))) ||
        (t.techPersonId && item.id === t.techPersonId)
      );

      if (!matchingTse && !assignedUser && fb && fb.techSupport && fb.techSupport !== 'Code Name Unassigned' && fb.techSupport !== 'Unassigned') {
        matchingTse = TECH_SUPPORT_TEAM.find(item =>
          item.id === fb.techSupportId ||
          item.supportName.toLowerCase() === fb.techSupport.toLowerCase() ||
          (fb.employeeName && item.employeeName.toLowerCase().includes(fb.employeeName.toLowerCase()))
        );
      }

      const resolvedCodeName = matchingTse?.supportName || candidateCodeName || (assignedUser?.codeName) || (t.techPerson && t.techPerson !== 'Unassigned' ? t.techPerson : (fb?.techSupport && fb.techSupport !== 'Code Name Unassigned' ? fb.techSupport : 'Unassigned'));
      const resolvedRealName = matchingTse?.employeeName || assignedUser?.name || getTseRealName(resolvedCodeName) || candidateRealName || (fb?.employeeName || '');
      const resolvedOfficialId = matchingTse?.id || assignedUser?.empId || assignedUser?.tttNbId || (assignedUserId && (TSE_IDS[assignedUserId] || TSM_IDS[assignedUserId])) || TSE_IDS[resolvedCodeName] || TSM_IDS[resolvedCodeName] || (t.techPersonId?.startsWith('TSE-NB') || t.techPersonId?.startsWith('TTT-NB') ? t.techPersonId : '') || (fb?.techSupportId && fb?.techSupportId !== 'TSE-NB-008' ? fb.techSupportId : '') || '';
      const resolvedEmail = matchingTse?.email || assignedUser?.email || (matchingTse ? fb?.techSupportEmail : '') || '';

      const taskDate = t.date || (t.interviewDateTime ? t.interviewDateTime.slice(0, 10) : (fb?.date || new Date().toISOString().slice(0, 10)));

      const resolvedTeamId = t.teamId || fb?.teamId || getRecordTeamId(t, users, tasks) || '';
      const resolvedTeamName = t.teamName || fb?.teamName || resolveMarketingTeamName(resolvedTeamId) || '';
      return {
        id: fb?.id || `fb-task-${t.id}`,
        taskId: t.id,
        date: taskDate,
        techSupport: resolvedCodeName,
        techSupportId: resolvedOfficialId,
        techSupportEmail: resolvedEmail,
        employeeName: resolvedRealName,
        codeName: resolvedCodeName,
        candidateName: t.candidateName || fb?.candidateName || 'Candidate',
        candidateEmail: t.candidateEmail || fb?.candidateEmail || '',
        recruiterName: t.assignedSrName || t.recruiterName || fb?.recruiterName || 'Senior Recruiter',
        pocId: t.assignedSrId || t.pocId || fb?.pocId || '',
        teamId: resolvedTeamId,
        teamLeadId: t.teamLeadId || fb?.teamLeadId || '',
        teamName: resolvedTeamName,
        jobRole: t.position || fb?.jobRole || 'Software Engineer',
        company: t.companyName || t.company || fb?.company || '',
        round: t.taskType || fb?.round || 'Interview',
        techSupportType: t.taskType || fb?.techSupportType || 'Interview',
        taskStatus: t.status,
        completionRemark: t.completionRemark || fb?.completionRemark || fb?.tseReview || t.remark || '',
        tseReview: t.completionRemark || fb?.completionRemark || fb?.tseReview || t.remark || '',
        isExternal: Boolean(t.isExternal || t.taskSource === 'external' || fb?.isExternal),
        taskSource: t.taskSource || fb?.taskSource || (t.isExternal ? 'external' : 'internal'),
        taskClassification: t.taskClassification || fb?.taskClassification || (t.isExternal ? 'External' : 'Internal'),
        externalCreator: t.externalCreator || fb?.externalCreator || (t.isExternal ? 'Manpatel' : ''),
        externalCreatorId: t.externalCreatorId || fb?.externalCreatorId || '',
        candidateFeedback: fb?.candidateFeedback || {
          submitted: false,
          performanceRating: null,
          experienceRating: null,
          comments: '',
          timestamp: null,
        },
        marketingReview: fb?.marketingReview || null,
      };
    });

    // Standalone historical feedbacks that don't match any task in tasks
    const standaloneFeedbacks = (feedbacks || []).filter(f => {
      const rawTaskId = f.taskId || (f.id && String(f.id).startsWith('fb-task-') ? String(f.id).replace('fb-task-', '') : null);
      
      // If linked to a task in tasks, activeTasks already included it or intentionally excluded it if cancelled/rescheduled!
      if (rawTaskId && allKnownTaskIds.has(String(rawTaskId))) return false;

      // Check if it matches a task by candidate name
      const matchedTask = (tasks || []).find(t =>
        (rawTaskId && String(t.id) === String(rawTaskId)) ||
        (t.candidateName && f.candidateName && t.candidateName.toLowerCase().trim() === f.candidateName.toLowerCase().trim())
      );

      if (matchedTask) {
        if (isCancelledOrRescheduled(matchedTask.status, matchedTask.interviewStatus, matchedTask.interviewOutcome)) {
          if (!f.candidateFeedback?.submitted) return false;
        }
        return false;
      }

      if (isCancelledOrRescheduled(f.taskStatus || f.status, f.interviewStatus, f.interviewOutcome)) {
        if (!f.candidateFeedback?.submitted) return false;
      }
      return true;
    }).map(f => {
      const matchedTask = (tasks || []).find(t =>
        (f.taskId && String(t.id) === String(f.taskId)) ||
        (t.candidateName && f.candidateName && t.candidateName.toLowerCase().trim() === f.candidateName.toLowerCase().trim())
      );
      return {
        ...f,
        taskStatus: matchedTask?.status || f.taskStatus || f.status,
        completionRemark: f.completionRemark || f.tseReview || matchedTask?.completionRemark || matchedTask?.remark || '',
        tseReview: f.completionRemark || f.tseReview || matchedTask?.completionRemark || matchedTask?.remark || '',
      };
    });

    return [...taskRows, ...standaloneFeedbacks];
  }, [tasks, feedbacks, users]);

  // Filtered records for the main table
  const filteredFeedbacks = useMemo(() => {
    return (unifiedFeedbacks || []).filter((item) => {
      const isExt = isExternalRecord(item);
      // If external user, NEVER show internal feedback!
      if (currentRole === 'external_user' && !isExt) return false;

      // Workflow filter (All | Internal | External)
      if (workflowFilter !== 'all') {
        if (workflowFilter === 'external' && !isExt) return false;
        if (workflowFilter === 'internal' && isExt) return false;
      }

      // Exclude cancelled and rescheduled interviews unless candidate feedback was submitted
      if (isCancelledOrRescheduled(item.taskStatus || item.status, item.interviewStatus, item.interviewOutcome)) {
        if (!item.candidateFeedback?.submitted) return false;
      }

      // Search filter
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchTech = item.techSupport?.toLowerCase().includes(q) || item.employeeName?.toLowerCase().includes(q);
        const matchCand = item.candidateName?.toLowerCase().includes(q);
        const matchComp = item.company?.toLowerCase().includes(q);
        if (!matchTech && !matchCand && !matchComp) return false;
      }

      // Type filter (Supports Interview, TQC, RUC, JDC, TAC, Demo)
      if (typeFilter !== 'all') {
        const itemType = (item.techSupportType || item.round || item.taskType || item.type || '').toLowerCase();
        if (itemType !== typeFilter.toLowerCase()) {
          return false;
        }
      }

      // Status filter
      if (statusFilter === 'needs_marketing_review' && item.marketingReview?.reviewed) {
        return false;
      }
      if (statusFilter === 'candidate_submitted' && !item.candidateFeedback?.submitted) {
        return false;
      }
      if (statusFilter === 'marketing_reviewed' && !item.marketingReview?.reviewed) {
        return false;
      }
      if (statusFilter === 'sla_escalated') {
        const rating = Number(item.candidateFeedback?.performanceRating || item.candidateFeedback?.experienceRating || 0);
        if (!item.candidateFeedback?.submitted || rating === 0 || rating > 3) return false;
      }
      if (statusFilter === 'not_rated') {
        const rating = calculateOverallRating(item.candidateFeedback, item.marketingReview);
        if (rating.state !== 'NOT_RATED') return false;
      }

      // Candidate feedback submission status filter (Pending vs Received/Submitted)
      if (candidateFeedbackFilter === 'pending') {
        if (item.candidateFeedback?.submitted) return false;
      } else if (candidateFeedbackFilter === 'received') {
        if (!item.candidateFeedback?.submitted) return false;
      }

      // Single Date Calendar Filter
      if (selectedDate && item.date !== selectedDate) {
        return false;
      }

      return true;
    });
  }, [unifiedFeedbacks, workflowFilter, search, selectedDate, candidateFeedbackFilter, typeFilter, statusFilter]);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedDate, candidateFeedbackFilter, typeFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredFeedbacks.length / pageSize));
  const paginatedFeedbacks = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredFeedbacks.slice(start, start + pageSize);
  }, [filteredFeedbacks, currentPage, pageSize]);

  // Candidates for the drill-down tech support view
  const drillDownRecords = useMemo(() => {
    if (!selectedTechSupport) return [];
    return (unifiedFeedbacks || []).filter(
      (f) =>
        (f.techSupport === selectedTechSupport.name || f.techSupportId === selectedTechSupport.name) &&
        (!selectedTechSupport.date || f.date === selectedTechSupport.date)
    );
  }, [unifiedFeedbacks, selectedTechSupport]);

  // Drill-down average rating for selected Tech Support
  const drillDownAvgRating = useMemo(() => {
    if (drillDownRecords.length === 0) return null;
    let sum = 0;
    let count = 0;
    drillDownRecords.forEach((r) => {
      const res = calculateOverallRating(r.candidateFeedback, r.marketingReview);
      if (res.score !== null) {
        sum += res.score;
        count += 1;
      }
    });
    return count > 0 ? (sum / count).toFixed(2) : null;
  }, [drillDownRecords]);

  // Counts for Marketing Evaluation
  const pendingTseReviews = useMemo(() => {
    return (unifiedFeedbacks || []).filter(f => !f.marketingReview?.reviewed).length;
  }, [unifiedFeedbacks]);

  const completedTseReviews = useMemo(() => {
    return (unifiedFeedbacks || []).filter(f => f.marketingReview?.reviewed).length;
  }, [unifiedFeedbacks]);

  // Open marketing review modal for a specific record
  const handleOpenMarketingReview = (record) => {
    if (record.marketingReview) {
      setMarketingForm({
        performance: record.marketingReview.performance || 5,
        professionalism: record.marketingReview.professionalism || 5,
        technicalKnowledge: record.marketingReview.technicalKnowledge || 5,
        communication: record.marketingReview.communication || 5,
        overallRating: record.marketingReview.overallRating || 5,
        comments: record.marketingReview.comments || '',
      });
    } else {
      setMarketingForm({
        performance: 5,
        professionalism: 5,
        technicalKnowledge: 5,
        communication: 5,
        overallRating: 5,
        comments: '',
      });
    }
    setActiveMarketingReviewModal(record);
  };

  // Submit marketing review
  const handleSaveMarketingReview = () => {
    if (!activeMarketingReviewModal) return;
    if (currentRole === 'marketing_tl') {
      toast.error('Marketing TL is not authorized to submit TE reviews.');
      return;
    }
    const reviewerRoleLabel = ROLES[currentRole]?.label || 'Marketing';
    const reviewerName = currentUser?.name || 'Marketing Evaluator';
    const reviewerIdentity = `${reviewerName} (${reviewerRoleLabel})`;
    addMarketingReview(activeMarketingReviewModal.id, {
      ...marketingForm,
      reviewedBy: reviewerIdentity,
      reviewerRole: currentRole,
    });
    setActiveMarketingReviewModal(null);
  };

  const isMarketingEvaluator = currentRole === 'marketing_tl' || currentRole === 'marketing_sr';

  if (!candidateSagaEnabled) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={currentRole === 'external_user' ? 'Candidate Feedback' : 'Feedback Management'}
        subtitle={
          currentRole === 'external_user'
            ? 'Candidate session feedback and evaluations for your external tasks.'
            : 'Candidate session feedback, TE evaluations, and tech support performance ratings.'
        }
      />

      {/* Role Responsibility Banner for Marketing Evaluators (Marketing TL & Marketing SR) */}
      {isMarketingEvaluator && (
        <div className="p-4 rounded-xl bg-gradient-to-r from-purple-50 via-indigo-50/50 to-blue-50 border border-purple-200/90 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-purple-100 border border-purple-200 text-purple-700 flex items-center justify-center shrink-0 shadow-xs">
              <ShieldCheck size={20} />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                <span>Marketing Console</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-100 text-purple-800 border border-purple-200">
                  {currentUser?.name || 'Marketing Lead'} ({ROLES[currentRole]?.label || 'Marketing'})
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5">
                {currentRole === 'marketing_tl'
                  ? 'Generate candidate feedback links for technical sessions and track candidate submissions in real time.'
                  : 'Generate feedback links for each candidate session below, track live submissions, and log TE reviews.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-stretch md:self-auto shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'needs_marketing_review' ? 'all' : 'needs_marketing_review')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                statusFilter === 'needs_marketing_review'
                  ? 'bg-purple-600 text-white border-purple-400 shadow-md shadow-purple-600/30'
                  : 'bg-white text-purple-800 border-purple-200 hover:bg-purple-50/70 shadow-xs'
              }`}
            >
              <Clock size={12} />
              <span>Pending TE Reviews ({pendingTseReviews})</span>
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'marketing_reviewed' ? 'all' : 'marketing_reviewed')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                statusFilter === 'marketing_reviewed'
                  ? 'bg-emerald-600 text-white border-emerald-400 shadow-md'
                  : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50/70 shadow-xs'
              }`}
            >
              <CheckCircle2 size={12} />
              <span>Reviewed ({completedTseReviews})</span>
            </button>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-white rounded-xl border border-slate-200 shadow-xs">
        <div className="relative flex-1 min-w-[280px] sm:min-w-[360px] max-w-md">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search Tech Support, candidate, or company..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-10 pr-9 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#1416c1] focus:bg-white transition-colors h-9 font-medium"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Single Date Calendar Picker */}
          <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-lg px-2.5 py-1 shadow-xs hover:border-[#1416c1] focus-within:border-[#1416c1] transition-colors">
            <CalIcon size={13} className="text-slate-400 shrink-0" />
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider select-none">Date:</span>
            <input
              type="date"
              data-testid="feedback-filter-date"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
              }}
              className="text-xs bg-transparent text-slate-800 outline-none font-medium cursor-pointer"
            />
          </div>
          {selectedDate && (
            <button
              type="button"
              onClick={() => setSelectedDate('')}
              className="flex items-center gap-1 px-2 py-1 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 transition-colors"
              title="Clear Date"
            >
              <X size={12} />
              <span>Clear Date</span>
            </button>
          )}

          {/* Candidate Feedback Status Filter (Pending vs Received/Submitted) */}
          {candidateSagaEnabled && (
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs">
              <button
                type="button"
                onClick={() => setCandidateFeedbackFilter('all')}
                className={`px-3 py-1 rounded-md transition-colors ${
                  candidateFeedbackFilter === 'all'
                    ? 'bg-[#1416c1] text-white font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 font-medium'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setCandidateFeedbackFilter(candidateFeedbackFilter === 'pending' ? 'all' : 'pending')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-md transition-colors ${
                  candidateFeedbackFilter === 'pending'
                    ? 'bg-amber-600 text-white font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-amber-800 font-medium'
                }`}
                title="Filter by Pending Candidate Feedback"
              >
                <Clock size={12} className={candidateFeedbackFilter === 'pending' ? 'text-white' : 'text-amber-600'} />
                <span>Pending Candidate Feedback</span>
              </button>
              <button
                type="button"
                onClick={() => setCandidateFeedbackFilter(candidateFeedbackFilter === 'received' ? 'all' : 'received')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-md transition-colors ${
                  candidateFeedbackFilter === 'received'
                    ? 'bg-emerald-600 text-white font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-emerald-800 font-medium'
                }`}
                title="Filter by Candidate Feedback Received (Submitted ✓)"
              >
                <CheckCircle2 size={12} className={candidateFeedbackFilter === 'received' ? 'text-white' : 'text-emerald-600'} />
                <span>Candidate Feedback Received (Submitted ✓)</span>
              </button>
            </div>
          )}

          {/* Type dropdown */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-[#1416c1] shadow-xs cursor-pointer"
          >
            <option value="all">All Types</option>
            <option value="Interview">Interview</option>
            <option value="TQC">TQC</option>
            <option value="RUC">RUC</option>
            <option value="JDC">JDC</option>
            <option value="TAC">TAC</option>
            <option value="Demo">Demo</option>
          </select>

          {/* Status filter dropdown */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-[#1416c1] shadow-xs"
          >
            <option value="all">All Feedback Status</option>
            <option value="sla_escalated">🚨 SLA Escalated (Rating ≤ 3 Stars)</option>
            <option value="needs_marketing_review">Pending TE Review ⏳</option>
            <option value="marketing_reviewed">TE Reviewed by Marketing ✓</option>
            <option value="candidate_submitted">Candidate Submitted ✓</option>
            <option value="not_rated">Not Rated</option>
          </select>

          {/* Workflow filter dropdown (Internal Admin/TM roles only: never Marketing TL/SR or external_user) */}
          {currentRole !== 'external_user' && !roleIsMarketing(currentRole) && (
            <select
              value={workflowFilter}
              onChange={(e) => setWorkflowFilter(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-[#1416c1] shadow-xs"
            >
              <option value="all">All Workflows</option>
              <option value="internal">Internal Tasks</option>
              <option value="external">External (Manpatel)</option>
            </select>
          )}
        </div>
      </div>

      {/* Main Feedback Table */}
      <SectionCard
        title="Session Feedback Records"
        actions={
          <div className="text-xs text-slate-400">
            Showing <span className="text-slate-200 font-semibold">{filteredFeedbacks.length}</span> records
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600 uppercase tracking-wider text-[11px] font-bold bg-slate-50/70">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">{roleIsMarketing(currentRole) ? 'Tech ID' : 'Tech Support'}</th>
                <th className="py-3 px-4">Candidate & Recruiter</th>
                {candidateSagaEnabled && <th className="py-3 px-4">Status & Overall Stars</th>}
                {canViewTseReviewCol && (
                  <th className="py-3 px-4">TE Review for Candidate</th>
                )}
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredFeedbacks.length === 0 ? (
                <tr>
                  <td colSpan={canViewTseReviewCol ? 6 : 5} className="py-12 text-center text-slate-500">
                    No feedback records match the selected criteria.
                  </td>
                </tr>
              ) : (
                paginatedFeedbacks.map((row) => {
                  const rating = calculateOverallRating(row.candidateFeedback, row.marketingReview);
                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-50/80 transition-colors group"
                    >
                      {/* Column 1: Date */}
                      <td className="py-3.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {row.date}
                      </td>

                      {/* Column 2: Tech Support (Clickable to open Detail View) */}
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => setSelectedTechSupport({ name: row.techSupport, date: row.date })}
                          className="flex items-center gap-2 text-left group/btn"
                        >
                          {(() => {
                            const codeNameDisplay = row.techSupport && row.techSupport !== 'Code Name Unassigned' ? row.techSupport : 'Unassigned';
                            const officialIdDisplay = row.techSupportId || (codeNameDisplay !== 'Unassigned' ? (TSE_IDS[codeNameDisplay] || getTseCodeOnlyLabel(codeNameDisplay)) : '') || '';
                            const realNameDisplay = row.employeeName || (codeNameDisplay !== 'Unassigned' ? getTseRealName(codeNameDisplay) : '');
                            const emailDisplay = row.techSupportEmail || '';
                            const showIdOnly = roleIsMarketing(currentRole) || teCodeOnly;

                            return (
                              <>
                                <div className="h-7 w-7 rounded-lg bg-blue-50 border border-blue-200 text-[#1416c1] flex items-center justify-center font-bold text-xs shrink-0 group-hover/btn:border-[#1416c1]">
                                  {showIdOnly ? '#' : (codeNameDisplay?.charAt(0) || 'T')}
                                </div>
                                <div>
                                  {showIdOnly ? (
                                    <div className="font-bold text-[#1416c1] font-mono text-xs group-hover/btn:underline flex items-center gap-1">
                                      <span>{officialIdDisplay || 'Unassigned'}</span>
                                      <ChevronRight size={13} className="opacity-0 group-hover/btn:opacity-100 -translate-x-1 group-hover/btn:translate-x-0 transition-all text-[#1416c1]" />
                                    </div>
                                  ) : (
                                    <div>
                                      <div className="font-bold text-slate-900 group-hover/btn:text-[#1416c1] transition-colors flex items-center gap-1.5">
                                        <span>{codeNameDisplay}</span>
                                        {officialIdDisplay && (
                                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-blue-50 border border-blue-200 text-[#1416c1]">
                                            {officialIdDisplay}
                                          </span>
                                        )}
                                        <ChevronRight size={13} className="opacity-0 group-hover/btn:opacity-100 -translate-x-1 group-hover/btn:translate-x-0 transition-all text-[#1416c1]" />
                                      </div>
                                      {canViewRealName && realNameDisplay && (
                                        <div className="text-[11px] font-normal text-slate-500 mt-0.5">
                                          {realNameDisplay}
                                        </div>
                                      )}
                                      {canViewRealName && emailDisplay && (
                                        <div className="text-[10px] text-slate-400 truncate">
                                          {emailDisplay}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </>
                            );
                          })()}
                        </button>
                      </td>

                      {/* Column 3: Candidate & Recruiter */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900">{row.candidateName}</span>
                          {(row.isExternal || row.taskSource === 'external' || row.taskClassification === 'External') && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-teal-50 text-teal-700 border border-teal-300 shadow-2xs">
                              <Globe size={9} /> EXTERNAL
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                          <span className="flex items-center gap-1">
                            <Building2 size={11} className="text-slate-400" />
                            {row.company}
                          </span>
                          <span>•</span>
                          <span className={`px-1.5 rounded text-[9px] font-mono border ${typeBadgeStyles[row.techSupportType] || 'border-slate-200 text-slate-600 bg-slate-50'}`}>
                            {row.techSupportType}
                          </span>
                        </div>
                        {/* Recruiter & Team Badges */}
                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                          {(row.isExternal || row.taskSource === 'external') ? (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                              External Creator: {row.externalCreator || row.recruiterName || 'Manpatel'}
                            </span>
                          ) : (
                            <>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-purple-50 text-purple-700 border border-purple-200">
                                Recruiter: {row.recruiterName || 'Aditi Sharma'}
                              </span>
                              {row.teamName && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                  {row.teamName}
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </td>

                      {/* Column 4: Candidate Status & Overall Stars (Mirage controlled) */}
                      {candidateSagaEnabled && (
                        <td className="py-3.5 px-4">
                          {row.candidateFeedback?.submitted ? (
                            <div className="flex flex-col gap-1.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-xs">
                                  <CheckCircle2 size={11} className="text-emerald-600" />
                                  Submitted ✓
                                </span>
                                <StarDisplay score={rating.score} state={rating.state} size={14} />
                                {Number(row.candidateFeedback?.performanceRating || row.candidateFeedback?.experienceRating || 5) <= 3 && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-300">
                                    🚨 24h SLA Escalation (≤ 3★)
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => setActiveCandidateFeedback(row)}
                                  className="text-[11px] font-semibold text-[#1416c1] hover:underline flex items-center gap-1 cursor-pointer bg-blue-50/70 hover:bg-blue-100/70 px-2 py-0.5 rounded-md border border-blue-200/60"
                                >
                                  <span>View SAGA Details</span>
                                  <ChevronRight size={11} />
                                </button>
                                {rating.state === 'COMBINED' && (
                                  <span className="text-[10px] text-emerald-700 font-semibold">Combined (70/30)</span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-1">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 w-fit shadow-xs">
                                <Clock size={11} className="text-amber-600 animate-pulse" />
                                <span>Pending Candidate Feedback</span>
                              </span>
                              <span className="text-[10px] text-slate-400">
                                Awaiting candidate submission
                              </span>
                            </div>
                          )}
                        </td>
                      )}

                      {/* Column: TE Review for Candidate (upper_management, tsm, management, marketing_tl, marketing_sr) */}
                      {canViewTseReviewCol && (
                        <td className="py-3.5 px-4">
                          {row.completionRemark ? (
                            <button
                              type="button"
                              onClick={() => setActiveTseReviewModal(row)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs transition-colors cursor-pointer group shadow-2xs text-left"
                              title="Click to view TE completion remarks"
                            >
                              <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                              <span className="truncate max-w-[140px] block">
                                {row.completionRemark}
                              </span>
                              <Eye size={12} className="text-emerald-700 opacity-60 group-hover:opacity-100 shrink-0 ml-1" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setActiveTseReviewModal(row)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-500 text-[11px] font-medium transition-colors cursor-pointer"
                              title="Click to check TE review status"
                            >
                              <span className="italic">No Review Yet</span>
                              <Eye size={11} className="text-slate-400" />
                            </button>
                          )}
                        </td>
                      )}

                      {/* Column 5: Actions (Generate Link + Log TE Review) */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          {/* Generate Link Button for Marketing SR / TL */}
                          {candidateSagaEnabled && !['tsm', 'tse'].includes(currentRole) && (
                            <button
                              type="button"
                              onClick={() => handleGenerateAndCopyRowLink(row)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-sm shadow-blue-600/25 flex items-center gap-1.5 transition-all hover:scale-[1.02] active:scale-[0.98]"
                              title="Fetch details from DB and copy candidate feedback link"
                            >
                              <Link2 size={12} />
                              <span>Generate Link</span>
                            </button>
                          )}

                          {/* TE Review Button (Restricted: Marketing TL cannot log or edit reviews) */}
                          {canSubmitReview ? (
                            row.marketingReview?.reviewed ? (
                              <div className="flex items-center gap-2">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-200 hidden sm:inline-flex">
                                  <Check size={10} className="text-purple-600" />
                                  Reviewed
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleOpenMarketingReview(row)}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 transition-colors shadow-xs"
                                >
                                  Edit Review
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenMarketingReview(row)}
                                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-sm shadow-purple-600/30 flex items-center gap-1.5 transition-all hover:scale-[1.02] active:scale-[0.98]"
                              >
                                <ShieldCheck size={12} />
                                <span>Log TE Review</span>
                              </button>
                            )
                          ) : (
                            row.marketingReview?.reviewed ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                                <Check size={11} className="text-purple-600" />
                                Reviewed
                              </span>
                            ) : null
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filteredFeedbacks.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </SectionCard>

      {/* TECH SUPPORT DETAIL VIEW (Drawer / Modal) */}
      <Dialog open={!!selectedTechSupport} onOpenChange={(open) => !open && setSelectedTechSupport(null)}>
        <DialogContent className="bg-white border border-slate-200 text-slate-900 max-w-4xl max-h-[88vh] overflow-hidden flex flex-col p-0 shadow-2xl rounded-2xl">
          {/* Header */}
          <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-[#1416c1] uppercase tracking-wider">
                <UserRound size={14} />
                <span>Tech Support Detail View</span>
              </div>
              <DialogTitle className="text-2xl font-bold text-slate-900 mt-1 flex items-center gap-3">
                {(roleIsMarketing(currentRole) || teCodeOnly) ? (
                  <span className="font-mono text-[#1416c1]">{TECH_SUPPORT_TEAM.find(t => t.supportName === selectedTechSupport?.name)?.id || (teCodeOnly ? getTseCodeOnlyLabel(selectedTechSupport?.name) : selectedTechSupport?.name) || 'TE-ID'}</span>
                ) : (
                  <>
                    <span>{selectedTechSupport?.name}</span>
                    {TECH_SUPPORT_TEAM.find(t => t.supportName === selectedTechSupport?.name) && (
                      <span className="text-xs font-mono px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[#1416c1]">
                        {TECH_SUPPORT_TEAM.find(t => t.supportName === selectedTechSupport?.name)?.id}
                      </span>
                    )}
                  </>
                )}
                {drillDownAvgRating && (
                  <span className="text-xs px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 flex items-center gap-1 font-semibold">
                    <Star size={12} className="fill-amber-400 text-amber-400" />
                    {drillDownAvgRating} avg rating
                  </span>
                )}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                <span>Date: <strong className="text-slate-700">{selectedTechSupport?.date || 'All Recorded Dates'}</strong></span>
                {!roleIsMarketing(currentRole) && TECH_SUPPORT_TEAM.find(t => t.supportName === selectedTechSupport?.name) && canViewRealName && (
                  <>
                    <span>•</span>
                    <span>Employee: <strong className="text-slate-700">{TECH_SUPPORT_TEAM.find(t => t.supportName === selectedTechSupport?.name)?.employeeName}</strong></span>
                    <span>•</span>
                    <span className="text-[#1416c1] font-mono">{TECH_SUPPORT_TEAM.find(t => t.supportName === selectedTechSupport?.name)?.email}</span>
                  </>
                )}
              </DialogDescription>
            </div>

            {/* Total Candidates Handled KPI Badge */}
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 text-right shrink-0">
              <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Total Candidates Handled</div>
              <div className="text-2xl font-extrabold text-[#1416c1] mt-0.5 tabular-nums">
                {drillDownRecords.length}
              </div>
            </div>
          </div>

          {/* Body: Candidate Breakdown Table */}
          <div className="p-5 overflow-y-auto flex-1">
            <div className="rounded-xl border border-slate-200 overflow-hidden bg-white shadow-xs">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase tracking-wider text-[11px] font-bold">
                    <th className="py-3 px-4">Candidate</th>
                    <th className="py-3 px-4">Company</th>
                    <th className="py-3 px-4">Round</th>
                    <th className="py-3 px-4">Tech Support Type</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {drillDownRecords.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500">
                        No candidate sessions found for this engineer on this date.
                      </td>
                    </tr>
                  ) : (
                    drillDownRecords.map((item) => {
                      const candFeedbackSubmitted = item.candidateFeedback?.submitted;
                      const marketingReviewed = item.marketingReview?.reviewed;

                      return (
                        <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                          {/* Candidate */}
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900">{item.candidateName}</div>
                            <div className="text-[10px] text-slate-500">{item.candidateEmail}</div>
                          </td>

                          {/* Company */}
                          <td className="py-3.5 px-4 font-medium text-slate-700">
                            <div className="flex items-center gap-1.5">
                              <Building2 size={13} className="text-[#1416c1]" />
                              <span>{item.company}</span>
                            </div>
                          </td>

                          {/* Round */}
                          <td className="py-3.5 px-4 text-slate-600">
                            {item.round}
                          </td>

                          {/* Tech Support Type */}
                          <td className="py-3.5 px-4">
                            <span className={`px-2.5 py-0.5 rounded text-xs font-semibold border ${typeBadgeStyles[item.techSupportType] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                              {item.techSupportType}
                            </span>
                          </td>

                          {/* Actions */}
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {/* View Candidate Feedback Button */}
                              {candidateSagaEnabled && (
                                <button
                                  type="button"
                                  onClick={() => setActiveCandidateFeedback(item)}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                                    candFeedbackSubmitted
                                      ? 'bg-blue-50 text-[#1416c1] border-blue-200 hover:bg-blue-100'
                                      : 'bg-slate-100 text-slate-600 border-slate-200 hover:text-slate-900'
                                  }`}
                                >
                                  <span>View Candidate Feedback</span>
                                  {candFeedbackSubmitted && <Check size={12} className="text-[#1416c1]" />}
                                </button>
                              )}

                              {/* Marketing Review Button */}
                              {canSubmitReview ? (
                                <button
                                  type="button"
                                  onClick={() => handleOpenMarketingReview(item)}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                                    marketingReviewed
                                      ? 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100'
                                      : 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white border-transparent hover:from-purple-500 hover:to-indigo-500 shadow-xs'
                                  }`}
                                >
                                  <span>{marketingReviewed ? 'Edit Mkt Review' : 'Marketing Review'}</span>
                                  {marketingReviewed && <Check size={12} className="text-purple-600" />}
                                </button>
                              ) : marketingReviewed ? (
                                <span className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200 flex items-center gap-1.5">
                                  <Check size={12} className="text-purple-600" />
                                  <span>Reviewed</span>
                                </span>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
            <span className="text-xs text-slate-500">
              Showing {drillDownRecords.length} sessions for {selectedTechSupport?.name}
            </span>
            <button
              type="button"
              onClick={() => setSelectedTechSupport(null)}
              className="h-9 px-5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold transition-colors"
            >
              Close
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* CANDIDATE FEEDBACK DIALOG */}
      <Dialog open={!!activeCandidateFeedback} onOpenChange={(open) => !open && setActiveCandidateFeedback(null)}>
        <DialogContent className="bg-white border border-slate-200 text-slate-900 max-w-xl max-h-[88vh] overflow-hidden flex flex-col p-0 shadow-2xl rounded-2xl">
          <div className="p-5 border-b border-slate-200 bg-slate-50">
            <div className="flex items-center gap-2 text-xs font-bold text-[#1416c1] uppercase tracking-wider">
              <Sparkles size={14} />
              <span>Candidate Submitted Feedback</span>
            </div>
            <DialogTitle className="text-xl font-bold text-slate-900 mt-1">
              {activeCandidateFeedback?.candidateName}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 mt-0.5">
              Source: Candidate SAGA Feedback Form • {activeCandidateFeedback?.candidateFeedback?.timestamp || activeCandidateFeedback?.timestamp}
            </DialogDescription>
          </div>

          <div className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
            {activeCandidateFeedback?.candidateFeedback?.submitted ? (
              <>
                {/* Session Meta Card */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                  <div>
                    <div className="text-[10px] uppercase text-slate-500 font-bold">Candidate Email</div>
                    <div className="text-slate-800 font-semibold truncate mt-0.5">{activeCandidateFeedback.candidateEmail}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-slate-500 font-bold">Recruiter Name</div>
                    <div className="text-slate-800 font-semibold mt-0.5">{activeCandidateFeedback.recruiterName || 'Unassigned'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-slate-500 font-bold">Job Role</div>
                    <div className="text-slate-800 font-semibold mt-0.5">{activeCandidateFeedback.jobRole || 'Engineer'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-slate-500 font-bold">Company</div>
                    <div className="text-slate-800 font-semibold mt-0.5 flex items-center gap-1">
                      <Building2 size={11} className="text-[#1416c1]" />
                      {activeCandidateFeedback.company}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-slate-500 font-bold">Interview Date</div>
                    <div className="text-slate-800 font-semibold mt-0.5">{activeCandidateFeedback.date}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-slate-500 font-bold">Interview / Session Type</div>
                    <div className="text-slate-800 font-semibold mt-0.5">{activeCandidateFeedback.techSupportType} ({activeCandidateFeedback.round})</div>
                  </div>
                  <div className="col-span-2 sm:col-span-3 pt-2 mt-1 border-t border-slate-200 flex items-center justify-between">
                    <div>
                      <div className="text-[10px] uppercase text-slate-500 font-bold">Assigned Tech Support Engineer</div>
                      <div className="text-slate-900 font-bold flex items-center gap-1.5 mt-0.5">
                        <span className="text-[#1416c1]">{teCodeOnly ? (activeCandidateFeedback.techSupportId || getTseCodeOnlyLabel(activeCandidateFeedback.techSupport)) : activeCandidateFeedback.techSupport}</span>
                        {!teCodeOnly && activeCandidateFeedback.techSupportId && (
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-blue-50 text-[#1416c1] border border-blue-200">
                            {activeCandidateFeedback.techSupportId}
                          </span>
                        )}
                        {canViewRealName && activeCandidateFeedback.employeeName && (
                          <span className="text-slate-500 font-medium text-xs">({activeCandidateFeedback.employeeName})</span>
                        )}
                      </div>
                    </div>
                    {canViewRealName && activeCandidateFeedback.techSupportEmail && (
                      <div className="text-right">
                        <div className="text-[10px] uppercase text-slate-500 font-bold">Support Email</div>
                        <div className="text-[#1416c1] font-mono text-[11px] mt-0.5">{activeCandidateFeedback.techSupportEmail}</div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Ratings Breakdown */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="text-xs font-bold text-slate-800">Ratings Given by Candidate</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 rounded-lg bg-white border border-slate-200 shadow-xs">
                      <div className="text-[10px] uppercase text-slate-500 font-bold">Tech Support Performance</div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <StarDisplay
                          score={activeCandidateFeedback.candidateFeedback.performanceRating}
                          state="CANDIDATE_ONLY"
                          size={16}
                        />
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-white border border-slate-200 shadow-xs">
                      <div className="text-[10px] uppercase text-slate-500 font-bold">Overall Experience</div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <StarDisplay
                          score={activeCandidateFeedback.candidateFeedback.experienceRating}
                          state="CANDIDATE_ONLY"
                          size={16}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Feedback Comments */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <MessageSquare size={13} className="text-[#1416c1]" />
                    <span>Candidate Feedback & Comments</span>
                  </div>
                  <blockquote className="p-3 rounded-lg bg-white border-l-4 border-[#1416c1] border border-slate-200 text-slate-700 italic text-xs leading-relaxed">
                    "{activeCandidateFeedback.candidateFeedback.comments || 'No additional comments provided by candidate.'}"
                  </blockquote>
                </div>

                {/* Strict 24-Hour SLA Escalation Status Card */}
                {(() => {
                  const ratingVal = Number(activeCandidateFeedback.candidateFeedback?.performanceRating || activeCandidateFeedback.candidateFeedback?.experienceRating || 5);
                  const ticket = (slaTickets || []).find(t => t.interviewId === activeCandidateFeedback.id || t.id === activeCandidateFeedback.id);
                  if (ratingVal > 3 && !ticket) return null;

                  const createdAt = ticket?.createdAt || activeCandidateFeedback.candidateFeedback?.timestamp || activeCandidateFeedback.timestamp || new Date().toISOString();
                  const deadlineStr = ticket?.deadline || new Date(new Date(createdAt).getTime() + 24 * 60 * 60 * 1000).toISOString();
                  const deadlineDate = new Date(deadlineStr);
                  const isOverdue = ticket?.status !== 'Resolved' && (ticket?.isOverdue || deadlineDate < new Date());
                  const hoursLeft = Math.round((deadlineDate.getTime() - Date.now()) / (1000 * 60 * 60));

                  return (
                    <div className={`p-4 rounded-xl border ${isOverdue ? 'bg-rose-50 border-rose-300' : ticket?.status === 'Resolved' ? 'bg-emerald-50 border-emerald-300' : 'bg-amber-50 border-amber-300'} space-y-2.5`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <AlertCircle size={16} className={isOverdue ? 'text-rose-600' : ticket?.status === 'Resolved' ? 'text-emerald-600' : 'text-amber-600'} />
                          <span className="font-bold text-xs uppercase tracking-wide">
                            {isOverdue ? '🚨 24-Hour SLA Breached (Action Overdue)' : ticket?.status === 'Resolved' ? '✅ 24-Hour SLA Escalation Resolved' : '⏱️ Active 24-Hour SLA Escalation'}
                          </span>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${isOverdue ? 'bg-rose-600 text-white' : ticket?.status === 'Resolved' ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'}`}>
                          {ticket?.status || 'Open'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] pt-1">
                        <div>
                          <span className="text-slate-500 font-bold uppercase text-[9px] block">SLA Target</span>
                          <span className="font-semibold text-slate-800">24 Hours (Strict SLA)</span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-bold uppercase text-[9px] block">SLA Deadline</span>
                          <span className="font-semibold text-slate-800">{deadlineDate.toLocaleString()}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-bold uppercase text-[9px] block">Responsible TM</span>
                          <span className="font-semibold text-slate-800">{ticket?.responsibleTsm || 'Tech Support Manager'}</span>
                        </div>
                      </div>

                      {ticket?.actionTaken && (
                        <div className="p-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs">
                          <strong>Action Taken: </strong>{ticket.actionTaken}
                        </div>
                      )}
                      {ticket?.resolutionDetails && (
                        <div className="p-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs">
                          <strong>Resolution Details: </strong>{ticket.resolutionDetails}
                        </div>
                      )}

                      {(currentRole === 'tsm' || currentRole === 'management' || currentRole === 'upper_management') && ticket && ticket.status !== 'Resolved' && (
                        <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-xs">
                          <span className="text-slate-500 font-medium">
                            {isOverdue ? `Overdue by ${Math.abs(hoursLeft)} hours. Immediate resolution required.` : `${hoursLeft} hours remaining to resolve ticket.`}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const note = prompt('Enter resolution details:');
                              if (note) {
                                updateSlaTicket(ticket.id, { status: 'Resolved', resolutionDetails: note, actionTaken: 'Resolved by TM via Candidate SAGA modal' });
                                toast.success('SLA ticket marked as Resolved!');
                              }
                            }}
                            className="px-3 py-1 rounded-lg bg-[#1416c1] hover:bg-blue-700 text-white font-bold text-xs shadow-xs"
                          >
                            Resolve Ticket ✓
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </>
            ) : (
              <div className="py-12 text-center space-y-3">
                <div className="h-12 w-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
                  <Clock size={24} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Feedback Pending</h4>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto mt-1">
                    The candidate has not yet submitted feedback for this session through the Candidate SAGA landing page.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    submitCandidateFeedback(activeCandidateFeedback.id, {
                      performanceRating: 5.0,
                      experienceRating: 5.0,
                      comments: 'Simulated feedback submission from Candidate SAGA landing page for testing.',
                    });
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-[#1416c1] text-white font-semibold hover:bg-blue-700 text-xs shadow-md transition-colors"
                >
                  Simulate SAGA Feedback Submission
                </button>
              </div>
            )}
          </div>

          <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end">
            <button
              type="button"
              onClick={() => setActiveCandidateFeedback(null)}
              className="h-9 px-5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold transition-colors"
            >
              Close
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* MARKETING REVIEW DIALOG */}
      <Dialog open={!!activeMarketingReviewModal} onOpenChange={(open) => !open && setActiveMarketingReviewModal(null)}>
        <DialogContent className="bg-white border border-slate-200 text-slate-900 max-w-lg max-h-[88vh] overflow-hidden flex flex-col p-0 shadow-2xl rounded-2xl">
          <div className="p-5 border-b border-slate-200 bg-slate-50">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-purple-700 uppercase tracking-wider">
                <ShieldCheck size={14} />
                <span>Log TE Performance Review</span>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full font-mono bg-purple-100 text-purple-800 border border-purple-200 font-semibold">
                {ROLES[currentRole]?.label || 'Marketing'}
              </span>
            </div>
            <DialogTitle className="text-xl font-bold text-slate-900 mt-1.5 flex items-center gap-2">
              <span>Evaluating:</span>
              <span className="text-purple-700">{activeMarketingReviewModal?.techSupport}</span>
              {activeMarketingReviewModal?.techSupportId && (
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[#1416c1]">
                  {activeMarketingReviewModal?.techSupportId}
                </span>
              )}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 mt-1 flex flex-col gap-0.5">
              <div>
                Candidate: <strong className="text-slate-800">{activeMarketingReviewModal?.candidateName}</strong> • {activeMarketingReviewModal?.company} ({activeMarketingReviewModal?.techSupportType})
              </div>
              <div className="text-[11px] text-purple-800">
                Evaluator: <strong>{currentUser?.name || 'Marketing'}</strong> ({ROLES[currentRole]?.label || 'Marketing Team'})
              </div>
            </DialogDescription>
          </div>

          <div className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
            <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl text-purple-900 text-[11px] leading-relaxed">
              <strong>Evaluation Formula:</strong> When saved by Marketing TL / SR, the overall rating combines <strong>70% Candidate Feedback</strong> and <strong>30% Marketing TE Review</strong>.
            </div>

            {/* Form Fields: 1 to 5 Stars */}
            <div className="space-y-3.5 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <InteractiveStarPicker
                label="1. Technical Performance & Assistance"
                value={marketingForm.performance}
                onChange={(v) => setMarketingForm({ ...marketingForm, performance: v })}
              />
              <InteractiveStarPicker
                label="2. Professionalism & Punctuality"
                value={marketingForm.professionalism}
                onChange={(v) => setMarketingForm({ ...marketingForm, professionalism: v })}
              />
              <InteractiveStarPicker
                label="3. Technical Knowledge & Problem Solving"
                value={marketingForm.technicalKnowledge}
                onChange={(v) => setMarketingForm({ ...marketingForm, technicalKnowledge: v })}
              />
              <InteractiveStarPicker
                label="4. Communication & Candidate Handling"
                value={marketingForm.communication}
                onChange={(v) => setMarketingForm({ ...marketingForm, communication: v })}
              />
              <InteractiveStarPicker
                label="5. Overall TE Evaluation Score"
                value={marketingForm.overallRating}
                onChange={(v) => setMarketingForm({ ...marketingForm, overallRating: v })}
              />
            </div>

            {/* Comments Field */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-800">
                6. Marketing Observations & Feedback for TE (Optional)
              </label>
              <Textarea
                rows={3}
                placeholder="Enter observations on TE's support quality, candidate rapport, technical proficiency, adherence to protocol..."
                value={marketingForm.comments}
                onChange={(e) => setMarketingForm({ ...marketingForm, comments: e.target.value })}
                className="bg-white border-slate-300 text-slate-900 placeholder-slate-400 text-xs rounded-xl focus:border-purple-600 focus:ring-1 focus:ring-purple-200"
              />
            </div>
          </div>

          <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
            <div className="text-[11px] text-slate-600">
              Logging as: <span className="text-slate-900 font-bold">{currentUser?.name || 'Marketing'}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveMarketingReviewModal(null)}
                className="h-9 px-4 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveMarketingReview}
                className="h-9 px-5 rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-semibold shadow-md shadow-purple-600/30 transition-all flex items-center gap-1.5"
              >
                <ShieldCheck size={14} />
                <span>Save TE Review</span>
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* 1-CLICK GENERATED CANDIDATE LINK MODAL (Row-driven) */}
      <Dialog open={!!activeLinkModal} onOpenChange={(open) => !open && setActiveLinkModal(null)}>
        <DialogContent className="bg-white border border-slate-200 text-slate-900 max-w-lg overflow-hidden flex flex-col p-0 shadow-2xl rounded-2xl">
          {/* Header */}
          <div className="p-5 border-b border-slate-200 bg-gradient-to-r from-blue-50 via-indigo-50/50 to-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-blue-100 border border-blue-200 text-[#1416c1] flex items-center justify-center font-bold shadow-xs">
                <Link2 size={20} />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-slate-900">
                  Candidate Feedback Link Generated
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500 mt-0.5">
                  Direct link generated with assigned NetBounce recruiter & TE.
                </DialogDescription>
              </div>
            </div>
          </div>

          {/* Body */}
          {activeLinkModal && (
            <div className="p-5 space-y-4 max-h-[72vh] overflow-y-auto">
              {/* Success Notification */}
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-start gap-2.5">
                <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-xs text-emerald-800">
                    Link Generated & Copied to Clipboard!
                  </div>
                  <div className="text-[11px] text-emerald-700 mt-0.5">
                    This link can now be shared with the candidate by Marketing SR or TL.
                  </div>
                </div>
              </div>

              {/* DB Record Details Summary Card */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Session & DB Details
                </div>
                <div className="grid grid-cols-2 gap-2 text-slate-800">
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-400 block font-medium">Candidate</span>
                    <span className="font-bold text-slate-900">{activeLinkModal.record.candidateName}</span>
                    <span className="text-[10px] text-slate-500 block truncate">{activeLinkModal.record.company || 'N/A'} • {activeLinkModal.record.techSupportType || 'TQC'}</span>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-400 block font-medium">NetBounce Recruiter</span>
                    <span className="font-bold text-purple-700">{activeLinkModal.record.recruiterName || 'Aditi Sharma'}</span>
                    <span className="text-[10px] text-slate-500 block">{activeLinkModal.record.teamName || '—'}</span>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-400 block font-medium">Assigned TE</span>
                    <span className="font-bold text-[#1416c1]">{activeLinkModal.record.techSupport}</span>
                    <span className="text-[10px] font-mono text-blue-600 block">{activeLinkModal.record.techSupportId}</span>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-400 block font-medium">Submission Status</span>
                    {activeLinkModal.record.candidateFeedback?.submitted ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700 text-xs mt-0.5">
                        <CheckCircle2 size={12} className="text-emerald-600" /> Submitted ✓
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-bold text-amber-700 text-xs mt-0.5">
                        <Clock size={12} className="text-amber-600 animate-pulse" /> Pending ⏳
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Candidate Feedback URL Input with Copy */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1.5">
                  Candidate Feedback URL
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={activeLinkModal.link}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-800 select-all focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyLink(activeLinkModal.link)}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#1416c1] hover:bg-[#191bf0] text-white flex items-center gap-1.5 shrink-0 transition-colors shadow-xs"
                  >
                    <Copy size={13} />
                    <span>Copy</span>
                  </button>
                </div>
              </div>

              {/* WhatsApp / Email message snippet */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span>Ready-to-Send Message</span>
                  <button
                    type="button"
                    onClick={() => {
                      const roleSuffix = activeLinkModal.record.jobRole ? ` for the position of ${activeLinkModal.record.jobRole}` : '';
                      const msg = `Hi ${activeLinkModal.record.candidateName}, please share your valuable feedback for your technical session${roleSuffix} with ${activeLinkModal.record.techSupport} (${activeLinkModal.record.techSupportId}) from NetBounce:\n${activeLinkModal.link}`;
                      handleCopyLink(msg);
                    }}
                    className="text-xs font-semibold text-[#1416c1] hover:underline flex items-center gap-1"
                  >
                    <Copy size={11} /> Copy Message
                  </button>
                </div>
                <div className="p-3 rounded-lg bg-white border border-slate-200 text-xs text-slate-700 leading-relaxed font-mono text-[11px]">
                  Hi {activeLinkModal.record.candidateName}, please share your valuable feedback for your technical session{activeLinkModal.record.jobRole ? ` for ${activeLinkModal.record.jobRole}` : ''} with {activeLinkModal.record.techSupport} ({activeLinkModal.record.techSupportId}):<br />
                  <span className="text-[#1416c1] break-all">{activeLinkModal.link}</span>
                </div>
              </div>

              {/* Action Links */}
              <div className="flex items-center justify-between pt-2">
                <a
                  href={activeLinkModal.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-[#1416c1] hover:underline flex items-center gap-1"
                >
                  <ExternalLink size={12} />
                  <span>Open & Test Candidate View</span>
                </a>
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setActiveLinkModal(null)}
              className="h-9 px-5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold transition-colors"
            >
              Close
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* TE Review for Candidate Modal */}
      <Dialog open={!!activeTseReviewModal} onOpenChange={(open) => !open && setActiveTseReviewModal(null)}>
        <DialogContent className="sm:max-w-md bg-white text-slate-900 border border-slate-200 p-0 overflow-hidden shadow-2xl">
          <DialogHeader className="p-5 border-b border-slate-100 bg-slate-50/80">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700">
                <CheckCircle2 size={18} />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-slate-900">
                  TE Review for {activeTseReviewModal?.candidateName}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500 mt-0.5">
                  {activeTseReviewModal?.company} • {activeTseReviewModal?.jobRole}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="p-5 space-y-4">
            {/* TE & Session Info */}
            <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Assigned TE</span>
                <span className="font-bold text-slate-900 text-xs">
                  {activeTseReviewModal?.techSupport}
                  {canViewRealName && activeTseReviewModal?.employeeName && activeTseReviewModal.employeeName !== activeTseReviewModal.techSupport && (
                    <span className="text-slate-500 font-normal ml-1">({activeTseReviewModal.employeeName})</span>
                  )}
                </span>
                <span className="text-[10px] text-blue-600 font-mono block">
                  {activeTseReviewModal?.techSupportId || 'TE-ID'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Session Date</span>
                <span className="font-bold text-slate-900 text-xs font-mono">
                  {activeTseReviewModal?.date || '—'}
                </span>
                <span className="text-[10px] text-slate-500 block font-medium">
                  Type: {activeTseReviewModal?.techSupportType || 'Interview'}
                </span>
              </div>
            </div>

            {/* TE Completion Remarks Body */}
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5 flex items-center gap-1.5">
                <MessageSquare size={13} className="text-emerald-600" />
                TE Completion Remarks (Evaluation)
              </div>
              {activeTseReviewModal?.completionRemark ? (
                <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-emerald-950 text-xs leading-relaxed font-medium whitespace-pre-wrap">
                  {activeTseReviewModal.completionRemark}
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500 italic">
                  No completion remarks submitted by TE for this candidate yet.
                </div>
              )}
            </div>

            {/* Candidate Feedback snippet if available */}
            {candidateSagaEnabled && activeTseReviewModal?.candidateFeedback?.submitted && (
              <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200 text-xs space-y-1">
                <div className="font-bold text-blue-900 text-[11px] flex items-center justify-between">
                  <span>Candidate Rating:</span>
                  <span className="text-amber-600 font-extrabold">
                    ⭐ {activeTseReviewModal.candidateFeedback.experienceRating || activeTseReviewModal.candidateFeedback.performanceRating || 5} / 5
                  </span>
                </div>
                {activeTseReviewModal.candidateFeedback.comments && (
                  <p className="text-slate-700 text-[11px] italic">
                    "{activeTseReviewModal.candidateFeedback.comments}"
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
            <button
              type="button"
              onClick={() => setActiveTseReviewModal(null)}
              className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold rounded-lg transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
