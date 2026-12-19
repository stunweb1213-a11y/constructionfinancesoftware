import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../i18n/translations';
import {
  calculateCompanyTotals,
  calculateProjectSummary,
  calculateSupplierSummary,
  calculateUserGlobalCash,
  calculateUserProjectCash,
} from '../services/accountingEngine';
import { formatDate, formatPKR } from '../utils/currency';
import { getAccessibleProjects } from '../utils/security';

type ReportType =
  | 'company_financial'
  | 'project_income'
  | 'project_expense'
  | 'user_cash'
  | 'supplier_ledger'
  | 'investor_report'
  | 'diesel_report'
  | 'aggregate_report'
  | 'material_purchase'
  | 'daily_expense'
  | 'monthly_expense'
  | 'profit_loss'
  | 'outstanding_payables'
  | 'cash_balance';

type PeriodPreset = 'all' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

const REPORT_LIST: Array<{ id: ReportType; labelEn: string; labelUr: string }> = [
  { id: 'company_financial', labelEn: 'Company Financial Report', labelUr: 'کمپنی کی مالیاتی رپورٹ' },
  { id: 'project_income', labelEn: 'Project Income Report', labelUr: 'پروجیکٹ آمدنی رپورٹ' },
  { id: 'project_expense', labelEn: 'Project Expense Report', labelUr: 'پروجیکٹ اخراجات رپورٹ' },
  { id: 'user_cash', labelEn: 'User Cash Report', labelUr: 'یوزر کیش رپورٹ' },
  { id: 'supplier_ledger', labelEn: 'Supplier Ledger Report', labelUr: 'سپلائر کھاتہ رپورٹ' },
  { id: 'investor_report', labelEn: 'Investor Report', labelUr: 'انویسٹر رپورٹ' },
  { id: 'diesel_report', labelEn: 'Diesel Report', labelUr: 'ڈیزل رپورٹ' },
  { id: 'aggregate_report', labelEn: 'Aggregate Report', labelUr: 'بجری (ایگریگیٹ) رپورٹ' },
  { id: 'material_purchase', labelEn: 'Material Purchase Report', labelUr: 'مواد خریداری رپورٹ' },
  { id: 'daily_expense', labelEn: 'Daily Expense Report', labelUr: 'یومیہ اخراجات رپورٹ' },
  { id: 'monthly_expense', labelEn: 'Monthly Expense Report', labelUr: 'ماہانہ اخراجات رپورٹ' },
  { id: 'profit_loss', labelEn: 'Profit & Loss Report', labelUr: 'نفع و نقصان رپورٹ' },
  { id: 'outstanding_payables', labelEn: 'Outstanding Payables Report', labelUr: 'واجب الادا رقم رپورٹ' },
  { id: 'cash_balance', labelEn: 'Cash Balance Report', labelUr: 'کیش بیلنس رپورٹ' },
];

export const ReportsPage: React.FC = () => {
  const { state, lang, currentUser, openPrintReport } = useApp();
  const t = useTranslations(lang);

  const projects = useMemo(
    () => getAccessibleProjects(currentUser, state.projects),
    [currentUser, state.projects]
  );
  const projectIds = useMemo(() => new Set(projects.map((p) => p.id)), [projects]);

  const [reportType, setReportType] = useState<ReportType>('company_financial');
  const [period, setPeriod] = useState<PeriodPreset>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [userFilter, setUserFilter] = useState('all');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const applyPeriod = (p: PeriodPreset) => {
    setPeriod(p);
    const now = new Date();
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    if (p === 'all') {
      setDateFrom('');
      setDateTo('');
    } else if (p === 'daily') {
      const s = fmt(now);
      setDateFrom(s);
      setDateTo(s);
    } else if (p === 'weekly') {
      const w = new Date(now);
      w.setDate(now.getDate() - 7);
      setDateFrom(fmt(w));
      setDateTo(fmt(now));
    } else if (p === 'monthly') {
      setDateFrom(fmt(new Date(now.getFullYear(), now.getMonth(), 1)));
      setDateTo(fmt(now));
    } else if (p === 'yearly') {
      setDateFrom(fmt(new Date(now.getFullYear(), 0, 1)));
      setDateTo(fmt(now));
    }
  };

  const inDateRange = (d: string) => {
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  };

  const reportData = useMemo(() => {
    const activeProjs = projects.filter((p) => projectFilter === 'all' || p.id === projectFilter);
    const matchesProj = (pid: string) =>
      projectIds.has(pid) && (projectFilter === 'all' || pid === projectFilter);

    const activeExpenses = state.expenses.filter(
      (e) =>
        !e.isDeleted &&
        matchesProj(e.projectId) &&
        inDateRange(e.date) &&
        (userFilter === 'all' || e.paidByUserId === userFilter) &&
        (supplierFilter === 'all' || e.supplierId === supplierFilter) &&
        (categoryFilter === 'all' || e.categoryId === categoryFilter)
    );

    const activeIncomes = state.incomes.filter(
      (i) => !i.isDeleted && matchesProj(i.projectId) && inDateRange(i.receivingDate)
    );

    if (reportType === 'company_financial' || reportType === 'profit_loss') {
      const rows = activeProjs.map((p) => {
        const s = calculateProjectSummary(state, p.id);
        return [
          p.code,
          p.name,
          formatPKR(s.totalInvestmentReceived + s.totalCompanyContributions, { lang }),
          formatPKR(s.recognizedRevenue, { lang }),
          formatPKR(s.totalExpenses, { lang }),
          formatPKR(s.totalSupplierPayables, { lang }),
          formatPKR(s.totalCashRemaining, { lang }),
          formatPKR(s.netProfitLoss, { lang }),
        ];
      });
      const sumAll = activeProjs.reduce(
        (acc, p) => {
          const s = calculateProjectSummary(state, p.id);
          acc.cap += s.totalInvestmentReceived + s.totalCompanyContributions;
          acc.rev += s.recognizedRevenue;
          acc.exp += s.totalExpenses;
          acc.pay += s.totalSupplierPayables;
          acc.cash += s.totalCashRemaining;
          acc.pl += s.netProfitLoss;
          return acc;
        },
        { cap: 0, rev: 0, exp: 0, pay: 0, cash: 0, pl: 0 }
      );
      return {
        summaryCards: [
          { label: 'Recognized Revenue', value: formatPKR(sumAll.rev, { lang }) },
          { label: 'Total Expenses', value: formatPKR(sumAll.exp, { lang }) },
          { label: 'Available Cash', value: formatPKR(sumAll.cash, { lang }) },
          { label: 'Net Profit / Loss', value: formatPKR(sumAll.pl, { lang }) },
        ],
        columns: ['Code', 'Project', 'Capital / Inv', 'Recognized Rev', 'Expenses', 'Payables', 'Cash Rem', 'Profit / Loss'],
        rows,
        totalsRow: [
          '',
          t.common.total,
          formatPKR(sumAll.cap, { lang }),
          formatPKR(sumAll.rev, { lang }),
          formatPKR(sumAll.exp, { lang }),
          formatPKR(sumAll.pay, { lang }),
          formatPKR(sumAll.cash, { lang }),
          formatPKR(sumAll.pl, { lang }),
        ],
      };
    }

    if (reportType === 'project_income' || reportType === 'investor_report') {
      const list =
        reportType === 'investor_report'
          ? activeIncomes.filter((i) => i.category === 'Investor' || i.category === 'Company Contribution')
          : activeIncomes;
      const total = list.reduce((s, i) => s + i.amount, 0);
      return {
        summaryCards: [
          { label: 'Entries', value: String(list.length) },
          { label: 'Total Amount', value: formatPKR(total, { lang }) },
        ],
        columns: ['TX #', 'Date', 'Project', 'Source / Investor', 'Category', 'Method', 'Amount (PKR)'],
        rows: list.map((i) => [
          i.txNumber,
          formatDate(i.receivingDate, lang),
          state.projects.find((p) => p.id === i.projectId)?.code || '',
          i.sourceName,
          i.category,
          i.paymentMethod,
          formatPKR(i.amount, { lang }),
        ]),
        totalsRow: ['', '', '', '', '', t.common.total, formatPKR(total, { lang })],
      };
    }

    if (reportType === 'user_cash' || reportType === 'cash_balance') {
      const rows: Array<Array<string | number>> = [];
      let totalRem = 0;

      if (reportType === 'cash_balance') {
        let totalPool = 0;
        activeProjs.forEach((p) => {
          const s = calculateProjectSummary(state, p.id);
          totalPool += s.projectPoolRemainingCash;
          rows.push([
            p.code,
            p.name,
            formatPKR(s.projectPoolRemainingCash, { lang }),
            formatPKR(s.userCashHeldTotal, { lang }),
            formatPKR(s.totalCashRemaining, { lang }),
          ]);
        });
        const companyCash =
          projectFilter === 'all'
            ? calculateCompanyTotals(state, activeProjs.map((p) => p.id)).totalAvailableCash
            : totalPool +
              activeProjs.reduce((s, p) => s + calculateProjectSummary(state, p.id).userCashHeldTotal, 0);
        return {
          summaryCards: [{ label: 'Total Available Cash', value: formatPKR(companyCash, { lang }) }],
          columns: ['Code', 'Project', 'Pool Cash', 'Held by Users', 'Total Cash Remaining'],
          rows,
          totalsRow: ['', '', '', t.common.total, formatPKR(companyCash, { lang })],
        };
      }

      if (projectFilter === 'all') {
        state.users
          .filter((u) => userFilter === 'all' || u.id === userFilter)
          .forEach((u) => {
            const ug = calculateUserGlobalCash(state, u.id);
            const spent = ug.totalSpentExpenses + ug.totalSpentSupplierPayments;
            if (ug.totalAllocatedIn > 0 || spent > 0 || ug.remainingCash !== 0) {
              totalRem += ug.remainingCash;
              const breakdownText =
                ug.projectBreakdown
                  .filter((pb) => pb.spentExpenses + pb.spentSupplierPayments > 0)
                  .map(
                    (pb) =>
                      `${pb.projectCode}: ${formatPKR(
                        pb.spentExpenses + pb.spentSupplierPayments,
                        { lang }
                      )}`
                  )
                  .join(' | ') || '—';
              rows.push([
                breakdownText,
                u.fullName,
                formatPKR(ug.totalAllocatedIn, { lang }),
                formatPKR(spent + ug.totalTransferredOut, { lang }),
                formatPKR(ug.remainingCash, { lang }),
              ]);
            }
          });
      } else {
        activeProjs.forEach((p) => {
          state.users
            .filter((u) => userFilter === 'all' || u.id === userFilter)
            .forEach((u) => {
              const ub = calculateUserProjectCash(state, p.id, u.id);
              const spent = ub.totalSpentExpenses + ub.totalSpentSupplierPayments;
              if (ub.totalAllocatedIn > 0 || spent > 0 || ub.remainingCash !== 0) {
                const globalRem = calculateUserGlobalCash(state, u.id).remainingCash;
                totalRem += globalRem;
                rows.push([
                  p.code,
                  u.fullName,
                  formatPKR(ub.totalAllocatedIn, { lang }),
                  formatPKR(spent, { lang }),
                  formatPKR(globalRem, { lang }),
                ]);
              }
            });
        });
      }

      return {
        summaryCards: [{ label: 'Total Cash Held by Users', value: formatPKR(totalRem, { lang }) }],
        columns: [
          projectFilter === 'all' ? 'Project-wise Spent' : 'Project',
          'User',
          'Allocated In',
          'Spent',
          'User Remaining Cash',
        ],
        rows,
        totalsRow: ['', '', '', t.common.total, formatPKR(totalRem, { lang })],
      };
    }

    if (reportType === 'supplier_ledger' || reportType === 'outstanding_payables') {
      const sups = state.suppliers.filter(
        (s) => !s.isDeleted && (supplierFilter === 'all' || s.id === supplierFilter)
      );
      let totalOut = 0;
      const rows = sups.map((sup) => {
        const s = calculateSupplierSummary(
          state,
          sup.id,
          projectFilter === 'all' ? undefined : projectFilter
        );
        totalOut += s.outstandingBalance;
        return [
          sup.name,
          sup.businessCategory,
          formatPKR(s.openingBalance, { lang }),
          formatPKR(s.totalCreditPurchases, { lang }),
          formatPKR(s.totalPayments, { lang }),
          formatPKR(s.outstandingBalance, { lang }),
        ];
      });
      return {
        summaryCards: [{ label: 'Total Outstanding Payables', value: formatPKR(totalOut, { lang }) }],
        columns: ['Supplier', 'Category', 'Opening Bal', 'Credit Purchases', 'Payments', 'Outstanding'],
        rows,
        totalsRow: ['', '', '', '', t.common.total, formatPKR(totalOut, { lang })],
      };
    }

    // Expense-based reports (Project Expense, Diesel, Aggregate, Material Purchase, Daily, Monthly)
    let expList = activeExpenses;
    if (reportType === 'diesel_report') {
      expList = expList.filter((e) => {
        const c = state.categories.find((cat) => cat.id === e.categoryId);
        return c?.name.toLowerCase() === 'diesel';
      });
    } else if (reportType === 'aggregate_report') {
      expList = expList.filter((e) => {
        const c = state.categories.find((cat) => cat.id === e.categoryId);
        return c?.name.toLowerCase() === 'aggregate';
      });
    } else if (reportType === 'material_purchase') {
      const matNames = new Set(['diesel', 'aggregate', 'sand', 'cement', 'steel']);
      expList = expList.filter((e) => {
        const c = state.categories.find((cat) => cat.id === e.categoryId);
        return c ? matNames.has(c.name.toLowerCase()) : false;
      });
    }

    if (reportType === 'monthly_expense') {
      const map = new Map<string, { cash: number; credit: number }>();
      expList.forEach((e) => {
        const m = e.date.slice(0, 7);
        const cur = map.get(m) || { cash: 0, credit: 0 };
        if (e.paymentType === 'CASH') cur.cash += e.amount;
        else cur.credit += e.amount;
        map.set(m, cur);
      });
      const rows = Array.from(map.entries())
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([month, v]) => [
          month,
          formatPKR(v.cash, { lang }),
          formatPKR(v.credit, { lang }),
          formatPKR(v.cash + v.credit, { lang }),
        ]);
      const grandTotal = expList.reduce((s, e) => s + e.amount, 0);
      return {
        summaryCards: [{ label: 'Total Expenses', value: formatPKR(grandTotal, { lang }) }],
        columns: ['Month', 'Cash Expenses', 'Credit Expenses', 'Total (PKR)'],
        rows,
        totalsRow: ['', '', t.common.total, formatPKR(grandTotal, { lang })],
      };
    }

    const total = expList.reduce((s, e) => s + e.amount, 0);
    const cashSum = expList.filter((e) => e.paymentType === 'CASH').reduce((s, e) => s + e.amount, 0);
    const creditSum = expList.filter((e) => e.paymentType === 'CREDIT').reduce((s, e) => s + e.amount, 0);

    return {
      summaryCards: [
        { label: 'Transactions', value: String(expList.length) },
        { label: 'Cash', value: formatPKR(cashSum, { lang }) },
        { label: 'Credit', value: formatPKR(creditSum, { lang }) },
        { label: 'Total', value: formatPKR(total, { lang }) },
      ],
      columns: ['TX #', 'Date', 'Project', 'Category', 'Description', 'User / Supplier', 'Type', 'Amount (PKR)'],
      rows: expList.map((e) => [
        e.txNumber,
        formatDate(e.date, lang),
        state.projects.find((p) => p.id === e.projectId)?.code || '',
        state.categories.find((c) => c.id === e.categoryId)?.name || '',
        e.description,
        state.suppliers.find((s) => s.id === e.supplierId)?.name ||
          state.users.find((u) => u.id === e.paidByUserId)?.fullName ||
          'Pool',
        e.paymentType,
        formatPKR(e.amount, { lang }),
      ]),
      totalsRow: ['', '', '', '', '', '', t.common.total, formatPKR(total, { lang })],
    };
  }, [
    state,
    projects,
    projectIds,
    reportType,
    dateFrom,
    dateTo,
    projectFilter,
    userFilter,
    supplierFilter,
    categoryFilter,
    lang,
    t.common.total,
  ]);

  const currentReportMeta = REPORT_LIST.find((r) => r.id === reportType)!;

  const handlePrint = () => {
    openPrintReport({
      title: lang === 'ur' ? currentReportMeta.labelUr : currentReportMeta.labelEn,
      projectName:
        projectFilter === 'all'
          ? t.common.allProjects
          : projects.find((p) => p.id === projectFilter)?.name,
      dateRangeLabel: `${dateFrom || 'Start'} — ${dateTo || 'Present'} (${period.toUpperCase()})`,
      summaryCards: reportData.summaryCards,
      columns: reportData.columns,
      rows: reportData.rows,
      totalsRow: reportData.totalsRow,
    });
  };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Report Selector Sidebar */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs xl:col-span-3">
        <h3 className="mb-2.5 flex items-center gap-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">
          <FileSpreadsheet className="h-4 w-4 text-amber-600" />
          {t.nav.reports}
        </h3>
        <div className="space-y-1">
          {REPORT_LIST.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setReportType(r.id)}
              className={`w-full rounded-lg px-3 py-2 text-start text-xs font-medium transition-colors ${
                reportType === r.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {lang === 'ur' ? r.labelUr : r.labelEn}
            </button>
          ))}
        </div>
      </div>

      {/* Report Viewer */}
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs xl:col-span-9">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {lang === 'ur' ? currentReportMeta.labelUr : currentReportMeta.labelEn}
            </h2>
            <p className="text-xs text-slate-500">
              {dateFrom || 'All dates'} — {dateTo || 'Present'}
            </p>
          </div>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" />
            {t.common.exportPdf} / {t.common.print}
          </button>
        </div>

        {/* Filters */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All Time'],
                ['daily', t.common.daily],
                ['weekly', t.common.weekly],
                ['monthly', t.common.monthly],
                ['yearly', t.common.yearly],
                ['custom', t.common.customRange],
              ] as Array<[PeriodPreset, string]>
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => applyPeriod(k)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  period === k
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'border border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setPeriod('custom');
                setDateFrom(e.target.value);
              }}
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setPeriod('custom');
                setDateTo(e.target.value);
              }}
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
            />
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
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            >
              <option value="all">{t.common.allCategories}</option>
              {state.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {reportData.summaryCards.map((c) => (
            <div key={c.label} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="text-[11px] text-slate-500">{c.label}</span>
              <p className="mt-0.5 text-sm font-bold text-slate-900">{c.value}</p>
            </div>
          ))}
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                {reportData.columns.map((col) => (
                  <th key={col} className="px-3 py-2.5 text-start">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reportData.rows.length === 0 ? (
                <tr>
                  <td colSpan={reportData.columns.length} className="px-3 py-8 text-center text-slate-400">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                reportData.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    {row.map((cell, cidx) => (
                      <td key={cidx} className="px-3 py-2 text-slate-800">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
            {reportData.totalsRow && reportData.rows.length > 0 && (
              <tfoot className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                <tr>
                  {reportData.totalsRow.map((cell, idx) => (
                    <td key={idx} className="px-3 py-2.5">
                      {cell}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
};
