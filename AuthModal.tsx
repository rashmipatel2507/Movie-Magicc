import React, { useEffect, useState } from 'react';
import { KeyRound, Lock, Mail, Phone, ShieldCheck, User, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { AuthUser } from '../types/cinema';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (token: string, user: AuthUser) => void;
}

type AuthTab = 'login' | 'register' | 'forgot' | 'admin';

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onAuthSuccess }) => {
  const [tab, setTab] = useState<AuthTab>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Customer Login
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Customer Register
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');

  // Forgot Password
  const [forgotStep, setForgotStep] = useState<'request' | 'reset'>('request');
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Admin Portal
  const [adminConfigured, setAdminConfigured] = useState<boolean>(true);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirm, setAdminConfirm] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setInfo('');
    apiFetch<{ configured: boolean; adminEmailHint: string }>('/api/auth/admin-status')
      .then((res) => {
        setAdminConfigured(res.configured);
        if (!adminEmail) {
          setAdminEmail(res.adminEmailHint);
        }
      })
      .catch(() => {});
  }, [isOpen]);

  if (!isOpen) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      onAuthSuccess(res.token, res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: regName,
          email: regEmail,
          phone: regPhone,
          password: regPassword,
          confirmPassword: regConfirm,
        }),
      });
      onAuthSuccess(res.token, res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string; previewCode?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
      });
      setInfo(
        res.previewCode
          ? `${res.message} Preview reset code: ${res.previewCode}`
          : res.message
      );
      setForgotStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: forgotEmail,
          resetCode,
          newPassword,
          confirmPassword: confirmNewPassword,
        }),
      });
      setInfo(res.message);
      setForgotStep('request');
      setTab('login');
      setLoginEmail(forgotEmail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = adminConfigured ? '/api/auth/admin/login' : '/api/auth/admin/setup';
      const payload = adminConfigured
        ? { email: adminEmail, password: adminPassword }
        : { email: adminEmail, password: adminPassword, confirmPassword: adminConfirm };

      const res = await apiFetch<{ token: string; user: AuthUser }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onAuthSuccess(res.token, res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#190C06]/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Account authentication"
    >
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-[#C88A3B]/60 bg-[#FAF4E8] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between bg-[#26140C] px-6 py-4 text-[#FAF4E8]">
          <div>
            <h2 className="font-serif-display text-xl font-bold">
              {tab === 'admin' ? 'Administrator Portal' : 'MovieBook Account'}
            </h2>
            <p className="text-xs text-[#DFB16B]">
              {tab === 'admin'
                ? 'Single authorized admin access only'
                : 'Sign in or create a customer account'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full p-1.5 text-[#EAD8BE] hover:bg-[#3F2316]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Role / Flow Tabs */}
        <div className="grid grid-cols-3 border-b border-[#DFC9A8] bg-[#EFE2CA] text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError('');
              setInfo('');
            }}
            className={`py-3 transition-colors ${
              tab === 'login' || tab === 'forgot'
                ? 'border-b-2 border-[#3A2014] bg-[#FAF4E8] text-[#2C1810]'
                : 'text-[#6B4A35] hover:text-[#2C1810]'
            }`}
          >
            Customer Login
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError('');
              setInfo('');
            }}
            className={`py-3 transition-colors ${
              tab === 'register'
                ? 'border-b-2 border-[#3A2014] bg-[#FAF4E8] text-[#2C1810]'
                : 'text-[#6B4A35] hover:text-[#2C1810]'
            }`}
          >
            Register
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('admin');
              setError('');
              setInfo('');
            }}
            className={`flex items-center justify-center gap-1 py-3 transition-colors ${
              tab === 'admin'
                ? 'border-b-2 border-[#3A2014] bg-[#FAF4E8] text-[#2C1810]'
                : 'text-[#6B4A35] hover:text-[#2C1810]'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#9C6226]" />
            <span>Admin</span>
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div role="alert" className="mb-4 rounded-xl border border-[#B44A2B]/40 bg-[#FBEAE3] px-3.5 py-2.5 text-xs font-medium text-[#7D2812]">
              {error}
            </div>
          )}
          {info && (
            <div className="mb-4 rounded-xl border border-[#C88A3B]/50 bg-[#F4E7CF] px-3.5 py-2.5 text-xs font-medium text-[#3A2014]">
              {info}
            </div>
          )}

          {tab === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#4A2E20]">Email Address</label>
                <div className="relative mt-1">
                  <Mail className="absolute top-3 left-3.5 h-4 w-4 text-[#8A6B54]" />
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 py-2.5 pr-4 pl-10 text-sm text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A2E20]">Password</label>
                <div className="relative mt-1">
                  <Lock className="absolute top-3 left-3.5 h-4 w-4 text-[#8A6B54]" />
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 py-2.5 pr-4 pl-10 text-sm text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setTab('forgot');
                    setForgotStep('request');
                    setForgotEmail(loginEmail);
                    setError('');
                  }}
                  className="font-semibold text-[#8C521E] hover:underline"
                >
                  Forgot Password?
                </button>
                <button
                  type="button"
                  onClick={() => setTab('register')}
                  className="font-semibold text-[#3A2014] hover:underline"
                >
                  New customer? Register
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-full bg-[#3A2014] py-3 text-sm font-semibold text-[#FAF4E8] transition-colors hover:bg-[#C88A3B] hover:text-[#24120B] disabled:opacity-60"
              >
                {loading ? 'Signing In...' : 'Sign In'}
              </button>
            </form>
          )}

          {tab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#4A2E20]">Full Name</label>
                <div className="relative mt-1">
                  <User className="absolute top-3 left-3.5 h-4 w-4 text-[#8A6B54]" />
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Aarav Sharma"
                    className="w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 py-2.5 pr-4 pl-10 text-sm text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#4A2E20]">Email Address</label>
                  <div className="relative mt-1">
                    <Mail className="absolute top-3 left-3.5 h-4 w-4 text-[#8A6B54]" />
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 py-2.5 pr-3 pl-10 text-sm text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A2E20]">Phone Number</label>
                  <div className="relative mt-1">
                    <Phone className="absolute top-3 left-3.5 h-4 w-4 text-[#8A6B54]" />
                    <input
                      type="tel"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 py-2.5 pr-3 pl-10 text-sm text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A2E20]">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3.5 py-2.5 text-sm text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A2E20]">Confirm Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regConfirm}
                  onChange={(e) => setRegConfirm(e.target.value)}
                  placeholder="Re-enter password"
                  className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3.5 py-2.5 text-sm text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-full bg-[#3A2014] py-3 text-sm font-semibold text-[#FAF4E8] transition-colors hover:bg-[#C88A3B] hover:text-[#24120B] disabled:opacity-60"
              >
                {loading ? 'Creating Account...' : 'Create Customer Account'}
              </button>
            </form>
          )}

          {tab === 'forgot' && (
            <div className="space-y-4">
              {forgotStep === 'request' ? (
                <form onSubmit={handleForgotRequest} className="space-y-4">
                  <p className="text-xs leading-relaxed text-[#5B3C2B]">
                    Enter your registered customer email address to receive a 6-digit password reset verification code.
                  </p>
                  <div>
                    <label className="block text-xs font-semibold text-[#4A2E20]">Registered Email</label>
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3.5 py-2.5 text-sm text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-full bg-[#3A2014] py-3 text-sm font-semibold text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B]"
                  >
                    {loading ? 'Sending Code...' : 'Send Reset Code'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResetPassword} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#4A2E20]">6-Digit Reset Code</label>
                    <div className="relative mt-1">
                      <KeyRound className="absolute top-3 left-3.5 h-4 w-4 text-[#8A6B54]" />
                      <input
                        type="text"
                        required
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value)}
                        placeholder="123456"
                        className="font-mono-ticket w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 py-2.5 pr-4 pl-10 text-sm text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4A2E20]">New Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3.5 py-2.5 text-sm text-[#2C1810]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4A2E20]">Confirm New Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3.5 py-2.5 text-sm text-[#2C1810]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-full bg-[#3A2014] py-3 text-sm font-semibold text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B]"
                  >
                    {loading ? 'Updating Password...' : 'Reset Password'}
                  </button>
                </form>
              )}
              <button
                type="button"
                onClick={() => setTab('login')}
                className="w-full text-center text-xs font-semibold text-[#6B4A35] hover:text-[#2C1810]"
              >
                Back to Customer Login
              </button>
            </div>
          )}

          {tab === 'admin' && (
            <form onSubmit={handleAdminSubmit} className="space-y-4">
              <div className="rounded-xl border border-[#C88A3B]/40 bg-[#EFE2CA]/80 p-3 text-xs text-[#4A2E20]">
                {adminConfigured ? (
                  <p>Sign in with the single authorized MovieBook administrator credentials.</p>
                ) : (
                  <p>
                    <strong>First-Run Admin Setup:</strong> No <code>ADMIN_PASSWORD</code> environment secret is set yet. Claim the single administrator password now to lock and secure the Admin Dashboard.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A2E20]">Admin Email</label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3.5 py-2.5 text-sm text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A2E20]">
                  {adminConfigured ? 'Admin Password' : 'Choose Admin Password (min 8 chars)'}
                </label>
                <input
                  type="password"
                  required
                  minLength={adminConfigured ? 1 : 8}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3.5 py-2.5 text-sm text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
                />
              </div>

              {!adminConfigured && (
                <div>
                  <label className="block text-xs font-semibold text-[#4A2E20]">Confirm Admin Password</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={adminConfirm}
                    onChange={(e) => setAdminConfirm(e.target.value)}
                    placeholder="••••••••"
                    className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3.5 py-2.5 text-sm text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#26140C] py-3 text-sm font-semibold text-[#DFB16B] transition-colors hover:bg-[#3A2014] disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>
                  {loading
                    ? 'Verifying...'
                    : adminConfigured
                      ? 'Sign In to Admin Dashboard'
                      : 'Claim & Activate Admin Account'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
