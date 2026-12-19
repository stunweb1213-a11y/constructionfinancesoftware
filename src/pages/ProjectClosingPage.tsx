import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock, Printer, Unlock } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../i18n/translations';
import { calculateProjectDurationDays, calculateProjectSummary } from '../services/accountingEngine';
import { formatDate, formatPKR } from '../utils/currency';
import { hasPermission } from '../utils/security';
import { ProjectStatusBadge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';

export const ProjectClosingPage: React.FC = () => {
  const {
    state,
    lang,
    currentUser,
    selectedProjectId,
    closeProject,
    reopenProject,
    openPrintReport,
  } = useApp();
  const t = useTranslations(lang);

  const [projectId, setProjectId] = useState(
    selectedProjectId || state.projects[0]?.id || ''
  );
  const [completionDate, setCompletionDate] = useState(new Date().toISOString().slice(0, 10));
  const [closingNotes, setClosingNotes] = useState('');
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const project = state.projects.find((p) => p.id === projectId);
  const summary = useMemo(
    () => (project ? calculateProjectSummary(state, project.id) : null),
    [state, project]
  );

  if (!project || !summary) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
        {t.dashboard.noProjectsYet}
      </div>
    );
  }

  const canClose = hasPermission(currentUser, 'canCloseProject');
  const durationDays = calculateProjectDurationDays(
    project.startDate,
    project.actualCompletionDate || completionDate
  );

  const unreturnedUserCashList = summary.userBalances.filter((u) => u.remainingCash > 0);
  const outstandingReceivables = project.budget
    ? Math.max(0, project.budget - summary.recognizedRevenue)
    : 0;

  const handleClose = () => {
    const res = closeProject(project.id, completionDate, closingNotes || 'Final project closure');
    if (!res.ok) {
      setMessage({ type: 'err', text: res.error || 'Could not close project.' });
    } else {
      setMessage({
        type: 'ok',
        text: 'Project has been closed and all financial transactions are now locked.',
      });
    }
  };

  const handleReopen = (e: React.FormEvent) => {
    e.preventDefault();
    const res = reopenProject(project.id, reopenReason);
    if (!res.ok) {
      setMessage({ type: 'err', text: res.error || 'Could not reopen project.' });
      return;
    }
    setReopenOpen(false);
    setReopenReason('');
    setMessage({ type: 'ok', text: 'Project reopened with recorded audit reason.' });
  };

  const handlePrintClosing = () => {
    openPrintReport({
      title: lang === 'ur' ? 'پروجیکٹ کلوزنگ اور حتمی نفع و نقصان رپورٹ' : 'Final Project Closing & Profit/Loss Statement',
      projectName: `${project.name} (${project.code})`,
      dateRangeLabel: `${formatDate(project.startDate, lang)} — ${formatDate(
        project.actualCompletionDate || completionDate,
        lang
      )} (${durationDays} Days)`,
      summaryCards: [
        { label: 'Recognized Project Revenue', value: formatPKR(summary.recognizedRevenue, { lang }) },
        { label: 'Total Investment (Separate)', value: formatPKR(summary.totalInvestmentReceived + summary.totalCompanyContributions, { lang }) },
        { label: 'Total Project Expenses', value: formatPKR(summary.totalExpenses, { lang }) },
        { label: summary.netProfitLoss >= 0 ? 'Final Net Profit' : 'Final Net Loss', value: formatPKR(summary.netProfitLoss, { lang }) },
      ],
      columns: ['Financial Item', 'Amount (PKR)', 'Accounting Classification'],
      rows: [
        ['Recognized Client / FWO Revenue', formatPKR(summary.recognizedRevenue, { lang }), 'Revenue'],
        ['Investor Capital Received', formatPKR(summary.totalInvestmentReceived, { lang }), 'Capital (Excluded from P&L)'],
        ['Company Contributions', formatPKR(summary.totalCompanyContributions, { lang }), 'Capital (Excluded from P&L)'],
        ['Total Cash Expenses', formatPKR(summary.totalCashExpenses, { lang }), 'Expense'],
        ['Total Credit Expenses', formatPKR(summary.totalCreditExpenses, { lang }), 'Expense'],
        ['Total Recognized Expenses', formatPKR(summary.totalExpenses, { lang }), 'Total Expense'],
        ['Unpaid Supplier Payables', formatPKR(summary.totalSupplierPayables, { lang }), 'Liability'],
        ['Unreturned Cash Held by Users', formatPKR(summary.userCashHeldTotal, { lang }), 'Internal Cash'],
        ['Project Pool Remaining Cash', formatPKR(summary.projectPoolRemainingCash, { lang }), 'Cash Asset'],
        ['Net Profit / Loss (Rev − Exp)', formatPKR(summary.netProfitLoss, { lang }), summary.netProfitLoss >= 0 ? 'NET PROFIT' : 'NET LOSS'],
      ],
    });
  };

  return (
    <div className="space-y-5">
      {/* Top Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <select
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              setMessage(null);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
          >
            {state.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>
          <ProjectStatusBadge status={project.status} />
        </div>

        <button
          type="button"
          onClick={handlePrintClosing}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Printer className="h-4 w-4" />
          {t.closing.finalPdfBtn}
        </button>
      </div>

      {message && (
        <div
          className={`rounded-xl border p-3.5 text-xs font-medium ${
            message.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Pre-Closure Alerts */}
      {(unreturnedUserCashList.length > 0 || summary.totalSupplierPayables > 0) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            {t.closing.checklistTitle}
          </div>
          <ul className="mt-2 list-disc space-y-1 ps-5 text-amber-900">
            {unreturnedUserCashList.length > 0 && (
              <li>
                {t.projectDetail.userCashHeld}:{' '}
                <strong>{formatPKR(summary.userCashHeldTotal, { lang })}</strong> —{' '}
                {unreturnedUserCashList.map((u) => `${u.userName} (${formatPKR(u.remainingCash, { lang })})`).join(', ')}
              </li>
            )}
            {summary.totalSupplierPayables > 0 && (
              <li>
                {t.projectDetail.supplierPayables}:{' '}
                <strong>{formatPKR(summary.totalSupplierPayables, { lang })}</strong>
              </li>
            )}
            {outstandingReceivables > 0 && (
              <li>
                {t.projects.budget}:{' '}
                <strong>{formatPKR(outstandingReceivables, { lang })}</strong>
              </li>
            )}
          </ul>
        </div>
      )}

      {/* Financial Summary Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs">
          <h3 className="text-sm font-bold text-slate-900">{t.closing.title}</h3>
          <div className="divide-y divide-slate-100">
            <div className="flex justify-between py-2">
              <span className="text-slate-600">{t.closing.recognizedRevenue}</span>
              <span className="font-semibold text-emerald-700">
                {formatPKR(summary.recognizedRevenue, { lang })}
              </span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-600">{t.closing.recognizedExpenses}</span>
              <span className="font-semibold text-rose-700">
                − {formatPKR(summary.totalExpenses, { lang })}
              </span>
            </div>
            <div className="flex justify-between py-2.5 text-sm font-bold">
              <span>{summary.netProfitLoss >= 0 ? t.closing.finalProfit : t.closing.finalLoss}</span>
              <span className={summary.netProfitLoss >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                {formatPKR(summary.netProfitLoss, { lang })}
              </span>
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-3 text-[11px] text-slate-600">
            {t.closing.capitalNote}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs">
          <h3 className="text-sm font-bold text-slate-900">{t.closing.closureControl}</h3>
          <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3">
            <div>
              <span className="text-[11px] text-slate-500">{t.projectDetail.startDate}</span>
              <p className="font-semibold text-slate-900">{formatDate(project.startDate, lang)}</p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500">{t.projectDetail.duration}</span>
              <p className="font-semibold text-slate-900">{durationDays} {t.projectDetail.days}</p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500">{t.projectDetail.cashRemaining}</span>
              <p className="font-semibold text-sky-700">
                {formatPKR(summary.totalCashRemaining, { lang })}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500">{t.projectDetail.supplierPayables}</span>
              <p className="font-semibold text-rose-700">
                {formatPKR(summary.totalSupplierPayables, { lang })}
              </p>
            </div>
          </div>

          {project.status === 'closed' ? (
            <div className="space-y-3 rounded-lg border border-slate-300 bg-slate-100 p-4">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                {t.status.closed} ({formatDate(project.actualCompletionDate || '', lang)})
              </div>
              <p className="text-slate-600">{project.closingNotes}</p>
              {canClose && (
                <button
                  type="button"
                  onClick={() => setReopenOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  {t.closing.reopenBtn}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">
                    {t.closing.completionDate}
                  </label>
                  <input
                    type="date"
                    value={completionDate}
                    onChange={(e) => setCompletionDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">{t.closing.closingRemarks}</label>
                <textarea
                  rows={2}
                  value={closingNotes}
                  onChange={(e) => setClosingNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              {canClose ? (
                <button
                  type="button"
                  onClick={handleClose}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {t.closing.closeBtn}
                </button>
              ) : (
                <p className="text-xs text-rose-600">{t.security.accessDeniedMsg}</p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Reopen Modal */}
      <Modal
        open={reopenOpen}
        onClose={() => setReopenOpen(false)}
        title={t.closing.reopenTitle}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleReopen} className="space-y-3 text-xs">
          <p className="text-slate-600">
            Reopening a closed project unlocks financial entries and records your reason in the
            immutable audit trail.
          </p>
          <textarea
            rows={3}
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            placeholder="Mandatory reason for reopening..."
            className="w-full rounded-lg border border-slate-300 p-2.5"
            required
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReopenOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-600 px-4 py-2 font-semibold text-white"
            >
              Confirm Reopen
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
