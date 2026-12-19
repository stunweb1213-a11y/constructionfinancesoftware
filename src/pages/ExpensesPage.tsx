import React, { useMemo, useState } from 'react';
import { Edit2, Plus, Printer, RotateCcw, Search, Trash2 } from 'lucide-react';
import { Expense, ExpensePaymentSource, PaymentType } from '../types';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../i18n/translations';
import { calculateProjectSummary, calculateUserGlobalCash } from '../services/accountingEngine';
import { formatDate, formatPKR } from '../utils/currency';
import { getAccessibleProjects, hasPermission } from '../utils/security';
import { Badge } from '../components/ui/Badge';
import { Modal, SoftDeleteModal } from '../components/ui/Modal';

export const ExpensesPage: React.FC = () => {
  const {
    state,
    lang,
    currentUser,
    selectedProjectId,
    recordExpense,
    updateExpense,
    softDeleteExpense,
    reverseExpense,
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
  const [paymentTypeFilter, setPaymentTypeFilter] = useState('all');
  const [userFilter, setUserFilter] = useState('all');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [reverseTarget, setReverseTarget] = useState<Expense | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [formError, setFormError] = useState('');

  const defaultProjId =
    projectFilter !== 'all'
      ? projectFilter
      : projects.find((p) => p.status !== 'closed')?.id || projects[0]?.id || '';

  const [form, setForm] = useState({
    projectId: defaultProjId,
    categoryId: state.categories[0]?.id || '',
    description: '',
    amount: '',
    date: new Date().toISOString().slice(0, 10),
    paymentType: 'CASH' as PaymentType,
    paymentSource: 'USER_CASH' as ExpensePaymentSource,
    paidByUserId: currentUser.id,
    supplierId: '',
    invoiceNumber: '',
    notes: '',
    editReason: '',
  });

  const filtered = useMemo(() => {
    return state.expenses
      .filter((e) => !e.isDeleted && projectIds.has(e.projectId))
      .filter((e) => {
        if (projectFilter !== 'all' && e.projectId !== projectFilter) return false;
        if (categoryFilter !== 'all' && e.categoryId !== categoryFilter) return false;
        if (paymentTypeFilter !== 'all' && e.paymentType !== paymentTypeFilter) return false;
        if (userFilter !== 'all' && e.paidByUserId !== userFilter) return false;
        if (supplierFilter !== 'all' && e.supplierId !== supplierFilter) return false;
        if (dateFrom && e.date < dateFrom) return false;
        if (dateTo && e.date > dateTo) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            e.description.toLowerCase().includes(q) ||
            e.txNumber.toLowerCase().includes(q) ||
            e.invoiceNumber.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [
    state.expenses,
    projectIds,
    projectFilter,
    categoryFilter,
    paymentTypeFilter,
    userFilter,
    supplierFilter,
    dateFrom,
    dateTo,
    search,
  ]);

  const totals = useMemo(() => {
    const cash = filtered
      .filter((e) => e.paymentType === 'CASH')
      .reduce((s, e) => s + e.amount, 0);
    const credit = filtered
      .filter((e) => e.paymentType === 'CREDIT')
      .reduce((s, e) => s + e.amount, 0);
    return { cash, credit, total: cash + credit };
  }, [filtered]);

  const selectedBalanceHint = useMemo(() => {
    if (!form.projectId || form.paymentType === 'CREDIT') return null;
    if (form.paymentSource === 'PROJECT_POOL') {
      return calculateProjectSummary(state, form.projectId).projectPoolRemainingCash;
    }
    if (form.paymentSource === 'USER_CASH' && form.paidByUserId) {
      return calculateUserGlobalCash(state, form.paidByUserId).remainingCash;
    }
    return null;
  }, [state, form.projectId, form.paymentType, form.paymentSource, form.paidByUserId]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      projectId: defaultProjId,
      categoryId: state.categories[0]?.id || '',
      description: '',
      amount: '',
      date: new Date().toISOString().slice(0, 10),
      paymentType: 'CASH',
      paymentSource: 'USER_CASH',
      paidByUserId: currentUser.id,
      supplierId: '',
      invoiceNumber: '',
      notes: '',
      editReason: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (e: Expense) => {
    setEditing(e);
    setForm({
      projectId: e.projectId,
      categoryId: e.categoryId,
      description: e.description,
      amount: String(e.amount),
      date: e.date,
      paymentType: e.paymentType,
      paymentSource: e.paymentSource,
      paidByUserId: e.paidByUserId || currentUser.id,
      supplierId: e.supplierId || '',
      invoiceNumber: e.invoiceNumber,
      notes: e.notes,
      editReason: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const amount = Number(form.amount);
    const effectiveSource: ExpensePaymentSource =
      form.paymentType === 'CREDIT' ? 'SUPPLIER_CREDIT' : form.paymentSource;

    const payload = {
      projectId: form.projectId,
      categoryId: form.categoryId,
      description: form.description.trim(),
      amount,
      date: form.date,
      paymentType: form.paymentType,
      paymentSource: effectiveSource,
      paidByUserId:
        form.paymentType === 'CREDIT' || effectiveSource === 'USER_CASH'
          ? form.paidByUserId
          : undefined,
      supplierId: form.supplierId || undefined,
      invoiceNumber: form.invoiceNumber.trim(),
      notes: form.notes.trim(),
    };

    const res = editing
      ? updateExpense(editing.id, payload, form.editReason)
      : recordExpense(payload);

    if (!res.ok) {
      setFormError(res.error || 'Failed to save expense.');
      return;
    }
    setModalOpen(false);
  };

  const handlePrint = () => {
    const projName =
      projectFilter === 'all'
        ? t.common.allProjects
        : projects.find((p) => p.id === projectFilter)?.name;
    openPrintReport({
      title: lang === 'ur' ? 'پروجیکٹ اخراجات رپورٹ' : 'Project Expense Ledger Report',
      projectName: projName,
      dateRangeLabel: `${dateFrom || 'Start'} — ${dateTo || 'Present'}`,
      summaryCards: [
        { label: 'Cash Expenses', value: formatPKR(totals.cash, { lang }) },
        { label: 'Credit Purchases', value: formatPKR(totals.credit, { lang }) },
        { label: 'Total Expenses', value: formatPKR(totals.total, { lang }) },
      ],
      columns: ['TX #', 'Date', 'Project', 'Category', 'Description', 'Type', 'Paid By / Supplier', 'Amount (PKR)'],
      rows: filtered.map((e) => {
        const proj = state.projects.find((p) => p.id === e.projectId);
        const cat = state.categories.find((c) => c.id === e.categoryId);
        const u = state.users.find((x) => x.id === e.paidByUserId);
        const sup = state.suppliers.find((s) => s.id === e.supplierId);
        return [
          e.txNumber,
          formatDate(e.date, lang),
          proj?.code || '',
          cat?.name || '',
          e.description,
          e.paymentType,
          sup ? sup.name : u ? u.fullName : 'Project Pool',
          formatPKR(e.amount, { lang }),
        ];
      }),
      totalsRow: ['', '', '', '', '', '', t.common.total, formatPKR(totals.total, { lang })],
    });
  };

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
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
              {state.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'ur' ? c.nameUr : c.name}
                </option>
              ))}
            </select>
            <select
              value={paymentTypeFilter}
              onChange={(e) => setPaymentTypeFilter(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            >
              <option value="all">{t.expenses.cashAndCredit}</option>
              <option value="CASH">{t.expenses.cashOnly}</option>
              <option value="CREDIT">{t.expenses.creditOnly}</option>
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
            {hasPermission(currentUser, 'canRecordExpense') && (
              <button
                type="button"
                onClick={openAdd}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
                {t.expenses.recordExpense}
              </button>
            )}
          </div>
        </div>

        {/* Summary Bar */}
        <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-xs">
          <span className="text-slate-500">
            {t.common.entries}: <strong>{filtered.length}</strong>
          </span>
          <span className="text-slate-700">
            {t.expenses.cashOnly}: <strong>{formatPKR(totals.cash, { lang })}</strong>
          </span>
          <span className="text-amber-700">
            {t.expenses.creditOnly}: <strong>{formatPKR(totals.credit, { lang })}</strong>
          </span>
          <span className="font-bold text-slate-900">
            {t.common.total}: {formatPKR(totals.total, { lang })}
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
                <th className="px-4 py-3 text-start">{t.common.category}</th>
                <th className="px-4 py-3 text-start">{t.common.description}</th>
                <th className="px-4 py-3 text-start">{t.expenses.paymentSource}</th>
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
                  const cat = state.categories.find((c) => c.id === item.categoryId);
                  const user = state.users.find((u) => u.id === item.paidByUserId);
                  const sup = state.suppliers.find((s) => s.id === item.supplierId);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                        {item.txNumber}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{formatDate(item.date, lang)}</td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-slate-800">{proj?.code}</span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="neutral">
                          {lang === 'ur' && cat?.nameUr ? cat.nameUr : cat?.name}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{item.description}</div>
                        <div className="text-[11px] text-slate-400">
                          Inv: {item.invoiceNumber || '—'} {sup ? `• Supplier: ${sup.name}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={item.paymentType === 'CASH' ? 'success' : 'warning'}>
                          {item.paymentType}
                        </Badge>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {item.paymentSource === 'PROJECT_POOL'
                            ? 'Project Pool Cash'
                            : item.paymentSource === 'SUPPLIER_CREDIT'
                            ? `Credit (${user?.username || 'Staff'})`
                            : `User Cash (${user?.fullName || ''})`}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-end font-bold text-slate-900">
                        {formatPKR(item.amount, { lang })}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-1">
                          {hasPermission(currentUser, 'canEditExpense') &&
                            proj?.status !== 'closed' &&
                            !item.reversalOfId && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEdit(item)}
                                  className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                  title={t.common.edit}
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReverseTarget(item);
                                    setReverseReason('');
                                  }}
                                  className="rounded p-1 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                                  title={t.common.reverse}
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </button>
                              </>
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
        title={editing ? t.expenses.editExpense : t.expenses.recordExpense}
      >
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.common.project} *</label>
              <select
                value={form.projectId}
                disabled={Boolean(editing)}
                onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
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
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              >
                {state.categories
                  .filter((c) => c.isActive)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'ur' ? c.nameUr : c.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-700">{t.common.description} *</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.common.amount} *</label>
              <input
                type="number"
                min="1"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.common.date} *</label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.expenses.paymentType} *</label>
              <select
                value={form.paymentType}
                onChange={(e) =>
                  setForm({
                    ...form,
                    paymentType: e.target.value as PaymentType,
                    paymentSource:
                      e.target.value === 'CREDIT' ? 'SUPPLIER_CREDIT' : 'USER_CASH',
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="CASH">{t.expenses.cashPayment}</option>
                <option value="CREDIT">{t.expenses.creditPurchase}</option>
              </select>
            </div>
          </div>

          {form.paymentType === 'CASH' && (
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-slate-700">{t.expenses.paymentSource}</label>
                <select
                  value={form.paymentSource}
                  onChange={(e) =>
                    setForm({ ...form, paymentSource: e.target.value as ExpensePaymentSource })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="USER_CASH">{t.expenses.userAllocatedCash}</option>
                  <option value="PROJECT_POOL">{t.expenses.projectMainPool}</option>
                </select>
              </div>
              {form.paymentSource === 'USER_CASH' && (
                <div>
                  <label className="mb-1 block font-medium text-slate-700">{t.expenses.paidByUser} *</label>
                  <select
                    value={form.paidByUserId}
                    onChange={(e) => setForm({ ...form, paidByUserId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    {state.users.map((u) => {
                      const bal = calculateUserGlobalCash(state, u.id).remainingCash;
                      return (
                        <option key={u.id} value={u.id}>
                          {u.fullName} ({formatPKR(bal, { lang })})
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}
              {selectedBalanceHint !== null && (
                <div className="col-span-full text-[11px] font-medium text-sky-800">
                  {t.expenses.availableInSource}{' '}
                  <strong>{formatPKR(selectedBalanceHint, { lang })}</strong>
                </div>
              )}
            </div>
          )}

          {form.paymentType === 'CREDIT' && (
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-amber-200 bg-amber-50/60 p-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-amber-900">{t.common.supplier} *</label>
                <select
                  value={form.supplierId}
                  onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                  className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2"
                  required
                >
                  <option value="">--</option>
                  {state.suppliers
                    .filter((s) => !s.isDeleted)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.businessCategory})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-amber-900">
                  {t.expenses.responsibleUser} *
                </label>
                <select
                  value={form.paidByUserId}
                  onChange={(e) => setForm({ ...form, paidByUserId: e.target.value })}
                  className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2"
                >
                  {state.users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">
                {t.common.supplier}
              </label>
              {form.paymentType === 'CASH' ? (
                <select
                  value={form.supplierId}
                  onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="">—</option>
                  {state.suppliers
                    .filter((s) => !s.isDeleted)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
              ) : (
                <input
                  type="text"
                  disabled
                  value={t.expenses.creditPurchase}
                  className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-slate-500"
                />
              )}
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.expenses.invoiceNo}</label>
              <input
                type="text"
                value={form.invoiceNumber}
                onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-700">{t.common.notes}</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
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
                className="w-full rounded-lg border border-amber-300 px-3 py-2"
                required
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800"
            >
              {t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reversal Modal */}
      <Modal
        open={Boolean(reverseTarget)}
        onClose={() => setReverseTarget(null)}
        title={t.expenses.reverseTitle}
        maxWidth="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (reverseTarget && reverseReason.trim()) {
              reverseExpense(reverseTarget.id, reverseReason.trim());
              setReverseTarget(null);
            }
          }}
          className="space-y-3 text-xs"
        >
          <p className="text-slate-600">{t.expenses.reverseHint}</p>
          <textarea
            rows={3}
            value={reverseReason}
            onChange={(e) => setReverseReason(e.target.value)}
            placeholder={t.common.deleteReasonPrompt}
            className="w-full rounded-lg border border-slate-300 p-2.5"
            required
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReverseTarget(null)}
              className="rounded-lg border border-slate-200 px-3.5 py-2"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-600 px-3.5 py-2 font-semibold text-white"
            >
              {t.expenses.confirmReverse}
            </button>
          </div>
        </form>
      </Modal>

      <SoftDeleteModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        recordLabel={
          deleteTarget
            ? `${deleteTarget.txNumber} — ${deleteTarget.description} (${formatPKR(
                deleteTarget.amount,
                { lang }
              )})`
            : ''
        }
        onConfirm={(reason) => {
          if (deleteTarget) softDeleteExpense(deleteTarget.id, reason);
        }}
      />
    </div>
  );
};
