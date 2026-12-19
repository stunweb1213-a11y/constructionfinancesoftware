import React, { useMemo, useState } from 'react';
import { Edit2, Layers, Plus, Printer } from 'lucide-react';
import { ExpenseCategory } from '../types';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../i18n/translations';
import { formatDate, formatPKR } from '../utils/currency';
import { getAccessibleProjects, hasPermission } from '../utils/security';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';

type DatePreset = 'all' | 'today' | 'yesterday' | 'week' | 'month' | 'custom';

function getPresetDates(preset: DatePreset): { from: string; to: string } {
  const now = new Date();
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  if (preset === 'today') {
    const s = fmt(now);
    return { from: s, to: s };
  }
  if (preset === 'yesterday') {
    const y = new Date(now);
    y.setDate(now.getDate() - 1);
    const s = fmt(y);
    return { from: s, to: s };
  }
  if (preset === 'week') {
    const w = new Date(now);
    w.setDate(now.getDate() - 7);
    return { from: fmt(w), to: fmt(now) };
  }
  if (preset === 'month') {
    const m = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: fmt(m), to: fmt(now) };
  }
  return { from: '', to: '' };
}

export const CategoriesPage: React.FC = () => {
  const { state, lang, currentUser, createCategory, updateCategory, openPrintReport } = useApp();
  const t = useTranslations(lang);

  const projects = useMemo(
    () => getAccessibleProjects(currentUser, state.projects),
    [currentUser, state.projects]
  );
  const projectIds = useMemo(() => new Set(projects.map((p) => p.id)), [projects]);

  const [selectedCatId, setSelectedCatId] = useState<string>(
    state.categories[0]?.id || ''
  );
  const [preset, setPreset] = useState<DatePreset>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [userFilter, setUserFilter] = useState('all');
  const [supplierFilter, setSupplierFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseCategory | null>(null);
  const [catForm, setCatForm] = useState({ name: '', nameUr: '', description: '' });
  const [error, setError] = useState('');

  const applyPreset = (p: DatePreset) => {
    setPreset(p);
    if (p !== 'custom') {
      const range = getPresetDates(p);
      setDateFrom(range.from);
      setDateTo(range.to);
    }
  };

  const selectedCategory = state.categories.find((c) => c.id === selectedCatId);

  const categoryTotalsMap = useMemo(() => {
    const m = new Map<string, number>();
    state.expenses
      .filter((e) => !e.isDeleted && projectIds.has(e.projectId))
      .forEach((e) => {
        m.set(e.categoryId, (m.get(e.categoryId) || 0) + e.amount);
      });
    return m;
  }, [state.expenses, projectIds]);

  const filteredExpenses = useMemo(() => {
    return state.expenses
      .filter((e) => !e.isDeleted && projectIds.has(e.projectId) && e.categoryId === selectedCatId)
      .filter((e) => {
        if (projectFilter !== 'all' && e.projectId !== projectFilter) return false;
        if (userFilter !== 'all' && e.paidByUserId !== userFilter) return false;
        if (supplierFilter !== 'all' && e.supplierId !== supplierFilter) return false;
        if (dateFrom && e.date < dateFrom) return false;
        if (dateTo && e.date > dateTo) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [
    state.expenses,
    projectIds,
    selectedCatId,
    projectFilter,
    userFilter,
    supplierFilter,
    dateFrom,
    dateTo,
  ]);

  const stats = useMemo(() => {
    const cash = filteredExpenses
      .filter((e) => e.paymentType === 'CASH')
      .reduce((s, e) => s + e.amount, 0);
    const credit = filteredExpenses
      .filter((e) => e.paymentType === 'CREDIT')
      .reduce((s, e) => s + e.amount, 0);
    return { count: filteredExpenses.length, cash, credit, total: cash + credit };
  }, [filteredExpenses]);

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const res = editing
      ? updateCategory(editing.id, {
          name: catForm.name.trim(),
          nameUr: catForm.nameUr.trim(),
          description: catForm.description.trim(),
        })
      : createCategory({
          name: catForm.name.trim(),
          nameUr: catForm.nameUr.trim() || catForm.name.trim(),
          description: catForm.description.trim(),
          isActive: true,
        });

    if (!res.ok) {
      setError(res.error || 'Failed to save category.');
      return;
    }
    setModalOpen(false);
  };

  const handlePrintCategory = () => {
    if (!selectedCategory) return;
    openPrintReport({
      title: `${lang === 'ur' ? selectedCategory.nameUr : selectedCategory.name} — Category Report`,
      projectName:
        projectFilter === 'all'
          ? t.common.allProjects
          : projects.find((p) => p.id === projectFilter)?.name,
      dateRangeLabel: `${dateFrom || 'Start'} — ${dateTo || 'Present'}`,
      summaryCards: [
        { label: 'Total Purchases', value: String(stats.count) },
        { label: 'Cash Purchases', value: formatPKR(stats.cash, { lang }) },
        { label: 'Credit Purchases', value: formatPKR(stats.credit, { lang }) },
        { label: 'Total Category Expense', value: formatPKR(stats.total, { lang }) },
      ],
      columns: ['TX #', 'Date', 'Project', 'Supplier', 'User', 'Type', 'Description', 'Amount (PKR)'],
      rows: filteredExpenses.map((e) => [
        e.txNumber,
        formatDate(e.date, lang),
        state.projects.find((p) => p.id === e.projectId)?.code || '',
        state.suppliers.find((s) => s.id === e.supplierId)?.name || 'Direct',
        state.users.find((u) => u.id === e.paidByUserId)?.fullName || 'Pool',
        e.paymentType,
        e.description,
        formatPKR(e.amount, { lang }),
      ]),
      totalsRow: ['', '', '', '', '', '', t.common.total, formatPKR(stats.total, { lang })],
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left: Categories List */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs xl:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">{t.nav.categories}</h3>
            {hasPermission(currentUser, 'canManageCategories') && (
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setCatForm({ name: '', nameUr: '', description: '' });
                  setError('');
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                {t.common.add}
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {state.categories.map((cat) => {
              const total = categoryTotalsMap.get(cat.id) || 0;
              const isSel = cat.id === selectedCatId;
              return (
                <div
                  key={cat.id}
                  onClick={() => setSelectedCatId(cat.id)}
                  className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-xs transition-colors ${
                    isSel
                      ? 'border-amber-400 bg-amber-50/80 font-semibold text-slate-900'
                      : 'border-slate-100 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Layers className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">
                      {lang === 'ur' ? cat.nameUr : cat.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-semibold text-slate-700">
                      {formatPKR(total, { lang })}
                    </span>
                    {hasPermission(currentUser, 'canManageCategories') && (
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setEditing(cat);
                          setCatForm({
                            name: cat.name,
                            nameUr: cat.nameUr,
                            description: cat.description,
                          });
                          setError('');
                          setModalOpen(true);
                        }}
                        className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-800"
                      >
                        <Edit2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Category Detailed Report */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs xl:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {selectedCategory
                  ? `${lang === 'ur' ? selectedCategory.nameUr : selectedCategory.name} — ${t.categories.reportSuffix}`
                  : t.nav.categories}
              </h3>
              <p className="text-xs text-slate-500">{selectedCategory?.description}</p>
            </div>
            <button
              type="button"
              onClick={handlePrintCategory}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              {t.common.exportPdf}
            </button>
          </div>

          {/* Preset & Cross Filters */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', t.categories.allTime],
                  ['today', t.common.today],
                  ['yesterday', t.common.yesterday],
                  ['week', t.common.thisWeek],
                  ['month', t.common.thisMonth],
                  ['custom', t.common.customRange],
                ] as Array<[DatePreset, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyPreset(key)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                    preset === key
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              {preset === 'custom' && (
                <>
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
                </>
              )}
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
                value={userFilter}
                onChange={(e) => setUserFilter(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
              >
                <option value="all">{t.common.allUsers}</option>
                {state.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName}
                  </option>
                ))}
              </select>
              <select
                value={supplierFilter}
                onChange={(e) => setSupplierFilter(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
              >
                <option value="all">{t.common.allSuppliers}</option>
                {state.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 4 Stats */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <span className="text-[11px] text-slate-500">{t.categories.totalPurchases}</span>
              <p className="text-sm font-bold text-slate-900">{stats.count}</p>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5">
              <span className="text-[11px] text-emerald-700">{t.categories.cashPurchases}</span>
              <p className="text-sm font-bold text-emerald-900">
                {formatPKR(stats.cash, { lang })}
              </p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5">
              <span className="text-[11px] text-amber-700">{t.categories.creditPurchases}</span>
              <p className="text-sm font-bold text-amber-900">
                {formatPKR(stats.credit, { lang })}
              </p>
            </div>
            <div className="rounded-lg border border-slate-900 bg-slate-900 p-2.5 text-white">
              <span className="text-[11px] text-slate-300">{t.categories.totalCategoryExpense}</span>
              <p className="text-sm font-bold">{formatPKR(stats.total, { lang })}</p>
            </div>
          </div>

          {/* Transactions Table */}
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-start">{t.common.date}</th>
                  <th className="px-3 py-2 text-start">{t.common.project}</th>
                  <th className="px-3 py-2 text-start">{t.common.supplier}</th>
                  <th className="px-3 py-2 text-start">{t.common.user}</th>
                  <th className="px-3 py-2 text-start">{t.common.type}</th>
                  <th className="px-3 py-2 text-start">{t.common.description}</th>
                  <th className="px-3 py-2 text-end">{t.common.amount}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-slate-400">
                      {t.common.noData}
                    </td>
                  </tr>
                ) : (
                  filteredExpenses.map((e) => (
                    <tr key={e.id}>
                      <td className="px-3 py-2 text-slate-700">{formatDate(e.date, lang)}</td>
                      <td className="px-3 py-2 font-medium text-slate-800">
                        {state.projects.find((p) => p.id === e.projectId)?.code}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {state.suppliers.find((s) => s.id === e.supplierId)?.name || 'Direct'}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {state.users.find((u) => u.id === e.paidByUserId)?.fullName || 'Pool'}
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant={e.paymentType === 'CASH' ? 'success' : 'warning'}>
                          {e.paymentType}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-slate-800">{e.description}</td>
                      <td className="px-3 py-2 text-end font-semibold text-slate-900">
                        {formatPKR(e.amount, { lang })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Add / Edit Category Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t.categories.editCategory : t.categories.addCategory}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveCategory} className="space-y-3 text-xs">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-700">
              {error}
            </div>
          )}
          <div>
            <label className="mb-1 block font-medium text-slate-700">{t.categories.nameEn} *</label>
            <input
              type="text"
              value={catForm.name}
              onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
              required
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">{t.categories.nameUr}</label>
            <input
              type="text"
              dir="rtl"
              value={catForm.nameUr}
              onChange={(e) => setCatForm({ ...catForm, nameUr: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">{t.common.description}</label>
            <textarea
              rows={2}
              value={catForm.description}
              onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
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
