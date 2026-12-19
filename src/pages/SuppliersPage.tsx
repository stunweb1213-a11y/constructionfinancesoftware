import React, { useMemo, useState } from 'react';
import { Banknote, Edit2, Eye, Plus, Printer, Search, Trash2, Truck } from 'lucide-react';
import { Supplier, SupplierPayment } from '../types';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../i18n/translations';
import {
  calculateProjectSummary,
  calculateSupplierSummary,
  calculateUserGlobalCash,
} from '../services/accountingEngine';
import { formatDate, formatPKR } from '../utils/currency';
import { getAccessibleProjects, hasPermission } from '../utils/security';
import { Badge } from '../components/ui/Badge';
import { Modal, SoftDeleteModal } from '../components/ui/Modal';

export const SuppliersPage: React.FC = () => {
  const {
    state,
    lang,
    currentUser,
    createSupplier,
    updateSupplier,
    softDeleteSupplier,
    recordSupplierPayment,
    softDeleteSupplierPayment,
    openPrintReport,
  } = useApp();
  const t = useTranslations(lang);

  const projects = useMemo(
    () => getAccessibleProjects(currentUser, state.projects),
    [currentUser, state.projects]
  );

  const [search, setSearch] = useState('');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(
    state.suppliers[0]?.id || null
  );
  const [ledgerProjectFilter, setLedgerProjectFilter] = useState('all');

  const [supModalOpen, setSupModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [deleteSupTarget, setDeleteSupTarget] = useState<Supplier | null>(null);
  const [deletePayTarget, setDeletePayTarget] = useState<SupplierPayment | null>(null);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [error, setError] = useState('');

  const [supForm, setSupForm] = useState({
    name: '',
    contactPerson: '',
    phone: '',
    address: '',
    businessCategory: '',
    openingBalance: '0',
    notes: '',
  });

  const [payForm, setPayForm] = useState({
    supplierId: '',
    projectId: projects.find((p) => p.status !== 'closed')?.id || projects[0]?.id || '',
    amount: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentSource: 'PROJECT_POOL' as 'PROJECT_POOL' | 'USER_CASH',
    paidByUserId: currentUser.id,
    paymentMethod: 'Cross Cheque',
    referenceNumber: '',
    notes: '',
  });

  const suppliers = useMemo(() => {
    return state.suppliers
      .filter((s) => !s.isDeleted)
      .filter((s) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          s.name.toLowerCase().includes(q) ||
          s.businessCategory.toLowerCase().includes(q) ||
          s.contactPerson.toLowerCase().includes(q)
        );
      });
  }, [state.suppliers, search]);

  const selectedSupplier: Supplier | undefined = state.suppliers.find(
    (s) => !s.isDeleted && s.id === selectedSupplierId
  );

  const selectedSummary = useMemo(() => {
    if (!selectedSupplier) return null;
    return calculateSupplierSummary(
      state,
      selectedSupplier.id,
      ledgerProjectFilter === 'all' ? undefined : ledgerProjectFilter
    );
  }, [state, selectedSupplier, ledgerProjectFilter]);

  const supplierLedgerRows = useMemo(() => {
    if (!selectedSupplier) return [];
    const rows: Array<{
      id: string;
      txNumber: string;
      date: string;
      projectId: string;
      type: 'CREDIT_PURCHASE' | 'CASH_PURCHASE' | 'PAYMENT';
      description: string;
      debit: number;
      credit: number;
      paymentRecord?: SupplierPayment;
    }> = [];

    state.expenses
      .filter(
        (e) =>
          !e.isDeleted &&
          e.supplierId === selectedSupplier.id &&
          (ledgerProjectFilter === 'all' || e.projectId === ledgerProjectFilter)
      )
      .forEach((e) => {
        rows.push({
          id: e.id,
          txNumber: e.txNumber,
          date: e.date,
          projectId: e.projectId,
          type: e.paymentType === 'CREDIT' ? 'CREDIT_PURCHASE' : 'CASH_PURCHASE',
          description: `${e.description} (${e.invoiceNumber || '—'})`,
          debit: 0,
          credit: e.paymentType === 'CREDIT' ? e.amount : 0,
        });
      });

    state.supplierPayments
      .filter(
        (sp) =>
          !sp.isDeleted &&
          sp.supplierId === selectedSupplier.id &&
          (ledgerProjectFilter === 'all' || sp.projectId === ledgerProjectFilter)
      )
      .forEach((sp) => {
        rows.push({
          id: sp.id,
          txNumber: sp.txNumber,
          date: sp.paymentDate,
          projectId: sp.projectId,
          type: 'PAYMENT',
          description: `${sp.paymentMethod} ${sp.referenceNumber ? `(${sp.referenceNumber})` : ''} ${sp.notes}`,
          debit: sp.amount,
          credit: 0,
          paymentRecord: sp,
        });
      });

    return rows.sort((a, b) => b.date.localeCompare(a.date));
  }, [state.expenses, state.supplierPayments, selectedSupplier, ledgerProjectFilter]);

  const openAddSupplier = () => {
    setEditingSupplier(null);
    setSupForm({
      name: '',
      contactPerson: '',
      phone: '',
      address: '',
      businessCategory: '',
      openingBalance: '0',
      notes: '',
    });
    setError('');
    setSupModalOpen(true);
  };

  const openEditSupplier = (s: Supplier) => {
    setEditingSupplier(s);
    setSupForm({
      name: s.name,
      contactPerson: s.contactPerson,
      phone: s.phone,
      address: s.address,
      businessCategory: s.businessCategory,
      openingBalance: String(s.openingBalance),
      notes: s.notes,
    });
    setError('');
    setSupModalOpen(true);
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: supForm.name.trim(),
      contactPerson: supForm.contactPerson.trim(),
      phone: supForm.phone.trim(),
      address: supForm.address.trim(),
      businessCategory: supForm.businessCategory.trim(),
      openingBalance: Number(supForm.openingBalance) || 0,
      notes: supForm.notes.trim(),
    };

    const res = editingSupplier
      ? updateSupplier(editingSupplier.id, payload)
      : createSupplier(payload);

    if (!res.ok) {
      setError(res.error || 'Failed to save supplier.');
      return;
    }
    if (!editingSupplier && res.id) setSelectedSupplierId(res.id);
    setSupModalOpen(false);
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const res = recordSupplierPayment({
      supplierId: payForm.supplierId,
      projectId: payForm.projectId,
      amount: Number(payForm.amount),
      paymentDate: payForm.paymentDate,
      paymentSource: payForm.paymentSource,
      paidByUserId: payForm.paymentSource === 'USER_CASH' ? payForm.paidByUserId : undefined,
      paymentMethod: payForm.paymentMethod,
      referenceNumber: payForm.referenceNumber,
      notes: payForm.notes,
    });
    if (!res.ok) {
      setError(res.error || 'Failed to record payment.');
      return;
    }
    setPayModalOpen(false);
  };

  const handlePrintLedger = () => {
    if (!selectedSupplier || !selectedSummary) return;
    openPrintReport({
      title: lang === 'ur' ? 'سپلائر کھاتہ / لیجر رپورٹ' : 'Supplier Ledger Statement',
      projectName:
        ledgerProjectFilter === 'all'
          ? t.common.allProjects
          : projects.find((p) => p.id === ledgerProjectFilter)?.name,
      dateRangeLabel: t.categories.allTime,
      filtersSummary: `${t.common.supplier}: ${selectedSupplier.name} (${selectedSupplier.businessCategory})`,
      summaryCards: [
        { label: t.suppliers.openingBalance, value: formatPKR(selectedSummary.openingBalance, { lang }) },
        { label: t.suppliers.creditPurchases, value: formatPKR(selectedSummary.totalCreditPurchases, { lang }) },
        { label: t.suppliers.totalPayments, value: formatPKR(selectedSummary.totalPayments, { lang }) },
        { label: t.suppliers.outstanding, value: formatPKR(selectedSummary.outstandingBalance, { lang }) },
      ],
      columns: [t.common.txNo, t.common.date, t.common.project, t.common.type, t.common.description, t.suppliers.creditAdded, t.suppliers.paidMinus],
      rows: supplierLedgerRows.map((r) => [
        r.txNumber,
        formatDate(r.date, lang),
        state.projects.find((p) => p.id === r.projectId)?.code || '',
        r.type,
        r.description,
        r.credit ? formatPKR(r.credit, { lang }) : '—',
        r.debit ? formatPKR(r.debit, { lang }) : '—',
      ]),
    });
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative">
          <Search className="pointer-events-none absolute start-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.common.search}
            className="w-60 rounded-lg border border-slate-200 py-1.5 pe-3 ps-8 text-xs"
          />
        </div>

        <div className="flex items-center gap-2">
          {hasPermission(currentUser, 'canManageSuppliers') && (
            <button
              type="button"
              onClick={openAddSupplier}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              {t.suppliers.addSupplier}
            </button>
          )}
        </div>
      </div>

      {/* Split Layout */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs xl:col-span-5">
          <div className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-900">
            {t.nav.suppliers} ({suppliers.length})
          </div>
          <div className="divide-y divide-slate-100">
            {suppliers.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-slate-400">{t.common.noData}</p>
            ) : (
              suppliers.map((sup) => {
                const s = calculateSupplierSummary(state, sup.id);
                const isSel = sup.id === selectedSupplierId;
                return (
                  <div
                    key={sup.id}
                    onClick={() => setSelectedSupplierId(sup.id)}
                    className={`cursor-pointer p-3.5 transition-colors ${
                      isSel ? 'bg-amber-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Truck className="h-3.5 w-3.5 text-slate-500" />
                          <span className="text-xs font-semibold text-slate-900">{sup.name}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {sup.businessCategory} • {sup.contactPerson} • {sup.phone}
                        </p>
                      </div>
                      <Badge variant={s.outstandingBalance > 0 ? 'danger' : 'success'}>
                        {formatPKR(s.outstandingBalance, { lang })}
                      </Badge>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                      <span>{t.suppliers.creditPurchases}: {formatPKR(s.totalCreditPurchases, { lang })}</span>
                      <span>{t.suppliers.totalPayments}: {formatPKR(s.totalPayments, { lang })}</span>
                      <span className="inline-flex items-center gap-1 font-medium text-sky-700">
                        <Eye className="h-3 w-3" /> {t.common.viewDetails}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Selected Supplier Ledger */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs xl:col-span-7">
          {!selectedSupplier || !selectedSummary ? (
            <p className="py-12 text-center text-xs text-slate-400">{t.suppliers.selectHint}</p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{selectedSupplier.name}</h3>
                  <p className="text-xs text-slate-500">
                    {selectedSupplier.businessCategory} • {selectedSupplier.address} • {selectedSupplier.phone}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={ledgerProjectFilter}
                    onChange={(e) => setLedgerProjectFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                  >
                    <option value="all">{t.common.allProjects}</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code}
                      </option>
                    ))}
                  </select>
                  {hasPermission(currentUser, 'canManageSuppliers') && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditSupplier(selectedSupplier)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                        title={t.suppliers.editSupplier}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteSupTarget(selectedSupplier)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-600"
                        title={t.common.delete}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={handlePrintLedger}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    {t.common.exportPdf}
                  </button>
                  {hasPermission(currentUser, 'canPaySuppliers') && projects.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setPayForm({
                          ...payForm,
                          projectId:
                            projects.find((p) => p.status !== 'closed')?.id || projects[0]?.id || '',
                          supplierId: selectedSupplier.id,
                          amount:
                            selectedSummary.outstandingBalance > 0
                              ? String(selectedSummary.outstandingBalance)
                              : '',
                        });
                        setPayModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <Banknote className="h-3.5 w-3.5" />
                      {t.suppliers.recordPayment}
                    </button>
                  )}
                </div>
              </div>

              {/* Ledger Stats */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <span className="text-[10px] text-slate-500">{t.suppliers.openingBalance}</span>
                  <p className="text-xs font-bold text-slate-900">
                    {formatPKR(selectedSummary.openingBalance, { lang })}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <span className="text-[10px] text-slate-500">{t.suppliers.totalPurchases}</span>
                  <p className="text-xs font-bold text-slate-900">
                    {formatPKR(selectedSummary.totalPurchases, { lang })}
                  </p>
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5">
                  <span className="text-[10px] text-amber-700">{t.suppliers.creditPurchases}</span>
                  <p className="text-xs font-bold text-amber-900">
                    {formatPKR(selectedSummary.totalCreditPurchases, { lang })}
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5">
                  <span className="text-[10px] text-emerald-700">{t.suppliers.totalPayments}</span>
                  <p className="text-xs font-bold text-emerald-900">
                    {formatPKR(selectedSummary.totalPayments, { lang })}
                  </p>
                </div>
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5">
                  <span className="text-[10px] text-rose-700">{t.suppliers.outstanding}</span>
                  <p className="text-xs font-bold text-rose-900">
                    {formatPKR(selectedSummary.outstandingBalance, { lang })}
                  </p>
                </div>
              </div>

              {/* Ledger Table */}
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-start">{t.common.txNo}</th>
                      <th className="px-3 py-2 text-start">{t.common.date}</th>
                      <th className="px-3 py-2 text-start">{t.common.project}</th>
                      <th className="px-3 py-2 text-start">{t.common.description}</th>
                      <th className="px-3 py-2 text-end">{t.suppliers.creditAdded}</th>
                      <th className="px-3 py-2 text-end">{t.suppliers.paidMinus}</th>
                      <th className="px-3 py-2 text-end">{t.common.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {supplierLedgerRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                          {t.common.noData}
                        </td>
                      </tr>
                    ) : (
                      supplierLedgerRows.map((row) => (
                        <tr key={row.id}>
                          <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                            {row.txNumber}
                          </td>
                          <td className="px-3 py-2 text-slate-600">{formatDate(row.date, lang)}</td>
                          <td className="px-3 py-2 font-medium text-slate-700">
                            {state.projects.find((p) => p.id === row.projectId)?.code}
                          </td>
                          <td className="px-3 py-2">
                            <Badge
                              variant={
                                row.type === 'PAYMENT'
                                  ? 'success'
                                  : row.type === 'CREDIT_PURCHASE'
                                  ? 'warning'
                                  : 'neutral'
                              }
                            >
                              {row.type.replace('_', ' ')}
                            </Badge>
                            <span className="ms-2 text-slate-700">{row.description}</span>
                          </td>
                          <td className="px-3 py-2 text-end font-semibold text-amber-700">
                            {row.credit ? formatPKR(row.credit, { lang }) : '—'}
                          </td>
                          <td className="px-3 py-2 text-end font-semibold text-emerald-700">
                            {row.debit ? formatPKR(row.debit, { lang }) : '—'}
                          </td>
                          <td className="px-3 py-2 text-end">
                            {row.paymentRecord &&
                              hasPermission(currentUser, 'canDeleteFinancials') && (
                                <button
                                  type="button"
                                  onClick={() => setDeletePayTarget(row.paymentRecord!)}
                                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Supplier Modal */}
      <Modal
        open={supModalOpen}
        onClose={() => setSupModalOpen(false)}
        title={editingSupplier ? t.suppliers.editSupplier : t.suppliers.addSupplier}
      >
        <form onSubmit={handleSaveSupplier} className="space-y-3 text-xs">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-700">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.suppliers.name} *</label>
              <input
                type="text"
                value={supForm.name}
                onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.suppliers.businessCategory} *</label>
              <input
                type="text"
                value={supForm.businessCategory}
                onChange={(e) => setSupForm({ ...supForm, businessCategory: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.suppliers.contactPerson}</label>
              <input
                type="text"
                value={supForm.contactPerson}
                onChange={(e) => setSupForm({ ...supForm, contactPerson: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.suppliers.phone}</label>
              <input
                type="text"
                value={supForm.phone}
                onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.suppliers.address}</label>
              <input
                type="text"
                value={supForm.address}
                onChange={(e) => setSupForm({ ...supForm, address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.suppliers.openingBalance}</label>
              <input
                type="number"
                value={supForm.openingBalance}
                onChange={(e) => setSupForm({ ...supForm, openingBalance: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">{t.common.notes}</label>
            <textarea
              rows={2}
              value={supForm.notes}
              onChange={(e) => setSupForm({ ...supForm, notes: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSupModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700"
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

      {/* Supplier Payment Modal */}
      <Modal
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        title={t.suppliers.paymentModalTitle}
        subtitle={t.suppliers.paymentModalSubtitle}
      >
        <form onSubmit={handleRecordPayment} className="space-y-3 text-xs">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-700">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.common.project} *</label>
              <select
                value={payForm.projectId}
                onChange={(e) => setPayForm({ ...payForm, projectId: e.target.value })}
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
              <label className="mb-1 block font-medium text-slate-700">{t.common.amount} *</label>
              <input
                type="number"
                min="1"
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.expenses.paymentSource}</label>
              <select
                value={payForm.paymentSource}
                onChange={(e) =>
                  setPayForm({
                    ...payForm,
                    paymentSource: e.target.value as 'PROJECT_POOL' | 'USER_CASH',
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="PROJECT_POOL">
                  {t.cash.projectPool} (
                  {formatPKR(
                    calculateProjectSummary(state, payForm.projectId).projectPoolRemainingCash,
                    { lang }
                  )}
                  )
                </option>
                <option value="USER_CASH">{t.expenses.userAllocatedCash}</option>
              </select>
            </div>
            {payForm.paymentSource === 'USER_CASH' && (
              <div>
                <label className="mb-1 block font-medium text-slate-700">{t.expenses.paidByUser}</label>
                <select
                  value={payForm.paidByUserId}
                  onChange={(e) => setPayForm({ ...payForm, paidByUserId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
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
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.common.date} *</label>
              <input
                type="date"
                value={payForm.paymentDate}
                onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.common.method}</label>
              <input
                type="text"
                value={payForm.paymentMethod}
                onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.common.reference}</label>
              <input
                type="text"
                value={payForm.referenceNumber}
                onChange={(e) => setPayForm({ ...payForm, referenceNumber: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-700">{t.common.notes}</label>
            <textarea
              rows={2}
              value={payForm.notes}
              onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPayModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white hover:bg-emerald-800"
            >
              {t.suppliers.recordPayment}
            </button>
          </div>
        </form>
      </Modal>

      <SoftDeleteModal
        open={Boolean(deleteSupTarget)}
        onClose={() => setDeleteSupTarget(null)}
        recordLabel={deleteSupTarget?.name || ''}
        onConfirm={(reason) => {
          if (deleteSupTarget) {
            softDeleteSupplier(deleteSupTarget.id, reason);
            setSelectedSupplierId(null);
          }
        }}
      />

      <SoftDeleteModal
        open={Boolean(deletePayTarget)}
        onClose={() => setDeletePayTarget(null)}
        recordLabel={
          deletePayTarget
            ? `${deletePayTarget.txNumber} (${formatPKR(deletePayTarget.amount, { lang })})`
            : ''
        }
        onConfirm={(reason) => {
          if (deletePayTarget) softDeleteSupplierPayment(deletePayTarget.id, reason);
        }}
      />
    </div>
  );
};
