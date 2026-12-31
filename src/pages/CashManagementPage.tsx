import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, Printer, Trash2, Users, Wallet } from 'lucide-react';
import { CashAccountType, CashTransfer } from '../types';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../i18n/translations';
import {
  calculateCompanyTotals,
  calculateProjectSummary,
  calculateUserGlobalCash,
} from '../services/accountingEngine';
import { formatDate, formatPKR } from '../utils/currency';
import { getAccessibleProjects, hasPermission } from '../utils/security';
import { Badge } from '../components/ui/Badge';
import { Modal, SoftDeleteModal } from '../components/ui/Modal';

export const CashManagementPage: React.FC = () => {
  const {
    state,
    lang,
    currentUser,
    selectedProjectId,
    recordCashTransfer,
    softDeleteCashTransfer,
    openPrintReport,
  } = useApp();
  const t = useTranslations(lang);

  const projects = useMemo(
    () => getAccessibleProjects(currentUser, state.projects),
    [currentUser, state.projects]
  );

  const [projectId, setProjectId] = useState(
    selectedProjectId && projects.some((p) => p.id === selectedProjectId)
      ? selectedProjectId
      : projects[0]?.id || ''
  );
  const [selectedUserId, setSelectedUserId] = useState<string>('all');
  const [ledgerScope, setLedgerScope] = useState<'all' | 'project'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CashTransfer | null>(null);
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState({
    fromAccountType: 'PROJECT_POOL' as CashAccountType,
    fromUserId: '',
    toAccountType: 'USER_CASH' as CashAccountType,
    toUserId: state.users.find((u) => u.role !== 'owner')?.id || state.users[0]?.id || '',
    amount: '',
    transferDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'Bank Transfer',
    referenceNumber: '',
    notes: '',
  });

  const activeProject = projects.find((p) => p.id === projectId);
  const projectSummary = useMemo(
    () => (projectId ? calculateProjectSummary(state, projectId) : null),
    [state, projectId]
  );

  const companyTotals = useMemo(
    () => calculateCompanyTotals(state, projects.map((p) => p.id)),
    [state, projects]
  );

  const allUserBalances = useMemo(() => {
    return state.users
      .filter((u) => u.accountStatus === 'active')
      .map((u) => calculateUserGlobalCash(state, u.id))
      .filter(
        (ub) =>
          ub.totalAllocatedIn > 0 ||
          ub.totalTransferredOut > 0 ||
          ub.totalSpentExpenses > 0 ||
          ub.totalSpentSupplierPayments > 0 ||
          ub.totalSpentSalaryPayments > 0 ||
          ub.totalSpentAssetPurchases > 0 ||
          ub.remainingCash !== 0
      );
  }, [state]);

  const totalHeldByUsersGlobal = useMemo(
    () => allUserBalances.reduce((sum, ub) => sum + ub.remainingCash, 0),
    [allUserBalances]
  );

  const userLedgerEntries = useMemo(() => {
    const targetUsers = selectedUserId === 'all' ? null : selectedUserId;
    const accessibleIds = new Set(projects.map((p) => p.id));
    const matchesProject = (pid: string) =>
      accessibleIds.has(pid) && (ledgerScope === 'all' || pid === projectId);

    const rows: Array<{
      id: string;
      txNumber: string;
      date: string;
      projectId: string;
      userId: string;
      kind: 'IN' | 'OUT';
      category: string;
      description: string;
      amount: number;
      deletableTransfer?: CashTransfer;
    }> = [];

    state.cashTransfers
      .filter((tr) => !tr.isDeleted && matchesProject(tr.projectId))
      .forEach((tr) => {
        if (tr.toAccountType === 'USER_CASH' && tr.toUserId) {
          if (!targetUsers || tr.toUserId === targetUsers) {
            rows.push({
              id: `${tr.id}-in`,
              txNumber: tr.txNumber,
              date: tr.transferDate,
              projectId: tr.projectId,
              userId: tr.toUserId,
              kind: 'IN',
              category: tr.fromAccountType === 'PROJECT_POOL' ? 'Pool Allocation' : 'User Transfer In',
              description: tr.notes || 'Cash allocated',
              amount: tr.amount,
              deletableTransfer: tr,
            });
          }
        }
        if (tr.fromAccountType === 'USER_CASH' && tr.fromUserId) {
          if (!targetUsers || tr.fromUserId === targetUsers) {
            rows.push({
              id: `${tr.id}-out`,
              txNumber: tr.txNumber,
              date: tr.transferDate,
              projectId: tr.projectId,
              userId: tr.fromUserId,
              kind: 'OUT',
              category: tr.toAccountType === 'PROJECT_POOL' ? 'Returned to Pool' : 'Transferred Out',
              description: tr.notes || 'Cash transfer out',
              amount: tr.amount,
              deletableTransfer: tr,
            });
          }
        }
      });

    state.expenses
      .filter(
        (e) =>
          !e.isDeleted &&
          matchesProject(e.projectId) &&
          e.paymentType === 'CASH' &&
          e.paymentSource === 'USER_CASH' &&
          e.paidByUserId
      )
      .forEach((e) => {
        if (!targetUsers || e.paidByUserId === targetUsers) {
          rows.push({
            id: `exp-${e.id}`,
            txNumber: e.txNumber,
            date: e.date,
            projectId: e.projectId,
            userId: e.paidByUserId!,
            kind: 'OUT',
            category: 'Cash Expense',
            description: e.description,
            amount: e.amount,
          });
        }
      });

    state.supplierPayments
      .filter(
        (sp) =>
          !sp.isDeleted &&
          matchesProject(sp.projectId) &&
          sp.paymentSource === 'USER_CASH' &&
          sp.paidByUserId
      )
      .forEach((sp) => {
        if (!targetUsers || sp.paidByUserId === targetUsers) {
          const sup = state.suppliers.find((s) => s.id === sp.supplierId);
          rows.push({
            id: `spay-${sp.id}`,
            txNumber: sp.txNumber,
            date: sp.paymentDate,
            projectId: sp.projectId,
            userId: sp.paidByUserId!,
            kind: 'OUT',
            category: 'Supplier Payment',
            description: `Paid ${sup?.name || 'Supplier'}`,
            amount: sp.amount,
          });
        }
      });

    if (ledgerScope === 'all') {
      (state.salaryPayments || [])
        .filter((sp) => !sp.isDeleted && sp.paymentSource === 'USER_CASH' && sp.paidByUserId)
        .forEach((sp) => {
          if (!targetUsers || sp.paidByUserId === targetUsers) {
            const emp = (state.employees || []).find((e) => e.id === sp.employeeId);
            rows.push({
              id: `sal-${sp.id}`,
              txNumber: sp.txNumber,
              date: sp.paymentDate,
              projectId: '__COMPANY__',
              userId: sp.paidByUserId!,
              kind: 'OUT',
              category: 'Salary Payment',
              description: `Salary: ${emp?.fullName || 'Employee'} (${sp.salaryMonth})`,
              amount: sp.amount,
            });
          }
        });

      (state.companyAssets || [])
        .filter((a) => !a.isDeleted && a.paymentSource === 'USER_CASH' && a.paidByUserId)
        .forEach((a) => {
          if (!targetUsers || a.paidByUserId === targetUsers) {
            rows.push({
              id: `ast-${a.id}`,
              txNumber: a.txNumber,
              date: a.purchaseDate,
              projectId: '__COMPANY__',
              userId: a.paidByUserId!,
              kind: 'OUT',
              category: 'Asset Purchase',
              description: `Asset: ${a.name} (${a.category}, Qty ${a.quantity})`,
              amount: a.amount,
            });
          }
        });
    }

    return rows.sort((a, b) => b.date.localeCompare(a.date));
  }, [state, projects, projectId, ledgerScope, selectedUserId]);

  const handleTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    const res = recordCashTransfer({
      projectId,
      fromAccountType: form.fromAccountType,
      fromUserId: form.fromAccountType === 'USER_CASH' ? form.fromUserId : undefined,
      toAccountType: form.toAccountType,
      toUserId: form.toAccountType === 'USER_CASH' ? form.toUserId : undefined,
      amount: Number(form.amount),
      transferDate: form.transferDate,
      paymentMethod: form.paymentMethod,
      referenceNumber: form.referenceNumber,
      notes: form.notes,
    });
    if (!res.ok) {
      setFormError(res.error || 'Transfer failed.');
      return;
    }
    setModalOpen(false);
    setForm({ ...form, amount: '', notes: '', referenceNumber: '' });
  };

  const handlePrintLedger = () => {
    const selectedUserName =
      selectedUserId === 'all'
        ? t.common.allUsers
        : state.users.find((u) => u.id === selectedUserId)?.fullName;
    openPrintReport({
      title: lang === 'ur' ? 'یوزر کیش لیجر رپورٹ' : 'User Cash Allocation & Ledger Report',
      projectName:
        ledgerScope === 'all'
          ? t.common.allProjects
          : activeProject
          ? `${activeProject.name} (${activeProject.code})`
          : '',
      dateRangeLabel: 'All Project Dates',
      filtersSummary: `User: ${selectedUserName} | Scope: ${
        ledgerScope === 'all' ? 'All Projects' : activeProject?.code || ''
      }`,
      summaryCards: projectSummary
        ? [
            { label: `${activeProject?.code || 'Project'} Pool Cash`, value: formatPKR(projectSummary.projectPoolRemainingCash, { lang }) },
            { label: 'Total Held by Users (All Projects)', value: formatPKR(totalHeldByUsersGlobal, { lang }) },
            { label: 'Company Available Cash', value: formatPKR(companyTotals.totalAvailableCash, { lang }) },
          ]
        : [],
      columns: ['TX #', 'Date', 'Project', 'User', 'Movement', 'Category', 'Description', 'Amount (PKR)'],
      rows: userLedgerEntries.map((r) => [
        r.txNumber,
        formatDate(r.date, lang),
        r.projectId === '__COMPANY__'
          ? 'COMPANY'
          : state.projects.find((p) => p.id === r.projectId)?.code || '',
        state.users.find((u) => u.id === r.userId)?.fullName || '',
        r.kind,
        r.category,
        r.description,
        formatPKR(r.amount, { lang }),
      ]),
    });
  };

  return (
    <div className="space-y-5">
      {/* Project Selector & Actions */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">
              {t.common.project}
            </label>
            <select
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                setSelectedUserId('all');
              }}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          </div>
          {projectSummary && (
            <div className="flex flex-wrap gap-2.5 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
                <span className="text-slate-500">
                  {activeProject?.code} {t.cash.poolCash}:{' '}
                </span>
                <strong className="text-slate-900">
                  {formatPKR(projectSummary.projectPoolRemainingCash, { lang })}
                </strong>
              </div>
              <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5">
                <span className="text-sky-700">{t.cash.heldByUsers} ({t.common.allProjects}): </span>
                <strong className="text-sky-900">
                  {formatPKR(totalHeldByUsersGlobal, { lang })}
                </strong>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5">
                <span className="text-emerald-700">
                  {lang === 'ur' ? 'کل کمپنی کیش' : 'Total Company Cash'}:{' '}
                </span>
                <strong className="text-emerald-900">
                  {formatPKR(companyTotals.totalAvailableCash, { lang })}
                </strong>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrintLedger}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            {t.common.exportPdf}
          </button>
          {hasPermission(currentUser, 'canAllocateCash') && activeProject?.status !== 'closed' && (
            <button
              type="button"
              onClick={() => {
                setFormError('');
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              {t.cash.allocateBtn}
            </button>
          )}
        </div>
      </div>

      {/* User Balance Cards (Global Across All Projects) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {allUserBalances.length === 0 ? (
          <div className="col-span-full rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
            No cash allocated to users yet.
          </div>
        ) : (
          allUserBalances.map((ub) => {
            const totalSpent =
              ub.totalSpentExpenses +
              ub.totalSpentSupplierPayments +
              ub.totalSpentSalaryPayments +
              ub.totalSpentAssetPurchases;
            const isSelected = selectedUserId === ub.userId;
            return (
              <div
                key={ub.userId}
                onClick={() => setSelectedUserId(isSelected ? 'all' : ub.userId)}
                className={`cursor-pointer rounded-xl border p-3.5 transition-all ${
                  isSelected
                    ? 'border-amber-500 bg-amber-50/40 ring-1 ring-amber-400'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-slate-700">
                      <Users className="h-3.5 w-3.5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-900">{ub.userName}</span>
                  </div>
                  <Wallet className="h-4 w-4 text-sky-600" />
                </div>
                <div className="mt-3 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Received:</span>
                    <span className="font-medium text-emerald-700">
                      {formatPKR(ub.totalAllocatedIn, { lang })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Spent + Out:</span>
                    <span className="font-medium text-slate-700">
                      {formatPKR(totalSpent + ub.totalTransferredOut, { lang })}
                    </span>
                  </div>
                  {(ub.projectBreakdown.length > 0 ||
                    ub.totalSpentSalaryPayments > 0 ||
                    ub.totalSpentAssetPurchases > 0) && (
                    <div className="mt-1.5 space-y-0.5 rounded-md bg-slate-50 px-2 py-1.5 text-[11px]">
                      {ub.projectBreakdown.map((pb) => {
                        const projSpent = pb.spentExpenses + pb.spentSupplierPayments;
                        return (
                          <div
                            key={pb.projectId}
                            className="flex items-center justify-between gap-2 text-slate-600"
                          >
                            <span className="truncate font-medium">{pb.projectCode}:</span>
                            <span className="shrink-0">
                              {projSpent > 0 ? `Spent ${formatPKR(projSpent, { lang })}` : ''}
                              {projSpent > 0 && pb.allocatedIn > 0 ? ' • ' : ''}
                              {pb.allocatedIn > 0 ? `In ${formatPKR(pb.allocatedIn, { lang })}` : ''}
                            </span>
                          </div>
                        );
                      })}
                      {ub.totalSpentSalaryPayments > 0 && (
                        <div className="flex items-center justify-between gap-2 text-amber-700">
                          <span className="truncate font-medium">
                            {lang === 'ur' ? 'تنخواہیں:' : 'Salaries:'}
                          </span>
                          <span className="shrink-0">
                            {lang === 'ur' ? 'ادا شدہ ' : 'Paid '}
                            {formatPKR(ub.totalSpentSalaryPayments, { lang })}
                          </span>
                        </div>
                      )}
                      {ub.totalSpentAssetPurchases > 0 && (
                        <div className="flex items-center justify-between gap-2 text-indigo-700">
                          <span className="truncate font-medium">
                            {lang === 'ur' ? 'اثاثہ جات:' : 'Assets:'}
                          </span>
                          <span className="shrink-0">
                            {lang === 'ur' ? 'خریداری ' : 'Paid '}
                            {formatPKR(ub.totalSpentAssetPurchases, { lang })}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                  <div className="flex justify-between border-t border-slate-100 pt-1.5">
                    <span className="font-medium text-slate-700">{t.common.remaining}:</span>
                    <span className="font-bold text-sky-700">
                      {formatPKR(ub.remainingCash, { lang })}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Individual User Cash Ledger Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">
            {t.cash.ledgerTitle}{' '}
            {selectedUserId !== 'all' &&
              `— ${state.users.find((u) => u.id === selectedUserId)?.fullName}`}
          </h3>
          <div className="flex items-center gap-2">
            <select
              value={ledgerScope}
              onChange={(e) => setLedgerScope(e.target.value as 'all' | 'project')}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
            >
              <option value="all">{t.common.allProjects}</option>
              <option value="project">
                {activeProject ? `${activeProject.code} Only` : 'Selected Project Only'}
              </option>
            </select>
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
            >
              <option value="all">{t.common.allUsers}</option>
              {state.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-start">{t.common.txNo}</th>
                <th className="px-4 py-2.5 text-start">{t.common.date}</th>
                <th className="px-4 py-2.5 text-start">{t.common.project}</th>
                <th className="px-4 py-2.5 text-start">{t.common.user}</th>
                <th className="px-4 py-2.5 text-start">{t.cash.movement}</th>
                <th className="px-4 py-2.5 text-start">{t.common.description}</th>
                <th className="px-4 py-2.5 text-end">{t.common.amount}</th>
                <th className="px-4 py-2.5 text-end">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {userLedgerEntries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                userLedgerEntries.map((row) => {
                  const u = state.users.find((x) => x.id === row.userId);
                  const rowProj = state.projects.find((p) => p.id === row.projectId);
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                        {row.txNumber}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{formatDate(row.date, lang)}</td>
                      <td className="px-4 py-2.5">
                        {row.projectId === '__COMPANY__' ? (
                          <>
                            <span className="font-semibold text-amber-800">COMPANY</span>
                            <span className="block text-[11px] text-slate-400">
                              {row.category === 'Asset Purchase'
                                ? lang === 'ur'
                                  ? 'کمپنی اثاثہ جات'
                                  : 'Company Assets'
                                : lang === 'ur'
                                ? 'سیلری اکاؤنٹ'
                                : 'Salary Account'}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="font-semibold text-slate-800">{rowProj?.code}</span>
                            <span className="block text-[11px] text-slate-400">{rowProj?.name}</span>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{u?.fullName}</td>
                      <td className="px-4 py-2.5">
                        <Badge variant={row.kind === 'IN' ? 'success' : 'warning'}>
                          {row.kind === 'IN' ? '+' : '−'} {row.category}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{row.description}</td>
                      <td
                        className={`px-4 py-2.5 text-end font-semibold ${
                          row.kind === 'IN' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {row.kind === 'IN' ? '+' : '−'}
                        {formatPKR(row.amount, { lang })}
                      </td>
                      <td className="px-4 py-2.5 text-end">
                        {row.deletableTransfer &&
                          hasPermission(currentUser, 'canDeleteFinancials') &&
                          rowProj?.status !== 'closed' && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(row.deletableTransfer!)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transfer Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={t.cash.modalTitle}
        subtitle={t.cash.modalSubtitle}
      >
        <form onSubmit={handleTransfer} className="space-y-3 text-xs">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.cash.fromAccount}</label>
              <select
                value={form.fromAccountType}
                onChange={(e) =>
                  setForm({
                    ...form,
                    fromAccountType: e.target.value as CashAccountType,
                    fromUserId: state.users[0]?.id || '',
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="PROJECT_POOL">
                  {t.cash.projectPool} ({formatPKR(projectSummary?.projectPoolRemainingCash || 0, { lang })})
                </option>
                <option value="USER_CASH">{t.cash.userCash}</option>
              </select>
            </div>
            {form.fromAccountType === 'USER_CASH' && (
              <div>
                <label className="mb-1 block font-medium text-slate-700">{t.cash.fromUser}</label>
                <select
                  value={form.fromUserId}
                  onChange={(e) => setForm({ ...form, fromUserId: e.target.value })}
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.cash.toAccount}</label>
              <select
                value={form.toAccountType}
                onChange={(e) =>
                  setForm({
                    ...form,
                    toAccountType: e.target.value as CashAccountType,
                    toUserId: state.users.find((u) => u.role !== 'owner')?.id || state.users[0]?.id || '',
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="USER_CASH">{t.cash.userCash}</option>
                <option value="PROJECT_POOL">{t.cash.returnToPool}</option>
              </select>
            </div>
            {form.toAccountType === 'USER_CASH' && (
              <div>
                <label className="mb-1 block font-medium text-slate-700">{t.cash.toUser} *</label>
                <select
                  value={form.toUserId}
                  onChange={(e) => setForm({ ...form, toUserId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  required
                >
                  {state.users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                    </option>
                  ))}
                </select>
              </div>
            )}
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
              <label className="mb-1 block font-medium text-slate-700">{t.cash.transferDate} *</label>
              <input
                type="date"
                value={form.transferDate}
                onChange={(e) => setForm({ ...form, transferDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.common.method}</label>
              <input
                type="text"
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-700">{t.common.reference}</label>
            <input
              type="text"
              value={form.referenceNumber}
              onChange={(e) => setForm({ ...form, referenceNumber: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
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
              {t.cash.confirmTransfer}
            </button>
          </div>
        </form>
      </Modal>

      <SoftDeleteModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        recordLabel={
          deleteTarget
            ? `${deleteTarget.txNumber} — ${formatPKR(deleteTarget.amount, { lang })}`
            : ''
        }
        onConfirm={(reason) => {
          if (deleteTarget) softDeleteCashTransfer(deleteTarget.id, reason);
        }}
      />
    </div>
  );
};
