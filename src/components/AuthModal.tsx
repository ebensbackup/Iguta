import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import { Eye, EyeOff, LogIn, MailCheck, UserPlus, X } from 'lucide-react';
import {
  formatAuthError,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase';
import { playSoundEffect } from '../utils/soundEffects';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  defaultMode?: 'signup' | 'signin';
  onAuthSuccess?: (message?: string) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  defaultMode = 'signup',
  onAuthSuccess,
}) => {
  const [mode, setMode] = useState<'signup' | 'signin' | 'reset'>(defaultMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isNative = (() => {
    try {
      return typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform();
    } catch {
      return false;
    }
  })();

  useEffect(() => {
    if (open) {
      setMode(defaultMode);
      setError(null);
      setNotice(null);
      setShowPassword(false);
    }
  }, [open, defaultMode]);

  if (!open || typeof document === 'undefined') return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }

    if (mode === 'reset') {
      setBusy(true);
      try {
        await sendPasswordReset(email);
        playSoundEffect('correct');
        setNotice(`Password reset link sent to ${email.trim()}. Check your inbox.`);
      } catch (err) {
        playSoundEffect('wrong');
        setError(formatAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        if (!displayName.trim()) {
          setError('Please enter your name or nickname.');
          setBusy(false);
          return;
        }
        const res = await signUpWithEmail(displayName, email, password);
        playSoundEffect('complete');
        onAuthSuccess?.(
          res.verificationSent
            ? `Account created! Check ${email.trim()} for your verification link to sync cloud progress.`
            : 'Account created! Your progress is saved locally and ready to verify.',
        );
        onClose();
      } else {
        await signInWithEmail(email, password);
        playSoundEffect('correct');
        onAuthSuccess?.();
        onClose();
      }
    } catch (err) {
      playSoundEffect('wrong');
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      playSoundEffect('correct');
      onAuthSuccess?.();
      onClose();
    } catch (err) {
      playSoundEffect('wrong');
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white border border-[#D9E2DB] p-6 sm:p-7 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2
              id="auth-modal-title"
              className="font-display text-xl font-extrabold text-[#142119]"
            >
              {mode === 'signup'
                ? 'Create Learner Account'
                : mode === 'signin'
                  ? 'Sign In to Iguta Path'
                  : 'Reset Password'}
            </h2>
            <p className="text-xs text-[#4F6356] mt-0.5">
              Save XP, daily streaks, and mastered words across your devices.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-1.5 rounded-lg text-[#4F6356] hover:bg-[#F6F8F6] hover:text-[#142119] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div
          role="tablist"
          aria-label="Account mode"
          className="grid grid-cols-2 gap-1 rounded-xl bg-[#F6F8F6] p-1 border border-[#D9E2DB] mb-4"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => {
              playSoundEffect('tap');
              setMode('signup');
              setError(null);
              setNotice(null);
            }}
            className={`py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              mode === 'signup'
                ? 'bg-white text-[#15803D] border border-[#D9E2DB]'
                : 'text-[#4F6356] hover:text-[#142119]'
            }`}
          >
            Create Account
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signin' || mode === 'reset'}
            onClick={() => {
              playSoundEffect('tap');
              setMode('signin');
              setError(null);
              setNotice(null);
            }}
            className={`py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              mode === 'signin' || mode === 'reset'
                ? 'bg-white text-[#15803D] border border-[#D9E2DB]'
                : 'text-[#4F6356] hover:text-[#142119]'
            }`}
          >
            Sign In
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-[#FDF2F3] border border-[#C81E2B]/30 px-3.5 py-2.5 text-xs font-medium text-[#9F1220]">
            {error}
          </div>
        )}
        {notice && (
          <div className="mb-4 rounded-xl bg-[#EBF5EE] border border-[#15803D]/30 px-3.5 py-2.5 text-xs font-medium text-[#14532D] flex items-start gap-2">
            <MailCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'signup' && (
            <div>
              <label
                htmlFor="auth-display-name"
                className="block text-xs font-semibold text-[#142119] mb-1"
              >
                Your Name *
              </label>
              <input
                id="auth-display-name"
                type="text"
                required
                maxLength={48}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Bulus D."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-xs font-semibold text-[#142119] mb-1"
            >
              Email Address *
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-semibold text-[#142119]"
                >
                  Password *
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setError(null);
                      setNotice(null);
                    }}
                    className="text-[11px] font-semibold text-[#15803D] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#4F6356] hover:text-[#142119] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#15803D] border-b-4 border-[#14532D] px-4 py-3 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-50 cursor-pointer active:translate-y-[1px]"
          >
            {mode === 'signup' ? (
              <>
                <UserPlus className="w-4 h-4" />
                {busy ? 'Creating Account...' : 'Create Account'}
              </>
            ) : mode === 'signin' ? (
              <>
                <LogIn className="w-4 h-4" />
                {busy ? 'Signing In...' : 'Sign In'}
              </>
            ) : (
              <>{busy ? 'Sending...' : 'Send Password Reset Link'}</>
            )}
          </button>

          {mode === 'reset' && (
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
              }}
              className="w-full text-center text-xs font-semibold text-[#4F6356] hover:text-[#142119] cursor-pointer"
            >
              Back to Sign In
            </button>
          )}
        </form>

        {!isNative && (
          <>
            <div className="my-4 flex items-center gap-3 text-[11px] text-[#4F6356]">
              <div className="h-px flex-1 bg-[#E5ECE6]" />
              <span>or</span>
              <div className="h-px flex-1 bg-[#E5ECE6]" />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white border border-[#D9E2DB] border-b-2 px-4 py-2.5 text-xs font-semibold text-[#142119] hover:bg-[#F6F8F6] disabled:opacity-50 cursor-pointer"
            >
              Continue with Google
            </button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
};
