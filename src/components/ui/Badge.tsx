import React from 'react';
import { ProjectStatus } from '../../types';
import { useApp } from '../../context/AppContext';
import { useTranslations } from '../../i18n/translations';

export const ProjectStatusBadge: React.FC<{ status: ProjectStatus }> = ({ status }) => {
  const { lang } = useApp();
  const t = useTranslations(lang);
  const styles: Record<ProjectStatus, string> = {
    active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    on_hold: 'bg-amber-50 text-amber-700 border-amber-200',
    completed: 'bg-sky-50 text-sky-700 border-sky-200',
    closed: 'bg-slate-100 text-slate-700 border-slate-300',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${styles[status]}`}
    >
      {t.status[status]}
    </span>
  );
};

export const Badge: React.FC<{
  children: React.ReactNode;
  variant?: 'neutral' | 'success' | 'warning' | 'danger' | 'info';
}> = ({ children, variant = 'neutral' }) => {
  const map = {
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
    success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    warning: 'bg-amber-50 text-amber-700 border-amber-200',
    danger: 'bg-rose-50 text-rose-700 border-rose-200',
    info: 'bg-sky-50 text-sky-700 border-sky-200',
  };
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${map[variant]}`}>
      {children}
    </span>
  );
};
