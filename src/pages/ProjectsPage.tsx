import React, { useMemo, useState } from 'react';
import { Archive, Edit2, Eye, MapPin, Plus, Search } from 'lucide-react';
import { Project, ProjectStatus } from '../types';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../i18n/translations';
import { calculateProjectSummary } from '../services/accountingEngine';
import { formatDate, formatPKR } from '../utils/currency';
import { getAccessibleProjects, hasPermission } from '../utils/security';
import { ProjectStatusBadge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';

export const ProjectsPage: React.FC = () => {
  const { state, lang, currentUser, navigate, createProject, updateProject } = useApp();
  const t = useTranslations(lang);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState({
    name: '',
    code: '',
    clientName: '',
    location: '',
    description: '',
    startDate: new Date().toISOString().slice(0, 10),
    expectedCompletionDate: '',
    budget: '',
    status: 'active' as ProjectStatus,
  });

  const canCreate = hasPermission(currentUser, 'canCreateProject');
  const canEdit = hasPermission(currentUser, 'canEditProject');

  const projects = useMemo(() => {
    return getAccessibleProjects(currentUser, state.projects).filter((p) => {
      if (!showArchived && p.isArchived) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (dateFrom && p.startDate < dateFrom) return false;
      if (dateTo && p.startDate > dateTo) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.clientName.toLowerCase().includes(q) ||
          p.location.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [currentUser, state.projects, showArchived, statusFilter, dateFrom, dateTo, search]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      code: `PRJ-${String(state.projects.length + 1).padStart(3, '0')}`,
      clientName: '',
      location: '',
      description: '',
      startDate: new Date().toISOString().slice(0, 10),
      expectedCompletionDate: '',
      budget: '',
      status: 'active',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (p: Project) => {
    setEditing(p);
    setForm({
      name: p.name,
      code: p.code,
      clientName: p.clientName,
      location: p.location,
      description: p.description,
      startDate: p.startDate,
      expectedCompletionDate: p.expectedCompletionDate,
      budget: p.budget ? String(p.budget) : '',
      status: p.status,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.code.trim() || !form.clientName.trim() || !form.location.trim()) {
      setFormError('Project Name, Code, Client, and Location are required.');
      return;
    }
    const payload = {
      name: form.name.trim(),
      code: form.code.trim().toUpperCase(),
      clientName: form.clientName.trim(),
      location: form.location.trim(),
      description: form.description.trim(),
      startDate: form.startDate,
      expectedCompletionDate: form.expectedCompletionDate,
      budget: form.budget ? Number(form.budget) : undefined,
      status: form.status,
    };

    const res = editing
      ? updateProject(editing.id, payload, 'Updated project details')
      : createProject(payload);

    if (!res.ok) {
      setFormError(res.error || 'Failed to save project.');
      return;
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute start-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.common.search}
              className="w-56 rounded-lg border border-slate-200 py-1.5 pe-3 ps-8 text-xs focus:border-slate-900 focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
          >
            <option value="all">{t.common.allStatuses}</option>
            <option value="active">{t.status.active}</option>
            <option value="on_hold">{t.status.on_hold}</option>
            <option value="completed">{t.status.completed}</option>
            <option value="closed">{t.status.closed}</option>
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
            title={t.common.dateFrom}
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
            title={t.common.dateTo}
          />
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-slate-300"
            />
            {t.projects.showArchived}
          </label>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            {t.projects.newProject}
          </button>
        )}
      </div>

      {/* Projects Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-start">{t.common.project}</th>
                <th className="px-4 py-3 text-start">{t.projects.client}</th>
                <th className="px-4 py-3 text-start">{t.common.status}</th>
                <th className="px-4 py-3 text-end">{t.dashboard.received}</th>
                <th className="px-4 py-3 text-end">{t.dashboard.expenses}</th>
                <th className="px-4 py-3 text-end">{t.dashboard.availableCash}</th>
                <th className="px-4 py-3 text-end">{t.dashboard.profitLoss}</th>
                <th className="px-4 py-3 text-end">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {projects.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                projects.map((p) => {
                  const s = calculateProjectSummary(state, p.id);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                          <span className="font-mono font-medium text-slate-600">{p.code}</span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="h-3 w-3" /> {p.location}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div>{p.clientName}</div>
                        <div className="text-[11px] text-slate-400">
                          {formatDate(p.startDate, lang)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <ProjectStatusBadge status={p.status} />
                      </td>
                      <td className="px-4 py-3 text-end font-semibold text-emerald-700">
                        {formatPKR(s.totalFundsReceived, { lang })}
                      </td>
                      <td className="px-4 py-3 text-end font-semibold text-slate-900">
                        {formatPKR(s.totalExpenses, { lang })}
                      </td>
                      <td className="px-4 py-3 text-end font-semibold text-sky-700">
                        {formatPKR(s.totalCashRemaining, { lang })}
                      </td>
                      <td
                        className={`px-4 py-3 text-end font-bold ${
                          s.netProfitLoss >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatPKR(s.netProfitLoss, { lang })}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => navigate('project_detail', p.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            {t.common.viewDetails}
                          </button>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(p)}
                                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                title={t.common.edit}
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateProject(
                                    p.id,
                                    { isArchived: !p.isArchived },
                                    p.isArchived ? 'Unarchived project' : 'Archived project'
                                  )
                                }
                                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-amber-700"
                                title={p.isArchived ? 'Unarchive' : 'Archive'}
                              >
                                <Archive className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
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

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t.projects.editProject : t.projects.createProjectTitle}
      >
        <form onSubmit={handleSave} className="space-y-3.5 text-xs">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block font-medium text-slate-700">{t.projects.name} *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.projects.code} *</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.projects.client} *</label>
              <input
                type="text"
                value={form.clientName}
                onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.projects.location} *</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-700">{t.common.description}</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.projects.startDate} *</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.projects.expectedCompletion}</label>
              <input
                type="date"
                value={form.expectedCompletionDate}
                onChange={(e) => setForm({ ...form, expectedCompletionDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.projects.budget}</label>
              <input
                type="number"
                min="0"
                value={form.budget}
                onChange={(e) => setForm({ ...form, budget: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-700">{t.common.status}</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatus })}
              disabled={editing?.status === 'closed'}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="active">{t.status.active}</option>
              <option value="on_hold">{t.status.on_hold}</option>
              <option value="completed">{t.status.completed}</option>
              {editing?.status === 'closed' && <option value="closed">{t.status.closed}</option>}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              {t.common.save}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
