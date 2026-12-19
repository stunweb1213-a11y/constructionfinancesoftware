import React, { useMemo, useState } from 'react';
import {
  Banknote,
  CalendarCheck,
  CheckCircle2,
  Edit2,
  Plus,
  Printer,
  Search,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { Employee, SalaryPayment, SalaryPaymentSource } from '../types';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../i18n/translations';
import { calculateCompanyTotals, calculateUserGlobalCash } from '../services/accountingEngine';
import { formatDate, formatPKR } from '../utils/currency';
import { hasPermission } from '../utils/security';
import { Badge } from '../components/ui/Badge';
import { Modal, SoftDeleteModal } from '../components/ui/Modal';
import { StatCard } from '../components/ui/StatCard';

export const SalaryAccountPage: React.FC = () => {
  const {
    state,
    lang,
    currentUser,
    createEmployee,
    updateEmployee,
    recordSalaryPayment,
    softDeleteSalaryPayment,
    openPrintReport,
  } = useApp();
  const t = useTranslations(lang);

  const employees = state.employees || [];
  const salaryPayments = state.salaryPayments || [];

  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
  const [historyScope, setHistoryScope] = useState<'month' | 'all'>('all');
  const [search, setSearch] = useState('');

  // Employee modal
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [empError, setEmpError] = useState('');
  const [empForm, setEmpForm] = useState({
    fullName: '',
    cnic: '',
    designation: '',
    phone: '',
    monthlySalary: '',
    status: 'active' as 'active' | 'inactive',
  });

  // Salary Payment modal
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payError, setPayError] = useState('');
  const [payForm, setPayForm] = useState({
    employeeId: '',
    salaryMonth: selectedMonth,
    amount: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentSource: 'USER_CASH' as SalaryPaymentSource,
    paidByUserId: currentUser.id,
    paymentMethod: 'Cash',
    notes: '',
  });

  const selectedBalanceHint = useMemo(() => {
    if (payForm.paymentSource === 'COMPANY_CASH') {
      return calculateCompanyTotals(state).companyPoolRemainingCash;
    }
    if (payForm.paymentSource === 'USER_CASH' && payForm.paidByUserId) {
      return calculateUserGlobalCash(state, payForm.paidByUserId).remainingCash;
    }
    return null;
  }, [state, payForm.paymentSource, payForm.paidByUserId]);

  const formatSalarySource = (sp: SalaryPayment) => {
    if (sp.paymentSource === 'USER_CASH' && sp.paidByUserId) {
      const payer = state.users.find((u) => u.id === sp.paidByUserId);
      return `User Cash (${payer?.fullName || 'Unknown'})`;
    }
    return lang === 'ur' ? 'کمپنی مین پول' : 'Company Pool Cash';
  };

  const [deleteTarget, setDeleteTarget] = useState<SalaryPayment | null>(null);

  const canManageEmployees =
    hasPermission(currentUser, 'canRecordExpense') || hasPermission(currentUser, 'canManageUsers');
  const canPaySalary = hasPermission(currentUser, 'canRecordExpense');

  const activePayments = useMemo(
    () => salaryPayments.filter((sp) => !sp.isDeleted),
    [salaryPayments]
  );

  const monthPaymentsMap = useMemo(() => {
    const map = new Map<string, SalaryPayment>();
    activePayments
      .filter((sp) => sp.salaryMonth === selectedMonth)
      .forEach((sp) => map.set(sp.employeeId, sp));
    return map;
  }, [activePayments, selectedMonth]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      if (!q) return true;
      return (
        e.fullName.toLowerCase().includes(q) ||
        e.cnic.toLowerCase().includes(q) ||
        e.designation.toLowerCase().includes(q)
      );
    });
  }, [employees, search]);

  const filteredHistory = useMemo(() => {
    return activePayments
      .filter((sp) => (historyScope === 'month' ? sp.salaryMonth === selectedMonth : true))
      .filter((sp) => {
        if (!search.trim()) return true;
        const emp = employees.find((e) => e.id === sp.employeeId);
        const q = search.toLowerCase();
        return (
          sp.txNumber.toLowerCase().includes(q) ||
          sp.salaryMonth.toLowerCase().includes(q) ||
          (emp?.fullName.toLowerCase().includes(q) ?? false) ||
          (emp?.cnic.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate) || b.createdAt.localeCompare(a.createdAt));
  }, [activePayments, historyScope, selectedMonth, search, employees]);

  const stats = useMemo(() => {
    const activeEmps = employees.filter((e) => e.status === 'active');
    const expectedMonthlyBill = activeEmps.reduce((s, e) => s + e.monthlySalary, 0);
    const paidThisMonth = activePayments
      .filter((sp) => sp.salaryMonth === selectedMonth)
      .reduce((s, sp) => s + sp.amount, 0);
    const totalPaidAllTime = activePayments.reduce((s, sp) => s + sp.amount, 0);
    return {
      activeCount: activeEmps.length,
      expectedMonthlyBill,
      paidThisMonth,
      totalPaidAllTime,
    };
  }, [employees, activePayments, selectedMonth]);

  const openAddEmployee = () => {
    setEditingEmp(null);
    setEmpForm({
      fullName: '',
      cnic: '',
      designation: '',
      phone: '',
      monthlySalary: '',
      status: 'active',
    });
    setEmpError('');
    setEmpModalOpen(true);
  };

  const openEditEmployee = (emp: Employee) => {
    setEditingEmp(emp);
    setEmpForm({
      fullName: emp.fullName,
      cnic: emp.cnic,
      designation: emp.designation,
      phone: emp.phone,
      monthlySalary: String(emp.monthlySalary),
      status: emp.status,
    });
    setEmpError('');
    setEmpModalOpen(true);
  };

  const handleSaveEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    const salary = Number(empForm.monthlySalary);
    const res = editingEmp
      ? updateEmployee(editingEmp.id, {
          fullName: empForm.fullName.trim(),
          cnic: empForm.cnic.trim(),
          designation: empForm.designation.trim(),
          phone: empForm.phone.trim(),
          monthlySalary: salary,
          status: empForm.status,
        })
      : createEmployee({
          fullName: empForm.fullName,
          cnic: empForm.cnic,
          designation: empForm.designation,
          phone: empForm.phone,
          monthlySalary: salary,
          status: empForm.status,
        });

    if (!res.ok) {
      setEmpError(res.error || 'Failed to save employee.');
      return;
    }
    setEmpModalOpen(false);
  };

  const openPaySalary = (emp?: Employee) => {
    const target = emp || employees.find((x) => x.status === 'active' && !monthPaymentsMap.has(x.id)) || employees[0];
    setPayForm({
      employeeId: target?.id || '',
      salaryMonth: selectedMonth,
      amount: target ? String(target.monthlySalary) : '',
      paymentDate: new Date().toISOString().slice(0, 10),
      paymentSource: 'USER_CASH',
      paidByUserId: currentUser.id,
      paymentMethod: 'Cash',
      notes: '',
    });
    setPayError('');
    setPayModalOpen(true);
  };

  const handlePaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = recordSalaryPayment({
      employeeId: payForm.employeeId,
      salaryMonth: payForm.salaryMonth,
      amount: Number(payForm.amount),
      paymentDate: payForm.paymentDate,
      paymentSource: payForm.paymentSource,
      paidByUserId: payForm.paymentSource === 'USER_CASH' ? payForm.paidByUserId : undefined,
      paymentMethod: payForm.paymentMethod.trim() || 'Cash',
      notes: payForm.notes.trim(),
    });
    if (!res.ok) {
      setPayError(res.error || 'Failed to record salary payment.');
      return;
    }
    setPayModalOpen(false);
  };

  const handlePrint = () => {
    openPrintReport({
      title: lang === 'ur' ? 'کمپنی سیلری اکاؤنٹ رپورٹ' : 'Company Salary Account Report',
      dateRangeLabel: historyScope === 'month' ? `Month: ${selectedMonth}` : 'All Months',
      summaryCards: [
        { label: 'Active Employees', value: String(stats.activeCount) },
        { label: `Paid (${selectedMonth})`, value: formatPKR(stats.paidThisMonth, { lang }) },
        { label: 'Total Salaries Paid', value: formatPKR(stats.totalPaidAllTime, { lang }) },
      ],
      columns: ['TX #', 'Date', 'Month', 'Employee', 'CNIC', 'Paid By', 'Method', 'Amount (PKR)'],
      rows: filteredHistory.map((sp) => {
        const emp = employees.find((e) => e.id === sp.employeeId);
        return [
          sp.txNumber,
          formatDate(sp.paymentDate, lang),
          sp.salaryMonth,
          emp?.fullName || '—',
          emp?.cnic || '—',
          formatSalarySource(sp),
          sp.paymentMethod,
          formatPKR(sp.amount, { lang }),
        ];
      }),
      totalsRow: [
        '',
        '',
        '',
        '',
        '',
        '',
        t.common.total,
        formatPKR(
          filteredHistory.reduce((s, sp) => s + sp.amount, 0),
          { lang }
        ),
      ],
    });
  };

  return (
    <div className="space-y-5">
      {/* Top Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={lang === 'ur' ? 'فعال ملازمین' : 'Active Employees'}
          value={String(stats.activeCount)}
          icon={Users}
          tone="slate"
        />
        <StatCard
          label={lang === 'ur' ? 'ماہانہ تنخواہ بل' : 'Monthly Salary Bill'}
          value={formatPKR(stats.expectedMonthlyBill, { lang })}
          icon={Banknote}
          tone="blue"
        />
        <StatCard
          label={lang === 'ur' ? `ادا شدہ (${selectedMonth})` : `Paid (${selectedMonth})`}
          value={formatPKR(stats.paidThisMonth, { lang })}
          icon={CalendarCheck}
          tone="emerald"
        />
        <StatCard
          label={lang === 'ur' ? 'کل ادا شدہ تنخواہیں (کمپنی خرچ)' : 'Total Salaries Paid (Company Expense)'}
          value={formatPKR(stats.totalPaidAllTime, { lang })}
          sublabel={lang === 'ur' ? 'کل آمدنی و کیش سے منہا' : 'Deducted from total company cash'}
          icon={UserCheck}
          tone="amber"
        />
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute start-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'ur' ? 'نام یا CNIC تلاش کریں...' : 'Search Name or CNIC...'}
              className="w-52 rounded-lg border border-slate-200 py-1.5 pe-3 ps-8 text-xs"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <label className="text-xs font-medium text-slate-600">
              {lang === 'ur' ? 'مہینہ:' : 'Month:'}
            </label>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            {t.common.exportPdf}
          </button>
          {canPaySalary && employees.length > 0 && (
            <button
              type="button"
              onClick={() => openPaySalary()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <Banknote className="h-3.5 w-3.5" />
              {lang === 'ur' ? 'تنخواہ ادا کریں' : 'Pay Salary'}
            </button>
          )}
          {canManageEmployees && (
            <button
              type="button"
              onClick={openAddEmployee}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              {lang === 'ur' ? 'ملازم شامل کریں' : 'Add Employee'}
            </button>
          )}
        </div>
      </div>

      {/* Employees & Monthly Status Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">
            {lang === 'ur'
              ? `کمپنی ملازمین اور ماہانہ سیلری حیثیت (${selectedMonth})`
              : `Company Employees & Salary Status (${selectedMonth})`}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-start">{lang === 'ur' ? 'ملازم کا نام' : 'Employee Name'}</th>
                <th className="px-4 py-2.5 text-start">CNIC</th>
                <th className="px-4 py-2.5 text-start">{lang === 'ur' ? 'عہدہ / فون' : 'Designation / Phone'}</th>
                <th className="px-4 py-2.5 text-end">{lang === 'ur' ? 'ماہانہ تنخواہ' : 'Monthly Salary'}</th>
                <th className="px-4 py-2.5 text-start">{selectedMonth} {t.common.status}</th>
                <th className="px-4 py-2.5 text-end">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    {lang === 'ur'
                      ? 'ابھی کوئی ملازم شامل نہیں ہے۔ اوپر "ملازم شامل کریں" پر کلک کریں۔'
                      : 'No employees added yet. Click "Add Employee" to register company staff.'}
                  </td>
                </tr>
              ) : (
                filteredEmployees.map((emp) => {
                  const payment = monthPaymentsMap.get(emp.id);
                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{emp.fullName}</div>
                        {emp.status === 'inactive' && (
                          <span className="text-[10px] font-medium text-rose-600">Inactive</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700">{emp.cnic}</td>
                      <td className="px-4 py-3 text-slate-600">
                        <div>{emp.designation || '—'}</div>
                        <div className="text-[11px] text-slate-400">{emp.phone || ''}</div>
                      </td>
                      <td className="px-4 py-3 text-end font-semibold text-slate-900">
                        {formatPKR(emp.monthlySalary, { lang })}
                      </td>
                      <td className="px-4 py-3">
                        {payment ? (
                          <div>
                            <Badge variant="success">
                              <CheckCircle2 className="me-1 inline h-3 w-3" />
                              {lang === 'ur' ? 'ادا شدہ' : 'Paid'} ({formatPKR(payment.amount, { lang })})
                            </Badge>
                            <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                              {payment.txNumber} • {formatDate(payment.paymentDate, lang)}
                            </div>
                          </div>
                        ) : (
                          <Badge variant="warning">{lang === 'ur' ? 'بقایا / غیر ادا شدہ' : 'Unpaid'}</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          {canPaySalary && emp.status === 'active' && !payment && (
                            <button
                              type="button"
                              onClick={() => openPaySalary(emp)}
                              className="rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                            >
                              {lang === 'ur' ? 'ادائیگی کریں' : 'Pay Salary'}
                            </button>
                          )}
                          {canManageEmployees && (
                            <button
                              type="button"
                              onClick={() => openEditEmployee(emp)}
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              title={t.common.edit}
                            >
                              <Edit2 className="h-3.5 w-3.5" />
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

      {/* Salary Payment History Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">
            {lang === 'ur' ? 'سیلری ادائیگی کا ریکارڈ (کمپنی اخراجات)' : 'Salary Payment Ledger'}
          </h3>
          <select
            value={historyScope}
            onChange={(e) => setHistoryScope(e.target.value as 'month' | 'all')}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
          >
            <option value="all">{lang === 'ur' ? 'تمام مہینے' : 'All Months'}</option>
            <option value="month">{selectedMonth} Only</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-start">{t.common.txNo}</th>
                <th className="px-4 py-2.5 text-start">{t.common.date}</th>
                <th className="px-4 py-2.5 text-start">{lang === 'ur' ? 'مہینہ' : 'Salary Month'}</th>
                <th className="px-4 py-2.5 text-start">{lang === 'ur' ? 'ملازم' : 'Employee'}</th>
                <th className="px-4 py-2.5 text-start">CNIC</th>
                <th className="px-4 py-2.5 text-start">{t.expenses.paidByUser}</th>
                <th className="px-4 py-2.5 text-start">{t.common.notes}</th>
                <th className="px-4 py-2.5 text-end">{t.common.amount}</th>
                <th className="px-4 py-2.5 text-end">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                filteredHistory.map((sp) => {
                  const emp = employees.find((e) => e.id === sp.employeeId);
                  return (
                    <tr key={sp.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                        {sp.txNumber}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{formatDate(sp.paymentDate, lang)}</td>
                      <td className="px-4 py-2.5">
                        <Badge variant="info">{sp.salaryMonth}</Badge>
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {emp?.fullName || 'Unknown'}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-600">{emp?.cnic || '—'}</td>
                      <td className="px-4 py-2.5">
                        <Badge variant={sp.paymentSource === 'USER_CASH' ? 'info' : 'neutral'}>
                          {formatSalarySource(sp)}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {sp.paymentMethod}
                        {sp.notes ? ` • ${sp.notes}` : ''}
                      </td>
                      <td className="px-4 py-2.5 text-end font-bold text-rose-700">
                        {formatPKR(sp.amount, { lang })}
                      </td>
                      <td className="px-4 py-2.5 text-end">
                        {hasPermission(currentUser, 'canDeleteFinancials') && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(sp)}
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title={t.common.delete}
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

      {/* Add/Edit Employee Modal */}
      <Modal
        open={empModalOpen}
        onClose={() => setEmpModalOpen(false)}
        title={
          editingEmp
            ? lang === 'ur'
              ? 'ملازم کی معلومات میں ترمیم'
              : 'Edit Employee'
            : lang === 'ur'
            ? 'نیا ملازم شامل کریں'
            : 'Add Company Employee'
        }
      >
        <form onSubmit={handleSaveEmployee} className="space-y-3 text-xs">
          {empError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-700">
              {empError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">
                {lang === 'ur' ? 'مکمل نام' : 'Employee Name'} *
              </label>
              <input
                type="text"
                value={empForm.fullName}
                onChange={(e) => setEmpForm({ ...empForm, fullName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">CNIC *</label>
              <input
                type="text"
                value={empForm.cnic}
                onChange={(e) => setEmpForm({ ...empForm, cnic: e.target.value })}
                placeholder="42101-1234567-1"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">
                {lang === 'ur' ? 'ماہانہ تنخواہ (PKR)' : 'Monthly Salary (PKR)'} *
              </label>
              <input
                type="number"
                min="1"
                value={empForm.monthlySalary}
                onChange={(e) => setEmpForm({ ...empForm, monthlySalary: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">
                {lang === 'ur' ? 'عہدہ' : 'Designation'}
              </label>
              <input
                type="text"
                value={empForm.designation}
                onChange={(e) => setEmpForm({ ...empForm, designation: e.target.value })}
                placeholder="e.g. Site Engineer, Driver"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">
                {lang === 'ur' ? 'فون نمبر' : 'Phone'}
              </label>
              <input
                type="text"
                value={empForm.phone}
                onChange={(e) => setEmpForm({ ...empForm, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.common.status}</label>
              <select
                value={empForm.status}
                onChange={(e) =>
                  setEmpForm({ ...empForm, status: e.target.value as 'active' | 'inactive' })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEmpModalOpen(false)}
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

      {/* Pay Salary Modal */}
      <Modal
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        title={lang === 'ur' ? 'ماہانہ تنخواہ کی ادائیگی' : 'Record Monthly Salary Payment'}
        subtitle={
          lang === 'ur'
            ? 'یہ رقم کمپنی کے کل اخراجات میں شامل ہو کر کل دستیاب رقم سے منہا ہوگی۔'
            : 'Recorded as a company overhead expense (outside projects) and deducted from total company cash.'
        }
      >
        <form onSubmit={handlePaySubmit} className="space-y-3 text-xs">
          {payError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-700">
              {payError}
            </div>
          )}

          {/* Payment Source & Paid By User (same pattern as Expenses) */}
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">
                {t.expenses.paymentSource} *
              </label>
              <select
                value={payForm.paymentSource}
                onChange={(e) =>
                  setPayForm({
                    ...payForm,
                    paymentSource: e.target.value as SalaryPaymentSource,
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="USER_CASH">{t.expenses.userAllocatedCash}</option>
                <option value="COMPANY_CASH">
                  {lang === 'ur' ? 'کمپنی مین پول کیش' : 'Company Main Pool Cash'}
                </option>
              </select>
            </div>
            {payForm.paymentSource === 'USER_CASH' && (
              <div>
                <label className="mb-1 block font-medium text-slate-700">
                  {t.expenses.paidByUser} *
                </label>
                <select
                  value={payForm.paidByUserId}
                  onChange={(e) => setPayForm({ ...payForm, paidByUserId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  required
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">
                {lang === 'ur' ? 'ملازم منتخب کریں' : 'Employee'} *
              </label>
              <select
                value={payForm.employeeId}
                onChange={(e) => {
                  const emp = employees.find((x) => x.id === e.target.value);
                  setPayForm({
                    ...payForm,
                    employeeId: e.target.value,
                    amount: emp ? String(emp.monthlySalary) : payForm.amount,
                  });
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              >
                <option value="">--</option>
                {employees
                  .filter((e) => e.status === 'active')
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName} ({e.cnic}) — {formatPKR(e.monthlySalary, { lang })}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">
                {lang === 'ur' ? 'تنخواہ کا مہینہ' : 'Salary Month'} *
              </label>
              <input
                type="month"
                value={payForm.salaryMonth}
                onChange={(e) => setPayForm({ ...payForm, salaryMonth: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
              {lang === 'ur' ? 'تنخواہ محفوظ کریں' : 'Confirm Salary Payment'}
            </button>
          </div>
        </form>
      </Modal>

      <SoftDeleteModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        recordLabel={
          deleteTarget
            ? `${deleteTarget.txNumber} — ${deleteTarget.salaryMonth} (${formatPKR(
                deleteTarget.amount,
                { lang }
              )})`
            : ''
        }
        onConfirm={(reason) => {
          if (deleteTarget) softDeleteSalaryPayment(deleteTarget.id, reason);
        }}
      />
    </div>
  );
};
