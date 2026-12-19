import React, { useState } from 'react';
import { Building2, Globe, HardHat, Lock, UserPlus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../i18n/translations';

export const LoginPage: React.FC = () => {
  const { companies, state, lang, setLang, login, registerCompany } = useApp();
  const t = useTranslations(lang);

  const [tab, setTab] = useState<'signin' | 'register'>('signin');
  const [companyId, setCompanyId] = useState(state.company.id);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const [regForm, setRegForm] = useState({
    companyName: '',
    companyNameUr: '',
    ownerName: '',
    ownerEmail: '',
    ownerUsername: '',
    ownerPassword: '',
  });

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = await login(companyId, username, password);
    if (!res.ok) {
      setError(
        res.error?.includes('suspended') ? t.auth.accountInactive : t.auth.invalidCredentials
      );
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (
      !regForm.companyName.trim() ||
      !regForm.ownerName.trim() ||
      !regForm.ownerUsername.trim() ||
      !regForm.ownerPassword
    ) {
      setError('All required fields must be filled.');
      return;
    }
    const res = await registerCompany(regForm);
    if (!res.ok) {
      setError(res.error || 'Failed to register company.');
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
        </div>
      </div>

      {/* Auth Card */}
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-md">
        <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setTab('signin');
              setError('');
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
              tab === 'signin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            {t.auth.signInTab}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError('');
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
              tab === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            {t.auth.registerCompanyTab}
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        {tab === 'signin' ? (
          <form onSubmit={handleSignIn} className="space-y-3.5 text-xs">
            <div>
              <h1 className="text-base font-bold text-slate-900">{t.auth.signInTitle}</h1>
              <p className="mt-0.5 text-xs text-slate-500">{t.auth.signInSubtitle}</p>
            </div>

            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.auth.company}</label>
              <div className="relative">
                <Building2 className="pointer-events-none absolute start-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <select
                  value={companyId}
                  onChange={(e) => setCompanyId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 py-2 pe-3 ps-9 text-xs"
                >
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'ur' && c.nameUr ? c.nameUr : c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.auth.username}</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="owner"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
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
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                required
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              {t.auth.signInBtn}
            </button>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-center text-[11px] text-slate-600">
              {t.auth.defaultHint}
            </div>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.auth.companyName} *</label>
              <input
                type="text"
                value={regForm.companyName}
                onChange={(e) => setRegForm({ ...regForm, companyName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.auth.companyNameUr}</label>
              <input
                type="text"
                dir="rtl"
                value={regForm.companyNameUr}
                onChange={(e) => setRegForm({ ...regForm, companyNameUr: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block font-medium text-slate-700">{t.auth.ownerName} *</label>
                <input
                  type="text"
                  value={regForm.ownerName}
                  onChange={(e) => setRegForm({ ...regForm, ownerName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">{t.auth.ownerEmail} *</label>
                <input
                  type="email"
                  value={regForm.ownerEmail}
                  onChange={(e) => setRegForm({ ...regForm, ownerEmail: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block font-medium text-slate-700">
                  {t.auth.ownerUsername} *
                </label>
                <input
                  type="text"
                  value={regForm.ownerUsername}
                  onChange={(e) => setRegForm({ ...regForm, ownerUsername: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">
                  {t.auth.ownerPassword} *
                </label>
                <input
                  type="password"
                  value={regForm.ownerPassword}
                  onChange={(e) => setRegForm({ ...regForm, ownerPassword: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  required
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-emerald-700 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              {t.auth.registerBtn}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
