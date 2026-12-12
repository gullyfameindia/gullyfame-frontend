'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Lock, Mail, Send } from 'lucide-react';
import {
  requestAdminPasswordReset,
  resendAdminPasswordReset,
  resetAdminPassword,
  verifyAdminResetCode,
} from '@/lib/authApi';
import PasswordVisibilityButton from '@/components/PasswordVisibilityButton';
import { notify } from '@/components/Feedback';

type Step = 'email' | 'code' | 'password';

/** Same rule the backend enforces (isStrongAdminPassword). */
const isStrongPassword = (pw: string) => pw.length >= 8 && pw.length <= 128 && /[A-Za-z]/.test(pw) && /\d/.test(pw);

const RESEND_SECONDS = 30;

interface ForgotPasswordFormProps {
  initialEmail?: string;
  /** Back to sign in; `email` is set after a successful reset so the login form can prefill it. */
  onDone: (email?: string) => void;
}

export default function ForgotPasswordForm({ initialEmail = '', onDone }: ForgotPasswordFormProps) {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      notify.error('Enter the email of your admin account');
      return;
    }
    setIsLoading(true);
    try {
      const result = await requestAdminPasswordReset(email);
      if (!result.success) {
        notify.error(result.message || 'Could not send the reset code. Please try again.');
        return;
      }
      setCode('');
      setStep('code');
      setResendIn(RESEND_SECONDS);
    } finally {
      setIsLoading(false);
    }
  };

  const resendCode = async () => {
    if (resendIn > 0 || isLoading) return;
    setIsLoading(true);
    try {
      const result = await resendAdminPasswordReset(email);
      if (!result.success) {
        notify.error(result.message || 'Could not resend the code. Please try again.');
        return;
      }
      notify.success('We sent a new code');
      setCode('');
      setResendIn(RESEND_SECONDS);
    } finally {
      setIsLoading(false);
    }
  };

  const verifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) {
      notify.error('Enter the 6-digit code from the email');
      return;
    }
    setIsLoading(true);
    try {
      const result = await verifyAdminResetCode(email, code);
      if (!result.success || !result.data) {
        notify.error(result.message || 'That code did not work. Please try again.');
        return;
      }
      setToken(result.data.token);
      setStep('password');
    } finally {
      setIsLoading(false);
    }
  };

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if (!isStrongPassword(newPassword)) {
      notify.error('Use at least 8 characters, with a letter and a number');
      return;
    }
    if (newPassword !== confirmPassword) {
      notify.error('The two passwords do not match');
      return;
    }
    setIsLoading(true);
    try {
      const result = await resetAdminPassword(token, newPassword, confirmPassword);
      if (!result.success) {
        notify.error(result.message || 'Could not change the password. Please try again.');
        return;
      }
      notify.success('Password changed. Sign in with your new password.');
      onDone(email.trim());
    } finally {
      setIsLoading(false);
    }
  };

  const backLink = (
    <button
      type="button"
      onClick={() => onDone()}
      className="flex w-full items-center justify-center gap-1.5 text-sm text-gray-500 hover:text-gray-700"
    >
      <ArrowLeft className="h-4 w-4" />
      Back to sign in
    </button>
  );

  if (step === 'email') {
    return (
      <form onSubmit={sendCode} className="space-y-5">
        <p className="text-sm text-gray-500">Enter your admin email and we&apos;ll send you a code to reset your password.</p>
        <div>
          <label htmlFor="reset-email" className="label">Email</label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-gray-400" />
            <input
              id="reset-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border py-2.5 pl-10 pr-4 text-sm"
              placeholder="admin@gullyfame.com"
              autoComplete="username"
              autoFocus
            />
          </div>
        </div>
        <button type="submit" disabled={isLoading} className="btn btn-primary w-full py-2.5 font-semibold">
          <Send className="h-4 w-4" />
          <span>{isLoading ? 'Sending…' : 'Send reset code'}</span>
        </button>
        {backLink}
      </form>
    );
  }

  if (step === 'code') {
    return (
      <form onSubmit={verifyCode} className="space-y-5">
        <p className="text-sm text-gray-500">
          We emailed a 6-digit code to <span className="font-medium text-gray-700">{email.trim()}</span>. It expires in 10 minutes.
        </p>
        <div>
          <label htmlFor="reset-code" className="label">Reset code</label>
          <div className="relative">
            <KeyRound className="absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-gray-400" />
            <input
              id="reset-code"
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
        <button type="submit" disabled={isLoading} className="btn btn-primary w-full py-2.5 font-semibold">
          <KeyRound className="h-4 w-4" />
          <span>{isLoading ? 'Checking…' : 'Verify code'}</span>
        </button>
        <button
          type="button"
          onClick={resendCode}
          disabled={resendIn > 0 || isLoading}
          className="w-full text-sm text-primary-500 hover:text-primary-400 disabled:cursor-not-allowed disabled:text-gray-400"
        >
          {resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'}
        </button>
        {backLink}
      </form>
    );
  }

  return (
    <form onSubmit={savePassword} className="space-y-5">
      <p className="text-sm text-gray-500">Choose a new password: at least 8 characters, with a letter and a number.</p>
      <input type="email" value={email.trim()} autoComplete="username" readOnly hidden />
      <div>
        <label htmlFor="new-password" className="label">New password</label>
        <div className="relative">
          <Lock className="absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-gray-400" />
          <input
            id="new-password"
            type={showPassword ? 'text' : 'password'}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-lg border py-2.5 pl-10 pr-10 text-sm"
            placeholder="••••••••"
            autoComplete="new-password"
            autoFocus
          />
          <PasswordVisibilityButton visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />
        </div>
      </div>
      <div>
        <label htmlFor="confirm-password" className="label">Confirm new password</label>
        <div className="relative">
          <Lock className="absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-gray-400" />
          <input
            id="confirm-password"
            type={showPassword ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full rounded-lg border py-2.5 pl-10 pr-4 text-sm"
            placeholder="••••••••"
            autoComplete="new-password"
          />
        </div>
      </div>
      <button type="submit" disabled={isLoading} className="btn btn-primary w-full py-2.5 font-semibold">
        <Lock className="h-4 w-4" />
        <span>{isLoading ? 'Saving…' : 'Set new password'}</span>
      </button>
      {backLink}
    </form>
  );
}
