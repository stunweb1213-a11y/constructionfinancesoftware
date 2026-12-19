import React from 'react';
import { HardHat, Printer, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useTranslations } from '../../i18n/translations';
import { formatDateTime } from '../../utils/currency';

export const PrintReportModal: React.FC = () => {
  const { state, lang, currentUser, printModalData, closePrintReport } = useApp();
  const t = useTranslations(lang);

  if (!printModalData) return null;

  const companyName =
    lang === 'ur' && state.company.nameUr ? state.company.nameUr : state.company.name;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/65 p-4 print:static print:bg-white print:p-0">
      {/* Action Bar (hidden during print) */}
      <div className="no-print mx-auto mb-3 flex max-w-[210mm] items-center justify-between rounded-xl bg-white px-4 py-2.5 shadow-md">
        <div className="text-xs text-slate-600">
          <strong>A4 Print / PDF Preview</strong> — Use your browser&apos;s &ldquo;Save as PDF&rdquo;
          destination for clean A4 export.
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" />
            {t.common.print} / PDF
          </button>
          <button
            type="button"
            onClick={closePrintReport}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* A4 Sheet */}
      <div className="print-container mx-auto min-h-[297mm] max-w-[210mm] rounded-lg bg-white p-8 shadow-xl print:min-h-0 print:rounded-none print:p-0 print:shadow-none">
        {/* Letterhead */}
        <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-amber-400">
              <HardHat className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">{companyName}</h1>
              <p className="text-[11px] text-slate-600">
                {state.company.registrationNo} • {state.company.phone}
              </p>
              <p className="text-[11px] text-slate-500">{state.company.address}</p>
            </div>
          </div>
          <div className="text-end text-[11px] text-slate-600">
            <p className="font-semibold text-slate-900">{t.currencyName}</p>
            <p>
              {t.common.generatedOn}: {formatDateTime(new Date().toISOString(), lang)}
            </p>
            <p>
              {t.common.preparedBy}: {currentUser.fullName}
            </p>
          </div>
        </div>

        {/* Report Metadata */}
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">{printModalData.title}</h2>
              {printModalData.projectName && (
                <p className="text-xs font-medium text-slate-700">
                  {t.common.project}: {printModalData.projectName}
                </p>
              )}
            </div>
            <div className="text-end text-xs text-slate-600">
              <p>
                <strong>Period:</strong> {printModalData.dateRangeLabel}
              </p>
              {printModalData.filtersSummary && <p>{printModalData.filtersSummary}</p>}
            </div>
          </div>
        </div>

        {/* Summary Cards */}
        {printModalData.summaryCards && printModalData.summaryCards.length > 0 && (
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {printModalData.summaryCards.map((c) => (
              <div key={c.label} className="rounded border border-slate-200 p-2.5">
                <p className="text-[10px] uppercase text-slate-500">{c.label}</p>
                <p className="mt-0.5 text-xs font-bold text-slate-900">{c.value}</p>
              </div>
            ))}
          </div>
        )}

        {/* Data Table with Repeating Header */}
        <div className="mt-5">
          <table className="w-full border-collapse border border-slate-300 text-[11px]">
            <thead className="bg-slate-100">
              <tr>
                {printModalData.columns.map((col) => (
                  <th
                    key={col}
                    className="border border-slate-300 px-2.5 py-2 text-start font-semibold text-slate-800"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {printModalData.rows.map((row, rIdx) => (
                <tr key={rIdx} className="even:bg-slate-50/50">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="border border-slate-200 px-2.5 py-1.5 text-slate-800">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {printModalData.totalsRow && (
              <tfoot className="bg-slate-100 font-bold text-slate-900">
                <tr>
                  {printModalData.totalsRow.map((cell, idx) => (
                    <td key={idx} className="border border-slate-300 px-2.5 py-2">
                      {cell}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Signature Footer */}
        <div className="mt-12 grid grid-cols-3 gap-8 pt-6 text-center text-[11px] text-slate-600">
          <div>
            <div className="border-t border-slate-400 pt-1.5 font-medium">
              {t.common.preparedBy} ({currentUser.username})
            </div>
          </div>
          <div>
            <div className="border-t border-slate-400 pt-1.5 font-medium">
              {lang === 'ur' ? 'اکاؤنٹنٹ تصدیق' : 'Accounts Verification'}
            </div>
          </div>
          <div>
            <div className="border-t border-slate-400 pt-1.5 font-medium">
              {t.common.authorizedSignature}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
