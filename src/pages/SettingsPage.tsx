import React, { useRef, useState } from 'react';
import {
  Building2,
  Database,
  Download,
  HardDriveDownload,
  KeyRound,
  Plus,
  RotateCcw,
  Shield,
  Upload,
  Users,
} from 'lucide-react';
import { AppState, CurrencyCode, PageKey, User, UserPermissions, UserRole } from '../types';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../i18n/translations';
import { ALL_PAGES, DEFAULT_ROLE_PERMISSIONS } from '../utils/security';
import { SUPPORTED_CURRENCIES } from '../utils/currency';
import { isSupabaseConfigured } from '../lib/supabase';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';

export const SettingsPage: React.FC = () => {
  const {
    state,
    companies,
    lang,
    setLang,
    createUser,
    updateUser,
    updatePageSecurity,
    updateCompanySettings,
    switchCompany,
    registerCompany,
    resetDemoData,
    restoreWorkspaceBackup,
  } = useApp();
  const t = useTranslations(lang);

  const [tab, setTab] = useState<'users' | 'security' | 'company' | 'backup'>('users');
  const [backupError, setBackupError] = useState('');
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    exportedAt?: string;
    workspace: AppState;
  } | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [newCompOpen, setNewCompOpen] = useState(false);
  const [newCompForm, setNewCompForm] = useState({
    companyName: '',
    companyNameUr: '',
    ownerName: '',
    ownerEmail: '',
    ownerUsername: '',
    ownerPassword: '',
  });

  const [userForm, setUserForm] = useState<{
    fullName: string;
    username: string;
    email: string;
    phone: string;
    plainPassword: string;
    role: UserRole;
    accountStatus: User['accountStatus'];
    allProjects: boolean;
    assignedProjectIds: string[];
    permissions: UserPermissions;
  }>({
    fullName: '',
    username: '',
    email: '',
    phone: '',
    plainPassword: '',
    role: 'site_supervisor',
    accountStatus: 'active',
    allProjects: false,
    assignedProjectIds: [],
    permissions: { ...DEFAULT_ROLE_PERMISSIONS.site_supervisor },
  });

  const [pagePasswords, setPagePasswords] = useState<Record<string, string>>({});

  const [companyForm, setCompanyForm] = useState({
    name: state.company.name,
    nameUr: state.company.nameUr || '',
    registrationNo: state.company.registrationNo,
    phone: state.company.phone,
    email: state.company.email,
    address: state.company.address,
    subscriptionPlan: state.company.subscriptionPlan,
    currency: (state.company.currency || 'PKR') as CurrencyCode,
  });

  const openCreateUser = () => {
    setEditingUser(null);
    setUserForm({
      fullName: '',
      username: '',
      email: '',
      phone: '',
      plainPassword: '',
      role: 'site_supervisor',
      accountStatus: 'active',
      allProjects: false,
      assignedProjectIds: state.projects[0] ? [state.projects[0].id] : [],
      permissions: { ...DEFAULT_ROLE_PERMISSIONS.site_supervisor },
    });
    setUserModalOpen(true);
  };

  const openEditUser = (u: User) => {
    setEditingUser(u);
    setUserForm({
      fullName: u.fullName,
      username: u.username,
      email: u.email,
      phone: u.phone,
      plainPassword: '',
      role: u.role,
      accountStatus: u.accountStatus,
      allProjects: u.assignedProjectIds === null,
      assignedProjectIds: u.assignedProjectIds || [],
      permissions: { ...u.permissions },
    });
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingUser) {
      await updateUser(editingUser.id, {
        fullName: userForm.fullName.trim(),
        email: userForm.email.trim(),
        phone: userForm.phone.trim(),
        role: userForm.role,
        accountStatus: userForm.accountStatus,
        assignedProjectIds: userForm.allProjects ? null : userForm.assignedProjectIds,
        permissions: userForm.permissions,
        plainPassword: userForm.plainPassword || undefined,
      });
    } else {
      await createUser({
        fullName: userForm.fullName.trim(),
        username: userForm.username.trim(),
        email: userForm.email.trim(),
        phone: userForm.phone.trim(),
        plainPassword: userForm.plainPassword || '123456',
        role: userForm.role,
        accountStatus: userForm.accountStatus,
        assignedProjectIds: userForm.allProjects ? null : userForm.assignedProjectIds,
        permissions: userForm.permissions,
      });
    }
    setUserModalOpen(false);
    setStatusMsg('User permissions saved successfully.');
  };

  const togglePermPage = (p: PageKey) => {
    const exists = userForm.permissions.pages.includes(p);
    setUserForm({
      ...userForm,
      permissions: {
        ...userForm.permissions,
        pages: exists
          ? userForm.permissions.pages.filter((x) => x !== p)
          : [...userForm.permissions.pages, p],
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === 'users' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            {t.settings.tabUsers}
          </button>
          <button
            type="button"
            onClick={() => setTab('security')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === 'security' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            {t.settings.tabSecurity}
          </button>
          <button
            type="button"
            onClick={() => setTab('company')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === 'company' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            {t.settings.tabCompany}
          </button>
          <button
            type="button"
            onClick={() => {
              setBackupError('');
              setTab('backup');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === 'backup' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <HardDriveDownload className="h-3.5 w-3.5" />
            {t.settings.tabBackup}
          </button>
        </div>

        {statusMsg && <span className="text-xs font-medium text-emerald-700">{statusMsg}</span>}
      </div>

      {/* Tab 1: Users */}
      {tab === 'users' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">{t.settings.tabUsers}</h3>
            </div>
            <button
              type="button"
              onClick={openCreateUser}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              {t.settings.addUser}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500">
                <tr>
                  <th className="px-3 py-2.5 text-start">{t.settings.fullName}</th>
                  <th className="px-3 py-2.5 text-start">{t.settings.username}</th>
                  <th className="px-3 py-2.5 text-start">{t.settings.role}</th>
                  <th className="px-3 py-2.5 text-start">{t.settings.projectScope}</th>
                  <th className="px-3 py-2.5 text-start">{t.settings.accountStatus}</th>
                  <th className="px-3 py-2.5 text-end">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">{u.fullName}</td>
                    <td className="px-3 py-2.5 text-slate-600">
                      <div className="font-mono text-[11px]">@{u.username}</div>
                      <div className="text-[11px] text-slate-400">
                        {u.email} • {u.phone}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant="info">{t.roles[u.role]}</Badge>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {u.assignedProjectIds === null
                        ? 'All Projects'
                        : `${u.assignedProjectIds.length} Selected Project(s)`}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant={u.accountStatus === 'active' ? 'success' : 'danger'}>
                        {u.accountStatus}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-end">
                      <button
                        type="button"
                        onClick={() => openEditUser(u)}
                        className="rounded border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {t.settings.configure}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Page Password Protection */}
      {tab === 'security' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-amber-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Additional Page Password Protection
              </h3>
              <p className="text-xs text-slate-500">
                Passwords are hashed with SHA-256. Default PIN for newly enabled locks is{' '}
                <code className="rounded bg-slate-100 px-1">1234</code> unless updated below.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {ALL_PAGES.map((pk) => {
              const cfg = state.pageSecurity[pk];
              const isProt = Boolean(cfg?.isPasswordProtected);
              return (
                <div
                  key={pk}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{t.nav[pk]}</p>
                    <p className="text-[11px] text-slate-400">Route key: {pk}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="password"
                      placeholder="New PIN / Password"
                      value={pagePasswords[pk] || ''}
                      onChange={(e) =>
                        setPagePasswords({ ...pagePasswords, [pk]: e.target.value })
                      }
                      className="w-40 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await updatePageSecurity(pk, !isProt, pagePasswords[pk] || undefined);
                        setStatusMsg(`Updated password lock for ${t.nav[pk]}`);
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        isProt
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {isProt ? 'Protected (Click to Disable)' : 'Unprotected (Enable Lock)'}
                    </button>
                    {isProt && pagePasswords[pk] && (
                      <button
                        type="button"
                        onClick={async () => {
                          await updatePageSecurity(pk, true, pagePasswords[pk]);
                          setPagePasswords({ ...pagePasswords, [pk]: '' });
                          setStatusMsg(`Password updated for ${t.nav[pk]}`);
                        }}
                        className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white"
                      >
                        Update PIN
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 3: Company & SaaS Readiness */}
      {tab === 'company' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateCompanySettings(companyForm);
              setStatusMsg('Company profile updated.');
            }}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-xs"
          >
            <h3 className="text-sm font-bold text-slate-900">Company Tenant Profile (PDF Header)</h3>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Company Name (English)</label>
              <input
                type="text"
                value={companyForm.name}
                onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Company Name (Urdu)</label>
              <input
                type="text"
                dir="rtl"
                value={companyForm.nameUr}
                onChange={(e) => setCompanyForm({ ...companyForm, nameUr: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-slate-700">PEC / Reg #</label>
                <input
                  type="text"
                  value={companyForm.registrationNo}
                  onChange={(e) =>
                    setCompanyForm({ ...companyForm, registrationNo: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">Phone</label>
                <input
                  type="text"
                  value={companyForm.phone}
                  onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Address</label>
              <input
                type="text"
                value={companyForm.address}
                onChange={(e) => setCompanyForm({ ...companyForm, address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-slate-700">
                  {lang === 'ar' ? 'العملة (Currency)' : lang === 'ur' ? 'کرنسی (Currency)' : 'Currency'}
                </label>
                <select
                  value={companyForm.currency}
                  onChange={(e) =>
                    setCompanyForm({ ...companyForm, currency: e.target.value as CurrencyCode })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {lang === 'ar' ? c.nameAr : lang === 'ur' ? c.nameUr : c.nameEn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">{t.common.language}</label>
                <select
                  value={lang}
                  onChange={(e) => setLang(e.target.value as 'en' | 'ur' | 'ar')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="en">English (EN)</option>
                  <option value="ur">اردو (UR)</option>
                  <option value="ar">العربية (AR)</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white"
            >
              {t.settings.saveCompany}
            </button>
          </form>

          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-xs">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-sky-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Supabase & Multi-Tenant SaaS Readiness
              </h3>
            </div>
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="flex justify-between">
                <span className="text-slate-600">Persistence Mode:</span>
                <Badge variant={isSupabaseConfigured ? 'success' : 'info'}>
                  {isSupabaseConfigured ? 'Supabase Connected' : 'Local Ledger Engine (Phase 1-2)'}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Active Tenant ID:</span>
                <span className="font-mono font-semibold">{state.company.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">SQL Schema & RLS Migration:</span>
                <span className="font-mono text-emerald-700">
                  supabase/migrations/001_initial_schema.sql
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Currency Standard:</span>
                <span className="font-semibold">Pakistani Rupee (PKR / Rs. / روپے)</span>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-3">
              <div>
                <p className="mb-1.5 font-semibold text-slate-800">{t.settings.saasWorkspaces}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={state.company.id}
                    onChange={(e) => switchCompany(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {lang === 'ur' && c.nameUr ? c.nameUr : c.name} ({c.id})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setNewCompOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t.auth.registerCompanyTab}
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={resetDemoData}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t.settings.resetAllData}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Manual Backup & Restore */}
      {tab === 'backup' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-start gap-3">
            <div className="rounded-lg bg-slate-100 p-2.5 text-slate-700">
              <HardDriveDownload className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">{t.settings.backupTitle}</h3>
              <p className="mt-1 text-xs text-slate-500">{t.settings.backupDesc}</p>
            </div>
          </div>

          {backupError && (
            <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {backupError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Download Backup Card */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-900">
                <Download className="h-4 w-4 text-emerald-600" />
                <span>{t.settings.downloadBackup}</span>
              </div>
              <p className="mb-3 text-[11px] text-slate-500">
                {state.company.name} — {state.projects.length} projects, {state.incomes.length}{' '}
                income entries, {state.expenses.length} expenses, {state.users.length} users
              </p>
              <button
                type="button"
                onClick={() => {
                  setBackupError('');
                  const safeName = (state.company.name || 'company')
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/(^-|-$)/g, '');
                  const datePart = new Date().toISOString().slice(0, 10);
                  const payload = {
                    app: 'Stunweb Tech',
                    version: 1,
                    exportedAt: new Date().toISOString(),
                    companyId: state.company.id,
                    companyName: state.company.name,
                    workspace: state,
                  };
                  const blob = new Blob([JSON.stringify(payload, null, 2)], {
                    type: 'application/json',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `stunweb-tech-backup-${safeName || 'company'}-${datePart}.json`;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  URL.revokeObjectURL(url);
                  setStatusMsg(t.settings.backupDownloaded);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Download className="h-3.5 w-3.5" />
                {t.settings.downloadBackup}
              </button>
            </div>

            {/* Upload & Restore Backup Card */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-900">
                <Upload className="h-4 w-4 text-amber-600" />
                <span>{t.settings.restoreBackup}</span>
              </div>
              <p className="mb-3 text-[11px] text-slate-500">{t.settings.restoreHint}</p>
              <input
                ref={backupFileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setBackupError('');
                  try {
                    const text = await file.text();
                    const parsed = JSON.parse(text);
                    const ws: AppState = parsed?.workspace ? parsed.workspace : parsed;
                    if (!ws || !ws.company?.id || !Array.isArray(ws.projects)) {
                      setBackupError('Invalid backup file. Please select a valid Stunweb Tech .json backup.');
                      return;
                    }
                    if (ws.company.id !== state.company.id) {
                      setBackupError(
                        `This backup belongs to "${ws.company.name || ws.company.id}" and cannot be restored into "${state.company.name}".`
                      );
                      return;
                    }
                    setPendingRestore({
                      fileName: file.name,
                      exportedAt: parsed?.exportedAt,
                      workspace: ws,
                    });
                  } catch {
                    setBackupError('Could not read backup file. Make sure it is a valid JSON file.');
                  }
                }}
              />
              <button
                type="button"
                onClick={() => backupFileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Upload className="h-3.5 w-3.5" />
                {t.settings.restoreBackup}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Restore Backup Modal */}
      <Modal
        open={Boolean(pendingRestore)}
        onClose={() => {
          if (!isRestoring) setPendingRestore(null);
        }}
        title={t.settings.confirmRestoreTitle}
        maxWidth="max-w-md"
      >
        {pendingRestore && (
          <div className="space-y-3 text-xs">
            <p className="text-slate-600">{t.settings.confirmRestoreMsg}</p>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1 text-[11px] text-slate-700">
              <div>
                <span className="font-semibold">File:</span> {pendingRestore.fileName}
              </div>
              {pendingRestore.exportedAt && (
                <div>
                  <span className="font-semibold">Backup Date:</span>{' '}
                  {new Date(pendingRestore.exportedAt).toLocaleString()}
                </div>
              )}
              <div>
                <span className="font-semibold">Company:</span> {pendingRestore.workspace.company.name}
              </div>
              <div>
                <span className="font-semibold">Contents:</span>{' '}
                {pendingRestore.workspace.projects.length} projects,{' '}
                {pendingRestore.workspace.incomes.length} incomes,{' '}
                {pendingRestore.workspace.expenses.length} expenses,{' '}
                {pendingRestore.workspace.users.length} users
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isRestoring}
                onClick={() => setPendingRestore(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={isRestoring}
                onClick={async () => {
                  setIsRestoring(true);
                  setBackupError('');
                  const res = await restoreWorkspaceBackup(pendingRestore.workspace);
                  setIsRestoring(false);
                  if (!res.ok) {
                    setBackupError(res.error || 'Failed to restore backup.');
                    setPendingRestore(null);
                    return;
                  }
                  setPendingRestore(null);
                  setStatusMsg(t.settings.restoreSuccess);
                }}
                className="rounded-lg bg-rose-600 px-4 py-2 font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {isRestoring ? t.settings.restoring : t.settings.confirmRestoreBtn}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Register New SaaS Company Modal */}
      <Modal
        open={newCompOpen}
        onClose={() => setNewCompOpen(false)}
        title={t.auth.registerCompanyTab}
        maxWidth="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await registerCompany(newCompForm);
            setNewCompOpen(false);
            setStatusMsg('Created isolated multi-tenant company workspace.');
          }}
          className="space-y-3 text-xs"
        >
          <div>
            <label className="mb-1 block font-medium text-slate-700">{t.auth.companyName} *</label>
            <input
              type="text"
              value={newCompForm.companyName}
              onChange={(e) => setNewCompForm({ ...newCompForm, companyName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
              required
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">{t.auth.companyNameUr}</label>
            <input
              type="text"
              dir="rtl"
              value={newCompForm.companyNameUr}
              onChange={(e) => setNewCompForm({ ...newCompForm, companyNameUr: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.auth.ownerName} *</label>
              <input
                type="text"
                value={newCompForm.ownerName}
                onChange={(e) => setNewCompForm({ ...newCompForm, ownerName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.auth.ownerEmail} *</label>
              <input
                type="email"
                value={newCompForm.ownerEmail}
                onChange={(e) => setNewCompForm({ ...newCompForm, ownerEmail: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.auth.ownerUsername} *</label>
              <input
                type="text"
                value={newCompForm.ownerUsername}
                onChange={(e) => setNewCompForm({ ...newCompForm, ownerUsername: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.auth.ownerPassword} *</label>
              <input
                type="password"
                value={newCompForm.ownerPassword}
                onChange={(e) => setNewCompForm({ ...newCompForm, ownerPassword: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewCompOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white"
            >
              {t.auth.registerBtn}
            </button>
          </div>
        </form>
      </Modal>

      {/* User Modal */}
      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={editingUser ? `Edit User: ${editingUser.fullName}` : 'Create System User'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveUser} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Full Name *</label>
              <input
                type="text"
                value={userForm.fullName}
                onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Username *</label>
              <input
                type="text"
                disabled={Boolean(editingUser)}
                value={userForm.username}
                onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Email *</label>
              <input
                type="email"
                value={userForm.email}
                onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Phone</label>
              <input
                type="text"
                value={userForm.phone}
                onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Role</label>
              <select
                value={userForm.role}
                onChange={(e) => {
                  const r = e.target.value as UserRole;
                  setUserForm({
                    ...userForm,
                    role: r,
                    permissions: { ...DEFAULT_ROLE_PERMISSIONS[r] },
                  });
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="owner">Owner</option>
                <option value="admin">Admin</option>
                <option value="project_manager">Project Manager</option>
                <option value="accountant">Accountant</option>
                <option value="site_supervisor">Site Supervisor</option>
                <option value="viewer">Viewer</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Account Status</label>
              <select
                value={userForm.accountStatus}
                onChange={(e) =>
                  setUserForm({
                    ...userForm,
                    accountStatus: e.target.value as User['accountStatus'],
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-700">
              {editingUser ? 'Reset Password (leave blank to keep current)' : 'Initial Password *'}
            </label>
            <input
              type="password"
              value={userForm.plainPassword}
              onChange={(e) => setUserForm({ ...userForm, plainPassword: e.target.value })}
              required={!editingUser}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          {/* Project Access */}
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold text-slate-800">Project Access Scope</span>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={userForm.allProjects}
                  onChange={(e) => setUserForm({ ...userForm, allProjects: e.target.checked })}
                />
                Allow All Projects
              </label>
            </div>
            {!userForm.allProjects && (
              <div className="flex flex-wrap gap-2">
                {state.projects.map((p) => (
                  <label
                    key={p.id}
                    className="inline-flex items-center gap-1.5 rounded border border-slate-200 px-2.5 py-1"
                  >
                    <input
                      type="checkbox"
                      checked={userForm.assignedProjectIds.includes(p.id)}
                      onChange={(e) => {
                        const list = e.target.checked
                          ? [...userForm.assignedProjectIds, p.id]
                          : userForm.assignedProjectIds.filter((id) => id !== p.id);
                        setUserForm({ ...userForm, assignedProjectIds: list });
                      }}
                    />
                    {p.code}
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Page Permissions */}
          <div className="rounded-lg border border-slate-200 p-3">
            <p className="mb-2 font-semibold text-slate-800">Allowed Pages</p>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {ALL_PAGES.map((pk) => (
                <label key={pk} className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={userForm.permissions.pages.includes(pk)}
                    onChange={() => togglePermPage(pk)}
                  />
                  {t.nav[pk]}
                </label>
              ))}
            </div>
          </div>

          {/* Action Permissions */}
          <div className="rounded-lg border border-slate-200 p-3">
            <p className="mb-2 font-semibold text-slate-800">Action Permissions</p>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {(
                [
                  ['canCreateProject', 'Create Projects'],
                  ['canEditProject', 'Edit Projects'],
                  ['canCloseProject', 'Close Projects'],
                  ['canRecordIncome', 'Record Income'],
                  ['canEditIncome', 'Edit Income'],
                  ['canAllocateCash', 'Allocate / Transfer Cash'],
                  ['canRecordExpense', 'Record Expenses'],
                  ['canEditExpense', 'Edit / Reverse Expenses'],
                  ['canDeleteFinancials', 'Soft-Delete Financials'],
                  ['canManageSuppliers', 'Manage Suppliers'],
                  ['canPaySuppliers', 'Pay Suppliers'],
                  ['canViewFinancialTotals', 'View Company Totals'],
                ] as Array<[keyof Omit<UserPermissions, 'pages'>, string]>
              ).map(([k, lbl]) => (
                <label key={k} className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={Boolean(userForm.permissions[k])}
                    onChange={(e) =>
                      setUserForm({
                        ...userForm,
                        permissions: { ...userForm.permissions, [k]: e.target.checked },
                      })
                    }
                  />
                  {lbl}
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUserModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white"
            >
              {t.common.save}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
