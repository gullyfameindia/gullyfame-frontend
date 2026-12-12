'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogIn, Mail, Lock, KeyRound, Trophy, ShieldCheck, Banknote } from 'lucide-react';
import { loginAdmin, verifyAdminLogin } from '@/lib/authApi';
import PasswordVisibilityButton from '@/components/PasswordVisibilityButton';
import { notify } from '@/components/Feedback';
import ForgotPasswordForm from '@/components/ForgotPasswordForm';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  // Second step when the server asks for the emailed code (A6).
  const [txnId, setTxnId] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!email || !password) {
      notify.error('Please enter email and password');
      return;
    }

    setIsLoading(true);
    try {
      const result = await loginAdmin(email, password);
      if (!result.success) {
        notify.error(result.message || 'Login failed. Please check your credentials.');
        return;
      }
      if (result.data?.otpRequired && result.data.txnId) {
        setTxnId(result.data.txnId);
        setSentTo(result.data.email || 'your email');
        setCode('');
        return;
      }
      router.replace('/');
    } catch (err: any) {
      console.error('Unexpected login error:', err?.message || err);
      notify.error('Unexpected error during login. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txnId || !/^\d{6}$/.test(code.trim())) {
      notify.error('Enter the 6-digit code from the email');
      return;
    }
    setIsLoading(true);
    try {
      const result = await verifyAdminLogin(txnId, code);
      if (!result.success) {
        notify.error(result.message || 'That code did not work. Please try again.');
        return;
      }
      router.replace('/');
    } finally {
      setIsLoading(false);
    }
  };

  const backToPassword = () => {
    setTxnId(null);
    setCode('');
  };

  return (
    <div className="relative flex min-h-screen bg-app-bg">
      {/* Brand panel (large screens) */}
      <aside className="relative hidden w-[46%] max-w-[640px] flex-col justify-between overflow-hidden border-r border-app-border bg-gradient-to-br from-[#1f1709] via-[#100f0e] to-app-bg p-12 lg:flex">
        <div aria-hidden className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_left,black_20%,transparent_70%)]" />
        <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-[420px] w-[420px] rounded-full bg-primary-500/25 blur-[120px]" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 right-0 h-[300px] w-[300px] rounded-full bg-primary-700/10 blur-[100px]" />

        <div className="relative flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/icon-192.png" alt="" className="h-11 w-11 rounded-xl object-cover" />
          <div className="leading-tight">
            <p className="text-lg font-semibold tracking-tight text-gray-900">
              Gully<span className="text-primary-500">Fame</span>
            </p>
            <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-gray-500">Control center</p>
          </div>
        </div>

        <div className="relative max-w-md">
          <h2 className="text-[34px] font-semibold leading-[1.15] tracking-tight text-gray-900 text-balance">
            Run every battle, payout and report from <span className="text-primary-500">one place</span>.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-gray-500">
            The private console for the Gully Fame team and sponsors.
          </p>
          <ul className="mt-8 space-y-3">
            {[
              { icon: Trophy, text: 'Create, approve and track competitions' },
              { icon: Banknote, text: 'Review withdrawals and coin movement' },
              { icon: ShieldCheck, text: 'Moderate reports and keep the community safe' },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-gray-700">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-500/15 text-primary-400 ring-1 ring-inset ring-primary-500/25">
                  <Icon className="h-4 w-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-gray-500">© {new Date().getFullYear()} Gully Fame India</p>
      </aside>

      {/* Form */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-10">
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-[-15%] h-[420px] w-[620px] -translate-x-1/2 rounded-full bg-primary-500/10 blur-[120px] lg:hidden" />
      <div className="relative w-full max-w-[400px] animate-fade-in">
        <div className="mb-7 text-center lg:text-left">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo.png" alt="Gully Fame India" className="mx-auto mb-5 h-20 w-auto lg:hidden" />
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
            {forgotOpen ? 'Reset your password' : txnId ? 'Check your email' : 'Welcome back'}
          </h1>
          <p className="mt-1.5 text-sm text-gray-500">
            {forgotOpen
              ? 'We will email you a code to confirm it is you.'
              : txnId
                ? 'One more step to keep your account safe.'
                : 'Sign in to the Gully Fame admin and sponsor console.'}
          </p>
        </div>
      <div className="rounded-2xl border border-app-border bg-app-surface/90 bg-gradient-to-b from-white/[0.03] to-transparent p-7 shadow-pop backdrop-blur">

        {forgotOpen ? (
          <ForgotPasswordForm
            initialEmail={email}
            onDone={(resetEmail) => {
              setForgotOpen(false);
              if (resetEmail) {
                setEmail(resetEmail);
                setPassword('');
              }
            }}
          />
        ) : txnId ? (
          <form onSubmit={handleVerify} className="space-y-5">
            <p className="text-sm text-gray-500">
              We emailed a 6-digit login code to <span className="font-medium text-gray-700">{sentTo}</span>. It expires in 10 minutes.
            </p>
            <div>
              <label htmlFor="login-code" className="label">Login code</label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-gray-400" />
                <input
                  id="login-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  className="w-full rounded-lg border py-3 pl-10 pr-4 text-lg font-semibold tracking-[0.5em] tabular-nums"
                  placeholder="123456"
                  autoFocus
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="btn btn-primary w-full py-2.5 font-semibold"
            >
              <LogIn className="h-4 w-4" />
              <span>{isLoading ? 'Checking...' : 'Verify and log in'}</span>
            </button>
            <button type="button" onClick={backToPassword} className="w-full text-sm text-gray-500 hover:text-gray-700">
              Back (send a new code)
            </button>
          </form>
        ) : (
        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="label">Email</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-gray-400" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border py-2.5 pl-10 pr-4 text-sm"
                placeholder="admin@gullyfame.com"
                autoComplete="username"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="label">Password</label>
              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="mb-1.5 text-xs font-medium text-primary-500 hover:text-primary-400"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-gray-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border py-2.5 pl-10 pr-10 text-sm"
                placeholder="••••••••"
                autoComplete="current-password"
              />
              <PasswordVisibilityButton visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="btn btn-primary w-full py-2.5 font-semibold"
          >
            <LogIn className="h-4 w-4" />
            <span>{isLoading ? 'Signing in…' : 'Sign in'}</span>
          </button>
        </form>
        )}
      </div>
        <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-gray-500 lg:justify-start">
          <ShieldCheck className="h-3.5 w-3.5" />
          Private console for the Gully Fame team.
        </p>
      </div>
      </div>
    </div>
  );
}
