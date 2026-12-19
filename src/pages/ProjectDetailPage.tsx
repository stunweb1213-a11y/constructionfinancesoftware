import React, { useMemo } from 'react';
import {
  ArrowLeft,
  Banknote,
  Building2,
  Calendar,
  Clock,
  CreditCard,
  HandCoins,
  Lock,
  MapPin,
  Printer,
  Receipt,
  ShieldCheck,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../i18n/translations';
import {
  calculateProjectDurationDays,
  calculateProjectSummary,
  getRecentTransactions,
} from '../services/accountingEngine';
import { formatDate, formatPKR } from '../utils/currency';
import { canAccessProject } from '../utils/security';
import { StatCard } from '../components/ui/StatCard';
import { Badge, ProjectStatusBadge } from '../components/ui/Badge';
import { HorizontalBreakdown } from '../components/ui/Charts';

export const ProjectDetailPage: React.FC = () => {
  const { state, lang, currentUser, selectedProjectId, navigate, openPrintReport } = useApp();
  const t = useTranslations(lang);

  const project = useMemo(
    () =>
      state.projects.find((p) => p.id === selectedProjectId) ||
      state.projects[0],
    [state.projects, selectedProjectId]
  );

  if (!project) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        No project selected.
      </div>
    );
  }

  if (!canAccessProject(currentUser, project.id)) {
    return (
      <div className="mx-auto mt-10 max-w-md rounded-xl border border-rose-200 bg-white p-6 text-center">
        <p className="text-sm font-semibold text-rose-700">{t.security.accessDeniedTitle}</p>
        <p className="mt-1 text-xs text-slate-500">{t.security.accessDeniedMsg}</p>
      </div>
    );
  }

  const summary = calculateProjectSummary(state, project.id);
  const durationDays = calculateProjectDurationDays(
    project.startDate,
    project.actualCompletionDate || project.expectedCompletionDate
  );

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    state.expenses
      .filter((e) => !e.isDeleted && e.projectId === project.id)
      .forEach((e) => {
        map.set(e.categoryId, (map.get(e.categoryId) || 0) + e.amount);
      });
    return Array.from(map.entries())
      .map(([catId, value]) => {
        const cat = state.categories.find((c) => c.id === catId);
        return {
          label: lang === 'ur' && cat?.nameUr ? cat.nameUr : cat?.name || 'Other',
          value,
          color: '#0f766e',
        };
      })
      .sort((a, b) => b.value - a.value);
  }, [state.expenses, state.categories, project.id, lang]);

  const recentTx = useMemo(
    () => getRecentTransactions(state, [project.id]).slice(0, 10),
    [state, project.id]
  );

  const handlePrintProject = () => {
    openPrintReport({
      title: lang === 'ur' ? 'پروجیکٹ مالیاتی خلاصہ رپورٹ' : 'Project Financial Summary Report',
      projectName: `${project.name} (${project.code})`,
      dateRangeLabel: `${formatDate(project.startDate, lang)} — ${
        project.expectedCompletionDate ? formatDate(project.expectedCompletionDate, lang) : 'Ongoing'
      }`,
      summaryCards: [
        { label: t.projectDetail.totalProjectIncome, value: formatPKR(summary.totalFundsReceived, { lang }) },
        { label: t.projectDetail.recognizedRevenue, value: formatPKR(summary.recognizedRevenue, { lang }) },
        { label: t.projectDetail.cashExpenses, value: formatPKR(summary.totalCashExpenses, { lang }) },
        { label: t.projectDetail.creditExpenses, value: formatPKR(summary.totalCreditExpenses, { lang }) },
        { label: t.projectDetail.supplierPayables, value: formatPKR(summary.totalSupplierPayables, { lang }) },
        { label: t.projectDetail.cashRemaining, value: formatPKR(summary.totalCashRemaining, { lang }) },
        { label: t.projectDetail.currentProfitLoss, value: formatPKR(summary.netProfitLoss, { lang }) },
      ],
      columns: ['Tx #', 'Date', 'Type', 'Description', 'Amount (PKR)'],
      rows: recentTx.map((tx) => [
        tx.txNumber,
        formatDate(tx.date, lang),
        tx.type,
        tx.title,
        formatPKR(tx.amount, { lang }),
      ]),
    });
  };

  return (
    <div className="space-y-5">
      {/* Project Header Banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('projects')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {t.nav.projects}
              </button>
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                {project.code}
              </span>
              <ProjectStatusBadge status={project.status} />
              {project.status === 'closed' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-medium text-white">
                  <Lock className="h-3 w-3" /> Locked
                </span>
              )}
            </div>
            <h2 className="mt-2 text-lg font-bold text-slate-900 sm:text-xl">{project.name}</h2>
            <p className="mt-0.5 text-xs text-slate-500">{project.description}</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5 text-slate-400" />
                {project.clientName}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {project.location}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                {t.projectDetail.startDate}: <strong>{formatDate(project.startDate, lang)}</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                {t.projectDetail.expectedCompletion}:{' '}
                <strong>{formatDate(project.expectedCompletionDate, lang)}</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                {t.projectDetail.duration}: <strong>{durationDays} {t.projectDetail.days}</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handlePrintProject}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              {t.common.print}
            </button>
            <button
              type="button"
              onClick={() => navigate('income', project.id)}
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
            >
              + {t.nav.income}
            </button>
            <button
              type="button"
              onClick={() => navigate('cash_management', project.id)}
              className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-800 hover:bg-sky-100"
            >
              {t.nav.cash_management}
            </button>
            <button
              type="button"
              onClick={() => navigate('expenses', project.id)}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              + {t.nav.expenses}
            </button>
            <button
              type="button"
              onClick={() => navigate('project_closing', project.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-200"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {t.nav.project_closing}
            </button>
          </div>
        </div>
      </div>

      {/* Isolated Project Financial Overview Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t.projectDetail.investmentReceived}
          value={formatPKR(summary.totalInvestmentReceived, { lang })}
          icon={HandCoins}
          tone="indigo"
        />
        <StatCard
          label={t.projectDetail.clientPayments}
          value={formatPKR(summary.totalClientPaymentsReceived, { lang })}
          icon={TrendingUp}
          tone="emerald"
        />
        <StatCard
          label={t.projectDetail.companyContributions}
          value={formatPKR(summary.totalCompanyContributions, { lang })}
          icon={Building2}
          tone="blue"
        />
        <StatCard
          label={t.projectDetail.totalProjectIncome}
          value={formatPKR(summary.totalFundsReceived, { lang })}
          sublabel={`${t.projectDetail.recognizedRevenue}: ${formatPKR(summary.recognizedRevenue, {
            lang,
            compact: true,
          })}`}
          icon={Banknote}
          tone="emerald"
        />
        <StatCard
          label={t.projectDetail.cashAllocated}
          value={formatPKR(summary.totalCashAllocatedToUsers, { lang })}
          icon={Users}
          tone="blue"
        />
        <StatCard
          label={t.projectDetail.cashExpenses}
          value={formatPKR(summary.totalCashExpenses, { lang })}
          icon={Receipt}
          tone="amber"
        />
        <StatCard
          label={t.projectDetail.creditExpenses}
          value={formatPKR(summary.totalCreditExpenses, { lang })}
          icon={CreditCard}
          tone="rose"
        />
        <StatCard
          label={t.projectDetail.supplierPayables}
          value={formatPKR(summary.totalSupplierPayables, { lang })}
          icon={Truck}
          tone="rose"
        />
        <StatCard
          label={t.projectDetail.poolRemaining}
          value={formatPKR(summary.projectPoolRemainingCash, { lang })}
          icon={Wallet}
          tone="slate"
        />
        <StatCard
          label={t.projectDetail.userCashHeld}
          value={formatPKR(summary.userCashHeldTotal, { lang })}
          icon={Users}
          tone="indigo"
        />
        <StatCard
          label={t.projectDetail.cashRemaining}
          value={formatPKR(summary.totalCashRemaining, { lang })}
          sublabel={lang === 'ur' ? 'پروجیکٹ پول + صارفین' : 'Pool + Users'}
          icon={Wallet}
          tone="emerald"
        />
        <StatCard
          label={t.projectDetail.currentProfitLoss}
          value={formatPKR(summary.netProfitLoss, { lang })}
          sublabel={lang === 'ur' ? 'تسلیم شدہ آمدنی − کل اخراجات' : 'Recognized Rev − Total Expenses'}
          icon={Banknote}
          tone={summary.netProfitLoss >= 0 ? 'emerald' : 'rose'}
        />
      </div>

      {/* User Cash Breakdown & Category Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">
            {t.projectDetail.cashHeldByEachUser}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-start">{t.common.user}</th>
                  <th className="px-3 py-2 text-end">{lang === 'ur' ? 'موصول شدہ' : 'Received'}</th>
                  <th className="px-3 py-2 text-end">{lang === 'ur' ? 'خرچ شدہ' : 'Spent'}</th>
                  <th className="px-3 py-2 text-end">{t.common.remaining}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.userBalances.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                      No cash allocated to users on this project yet.
                    </td>
                  </tr>
                ) : (
                  summary.userBalances.map((ub) => (
                    <tr key={ub.userId}>
                      <td className="px-3 py-2.5 font-medium text-slate-900">{ub.userName}</td>
                      <td className="px-3 py-2.5 text-end text-emerald-700">
                        {formatPKR(ub.totalAllocatedIn, { lang })}
                      </td>
                      <td className="px-3 py-2.5 text-end text-slate-700">
                        {formatPKR(
                          ub.totalSpentExpenses + ub.totalSpentSupplierPayments + ub.totalTransferredOut,
                          { lang }
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-end font-bold text-sky-700">
                        {formatPKR(ub.remainingCash, { lang })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">
            {lang === 'ur' ? 'کیٹیگری کے مطابق اخراجات' : 'Expense Breakdown by Category'}
          </h3>
          <HorizontalBreakdown items={categoryBreakdown} lang={lang} />
        </div>
      </div>

      {/* Project Isolated Ledger Feed */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <h3 className="mb-3 text-sm font-semibold text-slate-900">
          {lang === 'ur' ? 'اس پروجیکٹ کی حالیہ ٹرانزیکشنز' : 'Project-Specific Transaction Ledger'}
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500">
              <tr>
                <th className="px-3 py-2 text-start">{lang === 'ur' ? 'نمبر' : 'TX #'}</th>
                <th className="px-3 py-2 text-start">{t.common.date}</th>
                <th className="px-3 py-2 text-start">{lang === 'ur' ? 'قسم' : 'Type'}</th>
                <th className="px-3 py-2 text-start">{t.common.description}</th>
                <th className="px-3 py-2 text-end">{t.common.amount}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentTx.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                recentTx.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-500">{tx.txNumber}</td>
                    <td className="px-3 py-2 text-slate-600">{formatDate(tx.date, lang)}</td>
                    <td className="px-3 py-2">
                      <Badge
                        variant={
                          tx.type === 'INCOME'
                            ? 'success'
                            : tx.type === 'CASH_TRANSFER'
                            ? 'info'
                            : tx.type === 'EXPENSE_CREDIT'
                            ? 'warning'
                            : 'neutral'
                        }
                      >
                        {tx.type.replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-slate-800">{tx.title}</td>
                    <td className="px-3 py-2 text-end font-semibold text-slate-900">
                      {formatPKR(tx.amount, { lang })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
