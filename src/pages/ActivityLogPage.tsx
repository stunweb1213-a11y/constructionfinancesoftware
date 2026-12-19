import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Lock, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../i18n/translations';
import { formatDateTime } from '../utils/currency';
import { Badge } from '../components/ui/Badge';

export const ActivityLogPage: React.FC = () => {
  const { state, lang } = useApp();
  const t = useTranslations(lang);

  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [userFilter, setUserFilter] = useState('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const modules = useMemo(() => {
    const s = new Set<string>();
    state.auditLogs.forEach((l) => s.add(l.moduleName));
    return Array.from(s).sort();
  }, [state.auditLogs]);

  const logs = useMemo(() => {
    return state.auditLogs.filter((l) => {
      if (moduleFilter !== 'all' && l.moduleName !== moduleFilter) return false;
      if (userFilter !== 'all' && l.userId !== userFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          l.summary.toLowerCase().includes(q) ||
          l.recordId.toLowerCase().includes(q) ||
          l.userName.toLowerCase().includes(q) ||
          (l.reason || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [state.auditLogs, moduleFilter, userFilter, search]);

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-amber-400">
            <Lock className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">{t.nav.activity_log}</h2>
            <p className="text-[11px] text-slate-500">
              Immutable audit trail — all financial creations, edits, soft deletions, and security changes
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute start-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.common.search}
              className="w-48 rounded-lg border border-slate-200 py-1.5 pe-3 ps-8 text-xs"
            />
          </div>
          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Modules</option>
            {modules.map((m) => (
              <option key={m} value={m}>
                {m}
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
        </div>
      </div>

      {/* Audit Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-start">Date & Exact Time</th>
                <th className="px-4 py-3 text-start">{t.common.user}</th>
                <th className="px-4 py-3 text-start">Action</th>
                <th className="px-4 py-3 text-start">Module / Record ID</th>
                <th className="px-4 py-3 text-start">Activity Details & Reason</th>
                <th className="px-4 py-3 text-end">Diff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                const isExpanded = expandedId === log.id;
                return (
                  <React.Fragment key={log.id}>
                    <tr className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3 text-[11px] text-slate-600">
                        {formatDateTime(log.timestamp, lang)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{log.userName}</td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            log.actionType === 'SOFT_DELETE' || log.actionType === 'REVERSAL'
                              ? 'danger'
                              : log.actionType === 'UPDATE' || log.actionType === 'SECURITY_CHANGE'
                              ? 'warning'
                              : 'info'
                          }
                        >
                          {log.actionType}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">{log.moduleName}</div>
                        <div className="font-mono text-[11px] text-slate-500">{log.recordId}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-800">{log.summary}</div>
                        {log.reason && (
                          <div className="mt-0.5 text-[11px] font-medium text-amber-800">
                            Reason: {log.reason}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : log.id)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3 w-3" />
                          ) : (
                            <ChevronRight className="h-3 w-3" />
                          )}
                          Values
                        </button>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-slate-50">
                        <td colSpan={6} className="px-4 py-3">
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <p className="mb-1 text-[11px] font-semibold text-slate-500">
                                Previous Values
                              </p>
                              <pre className="overflow-x-auto rounded border border-slate-200 bg-white p-2 text-[11px] text-slate-700">
                                {JSON.stringify(log.previousValues ?? null, null, 2)}
                              </pre>
                            </div>
                            <div>
                              <p className="mb-1 text-[11px] font-semibold text-slate-500">
                                Updated Values
                              </p>
                              <pre className="overflow-x-auto rounded border border-slate-200 bg-white p-2 text-[11px] text-slate-700">
                                {JSON.stringify(log.updatedValues ?? null, null, 2)}
                              </pre>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
