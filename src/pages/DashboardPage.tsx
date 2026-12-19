import React, { useMemo } from 'react';
import {
  Activity,
  ArrowUpRight,
  Banknote,
  Building,
  CheckCircle2,
  FolderKanban,
  MapPin,
  Receipt,
  TrendingDown,
  TrendingUp,
  Truck,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../i18n/translations';
import {
  calculateCompanyTotals,
  calculateProjectSummary,
  getMonthKey,
  getRecentTransactions,
} from '../services/accountingEngine';
import { formatDate, formatDateTime, formatPKR } from '../utils/currency';
import { getAccessibleProjects, hasPermission } from '../utils/security';
import { StatCard } from '../components/ui/StatCard';
import { Badge, ProjectStatusBadge } from '../components/ui/Badge';
import { DualBarChart } from '../components/ui/Charts';

export const DashboardPage: React.FC = () => {
  const { state, lang, currentUser, navigate } = useApp();
  const t = useTranslations(lang);

  const visibleProjects = useMemo(
    () => getAccessibleProjects(currentUser, state.projects).filter((p) => !p.isArchived),
    [currentUser, state.projects]
  );

  const allowedIds = useMemo(() => visibleProjects.map((p) => p.id), [visibleProjects]);
  const canViewTotals = hasPermission(currentUser, 'canViewFinancialTotals');

  const totals = useMemo(
    () => calculateCompanyTotals(state, allowedIds),
    [state, allowedIds]
  );

  const projectCards = useMemo(
    () =>
      visibleProjects.map((proj) => ({
        project: proj,
        summary: calculateProjectSummary(state, proj.id),
      })),
    [visibleProjects, state]
  );

  const monthlySeries = useMemo(() => {
    const map = new Map<string, { income: number; expense: number }>();
    state.incomes
      .filter((i) => !i.isDeleted && allowedIds.includes(i.projectId))
      .forEach((i) => {
        const m = getMonthKey(i.receivingDate);
        const cur = map.get(m) || { income: 0, expense: 0 };
        cur.income += i.amount;
        map.set(m, cur);
      });
    state.expenses
      .filter((e) => !e.isDeleted && allowedIds.includes(e.projectId))
      .forEach((e) => {
        const m = getMonthKey(e.date);
        const cur = map.get(m) || { income: 0, expense: 0 };
        cur.expense += e.amount;
        map.set(m, cur);
      });

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, val]) => ({
        label: month,
        primary: val.income,
        secondary: val.expense,
      }));
  }, [state.incomes, state.expenses, allowedIds]);

  const projectChartSeries = useMemo(
    () =>
      projectCards.slice(0, 6).map((c) => ({
        label: c.project.code,
        primary: c.summary.totalFundsReceived,
        secondary: c.summary.totalExpenses,
      })),
    [projectCards]
  );

  const recentTx = useMemo(
    () => getRecentTransactions(state, allowedIds).slice(0, 7),
    [state, allowedIds]
  );

  const recentAudit = useMemo(
    () =>
      state.auditLogs
        .filter((a) => !a.projectId || allowedIds.includes(a.projectId))
        .slice(0, 7),
    [state.auditLogs, allowedIds]
  );

  const masked = (val: string) => (canViewTotals ? val : 'PKR ••••••');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 sm:text-xl">{t.dashboard.title}</h2>
          <p className="text-xs text-slate-500">{t.dashboard.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate('projects')}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {t.nav.projects}
          </button>
          {hasPermission(currentUser, 'canRecordExpense') && (
            <button
              type="button"
              onClick={() => navigate('expenses')}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              + {t.nav.expenses}
            </button>
          )}
        </div>
      </div>

      {/* 8 Compact Stat Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t.dashboard.totalProjects}
          value={String(totals.totalProjects)}
          icon={FolderKanban}
          tone="slate"
          onClick={() => navigate('projects')}
        />
        <StatCard
          label={t.dashboard.activeProjects}
          value={String(totals.activeProjects)}
          icon={Building}
          tone="blue"
        />
        <StatCard
          label={t.dashboard.completedProjects}
          value={String(totals.completedProjects)}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          label={t.dashboard.totalIncomeReceived}
          value={masked(formatPKR(totals.totalIncomeReceived, { lang }))}
          icon={TrendingUp}
          tone="emerald"
          onClick={() => navigate('income')}
        />
        <StatCard
          label={t.dashboard.totalProjectExpenses}
          value={masked(formatPKR(totals.totalCompanyExpenses, { lang }))}
          sublabel={
            canViewTotals && totals.totalSalariesPaid > 0
              ? `${lang === 'ur' ? 'پروجیکٹس:' : 'Projects:'} ${formatPKR(
                  totals.totalProjectExpenses,
                  { lang, compact: true }
                )} + ${lang === 'ur' ? 'سیلری:' : 'Salaries:'} ${formatPKR(
                  totals.totalSalariesPaid,
                  { lang, compact: true }
                )}`
              : undefined
          }
          icon={Receipt}
          tone="amber"
          onClick={() => navigate('expenses')}
        />
        <StatCard
          label={t.dashboard.totalSupplierPayables}
          value={masked(formatPKR(totals.totalSupplierPayables, { lang }))}
          icon={Truck}
          tone="rose"
          onClick={() => navigate('suppliers')}
        />
        <StatCard
          label={t.dashboard.totalAvailableCash}
          value={masked(formatPKR(totals.totalAvailableCash, { lang }))}
          icon={Wallet}
          tone="indigo"
          onClick={() => navigate('cash_management')}
        />
        <StatCard
          label={t.dashboard.totalProfitLoss}
          value={masked(formatPKR(totals.totalProfitLoss, { lang }))}
          sublabel={
            canViewTotals
              ? `${lang === 'ur' ? 'تسلیم شدہ آمدنی:' : 'Recognized Rev:'} ${formatPKR(
                  totals.totalRecognizedRevenue,
                  { lang, compact: true }
                )}`
              : undefined
          }
          icon={totals.totalProfitLoss >= 0 ? Banknote : TrendingDown}
          tone={totals.totalProfitLoss >= 0 ? 'emerald' : 'rose'}
        />
      </div>

      {/* Project-Wise Financial Overview Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">{t.dashboard.projectOverview}</h3>
          <button
            type="button"
            onClick={() => navigate('projects')}
            className="text-xs font-medium text-sky-700 hover:underline"
          >
            {t.common.viewDetails} →
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {projectCards.length === 0 ? (
            <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
              {t.dashboard.noProjectsYet}
            </div>
          ) : (
            projectCards.map(({ project, summary }) => (
            <div
              key={project.id}
              onClick={() => navigate('project_detail', project.id)}
              className="group cursor-pointer rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition-all hover:border-amber-400 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                      {project.code}
                    </span>
                    <ProjectStatusBadge status={project.status} />
                  </div>
                  <h4 className="mt-1.5 truncate text-sm font-semibold text-slate-900 group-hover:text-amber-700">
                    {project.name}
                  </h4>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
                    <MapPin className="h-3 w-3 shrink-0" />
                    {project.location}
                  </p>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-amber-600" />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3 text-xs">
                <div>
                  <span className="text-[11px] text-slate-500">{t.dashboard.received}</span>
                  <p className="font-semibold text-emerald-700">
                    {masked(formatPKR(summary.totalFundsReceived, { lang }))}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500">{t.dashboard.expenses}</span>
                  <p className="font-semibold text-slate-900">
                    {masked(formatPKR(summary.totalExpenses, { lang }))}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500">{t.dashboard.supplierCredit}</span>
                  <p className="font-semibold text-rose-700">
                    {masked(formatPKR(summary.totalSupplierPayables, { lang }))}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500">{t.dashboard.availableCash}</span>
                  <p className="font-semibold text-sky-700">
                    {masked(formatPKR(summary.totalCashRemaining, { lang }))}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs">
                <span className="text-slate-600">{t.dashboard.profitLoss}</span>
                <span
                  className={`font-bold ${
                    summary.netProfitLoss >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {masked(formatPKR(summary.netProfitLoss, { lang }))}
                </span>
              </div>
            </div>
          ))
          )}
        </div>
      </section>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">
            {t.dashboard.monthlyIncomeExpense}
          </h3>
          <DualBarChart
            data={monthlySeries}
            primaryLabel={t.dashboard.received}
            secondaryLabel={t.dashboard.expenses}
            lang={lang}
          />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">
            {t.dashboard.projectPerformance}
          </h3>
          <DualBarChart
            data={projectChartSeries}
            primaryLabel={t.dashboard.received}
            secondaryLabel={t.dashboard.expenses}
            lang={lang}
            primaryColor="#0369a1"
            secondaryColor="#ea580c"
          />
        </div>
      </div>

      {/* Recent Transactions & Recent Activities */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">
            {t.dashboard.recentTransactions}
          </h3>
          <div className="divide-y divide-slate-100">
            {recentTx.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">{t.common.noData}</p>
            ) : (
              recentTx.map((tx) => {
                const proj = state.projects.find((p) => p.id === tx.projectId);
                return (
                  <div key={tx.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-slate-500">
                          {tx.txNumber}
                        </span>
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
                      </div>
                      <p className="mt-0.5 truncate font-medium text-slate-800">{tx.title}</p>
                      <p className="truncate text-[11px] text-slate-400">
                        {proj?.code} • {formatDate(tx.date, lang)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-semibold ${
                        tx.type === 'INCOME' ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {masked(formatPKR(tx.amount, { lang }))}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">{t.dashboard.recentActivities}</h3>
            {hasPermission(currentUser, 'canViewAuditLog') && (
              <button
                type="button"
                onClick={() => navigate('activity_log')}
                className="text-xs font-medium text-sky-700 hover:underline"
              >
                {t.nav.activity_log}
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100">
            {recentAudit.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">{t.common.noData}</p>
            ) : (
              recentAudit.map((log) => (
                <div key={log.id} className="flex items-start gap-2.5 py-2.5 text-xs">
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                    <Activity className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-slate-800">{log.summary}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {log.userName} • {formatDateTime(log.timestamp, lang)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
