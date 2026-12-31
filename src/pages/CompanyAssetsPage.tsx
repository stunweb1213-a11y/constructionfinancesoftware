import React, { useMemo, useState } from 'react';
import {
  Boxes,
  Building2,
  Edit2,
  Package,
  Plus,
  Printer,
  Search,
  Trash2,
  UserCheck,
  Wallet,
} from 'lucide-react';
import {
  AssetCategory,
  AssetPaymentSource,
  AssetStatus,
  CompanyAsset,
} from '../types';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../i18n/translations';
import { calculateCompanyTotals, calculateUserGlobalCash } from '../services/accountingEngine';
import { formatDate, formatPKR } from '../utils/currency';
import { hasPermission } from '../utils/security';
import { Badge } from '../components/ui/Badge';
import { Modal, SoftDeleteModal } from '../components/ui/Modal';
import { StatCard } from '../components/ui/StatCard';

const ASSET_CATEGORIES: AssetCategory[] = [
  'Machinery',
  'Vehicle',
  'Equipment & Tools',
  'Office / IT',
  'Furniture',
  'Land / Property',
  'Other',
];

const ASSET_STATUSES: Array<{ value: AssetStatus; labelEn: string; labelUr: string }> = [
  { value: 'active', labelEn: 'Active', labelUr: 'فعال' },
  { value: 'maintenance', labelEn: 'In Maintenance', labelUr: 'مرمت میں' },
  { value: 'sold', labelEn: 'Sold', labelUr: 'فروخت شدہ' },
  { value: 'damaged', labelEn: 'Damaged', labelUr: 'خراب' },
];

export const CompanyAssetsPage: React.FC = () => {
  const {
    state,
    lang,
    currentUser,
    createCompanyAsset,
    updateCompanyAsset,
    softDeleteCompanyAsset,
    openPrintReport,
  } = useApp();
  const t = useTranslations(lang);

  const assets = useMemo(
    () => (state.companyAssets || []).filter((a) => !a.isDeleted),
    [state.companyAssets]
  );

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<CompanyAsset | null>(null);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CompanyAsset | null>(null);

  const [form, setForm] = useState({
    name: '',
    category: 'Machinery' as AssetCategory,
    quantity: '1',
    purchaseDate: new Date().toISOString().slice(0, 10),
    amount: '',
    paymentSource: 'USER_CASH' as AssetPaymentSource,
    paidByUserId: currentUser.id,
    paymentMethod: 'Cash',
    serialNumber: '',
    location: '',
    status: 'active' as AssetStatus,
    notes: '',
  });

  const canManage = hasPermission(currentUser, 'canRecordExpense');
  const canDelete = hasPermission(currentUser, 'canDeleteFinancials');

  const selectedBalanceHint = useMemo(() => {
    if (form.paymentSource === 'EXISTING') return null;
    if (form.paymentSource === 'COMPANY_CASH') {
      const base = calculateCompanyTotals(state).companyPoolRemainingCash;
      const refund =
        editingAsset && editingAsset.paymentSource === 'COMPANY_CASH' ? editingAsset.amount : 0;
      return base + refund;
    }
    if (form.paymentSource === 'USER_CASH' && form.paidByUserId) {
      const base = calculateUserGlobalCash(state, form.paidByUserId).remainingCash;
      const refund =
        editingAsset &&
        editingAsset.paymentSource === 'USER_CASH' &&
        editingAsset.paidByUserId === form.paidByUserId
          ? editingAsset.amount
          : 0;
      return base + refund;
    }
    return null;
  }, [state, form.paymentSource, form.paidByUserId, editingAsset]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets
      .filter((a) => (categoryFilter === 'all' ? true : a.category === categoryFilter))
      .filter((a) => (statusFilter === 'all' ? true : a.status === statusFilter))
      .filter((a) => {
        if (!q) return true;
        return (
          a.name.toLowerCase().includes(q) ||
          a.txNumber.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          a.serialNumber.toLowerCase().includes(q) ||
          a.location.toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          b.purchaseDate.localeCompare(a.purchaseDate) || b.createdAt.localeCompare(a.createdAt)
      );
  }, [assets, search, categoryFilter, statusFilter]);

  const stats = useMemo(() => {
    const activeItems = assets.filter((a) => a.status !== 'sold');
    const totalValue = activeItems.reduce((sum, a) => sum + a.amount, 0);
    const totalUnits = activeItems.reduce((sum, a) => sum + a.quantity, 0);
    const userCashPaid = assets
      .filter((a) => a.paymentSource === 'USER_CASH')
      .reduce((sum, a) => sum + a.amount, 0);
    const companyPoolPaid = assets
      .filter((a) => a.paymentSource === 'COMPANY_CASH')
      .reduce((sum, a) => sum + a.amount, 0);
    return { totalValue, totalUnits, count: activeItems.length, userCashPaid, companyPoolPaid };
  }, [assets]);

  const formatSource = (a: CompanyAsset) => {
    if (a.paymentSource === 'USER_CASH' && a.paidByUserId) {
      const u = state.users.find((usr) => usr.id === a.paidByUserId);
      return `User Cash (${u?.fullName || 'Unknown'})`;
    }
    if (a.paymentSource === 'COMPANY_CASH') {
      return lang === 'ur' ? 'کمپنی مین پول' : 'Company Pool Cash';
    }
    return lang === 'ur' ? 'پہلے سے موجود' : 'Existing Asset';
  };

  const renderStatusBadge = (status: AssetStatus) => {
    const meta = ASSET_STATUSES.find((s) => s.value === status);
    const label = lang === 'ur' ? meta?.labelUr || status : meta?.labelEn || status;
    const variant =
      status === 'active'
        ? 'success'
        : status === 'maintenance'
        ? 'warning'
        : status === 'sold'
        ? 'info'
        : 'danger';
    return <Badge variant={variant}>{label}</Badge>;
  };

  const openAdd = () => {
    setEditingAsset(null);
    setForm({
      name: '',
      category: 'Machinery',
      quantity: '1',
      purchaseDate: new Date().toISOString().slice(0, 10),
      amount: '',
      paymentSource: 'USER_CASH',
      paidByUserId: currentUser.id,
      paymentMethod: 'Cash',
      serialNumber: '',
      location: '',
      status: 'active',
      notes: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (a: CompanyAsset) => {
    setEditingAsset(a);
    setForm({
      name: a.name,
      category: a.category,
      quantity: String(a.quantity),
      purchaseDate: a.purchaseDate,
      amount: String(a.amount),
      paymentSource: a.paymentSource,
      paidByUserId: a.paidByUserId || currentUser.id,
      paymentMethod: a.paymentMethod || 'Cash',
      serialNumber: a.serialNumber || '',
      location: a.location || '',
      status: a.status,
      notes: a.notes || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: form.name,
      category: form.category,
      quantity: Number(form.quantity),
      purchaseDate: form.purchaseDate,
      amount: Number(form.amount),
      paymentSource: form.paymentSource,
      paidByUserId: form.paymentSource === 'USER_CASH' ? form.paidByUserId : undefined,
      paymentMethod: form.paymentSource === 'EXISTING' ? 'N/A' : form.paymentMethod,
      serialNumber: form.serialNumber,
      location: form.location,
      status: form.status,
      notes: form.notes,
    };

    const res = editingAsset
      ? updateCompanyAsset(editingAsset.id, payload)
      : createCompanyAsset(payload);

    if (!res.ok) {
      setFormError(res.error || 'Could not save asset.');
      return;
    }
    setModalOpen(false);
    setEditingAsset(null);
  };

  const handlePrint = () => {
    openPrintReport({
      title: lang === 'ur' ? 'کمپنی اثاثہ جات رجسٹر' : 'Company Assets Register',
      dateRangeLabel: `Generated ${formatDate(new Date().toISOString().slice(0, 10), lang)}`,
      summaryCards: [
        { label: 'Total Active Assets Value', value: formatPKR(stats.totalValue, { lang }) },
        { label: 'Active Items / Units', value: `${stats.count} (${stats.totalUnits} qty)` },
        { label: 'Paid via User Cash', value: formatPKR(stats.userCashPaid, { lang }) },
        { label: 'Paid via Company Pool', value: formatPKR(stats.companyPoolPaid, { lang }) },
      ],
      columns: ['TX #', 'Date', 'Asset Name', 'Category', 'Qty', 'Location', 'Payment Source', 'Status', 'Value'],
      rows: filteredAssets.map((a) => [
        a.txNumber,
        formatDate(a.purchaseDate, lang),
        a.name,
        a.category,
        a.quantity,
        a.location || '-',
        formatSource(a),
        a.status.toUpperCase(),
        formatPKR(a.amount, { lang }),
      ]),
      totalsRow: [
        '',
        '',
        t.common.total,
        '',
        filteredAssets.reduce((s, a) => s + a.quantity, 0),
        '',
        '',
        '',
        formatPKR(filteredAssets.reduce((s, a) => s + a.amount, 0), { lang }),
      ],
    });
  };

  return (
    <div className="space-y-5">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={lang === 'ur' ? 'کل اثاثہ جات کی مالیت' : 'Total Active Assets Value'}
          value={formatPKR(stats.totalValue, { lang })}
          sublabel={lang === 'ur' ? 'فروخت شدہ شامل نہیں' : 'Excludes sold items'}
          icon={Package}
          tone="indigo"
        />
        <StatCard
          label={lang === 'ur' ? 'فعال اثاثے / تعداد' : 'Active Asset Records'}
          value={`${stats.count}`}
          sublabel={
            lang === 'ur' ? `کل یونٹس: ${stats.totalUnits}` : `Total units: ${stats.totalUnits}`
          }
          icon={Boxes}
          tone="emerald"
        />
        <StatCard
          label={lang === 'ur' ? 'یوزر کیش سے خریداری' : 'Paid via User Cash'}
          value={formatPKR(stats.userCashPaid, { lang })}
          icon={UserCheck}
          tone="amber"
        />
        <StatCard
          label={lang === 'ur' ? 'کمپنی پول سے خریداری' : 'Paid via Company Pool'}
          value={formatPKR(stats.companyPoolPaid, { lang })}
          icon={Building2}
          tone="blue"
        />
      </div>

      {/* Info Banner */}
      <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-900">
        {lang === 'ur'
          ? 'کمپنی کے اثاثہ جات کسی ایک پروجیکٹ کے اخراجات میں شامل نہیں ہوتے۔ اگر یوزر کیش سے خریداری ہو تو اس یوزر کے کیش بیلنس سے خود بخود منہا ہو جاتی ہے۔'
          : 'Company assets are tracked separately from project expenses. Purchases paid via User Cash automatically deduct from that user’s remaining cash balance and appear in the User Cash Ledger.'}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                lang === 'ur'
                  ? 'نام، TX#، سیریل یا جگہ تلاش کریں...'
                  : 'Search name, TX#, serial, location...'
              }
              className="w-56 rounded-lg border border-slate-300 py-1.5 pe-3 ps-8 text-xs focus:border-amber-500 focus:outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="all">{lang === 'ur' ? 'تمام کیٹیگریز' : 'All Categories'}</option>
            {ASSET_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="all">{lang === 'ur' ? 'تمام اسٹیٹس' : 'All Statuses'}</option>
            {ASSET_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {lang === 'ur' ? s.labelUr : s.labelEn}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            {lang === 'ur' ? 'پرنٹ / PDF' : 'Print PDF'}
          </button>
          {canManage && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              {lang === 'ur' ? 'اثاثہ شامل / خریدیں' : 'Add / Purchase Asset'}
            </button>
          )}
        </div>
      </div>

      {/* Assets Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-start">TX #</th>
                <th className="px-4 py-3 text-start">{t.common.date}</th>
                <th className="px-4 py-3 text-start">{lang === 'ur' ? 'اثاثے کا نام' : 'Asset Name'}</th>
                <th className="px-4 py-3 text-start">{lang === 'ur' ? 'کیٹیگری' : 'Category'}</th>
                <th className="px-4 py-3 text-center">{lang === 'ur' ? 'تعداد' : 'Qty'}</th>
                <th className="px-4 py-3 text-start">{lang === 'ur' ? 'جگہ / سائٹ' : 'Location'}</th>
                <th className="px-4 py-3 text-start">{lang === 'ur' ? 'ادائیگی ذریعہ' : 'Payment Source'}</th>
                <th className="px-4 py-3 text-start">{t.common.status}</th>
                <th className="px-4 py-3 text-end">{lang === 'ur' ? 'مالیت' : 'Amount'}</th>
                <th className="px-4 py-3 text-end">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAssets.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                    {lang === 'ur'
                      ? 'ابھی کوئی کمپنی اثاثہ درج نہیں کیا گیا۔'
                      : 'No company assets recorded yet.'}
                  </td>
                </tr>
              ) : (
                filteredAssets.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-700">
                      {a.txNumber}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatDate(a.purchaseDate, lang)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{a.name}</div>
                      {a.serialNumber && (
                        <div className="text-[11px] text-slate-400">SN/Reg: {a.serialNumber}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{a.category}</td>
                    <td className="px-4 py-3 text-center font-semibold text-slate-800">
                      {a.quantity}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{a.location || '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                          a.paymentSource === 'USER_CASH'
                            ? 'bg-amber-50 text-amber-800'
                            : a.paymentSource === 'COMPANY_CASH'
                            ? 'bg-sky-50 text-sky-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        <Wallet className="h-3 w-3" />
                        {formatSource(a)}
                      </span>
                    </td>
                    <td className="px-4 py-3">{renderStatusBadge(a.status)}</td>
                    <td className="px-4 py-3 text-end font-bold text-slate-900">
                      {formatPKR(a.amount, { lang })}
                    </td>
                    <td className="px-4 py-3 text-end">
                      <div className="inline-flex items-center gap-1">
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openEdit(a)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title={t.common.edit}
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(a)}
                            className="rounded-md border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                            title={t.common.delete}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingAsset
            ? lang === 'ur'
              ? 'اثاثہ میں ترمیم کریں'
              : 'Edit Company Asset'
            : lang === 'ur'
            ? 'نیا کمپنی اثاثہ شامل / خریدیں'
            : 'Add / Purchase Company Asset'
        }
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-3.5 text-xs">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block font-medium text-slate-700">
                {lang === 'ur' ? 'اثاثے کا نام *' : 'Asset Name *'}
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Excavator, Concrete Mixer, Hilux, Generator"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-slate-700">
                {lang === 'ur' ? 'کیٹیگری' : 'Category'}
              </label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm((f) => ({ ...f, category: e.target.value as AssetCategory }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                {ASSET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-medium text-slate-700">
                {lang === 'ur' ? 'تعداد *' : 'Quantity *'}
              </label>
              <input
                type="number"
                min={1}
                required
                value={form.quantity}
                onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-slate-700">
                {lang === 'ur' ? 'خریداری کی تاریخ *' : 'Purchase Date *'}
              </label>
              <input
                type="date"
                required
                value={form.purchaseDate}
                onChange={(e) => setForm((f) => ({ ...f, purchaseDate: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-slate-700">
                {lang === 'ur' ? 'کل قیمت / مالیت *' : 'Total Purchase Amount *'}
              </label>
              <input
                type="number"
                min={0}
                step="any"
                required
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                placeholder="0"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-slate-700">
                {lang === 'ur' ? 'ادائیگی کا ذریعہ' : 'Payment Source'}
              </label>
              <select
                value={form.paymentSource}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    paymentSource: e.target.value as AssetPaymentSource,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="USER_CASH">
                  {lang === 'ur' ? 'یوزر کیش سے ادا کریں' : 'Pay from User Cash'}
                </option>
                <option value="COMPANY_CASH">
                  {lang === 'ur' ? 'کمپنی پول کیش سے ادا کریں' : 'Pay from Company Pool Cash'}
                </option>
                <option value="EXISTING">
                  {lang === 'ur'
                    ? 'پہلے سے موجود اثاثہ (کیش نہیں کٹے گا)'
                    : 'Existing Asset (No Cash Deduction)'}
                </option>
              </select>
            </div>

            {form.paymentSource === 'USER_CASH' && (
              <div>
                <label className="mb-1 block font-medium text-slate-700">
                  {lang === 'ur' ? 'ادائیگی کرنے والا یوزر' : 'Paid By User'}
                </label>
                <select
                  value={form.paidByUserId}
                  onChange={(e) => setForm((f) => ({ ...f, paidByUserId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  {state.users
                    .filter((u) => u.accountStatus === 'active')
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {form.paymentSource !== 'EXISTING' && (
              <div className={form.paymentSource === 'USER_CASH' ? '' : ''}>
                <label className="mb-1 block font-medium text-slate-700">
                  {lang === 'ur' ? 'طریقہ ادائیگی' : 'Payment Method'}
                </label>
                <select
                  value={form.paymentMethod}
                  onChange={(e) => setForm((f) => ({ ...f, paymentMethod: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Online">Online</option>
                </select>
              </div>
            )}

            {selectedBalanceHint !== null && (
              <div className="sm:col-span-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                {lang === 'ur' ? 'دستیاب بیلنس: ' : 'Available Balance: '}
                <strong
                  className={selectedBalanceHint >= 0 ? 'text-emerald-700' : 'text-rose-700'}
                >
                  {formatPKR(selectedBalanceHint, { lang })}
                </strong>
              </div>
            )}

            <div>
              <label className="mb-1 block font-medium text-slate-700">
                {lang === 'ur' ? 'سیریل / رجسٹریشن نمبر' : 'Serial / Reg. No.'}
              </label>
              <input
                type="text"
                value={form.serialNumber}
                onChange={(e) => setForm((f) => ({ ...f, serialNumber: e.target.value }))}
                placeholder="Optional"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-slate-700">
                {lang === 'ur' ? 'موجودہ جگہ / سائٹ' : 'Current Location / Site'}
              </label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                placeholder="e.g. Head Office, Warehouse, Gadani"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-slate-700">{t.common.status}</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({ ...f, status: e.target.value as AssetStatus }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                {ASSET_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {lang === 'ur' ? s.labelUr : s.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block font-medium text-slate-700">
                {lang === 'ur' ? 'تفصیل / نوٹس' : 'Notes'}
              </label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Supplier/vendor details, condition, warranty..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              {editingAsset
                ? lang === 'ur'
                  ? 'تبدیلیاں محفوظ کریں'
                  : 'Save Changes'
                : lang === 'ur'
                ? 'اثاثہ محفوظ کریں'
                : 'Save Asset'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Soft Delete Modal */}
      <SoftDeleteModal
        open={Boolean(deleteTarget)}
        recordLabel={
          deleteTarget
            ? `${deleteTarget.txNumber} — ${deleteTarget.name} (${formatPKR(deleteTarget.amount, { lang })})`
            : ''
        }
        onClose={() => setDeleteTarget(null)}
        onConfirm={(reason) => {
          if (!deleteTarget) return;
          softDeleteCompanyAsset(deleteTarget.id, reason);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
