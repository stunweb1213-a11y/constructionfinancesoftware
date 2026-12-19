import React, { useState } from 'react';
import { Lock, ShieldAlert } from 'lucide-react';
import { PageKey } from '../../types';
import { useApp } from '../../context/AppContext';
import { useTranslations } from '../../i18n/translations';
import { canAccessPage } from '../../utils/security';

export const PageSecurityGuard: React.FC<{
  page: PageKey;
  children: React.ReactNode;
}> = ({ page, children }) => {
  const { state, currentUser, unlockedPages, unlockPage, lang } = useApp();
  const t = useTranslations(lang);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  if (!canAccessPage(currentUser, page)) {
    return (
      <div className="mx-auto mt-12 max-w-md rounded-xl border border-rose-200 bg-white p-6 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-slate-900">{t.security.accessDeniedTitle}</h2>
        <p className="mt-1.5 text-xs text-slate-500">{t.security.accessDeniedMsg}</p>
      </div>
    );
  }

  const securityConfig = state.pageSecurity[page];
  const isProtected = Boolean(securityConfig?.isPasswordProtected);
  const isUnlocked = unlockedPages.has(page);

  if (isProtected && !isUnlocked) {
    const handleUnlock = async (e: React.FormEvent) => {
      e.preventDefault();
      const ok = await unlockPage(page, password);
      if (!ok) {
        setError(t.security.wrongPassword);
      } else {
        setPassword('');
        setError('');
      }
    };

    return (
      <div className="mx-auto mt-12 max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-700">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-center text-base font-semibold text-slate-900">
          {t.security.lockedTitle}
        </h2>
        <p className="mt-1 text-center text-xs text-slate-500">{t.security.lockedSubtitle}</p>
        <form onSubmit={handleUnlock} className="mt-5 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t.security.enterPassword}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError('');
              }}
              placeholder="••••"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              autoFocus
            />
            {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            {t.security.unlock}
          </button>
          <p className="text-center text-[11px] text-slate-400">
            Default demo PIN: <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-700">1234</code>
          </p>
        </form>
      </div>
    );
  }

  return <>{children}</>;
};
