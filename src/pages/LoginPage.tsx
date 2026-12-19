import React, { useState } from 'react';
import { AlertTriangle, Globe, HardHat, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../i18n/translations';

export const LoginPage: React.FC = () => {
  const { lang, setLang, login, suspendedNotice, clearSuspendedNotice } = useApp();
  const t = useTranslations(lang);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    clearSuspendedNotice();
    setSubmitting(true);
    try {
      const res = await login(username, password);
      if (!res.ok) {
        if (res.code !== 'SERVICE_SUSPENDED') {
          setError(res.error || t.auth.invalidCredentials);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-100 px-4 py-8">
      {/* Top Language Bar */}
      <div className="mb-4 flex w-full max-w-md items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-amber-400">
            <HardHat className="h-4.5 w-4.5" />
          </div>
          <span className="text-sm font-bold text-slate-900">{t.appTitle}</span>
        </div>

        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 shadow-xs">
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
              lang === 'en' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            <Globe className="h-3 w-3" /> EN
          </button>
          <button
            type="button"
            onClick={() => setLang('ur')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium ${
              lang === 'ur' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            اردو
          </button>
          <button
            type="button"
            onClick={() => setLang('ar')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium ${
              lang === 'ar' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            العربية
          </button>
        </div>
      </div>

      {/* Cloud SaaS Sign-In Card */}
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-md">
        <div className="mb-5 flex items-center gap-3 border-b border-slate-100 pb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-amber-400">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900">
              {lang === 'ur'
                ? 'کلاؤڈ ورک اسپیس لاگ ان'
                : lang === 'ar'
                  ? 'تسجيل الدخول إلى مساحة العمل السحابية'
                  : 'Cloud Workspace Sign In'}
            </h1>
            <p className="text-xs text-slate-500">
              {lang === 'ur'
                ? 'اپنا یوزرنیم اور پاس ورڈ درج کریں'
                : lang === 'ar'
                  ? 'أدخل اسم المستخدم وكلمة المرور الخاصة بك'
                  : 'Enter your assigned username and password'}
            </p>
          </div>
        </div>

        {suspendedNotice && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <p className="font-bold">
                {lang === 'ur'
                  ? 'سروس معطل کر دی گئی ہے'
                  : lang === 'ar'
                    ? 'تم إيقاف الخدمة'
                    : 'Service Suspended'}
              </p>
              <p className="mt-0.5 text-rose-700">{suspendedNotice}</p>
            </div>
          </div>
        )}

        {error && !suspendedNotice && (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSignIn} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-medium text-slate-700">{t.auth.username}</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={
                lang === 'ur'
                  ? 'یوزرنیم درج کریں'
                  : lang === 'ar'
                    ? 'أدخل اسم المستخدم'
                    : 'Enter username'
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-xs focus:border-slate-900 focus:outline-none"
              autoComplete="username"
              required
            />
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-700">{t.auth.password}</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-xs focus:border-slate-900 focus:outline-none"
              autoComplete="current-password"
              required
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {submitting
              ? lang === 'ur'
                ? 'لاگ ان ہو رہا ہے...'
                : lang === 'ar'
                  ? 'جاري تسجيل الدخول...'
                  : 'Signing in...'
              : t.auth.signInBtn}
          </button>

          <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>
              {lang === 'ur'
                ? 'محفوظ کلاؤڈ ملٹی ٹیننٹ سسٹم'
                : 'Secured Cloud Multi-Tenant Isolation'}
            </span>
          </div>
        </form>
      </div>
    </div>
  );
};
