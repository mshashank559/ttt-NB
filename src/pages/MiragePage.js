import React, { useEffect, useState, useCallback } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock, Eye, EyeOff, RefreshCw, History, CheckCircle2, XCircle, Clock } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PageHeader, SectionCard } from '../components/common';
import { Switch } from '../components/ui/switch';
import { ROLES } from '../data/mockData';

const ACTION_LABELS = {
  TRIGGER_VERIFIED: 'Layer 1 AI Trigger Verified',
  UNLOCK_SUCCESS: 'Mirage Unlocked',
  UNLOCK_FAILED: 'Failed Password Attempt',
  UNLOCK_DENIED: 'Unauthorized Access Denied',
  UNLOCK_RATE_LIMITED: 'Rate Limit Triggered',
  MIRAGE_LOCKED: 'Mirage Manually Locked',
  SESSION_EXPIRED: 'Session Expired (Inactivity)',
  CANDIDATE_SAGA_ENABLED: 'Mirage Mode Switched OFF (Normal)',
  CANDIDATE_SAGA_DISABLED: 'Mirage Mode Switched ON (Stealth)',
};

export default function MiragePage() {
  const {
    currentRole,
    isMirageAuthorized,
    mirageUnlocked,
    mirageSessionExpiresAt,
    candidateSagaEnabled,
    toggleCandidateSaga,
    lockMirage,
    fetchMirageAuditLogs,
  } = useApp();
  const navigate = useNavigate();

  const [isToggling, setIsToggling] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [remainingMins, setRemainingMins] = useState(20);

  const loadAuditLogs = useCallback(async () => {
    setLoadingLogs(true);
    const logs = await fetchMirageAuditLogs();
    setAuditLogs(logs);
    setLoadingLogs(false);
  }, [fetchMirageAuditLogs]);

  useEffect(() => {
    if (mirageUnlocked && isMirageAuthorized) {
      loadAuditLogs();
    }
  }, [mirageUnlocked, isMirageAuthorized, loadAuditLogs]);

  useEffect(() => {
    if (!mirageSessionExpiresAt) return;
    const updateRemaining = () => {
      const diff = Math.max(0, Math.ceil((mirageSessionExpiresAt - Date.now()) / 60000));
      setRemainingMins(diff);
    };
    updateRemaining();
    const timer = setInterval(updateRemaining, 15000);
    return () => clearInterval(timer);
  }, [mirageSessionExpiresAt]);

  if (!isMirageAuthorized || !mirageUnlocked) {
    return <Navigate to="/dashboard" replace />;
  }

  const mirageActive = !candidateSagaEnabled;

  const handleToggle = async (checked) => {
    if (isToggling) return;
    setIsToggling(true);
    // Mirage ON (checked=true) => candidate_saga_enabled=false (Stealth Active)
    // Mirage OFF (checked=false) => candidate_saga_enabled=true (Normal Mode)
    await toggleCandidateSaga(!checked);
    await loadAuditLogs();
    setIsToggling(false);
  };

  const handleManualLock = async () => {
    await lockMirage();
    navigate('/dashboard', { replace: true });
  };

  return (
    <div className="space-y-6" data-testid="mirage-control-panel">
      <PageHeader
        title="MIRAGE"
        subtitle="Centralized global visibility control and security audit desk."
        actions={
          <button
            type="button"
            onClick={handleManualLock}
            data-testid="mirage-lock-session-btn"
            className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer transition-colors"
          >
            <Lock size={13} />
            <span>Lock Mirage</span>
          </button>
        }
      />

      {/* Session Security Banner */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-50 via-indigo-50/60 to-slate-50 border border-blue-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#0B1EE6] text-white flex items-center justify-center shadow-sm shrink-0">
            <ShieldCheck size={20} />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span>Mirage Security Session Active</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                Verified
              </span>
            </div>
            <div className="text-xs text-slate-600 mt-0.5">
              Authorized Role: <strong>{ROLES[currentRole]?.label || currentRole}</strong> • Auto-locks after {remainingMins} min inactivity without altering Candidate Saga state.
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <Clock size={14} className="text-blue-600" />
          <span>Auto-lock hides panel only</span>
        </div>
      </div>

      {/* Feature Control Card: Candidate Saga */}
      <SectionCard
        title="Global Feature Control"
        subtitle="Changes propagate immediately in real time across all dashboards without page refresh. Zero data is ever deleted."
      >
        <div
          data-testid="mirage-feature-card-candidate-saga"
          className={`p-5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            mirageActive
              ? 'bg-amber-50/50 border-amber-300'
              : 'bg-emerald-50/40 border-emerald-200'
          }`}
        >
          <div className="flex items-start gap-3.5">
            <div
              className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 border ${
                mirageActive
                  ? 'bg-amber-100 text-amber-800 border-amber-300'
                  : 'bg-emerald-100 text-emerald-700 border-emerald-200'
              }`}
            >
              {mirageActive ? <EyeOff size={20} /> : <Eye size={20} />}
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-base font-bold text-slate-900">Mirage Mode (Global Masking &amp; Candidate Saga)</h3>
                <span
                  data-testid="mirage-saga-status-badge"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    mirageActive
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      mirageActive ? 'bg-amber-600 animate-pulse' : 'bg-emerald-600'
                    }`}
                  />
                  {mirageActive ? 'ON — STEALTH ACTIVE' : 'OFF — NORMAL MODE'}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
                Turn ON to globally hide Feedback, Analytics, Stars, Remarks, and Company Names and display &ldquo;Mock Interview&rdquo; across the app. Turn OFF anytime to restore everything back to normal without losing any data.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-center shrink-0 bg-white px-4 py-2.5 rounded-xl border border-slate-200 shadow-2xs">
            <span className={`text-xs font-bold ${!mirageActive ? 'text-emerald-700' : 'text-slate-400'}`}>
              OFF
            </span>
            <Switch
              checked={mirageActive}
              onCheckedChange={handleToggle}
              disabled={isToggling}
              data-testid="mirage-candidate-saga-toggle"
            />
            <span className={`text-xs font-bold ${mirageActive ? 'text-amber-700' : 'text-slate-400'}`}>
              ON
            </span>
          </div>
        </div>
      </SectionCard>

      {/* Mirage Security Audit Logs */}
      <SectionCard
        title="Security Audit Logs"
        subtitle="Immutable record of Mirage access and Candidate Saga state changes."
        actions={
          <button
            type="button"
            onClick={loadAuditLogs}
            disabled={loadingLogs}
            className="h-8 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold border border-slate-200 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw size={12} className={loadingLogs ? 'animate-spin' : ''} />
            <span>Refresh Logs</span>
          </button>
        }
      >
        {auditLogs.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            <History size={24} className="mx-auto mb-2 text-slate-300" />
            No audit events recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5 md:-mx-6">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-y border-slate-200 text-[11px] uppercase tracking-wider text-slate-600 font-semibold">
                <tr>
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">User</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4">Operation</th>
                  <th className="py-2.5 px-4">State Change</th>
                  <th className="py-2.5 px-4">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log, idx) => (
                  <tr key={log._id || idx} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">
                      {log.actorName || log.actorId || 'System'}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        {ROLES[log.actorRole]?.label || log.actorRole || '—'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-800">
                      {ACTION_LABELS[log.action] || log.action}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px]">
                      {typeof log.previousState === 'boolean' || typeof log.newState === 'boolean' ? (
                        <span className="text-slate-700">
                          {!log.previousState ? 'ON' : 'OFF'} → <strong>{!log.newState ? 'ON' : 'OFF'}</strong>
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4">
                      {log.success ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                          <CheckCircle2 size={12} /> Success
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                          <XCircle size={12} /> Denied
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
