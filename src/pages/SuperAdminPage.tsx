import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarCheck,
  CheckCircle2,
  Copy,
  Edit2,
  Globe,
  HardHat,
  KeyRound,
  LogOut,
  Plus,
  Power,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SaasClientRecord } from '../types';
import { saasService } from '../services/saasService';
import { formatDate, formatPKR } from '../utils/currency';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { StatCard } from '../components/ui/StatCard';

function addOneMonth(dateStr?: string | null): string {
  const base = dateStr ? new Date(dateStr) : new Date();
  if (Number.isNaN(base.getTime())) {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    return d.toISOString().slice(0, 10);
  }
  base.setMonth(base.getMonth() + 1);
  return base.toISOString().slice(0, 10);
}

export const SuperAdminPage: React.FC = () => {
  const { sessionToken, superAdmin, updateSuperAdminUsername, logout, lang, setLang } = useApp();

  const [clients, setClients] = useState<SaasClientRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');

  // Add client modal
  const [addOpen, setAddOpen] = useState(false);
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [addError, setAddError] = useState('');
  const [addForm, setAddForm] = useState({
    companyName: '',
    companyNameUr: '',
    ownerName: '',
    ownerPhone: '',
    ownerEmail: '',
    username: '',
    password: '',
    monthlyFee: '10000',
    nextDueDate: addOneMonth(),
  });

  // Edit client modal
  const [editTarget, setEditTarget] = useState<SaasClientRecord | null>(null);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState('');
  const [editForm, setEditForm] = useState({
    companyName: '',
    ownerName: '',
    ownerPhone: '',
    ownerEmail: '',
    monthlyFee: '',
    nextDueDate: '',
    newPassword: '',
  });

  // Suspend modal
  const [suspendTarget, setSuspendTarget] = useState<SaasClientRecord | null>(null);
  const [suspendReason, setSuspendReason] = useState(
    'Monthly subscription fee overdue. Please contact Super Admin.'
  );
  const [suspendSubmitting, setSuspendSubmitting] = useState(false);

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<SaasClientRecord | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  // Admin credentials modal
  const [credOpen, setCredOpen] = useState(false);
  const [credSubmitting, setCredSubmitting] = useState(false);
  const [credError, setCredError] = useState('');
  const [credForm, setCredForm] = useState({
    currentPassword: '',
    newUsername: superAdmin?.username || 'superadmin',
    newPassword: '',
  });

  const loadClients = useCallback(async () => {
    if (!sessionToken) return;
    setLoading(true);
    const res = await saasService.adminListClients(sessionToken);
    if (res.ok && res.clients) {
      setClients(res.clients);
    } else if (res.error) {
      setBanner({ type: 'err', text: res.error });
    }
    setLoading(false);
  }, [sessionToken]);

  useEffect(() => {
    void loadClients();
  }, [loadClients]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (statusFilter === 'active' && !c.isActive) return false;
      if (statusFilter === 'suspended' && c.isActive) return false;
      if (!q) return true;
      return (
        c.companyName.toLowerCase().includes(q) ||
        c.ownerName.toLowerCase().includes(q) ||
        c.ownerUsername.toLowerCase().includes(q) ||
        c.ownerPhone.toLowerCase().includes(q)
      );
    });
  }, [clients, search, statusFilter]);

  const stats = useMemo(() => {
    const active = clients.filter((c) => c.isActive);
    const suspended = clients.filter((c) => !c.isActive);
    const monthlyRevenue = active.reduce((sum, c) => sum + (Number(c.monthlyFee) || 0), 0);
    return {
      total: clients.length,
      active: active.length,
      suspended: suspended.length,
      monthlyRevenue,
    };
  }, [clients]);

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken) return;
    setAddError('');
    setAddSubmitting(true);
    const res = await saasService.adminCreateClient(sessionToken, {
      companyName: addForm.companyName,
      companyNameUr: addForm.companyNameUr,
      ownerName: addForm.ownerName,
      ownerPhone: addForm.ownerPhone,
      ownerEmail: addForm.ownerEmail,
      username: addForm.username,
      password: addForm.password,
      monthlyFee: Number(addForm.monthlyFee) || 0,
      nextDueDate: addForm.nextDueDate || undefined,
    });
    setAddSubmitting(false);
    if (!res.ok) {
      setAddError(res.error || 'Failed to add client.');
      return;
    }
    const createdUsername = addForm.username.trim().toLowerCase();
    const createdCompany = addForm.companyName.trim();
    setAddOpen(false);
    setAddForm({
      companyName: '',
      companyNameUr: '',
      ownerName: '',
      ownerPhone: '',
      ownerEmail: '',
      username: '',
      password: '',
      monthlyFee: '10000',
      nextDueDate: addOneMonth(),
    });
    setBanner({
      type: 'ok',
      text: `Client "${createdCompany}" created! Login Username: ${createdUsername}`,
    });
    void loadClients();
  };

  const openEditModal = (c: SaasClientRecord) => {
    setEditTarget(c);
    setEditForm({
      companyName: c.companyName,
      ownerName: c.ownerName,
      ownerPhone: c.ownerPhone,
      ownerEmail: c.ownerEmail,
      monthlyFee: String(c.monthlyFee),
      nextDueDate: c.nextDueDate ? c.nextDueDate.slice(0, 10) : '',
      newPassword: '',
    });
    setEditError('');
  };

  const handleEditClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken || !editTarget) return;
    setEditError('');
    setEditSubmitting(true);
    const res = await saasService.adminUpdateClient(sessionToken, {
      tenantId: editTarget.id,
      companyName: editForm.companyName,
      ownerName: editForm.ownerName,
      ownerPhone: editForm.ownerPhone,
      ownerEmail: editForm.ownerEmail,
      monthlyFee: Number(editForm.monthlyFee) || 0,
      nextDueDate: editForm.nextDueDate || undefined,
      newPassword: editForm.newPassword.trim() || undefined,
    });
    setEditSubmitting(false);
    if (!res.ok) {
      setEditError(res.error || 'Failed to update client.');
      return;
    }
    setEditTarget(null);
    setBanner({ type: 'ok', text: `Updated client "${editForm.companyName}".` });
    void loadClients();
  };

  const handleActivate = async (c: SaasClientRecord) => {
    if (!sessionToken) return;
    const res = await saasService.adminToggleService(sessionToken, c.id, true);
    if (!res.ok) {
      setBanner({ type: 'err', text: res.error || 'Failed to activate service.' });
      return;
    }
    setBanner({ type: 'ok', text: `Service turned ON for "${c.companyName}".` });
    void loadClients();
  };

  const handleConfirmSuspend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken || !suspendTarget) return;
    setSuspendSubmitting(true);
    const res = await saasService.adminToggleService(
      sessionToken,
      suspendTarget.id,
      false,
      suspendReason
    );
    setSuspendSubmitting(false);
    if (!res.ok) {
      setBanner({ type: 'err', text: res.error || 'Failed to suspend service.' });
      return;
    }
    const name = suspendTarget.companyName;
    setSuspendTarget(null);
    setBanner({ type: 'ok', text: `Service turned OFF (Suspended) for "${name}".` });
    void loadClients();
  };

  const handleMarkPaid = async (c: SaasClientRecord) => {
    if (!sessionToken) return;
    const nextDate = addOneMonth(c.nextDueDate);
    const res1 = await saasService.adminUpdateClient(sessionToken, {
      tenantId: c.id,
      companyName: c.companyName,
      ownerName: c.ownerName,
      ownerPhone: c.ownerPhone,
      ownerEmail: c.ownerEmail,
      monthlyFee: c.monthlyFee,
      nextDueDate: nextDate,
    });
    if (!res1.ok) {
      setBanner({ type: 'err', text: res1.error || 'Failed to update due date.' });
      return;
    }
    if (!c.isActive) {
      await saasService.adminToggleService(sessionToken, c.id, true);
    }
    setBanner({
      type: 'ok',
      text: `Marked fee paid for "${c.companyName}". Next due date: ${nextDate}`,
    });
    void loadClients();
  };

  const handleConfirmDelete = async () => {
    if (!sessionToken || !deleteTarget) return;
    setDeleteSubmitting(true);
    const res = await saasService.adminDeleteClient(sessionToken, deleteTarget.id);
    setDeleteSubmitting(false);
    if (!res.ok) {
      setBanner({ type: 'err', text: res.error || 'Failed to delete client.' });
      return;
    }
    const name = deleteTarget.companyName;
    setDeleteTarget(null);
    setBanner({ type: 'ok', text: `Deleted client "${name}".` });
    void loadClients();
  };

  const handleChangeCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken) return;
    setCredError('');
    setCredSubmitting(true);
    const res = await saasService.adminChangeCredentials(
      sessionToken,
      credForm.currentPassword,
      credForm.newUsername,
      credForm.newPassword
    );
    setCredSubmitting(false);
    if (!res.ok) {
      setCredError(res.error || 'Failed to update credentials.');
      return;
    }
    if (res.username) {
      updateSuperAdminUsername(res.username);
    }
    setCredOpen(false);
    setCredForm({ ...credForm, currentPassword: '', newPassword: '' });
    setBanner({ type: 'ok', text: 'Super Admin credentials updated in Supabase.' });
  };

  const copyShareInfo = (c: SaasClientRecord) => {
    const url = window.location.origin;
    const text = `Software Link: ${url}\nCompany: ${c.companyName}\nUsername: ${c.ownerUsername}`;
    void navigator.clipboard?.writeText(text);
    setBanner({ type: 'ok', text: `Copied link & username for "${c.companyName}".` });
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Header */}
      <header className="border-b border-slate-200 bg-slate-900 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-slate-900">
              <HardHat className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold sm:text-base">
                  BuildLedger PK — SaaS Super Admin
                </h1>
                <Badge variant="warning">Cloud Control</Badge>
              </div>
              <p className="text-[11px] text-slate-300">
                {lang === 'ur'
                  ? 'کلائنٹس شامل کریں، یوزرنیم پاس ورڈ بنائیں اور ماہانہ سروس آن / آف کریں'
                  : 'Manage clients, issue logins, and turn monthly SaaS access ON or OFF'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200">
              <Shield className="me-1 inline h-3.5 w-3.5 text-amber-400" />
              {superAdmin?.username || 'superadmin'}
            </span>

            <div className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-800 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${
                  lang === 'en' ? 'bg-amber-400 font-semibold text-slate-900' : 'text-slate-300'
                }`}
              >
                <Globe className="h-3 w-3" /> EN
              </button>
              <button
                type="button"
                onClick={() => setLang('ur')}
                className={`rounded-md px-2 py-1 ${
                  lang === 'ur' ? 'bg-amber-400 font-semibold text-slate-900' : 'text-slate-300'
                }`}
              >
                اردو
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setCredForm({
                  currentPassword: '',
                  newUsername: superAdmin?.username || 'superadmin',
                  newPassword: '',
                });
                setCredError('');
                setCredOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700"
            >
              <KeyRound className="h-3.5 w-3.5 text-amber-400" />
              {lang === 'ur' ? 'ایڈمن پاس ورڈ' : 'Admin Password'}
            </button>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              {lang === 'ur' ? 'لاگ آؤٹ' : 'Logout'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
        {banner && (
          <div
            className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs ${
              banner.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            <span className="font-medium">{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-[11px] font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label={lang === 'ur' ? 'کل کلائنٹس' : 'Total Clients'}
            value={String(stats.total)}
            icon={Building2}
            tone="slate"
          />
          <StatCard
            label={lang === 'ur' ? 'فعال سروس (ON)' : 'Active Services (ON)'}
            value={String(stats.active)}
            icon={CheckCircle2}
            tone="emerald"
          />
          <StatCard
            label={lang === 'ur' ? 'بند سروس (OFF)' : 'Suspended Services (OFF)'}
            value={String(stats.suspended)}
            icon={XCircle}
            tone="rose"
          />
          <StatCard
            label={lang === 'ur' ? 'ماہانہ فیس آمدنی (فعال)' : 'Active Monthly Billing'}
            value={formatPKR(stats.monthlyRevenue, { lang })}
            icon={Wallet}
            tone="amber"
          />
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute start-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  lang === 'ur'
                    ? 'کمپنی، مالک یا یوزرنیم تلاش کریں...'
                    : 'Search company, owner, username...'
                }
                className="w-60 rounded-lg border border-slate-200 py-1.5 pe-3 ps-8 text-xs"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'suspended')}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            >
              <option value="all">{lang === 'ur' ? 'تمام کلائنٹس' : 'All Clients'}</option>
              <option value="active">{lang === 'ur' ? 'صرف فعال (ON)' : 'Active (ON)'}</option>
              <option value="suspended">
                {lang === 'ur' ? 'صرف بند (OFF)' : 'Suspended (OFF)'}
              </option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadClients()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              {lang === 'ur' ? 'ری فریش' : 'Refresh'}
            </button>

            <button
              type="button"
              onClick={() => {
                setAddError('');
                setAddOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              {lang === 'ur' ? 'نیا کلائنٹ شامل کریں' : 'Add Client'}
            </button>
          </div>
        </div>

        {/* Clients Table */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-start">
                    {lang === 'ur' ? 'کمپنی / کلائنٹ' : 'Company & Owner'}
                  </th>
                  <th className="px-4 py-3 text-start">
                    {lang === 'ur' ? 'لاگ ان یوزرنیم' : 'Login Username'}
                  </th>
                  <th className="px-4 py-3 text-end">
                    {lang === 'ur' ? 'ماہانہ فیس' : 'Monthly Fee'}
                  </th>
                  <th className="px-4 py-3 text-start">
                    {lang === 'ur' ? 'اگلی تاریخ' : 'Next Due Date'}
                  </th>
                  <th className="px-4 py-3 text-start">
                    {lang === 'ur' ? 'استعمال' : 'Workspace'}
                  </th>
                  <th className="px-4 py-3 text-start">
                    {lang === 'ur' ? 'سروس اسٹیٹس' : 'Service Status'}
                  </th>
                  <th className="px-4 py-3 text-end">
                    {lang === 'ur' ? 'ایکشنز' : 'Actions'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && clients.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      Loading clients from Supabase cloud...
                    </td>
                  </tr>
                ) : filteredClients.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      {lang === 'ur'
                        ? 'ابھی کوئی کلائنٹ موجود نہیں۔ اوپر "نیا کلائنٹ شامل کریں" پر کلک کریں۔'
                        : 'No clients found. Click "Add Client" to create your first SaaS client.'}
                    </td>
                  </tr>
                ) : (
                  filteredClients.map((c) => {
                    const isOverdue = Boolean(c.nextDueDate && c.nextDueDate < todayIso);
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{c.companyName}</div>
                          <div className="text-[11px] text-slate-500">
                            {c.ownerName}
                            {c.ownerPhone ? ` • ${c.ownerPhone}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 font-mono font-semibold text-slate-800">
                            <span>{c.ownerUsername}</span>
                            <button
                              type="button"
                              onClick={() => copyShareInfo(c)}
                              title="Copy link & username"
                              className="text-slate-500 hover:text-slate-900"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-end font-semibold text-slate-900">
                          {formatPKR(c.monthlyFee, { lang })}
                        </td>
                        <td className="px-4 py-3">
                          {c.nextDueDate ? (
                            <span
                              className={`font-medium ${
                                isOverdue ? 'text-rose-700' : 'text-slate-700'
                              }`}
                            >
                              {formatDate(c.nextDueDate, lang)}
                              {isOverdue && (
                                <span className="ms-1 rounded bg-rose-100 px-1 py-0.5 text-[10px] font-semibold text-rose-700">
                                  Overdue
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3 w-3 text-slate-400" />
                            {c.usersCount} users • {c.projectsCount} projects
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {c.isActive ? (
                            <Badge variant="success">Service ON</Badge>
                          ) : (
                            <div>
                              <Badge variant="danger">Service OFF</Badge>
                              <div className="mt-0.5 max-w-[180px] truncate text-[10px] text-rose-600">
                                {c.suspendReason}
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-end">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {c.isActive ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setSuspendTarget(c);
                                  setSuspendReason(
                                    c.suspendReason ||
                                      'Monthly subscription fee overdue. Please contact Super Admin.'
                                  );
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                              >
                                <Power className="h-3 w-3" />
                                {lang === 'ur' ? 'بند کریں' : 'Turn OFF'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleActivate(c)}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                              >
                                <Power className="h-3 w-3" />
                                {lang === 'ur' ? 'چالو کریں' : 'Turn ON'}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => void handleMarkPaid(c)}
                              title="Mark monthly fee paid (+1 month)"
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                            >
                              <CalendarCheck className="h-3 w-3" />
                              +1 Mo
                            </button>

                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              title="Edit client / reset password"
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => setDeleteTarget(c)}
                              title="Delete client"
                              className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Add Client Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={lang === 'ur' ? 'نیا کلائنٹ شامل کریں' : 'Add New SaaS Client'}
        subtitle={
          lang === 'ur'
            ? 'کلائنٹ کی کمپنی، یوزرنیم اور پاس ورڈ سیٹ کریں'
            : 'Creates an isolated cloud workspace and login credentials for this client.'
        }
      >
        <form onSubmit={handleAddClient} className="space-y-3 text-xs">
          {addError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-700">
              {addError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Company Name *</label>
              <input
                type="text"
                value={addForm.companyName}
                onChange={(e) => setAddForm({ ...addForm, companyName: e.target.value })}
                placeholder="e.g. Al-Noor Builders"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">
                Company Name (Urdu)
              </label>
              <input
                type="text"
                dir="rtl"
                value={addForm.companyNameUr}
                onChange={(e) => setAddForm({ ...addForm, companyNameUr: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Owner Name *</label>
              <input
                type="text"
                value={addForm.ownerName}
                onChange={(e) => setAddForm({ ...addForm, ownerName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Phone</label>
              <input
                type="text"
                value={addForm.ownerPhone}
                onChange={(e) => setAddForm({ ...addForm, ownerPhone: e.target.value })}
                placeholder="0300-1234567"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Email</label>
              <input
                type="email"
                value={addForm.ownerEmail}
                onChange={(e) => setAddForm({ ...addForm, ownerEmail: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Login Username *</label>
              <input
                type="text"
                value={addForm.username}
                onChange={(e) => setAddForm({ ...addForm, username: e.target.value })}
                placeholder="e.g. alnoor"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Login Password *</label>
              <input
                type="text"
                value={addForm.password}
                onChange={(e) => setAddForm({ ...addForm, password: e.target.value })}
                placeholder="Set client password"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Monthly Fee (PKR)</label>
              <input
                type="number"
                min="0"
                value={addForm.monthlyFee}
                onChange={(e) => setAddForm({ ...addForm, monthlyFee: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Next Due Date</label>
              <input
                type="date"
                value={addForm.nextDueDate}
                onChange={(e) => setAddForm({ ...addForm, nextDueDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={addSubmitting}
              className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {addSubmitting ? 'Creating...' : 'Create Client'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Client / Reset Password Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Edit Client — ${editTarget?.companyName || ''}`}
        subtitle={`Username: ${editTarget?.ownerUsername || ''}`}
      >
        <form onSubmit={handleEditClient} className="space-y-3 text-xs">
          {editError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-700">
              {editError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Company Name *</label>
              <input
                type="text"
                value={editForm.companyName}
                onChange={(e) => setEditForm({ ...editForm, companyName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Owner Name *</label>
              <input
                type="text"
                value={editForm.ownerName}
                onChange={(e) => setEditForm({ ...editForm, ownerName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Phone</label>
              <input
                type="text"
                value={editForm.ownerPhone}
                onChange={(e) => setEditForm({ ...editForm, ownerPhone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Email</label>
              <input
                type="email"
                value={editForm.ownerEmail}
                onChange={(e) => setEditForm({ ...editForm, ownerEmail: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Monthly Fee (PKR)</label>
              <input
                type="number"
                min="0"
                value={editForm.monthlyFee}
                onChange={(e) => setEditForm({ ...editForm, monthlyFee: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Next Due Date</label>
              <input
                type="date"
                value={editForm.nextDueDate}
                onChange={(e) => setEditForm({ ...editForm, nextDueDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-700">
              Reset Password (leave empty to keep unchanged)
            </label>
            <input
              type="text"
              value={editForm.newPassword}
              onChange={(e) => setEditForm({ ...editForm, newPassword: e.target.value })}
              placeholder="Enter new password if resetting"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editSubmitting}
              className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {editSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Suspend Service Modal */}
      <Modal
        open={Boolean(suspendTarget)}
        onClose={() => setSuspendTarget(null)}
        title={`Turn OFF Service — ${suspendTarget?.companyName || ''}`}
        subtitle="The client will be locked out immediately until you turn the service back ON."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConfirmSuspend} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium text-slate-700">
              Suspension Message Shown to Client
            </label>
            <textarea
              rows={3}
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSuspendTarget(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={suspendSubmitting}
              className="rounded-lg bg-rose-600 px-4 py-2 font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {suspendSubmitting ? 'Suspending...' : 'Turn Service OFF'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Client Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete Client — ${deleteTarget?.companyName || ''}`}
        subtitle="This permanently deletes this client and all of their company data from Supabase."
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-800">
            Are you sure you want to permanently remove <strong>{deleteTarget?.companyName}</strong>{' '}
            (username: <code>{deleteTarget?.ownerUsername}</code>)?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleteSubmitting}
              onClick={() => void handleConfirmDelete()}
              className="rounded-lg bg-rose-600 px-4 py-2 font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {deleteSubmitting ? 'Deleting...' : 'Delete Permanently'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Change Admin Credentials Modal */}
      <Modal
        open={credOpen}
        onClose={() => setCredOpen(false)}
        title="Super Admin Login Credentials"
        subtitle="Update your Super Admin username or password."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleChangeCredentials} className="space-y-3 text-xs">
          {credError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-700">
              {credError}
            </div>
          )}
          <div>
            <label className="mb-1 block font-medium text-slate-700">Current Password *</label>
            <input
              type="password"
              value={credForm.currentPassword}
              onChange={(e) => setCredForm({ ...credForm, currentPassword: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
              required
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Super Admin Username *</label>
            <input
              type="text"
              value={credForm.newUsername}
              onChange={(e) => setCredForm({ ...credForm, newUsername: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              required
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">
              New Password (leave empty to keep current)
            </label>
            <input
              type="password"
              value={credForm.newPassword}
              onChange={(e) => setCredForm({ ...credForm, newPassword: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCredOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={credSubmitting}
              className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {credSubmitting ? 'Updating...' : 'Save Credentials'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
