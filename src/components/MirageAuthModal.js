import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, Eye, EyeOff, Lock, KeyRound } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';

export default function MirageAuthModal() {
  const { mirageModalOpen, setMirageModalOpen, unlockMirage, isMirageAuthorized } = useApp();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (mirageModalOpen) {
      setPassword('');
      setShowPassword(false);
      setErrorMsg('');
      setIsSubmitting(false);
    }
  }, [mirageModalOpen]);

  if (!isMirageAuthorized) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password.trim()) {
      setErrorMsg('Please enter your secondary security password.');
      return;
    }

    setErrorMsg('');
    setIsSubmitting(true);
    const res = await unlockMirage(password.trim());
    setIsSubmitting(false);

    if (res?.ok) {
      setPassword('');
      navigate('/mirage');
    } else {
      setErrorMsg(res?.error || 'Access denied. Invalid secondary security password.');
    }
  };

  const handleCancel = () => {
    setPassword('');
    setErrorMsg('');
    setMirageModalOpen(false);
  };

  return (
    <Dialog open={mirageModalOpen} onOpenChange={(open) => { if (!open) handleCancel(); }}>
      <DialogContent
        className="max-w-md bg-white border border-slate-200 text-slate-900 rounded-2xl shadow-2xl p-6"
        data-testid="mirage-security-modal"
      >
        <DialogHeader className="pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-[#0B1EE6] to-[#1416c1] text-white flex items-center justify-center shadow-md shadow-blue-900/20 shrink-0">
              <ShieldAlert size={20} />
            </div>
            <div>
              <DialogTitle className="text-base font-extrabold tracking-tight text-slate-900">
                MIRAGE SECURITY VERIFICATION
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 mt-0.5">
                Enter your secondary security password to access Mirage.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Secondary Security Password
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <KeyRound size={15} />
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="Enter secondary password"
                autoFocus
                autoComplete="off"
                data-testid="mirage-password-input"
                className="w-full h-10 pl-9 pr-16 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-sm focus:border-[#0B1EE6] focus:ring-2 focus:ring-[#0B1EE6]/15 outline-none transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(prev => !prev)}
                data-testid="mirage-toggle-password"
                className="absolute inset-y-0 right-0 px-3 flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                <span>{showPassword ? 'Hide' : 'Show'}</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              data-testid="mirage-auth-error"
              className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2"
            >
              <Lock size={13} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleCancel}
              data-testid="mirage-cancel-btn"
              className="h-9 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              data-testid="mirage-unlock-btn"
              className="h-9 px-5 rounded-xl bg-[#0B1EE6] hover:bg-[#1416c1] disabled:opacity-60 text-white text-xs font-bold shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Lock size={13} />
              <span>{isSubmitting ? 'Verifying...' : 'Unlock Mirage'}</span>
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
