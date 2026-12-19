import React, { useMemo, useState } from 'react';
import { Edit2, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { IncomeCategory, IncomeEntry } from '../types';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../i18n/translations';
import { calculateCompanyTotals, calculateProjectSummary } from '../services/accountingEngine';
import { formatDate, formatPKR } from '../utils/currency';
import { getAccessibleProjects, hasPermission } from '../utils/security';
import { Badge } from '../components/ui/Badge';
import { Modal, SoftDeleteModal } from '../components/ui/Modal';

const INCOME_CATEGORIES: IncomeCategory[] = [
  'Investor',
  'Client Payment',
  'FWO',
  'Government Department',
  'Company Contribution',
  'Other',
];

export const IncomePage: React.FC = () => {
  const {
    state,
    lang,
    currentUser,
    selectedProjectId,
    recordIncome,
    updateIncome,
    softDeleteIncome,
    openPrintReport,
  } = useApp();
  const t = useTranslations(lang);

  const projects = useMemo(
    () => getAccessibleProjects(currentUser, state.projects),
    [currentUser, state.projects]
  );
  const projectIds = useMemo(() => new Set(projects.map((p) => p.id)), [projects]);

  const [projectFilter, setProjectFilter] = useState(selectedProjectId || 'all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<IncomeEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<IncomeEntry | null>(null);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    projectId: selectedProjectId || projects[0]?.id || '',
    sourceName: '',
    category: 'Client Payment' as IncomeCategory,
    amount: '',
    receivingDate: new Date().toISOString().slice(0, 10),
    receivingAccount: '',
    paymentMethod: 'Bank Transfer',
    referenceNumber: '',
    description: '',
    editReason: '',
  });

  const uniqueSources = useMemo(() => {
    const s = new Set<string>();
    state.incomes
      .filter((i) => !i.isDeleted && projectIds.has(i.projectId))
      .forEach((i) => s.add(i.sourceName));
    return Array.from(s).sort();
  }, [state.incomes, projectIds]);

  const filtered = useMemo(() => {
    return state.incomes
      .filter((i) => !i.isDeleted && projectIds.has(i.projectId))
      .filter((i) => {
        if (projectFilter !== 'all' && i.projectId !== projectFilter) return false;
        if (categoryFilter !== 'all' && i.category !== categoryFilter) return false;
        if (sourceFilter !== 'all' && i.sourceName !== sourceFilter) return false;
        if (dateFrom && i.receivingDate < dateFrom) return false;
        if (dateTo && i.receivingDate > dateTo) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            i.sourceName.toLowerCase().includes(q) ||
            i.txNumber.toLowerCase().includes(q) ||
            i.referenceNumber.toLowerCase().includes(q) ||
            i.description.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.receivingDate.localeCompare(a.receivingDate));
  }, [state.incomes, projectIds, projectFilter, categoryFilter, sourceFilter, dateFrom, dateTo, search]);

  const totalFiltered = useMemo(
    () => filtered.reduce((sum, i) => sum + i.amount, 0),
    [filtered]
  );

  const companyTotals = useMemo(
    () => calculateCompanyTotals(state, projects.filter((p) => !p.isArchived).map((p) => p.id)),
    [state, projects]
  );

  const projectIncomeSummaries = useMemo(
    () =>
      projects
        .filter((p) => !p.isArchived)
        .map((p) => ({
          project: p,
          summary: calculateProjectSummary(state, p.id),
        })),
    [projects, state]
  );

  const openAdd = () => {
    setEditing(null);
    setForm({
      projectId: projectFilter !== 'all' ? projectFilter : projects[0]?.id || '',
      sourceName: '',
      category: 'Client Payment',
      amount: '',
      receivingDate: new Date().toISOString().slice(0, 10),
      receivingAccount: '',
      paymentMethod: 'Bank Transfer',
      referenceNumber: '',
      description: '',
      editReason: '',
    });
    setError('');
    setModalOpen(true);
  };

  const openEdit = (entry: IncomeEntry) => {
    setEditing(entry);
    setForm({
      projectId: entry.projectId,
      sourceName: entry.sourceName,
      category: entry.category,
      amount: String(entry.amount),
      receivingDate: entry.receivingDate,
      receivingAccount: entry.receivingAccount,
      paymentMethod: entry.paymentMethod,
      referenceNumber: entry.referenceNumber,
      description: entry.description,
      editReason: '',
    });
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!form.projectId || !form.sourceName.trim() || !amount || amount <= 0) {
      setError('Project, Source Name, and valid Amount are required.');
      return;
    }

    if (editing) {
      const res = updateIncome(
        editing.id,
        {
          sourceName: form.sourceName.trim(),
          category: form.category,
          amount,
          receivingDate: form.receivingDate,
          receivingAccount: form.receivingAccount.trim(),
          paymentMethod: form.paymentMethod.trim(),
          referenceNumber: form.referenceNumber.trim(),
          description: form.description.trim(),
        },
        form.editReason
      );
      if (!res.ok) {
        setError(res.error || 'Failed to update income.');
        return;
      }
    } else {
      const res = recordIncome({
        projectId: form.projectId,
        sourceName: form.sourceName.trim(),
        category: form.category,
        amount,
        receivingDate: form.receivingDate,
        receivingAccount: form.receivingAccount.trim(),
        paymentMethod: form.paymentMethod.trim(),
        referenceNumber: form.referenceNumber.trim(),
        description: form.description.trim(),
      });
      if (!res.ok) {
        setError(res.error || 'Failed to record income.');
        return;
      }
    }
    setModalOpen(false);
  };

  const handlePrint = () => {
    const projName =
      projectFilter === 'all'
        ? t.common.allProjects
        : projects.find((p) => p.id === projectFilter)?.name;
    openPrintReport({
      title: lang === 'ur' ? 'آمدنی اور سرمایہ کاری لیجر' : 'Income & Investment Ledger Report',
      projectName: projName,
      dateRangeLabel: `${dateFrom || 'Start'} — ${dateTo || 'Present'}`,
      filtersSummary: `Category: ${categoryFilter} | Source: ${sourceFilter}`,
      summaryCards: [
        { label: 'Entries Count', value: String(filtered.length) },
        { label: 'Total Amount Received', value: formatPKR(totalFiltered, { lang }) },
      ],
      columns: ['TX #', 'Date', 'Project', 'Source / Investor', 'Category', 'Account', 'Method', 'Amount (PKR)'],
      rows: filtered.map((i) => [
        i.txNumber,
        formatDate(i.receivingDate, lang),
        state.projects.find((p) => p.id === i.projectId)?.code || '',
        i.sourceName,
        i.category,
        i.receivingAccount,
        i.paymentMethod,
        formatPKR(i.amount, { lang }),
      ]),
      totalsRow: ['', '', '', '', '', '', t.common.total, formatPKR(totalFiltered, { lang })],
    });
  };

  return (
    <div className="space-y-4">
      {/* Top Company & Per-Project Funds Summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {lang === 'ur'
              ? 'کل کمپنی فنڈز اور پروجیکٹ کے مطابق رقم'
              : 'Company Funds & Project-Wise Summary'}
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5">
              <span className="text-emerald-700">
                {lang === 'ur' ? 'کل آمدنی و سرمایہ کاری' : 'Total Company Income & Investment'}:{' '}
              </span>
              <strong className="text-emerald-900">
                {formatPKR(companyTotals.totalIncomeReceived, { lang })}
              </strong>
            </div>
            {companyTotals.totalSalariesPaid > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5">
                <span className="text-amber-700">
                  {lang === 'ur' ? 'ادا شدہ سیلری' : 'Salaries Paid'}:{' '}
                </span>
                <strong className="text-amber-900">
                  −{formatPKR(companyTotals.totalSalariesPaid, { lang })}
                </strong>
              </div>
            )}
            <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5">
              <span className="text-sky-700">
                {lang === 'ur' ? 'کل دستیاب کیش (کمپنی)' : 'Total Cash With Company'}:{' '}
              </span>
              <strong className="text-sky-900">
                {formatPKR(companyTotals.totalAvailableCash, { lang })}
              </strong>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {projectIncomeSummaries.map(({ project: p, summary: s }) => (
            <div
              key={p.id}
              onClick={() => setProjectFilter(projectFilter === p.id ? 'all' : p.id)}
              className={`cursor-pointer rounded-lg border p-3 text-xs transition-all ${
                projectFilter === p.id
                  ? 'border-emerald-500 bg-emerald-50/40 ring-1 ring-emerald-400'
                  : 'border-slate-200 bg-slate-50/60 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold text-slate-500">{p.code}</span>
                <span className="truncate font-semibold text-slate-900">{p.name}</span>
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-[11px] text-slate-500">
                  {lang === 'ur' ? 'موصول شدہ' : 'Income / Inv'}:
                </span>
                <strong className="text-sm font-bold text-emerald-700">
                  {formatPKR(s.totalFundsReceived, { lang })}
                </strong>
              </div>
              <div className="mt-0.5 flex items-baseline justify-between text-[11px] text-slate-500">
                <span>{lang === 'ur' ? 'پروجیکٹ پول' : 'Pool Cash'}:</span>
                <span className="font-medium text-slate-700">
                  {formatPKR(s.projectPoolRemainingCash, { lang })}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute start-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.common.search}
                className="w-44 rounded-lg border border-slate-200 py-1.5 pe-3 ps-8 text-xs"
              />
            </div>
            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            >
              <option value="all">{t.common.allProjects}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            >
              <option value="all">{t.common.allCategories}</option>
              {INCOME_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            >
              <option value="all">{t.income.allSources}</option>
              {uniqueSources.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              {t.common.exportPdf}
            </button>
            {hasPermission(currentUser, 'canRecordIncome') && (
              <button
                type="button"
                onClick={openAdd}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <Plus className="h-4 w-4" />
                {t.income.recordIncome}
              </button>
            )}
          </div>
        </div>

        {/* Summary Strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
          <span className="text-slate-500">
            {t.common.entries}: <strong>{filtered.length}</strong>
            {sourceFilter !== 'all' && ` • ${sourceFilter}`}
          </span>
          <span className="font-semibold text-emerald-700">
            {t.common.total}: {formatPKR(totalFiltered, { lang })}
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-start">{t.common.txNo}</th>
                <th className="px-4 py-3 text-start">{t.common.date}</th>
                <th className="px-4 py-3 text-start">{t.common.project}</th>
                <th className="px-4 py-3 text-start">{t.income.sourceName}</th>
                <th className="px-4 py-3 text-start">{t.common.category}</th>
                <th className="px-4 py-3 text-start">{t.income.receivingAccount}</th>
                <th className="px-4 py-3 text-end">{t.common.amount}</th>
                <th className="px-4 py-3 text-end">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const proj = state.projects.find((p) => p.id === item.projectId);
                  const creator = state.users.find((u) => u.id === item.createdBy);
                  const isCapital =
                    item.category === 'Investor' || item.category === 'Company Contribution';
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                        {item.txNumber}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {formatDate(item.receivingDate, lang)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-slate-800">{proj?.code}</span>
                        <p className="text-[11px] text-slate-400">{proj?.name}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{item.sourceName}</div>
                        <div className="text-[11px] text-slate-400">{item.description}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={isCapital ? 'info' : 'success'}>{item.category}</Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        <div>{item.receivingAccount}</div>
                        <div className="text-[11px] text-slate-400">
                          {item.paymentMethod} • Ref: {item.referenceNumber || '—'} • By{' '}
                          {creator?.username}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-end font-bold text-emerald-700">
                        {formatPKR(item.amount, { lang })}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-1">
                          {hasPermission(currentUser, 'canEditIncome') && proj?.status !== 'closed' && (
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              title={t.common.edit}
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {hasPermission(currentUser, 'canDeleteFinancials') &&
                            proj?.status !== 'closed' && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item)}
                                className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                                title={t.common.delete}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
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

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t.income.editIncome : t.income.modalTitle}
      >
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-700">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.common.project} *</label>
              <select
                value={form.projectId}
                disabled={Boolean(editing)}
                onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                required
              >
                {projects
                  .filter((p) => p.status !== 'closed')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.common.category} *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as IncomeCategory })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                {INCOME_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.income.sourceName} *</label>
              <input
                type="text"
                value={form.sourceName}
                onChange={(e) => setForm({ ...form, sourceName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.common.amount} *</label>
              <input
                type="number"
                min="1"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.income.receivingDate} *</label>
              <input
                type="date"
                value={form.receivingDate}
                onChange={(e) => setForm({ ...form, receivingDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.income.receivingAccount} *</label>
              <input
                type="text"
                value={form.receivingAccount}
                onChange={(e) => setForm({ ...form, receivingAccount: e.target.value })}
                placeholder={lang === 'ur' ? 'بینک یا کیش اکاؤنٹ' : 'Bank or Cash Account'}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.common.method} *</label>
              <input
                type="text"
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-700">{t.common.reference}</label>
            <input
              type="text"
              value={form.referenceNumber}
              onChange={(e) => setForm({ ...form, referenceNumber: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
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

          {editing && (
            <div>
              <label className="mb-1 block font-medium text-amber-800">
                {t.common.editReason} *
              </label>
              <input
                type="text"
                value={form.editReason}
                onChange={(e) => setForm({ ...form, editReason: e.target.value })}
                className="w-full rounded-lg border border-amber-300 bg-amber-50/40 px-3 py-2 text-xs"
                required
              />
            </div>
          )}

          <div className="rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-600">
            {t.income.noteRule}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white hover:bg-emerald-800"
            >
              {t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      <SoftDeleteModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        recordLabel={
          deleteTarget
            ? `${deleteTarget.txNumber} — ${deleteTarget.sourceName} (${formatPKR(
                deleteTarget.amount,
                { lang }
              )})`
            : ''
        }
        onConfirm={(reason) => {
          if (deleteTarget) softDeleteIncome(deleteTarget.id, reason);
        }}
      />
    </div>
  );
};
