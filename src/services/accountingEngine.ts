import {
  AppState,
  CashTransfer,
  Expense,
  IncomeCategory,
  IncomeEntry,
  ProjectFinancialSummary,
  SupplierLedgerSummary,
  SupplierPayment,
  UserGlobalCashSummary,
  UserProjectBreakdown,
  UserProjectCashSummary,
} from '../types';

const REVENUE_CATEGORIES: IncomeCategory[] = [
  'Client Payment',
  'FWO',
  'Government Department',
  'Other',
];

/**
 * Pure financial engine: derives all project, user-cash, supplier, and company balances
 * deterministically from immutable/soft-deletable ledger entries.
 * Enforces all 15 accounting rules:
 * - Cash allocations are transfers, never expenses.
 * - Investment / Company Contributions are NOT treated as earned project revenue.
 * - Credit purchases increase expenses and supplier payables.
 * - Supplier payments reduce payables and cash, without creating a second expense.
 * - Every project maintains isolated cash balances.
 */
export function calculateUserProjectCash(
  state: AppState,
  projectId: string,
  userId: string
): UserProjectCashSummary {
  const user = state.users.find((u) => u.id === userId);
  const project = state.projects.find((p) => p.id === projectId);

  const activeTransfers = state.cashTransfers.filter(
    (t) => !t.isDeleted && t.projectId === projectId
  );
  const activeExpenses = state.expenses.filter(
    (e) =>
      !e.isDeleted &&
      e.projectId === projectId &&
      e.paymentType === 'CASH' &&
      e.paymentSource === 'USER_CASH' &&
      e.paidByUserId === userId
  );
  const activeSupplierPayments = state.supplierPayments.filter(
    (sp) =>
      !sp.isDeleted &&
      sp.projectId === projectId &&
      sp.paymentSource === 'USER_CASH' &&
      sp.paidByUserId === userId
  );

  const totalAllocatedIn = activeTransfers
    .filter((t) => t.toAccountType === 'USER_CASH' && t.toUserId === userId)
    .reduce((sum, t) => sum + t.amount, 0);

  const totalTransferredOut = activeTransfers
    .filter((t) => t.fromAccountType === 'USER_CASH' && t.fromUserId === userId)
    .reduce((sum, t) => sum + t.amount, 0);

  const totalSpentExpenses = activeExpenses.reduce((sum, e) => sum + e.amount, 0);
  const totalSpentSupplierPayments = activeSupplierPayments.reduce(
    (sum, sp) => sum + sp.amount,
    0
  );

  const remainingCash =
    totalAllocatedIn - totalTransferredOut - totalSpentExpenses - totalSpentSupplierPayments;

  return {
    userId,
    userName: user?.fullName ?? 'Unknown User',
    projectId,
    projectName: project?.name ?? 'Unknown Project',
    totalAllocatedIn,
    totalTransferredOut,
    totalSpentExpenses,
    totalSpentSupplierPayments,
    remainingCash,
  };
}

/**
 * Computes a user's unified cash wallet across ALL projects, along with a
 * project-by-project breakdown of allocations and spending.
 */
export function calculateUserGlobalCash(
  state: AppState,
  userId: string
): UserGlobalCashSummary {
  const user = state.users.find((u) => u.id === userId);
  const breakdownMap = new Map<string, UserProjectBreakdown>();

  const ensureProject = (projectId: string): UserProjectBreakdown => {
    let entry = breakdownMap.get(projectId);
    if (!entry) {
      const proj = state.projects.find((p) => p.id === projectId);
      entry = {
        projectId,
        projectCode: proj?.code ?? 'N/A',
        projectName: proj?.name ?? 'Unknown Project',
        allocatedIn: 0,
        transferredOut: 0,
        spentExpenses: 0,
        spentSupplierPayments: 0,
      };
      breakdownMap.set(projectId, entry);
    }
    return entry;
  };

  let totalAllocatedIn = 0;
  let totalTransferredOut = 0;
  let totalSpentExpenses = 0;
  let totalSpentSupplierPayments = 0;

  state.cashTransfers
    .filter((t) => !t.isDeleted)
    .forEach((t) => {
      if (t.toAccountType === 'USER_CASH' && t.toUserId === userId) {
        totalAllocatedIn += t.amount;
        ensureProject(t.projectId).allocatedIn += t.amount;
      }
      if (t.fromAccountType === 'USER_CASH' && t.fromUserId === userId) {
        totalTransferredOut += t.amount;
        ensureProject(t.projectId).transferredOut += t.amount;
      }
    });

  state.expenses
    .filter(
      (e) =>
        !e.isDeleted &&
        e.paymentType === 'CASH' &&
        e.paymentSource === 'USER_CASH' &&
        e.paidByUserId === userId
    )
    .forEach((e) => {
      totalSpentExpenses += e.amount;
      ensureProject(e.projectId).spentExpenses += e.amount;
    });

  state.supplierPayments
    .filter((sp) => !sp.isDeleted && sp.paymentSource === 'USER_CASH' && sp.paidByUserId === userId)
    .forEach((sp) => {
      totalSpentSupplierPayments += sp.amount;
      ensureProject(sp.projectId).spentSupplierPayments += sp.amount;
    });

  const totalSpentSalaryPayments = (state.salaryPayments || [])
    .filter((sp) => !sp.isDeleted && sp.paymentSource === 'USER_CASH' && sp.paidByUserId === userId)
    .reduce((sum, sp) => sum + sp.amount, 0);

  const totalSpentAssetPurchases = (state.companyAssets || [])
    .filter((a) => !a.isDeleted && a.paymentSource === 'USER_CASH' && a.paidByUserId === userId)
    .reduce((sum, a) => sum + a.amount, 0);

  const remainingCash =
    totalAllocatedIn -
    totalTransferredOut -
    totalSpentExpenses -
    totalSpentSupplierPayments -
    totalSpentSalaryPayments -
    totalSpentAssetPurchases;

  const projectBreakdown = Array.from(breakdownMap.values())
    .filter(
      (b) =>
        b.allocatedIn > 0 ||
        b.transferredOut > 0 ||
        b.spentExpenses > 0 ||
        b.spentSupplierPayments > 0
    )
    .sort((a, b) => a.projectCode.localeCompare(b.projectCode));

  return {
    userId,
    userName: user?.fullName ?? 'Unknown User',
    totalAllocatedIn,
    totalTransferredOut,
    totalSpentExpenses,
    totalSpentSupplierPayments,
    totalSpentSalaryPayments,
    totalSpentAssetPurchases,
    remainingCash,
    projectBreakdown,
  };
}

export function calculateProjectSummary(
  state: AppState,
  projectId: string
): ProjectFinancialSummary {
  const activeIncomes = state.incomes.filter((i) => !i.isDeleted && i.projectId === projectId);
  const activeTransfers = state.cashTransfers.filter(
    (t) => !t.isDeleted && t.projectId === projectId
  );
  const activeExpenses = state.expenses.filter((e) => !e.isDeleted && e.projectId === projectId);
  const activeSupplierPayments = state.supplierPayments.filter(
    (sp) => !sp.isDeleted && sp.projectId === projectId
  );

  const totalInvestmentReceived = activeIncomes
    .filter((i) => i.category === 'Investor')
    .reduce((sum, i) => sum + i.amount, 0);

  const totalCompanyContributions = activeIncomes
    .filter((i) => i.category === 'Company Contribution')
    .reduce((sum, i) => sum + i.amount, 0);

  const totalClientPaymentsReceived = activeIncomes
    .filter((i) => REVENUE_CATEGORIES.includes(i.category))
    .reduce((sum, i) => sum + i.amount, 0);

  const totalFundsReceived = activeIncomes.reduce((sum, i) => sum + i.amount, 0);
  const recognizedRevenue = totalClientPaymentsReceived;

  const poolToUserTransfers = activeTransfers
    .filter((t) => t.fromAccountType === 'PROJECT_POOL' && t.toAccountType === 'USER_CASH')
    .reduce((sum, t) => sum + t.amount, 0);

  const userToPoolTransfers = activeTransfers
    .filter((t) => t.fromAccountType === 'USER_CASH' && t.toAccountType === 'PROJECT_POOL')
    .reduce((sum, t) => sum + t.amount, 0);

  const totalCashAllocatedToUsers = poolToUserTransfers - userToPoolTransfers;

  const totalCashExpenses = activeExpenses
    .filter((e) => e.paymentType === 'CASH')
    .reduce((sum, e) => sum + e.amount, 0);

  const poolCashExpenses = activeExpenses
    .filter((e) => e.paymentType === 'CASH' && e.paymentSource === 'PROJECT_POOL')
    .reduce((sum, e) => sum + e.amount, 0);

  const totalCreditExpenses = activeExpenses
    .filter((e) => e.paymentType === 'CREDIT')
    .reduce((sum, e) => sum + e.amount, 0);

  const totalExpenses = totalCashExpenses + totalCreditExpenses;

  const totalSupplierPayments = activeSupplierPayments.reduce((sum, sp) => sum + sp.amount, 0);
  const poolSupplierPayments = activeSupplierPayments
    .filter((sp) => sp.paymentSource === 'PROJECT_POOL')
    .reduce((sum, sp) => sum + sp.amount, 0);

  const totalSupplierPayables = Math.max(0, totalCreditExpenses - totalSupplierPayments);

  const projectPoolRemainingCash =
    totalFundsReceived -
    poolToUserTransfers +
    userToPoolTransfers -
    poolCashExpenses -
    poolSupplierPayments;

  // Compute balances for all users who have activity or access in this project
  const involvedUserIds = new Set<string>();
  activeTransfers.forEach((t) => {
    if (t.fromUserId) involvedUserIds.add(t.fromUserId);
    if (t.toUserId) involvedUserIds.add(t.toUserId);
  });
  activeExpenses.forEach((e) => {
    if (e.paidByUserId) involvedUserIds.add(e.paidByUserId);
  });
  activeSupplierPayments.forEach((sp) => {
    if (sp.paidByUserId) involvedUserIds.add(sp.paidByUserId);
  });

  const userBalances: UserProjectCashSummary[] = Array.from(involvedUserIds)
    .map((uid) => calculateUserProjectCash(state, projectId, uid))
    .filter(
      (ub) =>
        ub.totalAllocatedIn > 0 ||
        ub.totalTransferredOut > 0 ||
        ub.totalSpentExpenses > 0 ||
        ub.totalSpentSupplierPayments > 0 ||
        ub.remainingCash !== 0
    );

  const userCashHeldTotal = userBalances.reduce((sum, ub) => sum + ub.remainingCash, 0);
  const totalCashRemaining = projectPoolRemainingCash + userCashHeldTotal;
  const netProfitLoss = recognizedRevenue - totalExpenses;

  return {
    projectId,
    totalInvestmentReceived,
    totalCompanyContributions,
    totalClientPaymentsReceived,
    totalFundsReceived,
    recognizedRevenue,
    totalCashAllocatedToUsers,
    totalCashExpenses,
    totalCreditExpenses,
    totalExpenses,
    totalSupplierPayments,
    totalSupplierPayables,
    projectPoolRemainingCash,
    userCashHeldTotal,
    totalCashRemaining,
    netProfitLoss,
    userBalances,
  };
}

export function calculateSupplierSummary(
  state: AppState,
  supplierId: string,
  projectIdFilter?: string
): SupplierLedgerSummary {
  const supplier = state.suppliers.find((s) => s.id === supplierId);
  const openingBalance = projectIdFilter ? 0 : supplier?.openingBalance ?? 0;

  const supplierExpenses = state.expenses.filter(
    (e) =>
      !e.isDeleted &&
      e.supplierId === supplierId &&
      (!projectIdFilter || e.projectId === projectIdFilter)
  );

  const totalCreditPurchases = supplierExpenses
    .filter((e) => e.paymentType === 'CREDIT')
    .reduce((sum, e) => sum + e.amount, 0);

  const totalCashPurchases = supplierExpenses
    .filter((e) => e.paymentType === 'CASH')
    .reduce((sum, e) => sum + e.amount, 0);

  const totalPurchases = totalCreditPurchases + totalCashPurchases;

  const totalPayments = state.supplierPayments
    .filter(
      (sp) =>
        !sp.isDeleted &&
        sp.supplierId === supplierId &&
        (!projectIdFilter || sp.projectId === projectIdFilter)
    )
    .reduce((sum, sp) => sum + sp.amount, 0);

  const outstandingBalance = openingBalance + totalCreditPurchases - totalPayments;

  return {
    supplierId,
    openingBalance,
    totalCreditPurchases,
    totalCashPurchases,
    totalPurchases,
    totalPayments,
    outstandingBalance,
  };
}

export function calculateCompanyTotals(state: AppState, allowedProjectIds?: string[]) {
  const projects = state.projects.filter(
    (p) => !p.isArchived && (!allowedProjectIds || allowedProjectIds.includes(p.id))
  );

  const summaries = projects.map((p) => calculateProjectSummary(state, p.id));

  const totalProjects = projects.length;
  const activeProjects = projects.filter((p) => p.status === 'active').length;
  const completedProjects = projects.filter(
    (p) => p.status === 'completed' || p.status === 'closed'
  ).length;

  const totalIncomeReceived = summaries.reduce((s, x) => s + x.totalFundsReceived, 0);
  const totalRecognizedRevenue = summaries.reduce((s, x) => s + x.recognizedRevenue, 0);
  const totalProjectExpenses = summaries.reduce((s, x) => s + x.totalExpenses, 0);
  const totalSalariesPaid = (state.salaryPayments || [])
    .filter((sp) => !sp.isDeleted)
    .reduce((sum, sp) => sum + sp.amount, 0);
  const totalCompanyExpenses = totalProjectExpenses + totalSalariesPaid;
  const totalSupplierPayables = state.suppliers
    .filter((s) => !s.isDeleted)
    .reduce((sum, sup) => sum + Math.max(0, calculateSupplierSummary(state, sup.id).outstandingBalance), 0);

  const allNonArchivedIds = state.projects.filter((p) => !p.isArchived).map((p) => p.id);
  const includesAllProjects =
    !allowedProjectIds || allNonArchivedIds.every((id) => allowedProjectIds.includes(id));

  const totalPoolCash = summaries.reduce((s, x) => s + x.projectPoolRemainingCash, 0);
  const totalGlobalUserCash = state.users.reduce(
    (sum, u) => sum + calculateUserGlobalCash(state, u.id).remainingCash,
    0
  );
  // Salaries and assets paid from USER_CASH are already deducted from totalGlobalUserCash;
  // only COMPANY_CASH / legacy salaries and COMPANY_CASH assets are deducted from the company pool here.
  const companyPaidSalaries = (state.salaryPayments || [])
    .filter((sp) => !sp.isDeleted && sp.paymentSource !== 'USER_CASH')
    .reduce((sum, sp) => sum + sp.amount, 0);
  const companyPaidAssets = (state.companyAssets || [])
    .filter((a) => !a.isDeleted && a.paymentSource === 'COMPANY_CASH')
    .reduce((sum, a) => sum + a.amount, 0);
  const companyPoolRemainingCash = totalPoolCash - companyPaidSalaries - companyPaidAssets;
  const totalAvailableCash = includesAllProjects
    ? companyPoolRemainingCash + totalGlobalUserCash
    : summaries.reduce((s, x) => s + x.totalCashRemaining, 0);
  const totalProfitLoss = totalRecognizedRevenue - totalCompanyExpenses;

  return {
    totalProjects,
    activeProjects,
    completedProjects,
    totalIncomeReceived,
    totalRecognizedRevenue,
    totalProjectExpenses,
    totalSalariesPaid,
    totalCompanyExpenses,
    totalSupplierPayables,
    companyPoolRemainingCash,
    totalAvailableCash,
    totalProfitLoss,
  };
}

export function calculateProjectDurationDays(startDate: string, endDate?: string): number {
  if (!startDate) return 0;
  const start = new Date(startDate);
  const end = endDate ? new Date(endDate) : new Date();
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  const diff = end.getTime() - start.getTime();
  return Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

export interface ValidationResult {
  valid: boolean;
  errorKey?: string;
  errorMessage?: string;
}

export function validateExpenseTransaction(
  state: AppState,
  payload: {
    projectId: string;
    amount: number;
    paymentType: 'CASH' | 'CREDIT';
    paymentSource: 'USER_CASH' | 'PROJECT_POOL' | 'SUPPLIER_CREDIT';
    paidByUserId?: string;
    supplierId?: string;
    allowNegativeCash?: boolean;
    editingExpenseId?: string;
  }
): ValidationResult {
  const project = state.projects.find((p) => p.id === payload.projectId);
  if (!project) {
    return { valid: false, errorMessage: 'Project not found.' };
  }
  if (project.status === 'closed') {
    return {
      valid: false,
      errorMessage: 'This project is closed. Financial transactions are locked.',
    };
  }
  if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
    return { valid: false, errorMessage: 'Amount must be greater than zero.' };
  }

  if (payload.paymentType === 'CREDIT') {
    if (!payload.supplierId) {
      return {
        valid: false,
        errorMessage: 'A supplier must be selected for credit purchases.',
      };
    }
    return { valid: true };
  }

  // Cash payment validation (accounting for existing amount if editing)
  const existingExpense = payload.editingExpenseId
    ? state.expenses.find((e) => e.id === payload.editingExpenseId && !e.isDeleted)
    : undefined;

  if (payload.paymentSource === 'USER_CASH') {
    if (!payload.paidByUserId) {
      return { valid: false, errorMessage: 'Please select the user paying this expense.' };
    }
    const userSummary = calculateUserGlobalCash(state, payload.paidByUserId);
    const refundOffset =
      existingExpense &&
      existingExpense.paymentType === 'CASH' &&
      existingExpense.paymentSource === 'USER_CASH' &&
      existingExpense.paidByUserId === payload.paidByUserId
        ? existingExpense.amount
        : 0;
    const available = userSummary.remainingCash + refundOffset;
    if (!payload.allowNegativeCash && payload.amount > available) {
      return {
        valid: false,
        errorMessage: `Insufficient user cash balance. Available: Rs. ${available.toLocaleString('en-IN')}`,
      };
    }
  } else if (payload.paymentSource === 'PROJECT_POOL') {
    const projSummary = calculateProjectSummary(state, payload.projectId);
    const refundOffset =
      existingExpense &&
      existingExpense.paymentType === 'CASH' &&
      existingExpense.paymentSource === 'PROJECT_POOL' &&
      existingExpense.projectId === payload.projectId
        ? existingExpense.amount
        : 0;
    const available = projSummary.projectPoolRemainingCash + refundOffset;
    if (!payload.allowNegativeCash && payload.amount > available) {
      return {
        valid: false,
        errorMessage: `Insufficient project pool cash. Available: Rs. ${available.toLocaleString('en-IN')}`,
      };
    }
  }

  return { valid: true };
}

export function validateCashTransfer(
  state: AppState,
  payload: {
    projectId: string;
    fromAccountType: 'PROJECT_POOL' | 'USER_CASH';
    fromUserId?: string;
    toAccountType: 'PROJECT_POOL' | 'USER_CASH';
    toUserId?: string;
    amount: number;
    allowNegativeCash?: boolean;
  }
): ValidationResult {
  const project = state.projects.find((p) => p.id === payload.projectId);
  if (!project) return { valid: false, errorMessage: 'Project not found.' };
  if (project.status === 'closed') {
    return { valid: false, errorMessage: 'Cannot transfer cash on a closed project.' };
  }
  if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
    return { valid: false, errorMessage: 'Transfer amount must be greater than zero.' };
  }
  if (
    payload.fromAccountType === payload.toAccountType &&
    payload.fromUserId === payload.toUserId
  ) {
    return { valid: false, errorMessage: 'Source and destination accounts cannot be the same.' };
  }
  if (payload.fromAccountType === 'USER_CASH' && !payload.fromUserId) {
    return { valid: false, errorMessage: 'Select source user.' };
  }
  if (payload.toAccountType === 'USER_CASH' && !payload.toUserId) {
    return { valid: false, errorMessage: 'Select destination user.' };
  }

  if (!payload.allowNegativeCash) {
    if (payload.fromAccountType === 'PROJECT_POOL') {
      const summary = calculateProjectSummary(state, payload.projectId);
      if (payload.amount > summary.projectPoolRemainingCash) {
        return {
          valid: false,
          errorMessage: `Insufficient project pool cash. Available: Rs. ${summary.projectPoolRemainingCash.toLocaleString('en-IN')}`,
        };
      }
    } else if (payload.fromUserId) {
      const userCash = calculateUserGlobalCash(state, payload.fromUserId);
      if (payload.amount > userCash.remainingCash) {
        return {
          valid: false,
          errorMessage: `Insufficient cash held by source user. Available: Rs. ${userCash.remainingCash.toLocaleString('en-IN')}`,
        };
      }
    }
  }

  return { valid: true };
}

export function validateSupplierPayment(
  state: AppState,
  payload: {
    projectId: string;
    supplierId: string;
    amount: number;
    paymentSource: 'PROJECT_POOL' | 'USER_CASH';
    paidByUserId?: string;
    allowNegativeCash?: boolean;
  }
): ValidationResult {
  const project = state.projects.find((p) => p.id === payload.projectId);
  if (!project) return { valid: false, errorMessage: 'Project not found.' };
  if (project.status === 'closed') {
    return { valid: false, errorMessage: 'Project is closed. Payments are locked.' };
  }
  if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
    return { valid: false, errorMessage: 'Payment amount must be greater than zero.' };
  }

  if (!payload.allowNegativeCash) {
    if (payload.paymentSource === 'PROJECT_POOL') {
      const summary = calculateProjectSummary(state, payload.projectId);
      if (payload.amount > summary.projectPoolRemainingCash) {
        return {
          valid: false,
          errorMessage: `Insufficient project pool cash. Available: Rs. ${summary.projectPoolRemainingCash.toLocaleString('en-IN')}`,
        };
      }
    } else {
      if (!payload.paidByUserId) {
        return { valid: false, errorMessage: 'Select the user making this supplier payment.' };
      }
      const userCash = calculateUserGlobalCash(state, payload.paidByUserId);
      if (payload.amount > userCash.remainingCash) {
        return {
          valid: false,
          errorMessage: `Insufficient cash held by user. Available: Rs. ${userCash.remainingCash.toLocaleString('en-IN')}`,
        };
      }
    }
  }

  return { valid: true };
}

export function validateSalaryPayment(
  state: AppState,
  payload: {
    amount: number;
    paymentSource: 'USER_CASH' | 'COMPANY_CASH';
    paidByUserId?: string;
    allowNegativeCash?: boolean;
  }
): ValidationResult {
  if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
    return { valid: false, errorMessage: 'Salary amount must be greater than zero.' };
  }

  if (payload.paymentSource === 'USER_CASH') {
    if (!payload.paidByUserId) {
      return { valid: false, errorMessage: 'Please select the user paying this salary.' };
    }
    const userSummary = calculateUserGlobalCash(state, payload.paidByUserId);
    if (!payload.allowNegativeCash && payload.amount > userSummary.remainingCash) {
      return {
        valid: false,
        errorMessage: `Insufficient user cash balance. Available: Rs. ${userSummary.remainingCash.toLocaleString('en-IN')}`,
      };
    }
  } else {
    const companyPoolAvailable = calculateCompanyTotals(state).companyPoolRemainingCash;
    if (!payload.allowNegativeCash && payload.amount > companyPoolAvailable) {
      return {
        valid: false,
        errorMessage: `Insufficient company pool cash. Available: Rs. ${companyPoolAvailable.toLocaleString('en-IN')}`,
      };
    }
  }

  return { valid: true };
}

export function validateAssetPurchase(
  state: AppState,
  payload: {
    amount: number;
    paymentSource: 'USER_CASH' | 'COMPANY_CASH' | 'EXISTING';
    paidByUserId?: string;
    allowNegativeCash?: boolean;
    editingAssetId?: string;
  }
): ValidationResult {
  if (!Number.isFinite(payload.amount) || payload.amount < 0) {
    return { valid: false, errorMessage: 'Asset amount must be zero or greater.' };
  }
  if (payload.paymentSource === 'EXISTING') {
    return { valid: true };
  }
  if (payload.amount <= 0) {
    return { valid: false, errorMessage: 'Purchase amount must be greater than zero.' };
  }

  const existing = payload.editingAssetId
    ? (state.companyAssets || []).find((a) => a.id === payload.editingAssetId && !a.isDeleted)
    : undefined;

  if (payload.paymentSource === 'USER_CASH') {
    if (!payload.paidByUserId) {
      return { valid: false, errorMessage: 'Please select the user paying for this asset.' };
    }
    const userSummary = calculateUserGlobalCash(state, payload.paidByUserId);
    const refundOffset =
      existing &&
      existing.paymentSource === 'USER_CASH' &&
      existing.paidByUserId === payload.paidByUserId
        ? existing.amount
        : 0;
    const available = userSummary.remainingCash + refundOffset;
    if (!payload.allowNegativeCash && payload.amount > available) {
      return {
        valid: false,
        errorMessage: `Insufficient user cash balance. Available: Rs. ${available.toLocaleString('en-IN')}`,
      };
    }
  } else {
    const companyPoolAvailable = calculateCompanyTotals(state).companyPoolRemainingCash;
    const refundOffset =
      existing && existing.paymentSource === 'COMPANY_CASH' ? existing.amount : 0;
    const available = companyPoolAvailable + refundOffset;
    if (!payload.allowNegativeCash && payload.amount > available) {
      return {
        valid: false,
        errorMessage: `Insufficient company pool cash. Available: Rs. ${available.toLocaleString('en-IN')}`,
      };
    }
  }

  return { valid: true };
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7); // YYYY-MM
}

export function getRecentTransactions(state: AppState, allowedProjectIds?: string[]) {
  const filterProj = (pid: string) => !allowedProjectIds || allowedProjectIds.includes(pid);

  const items: Array<{
    id: string;
    txNumber: string;
    type: 'INCOME' | 'CASH_TRANSFER' | 'EXPENSE_CASH' | 'EXPENSE_CREDIT' | 'SUPPLIER_PAYMENT';
    projectId: string;
    date: string;
    amount: number;
    title: string;
    actorId: string;
    createdAt: string;
  }> = [];

  state.incomes
    .filter((i) => !i.isDeleted && filterProj(i.projectId))
    .forEach((i: IncomeEntry) =>
      items.push({
        id: i.id,
        txNumber: i.txNumber,
        type: 'INCOME',
        projectId: i.projectId,
        date: i.receivingDate,
        amount: i.amount,
        title: `${i.sourceName} (${i.category})`,
        actorId: i.createdBy,
        createdAt: i.createdAt,
      })
    );

  state.cashTransfers
    .filter((t) => !t.isDeleted && filterProj(t.projectId))
    .forEach((t: CashTransfer) =>
      items.push({
        id: t.id,
        txNumber: t.txNumber,
        type: 'CASH_TRANSFER',
        projectId: t.projectId,
        date: t.transferDate,
        amount: t.amount,
        title: t.notes || 'Cash Allocation / Transfer',
        actorId: t.createdBy,
        createdAt: t.createdAt,
      })
    );

  state.expenses
    .filter((e) => !e.isDeleted && filterProj(e.projectId))
    .forEach((e: Expense) =>
      items.push({
        id: e.id,
        txNumber: e.txNumber,
        type: e.paymentType === 'CASH' ? 'EXPENSE_CASH' : 'EXPENSE_CREDIT',
        projectId: e.projectId,
        date: e.date,
        amount: e.amount,
        title: e.description,
        actorId: e.paidByUserId || e.createdBy,
        createdAt: e.createdAt,
      })
    );

  state.supplierPayments
    .filter((sp) => !sp.isDeleted && filterProj(sp.projectId))
    .forEach((sp: SupplierPayment) =>
      items.push({
        id: sp.id,
        txNumber: sp.txNumber,
        type: 'SUPPLIER_PAYMENT',
        projectId: sp.projectId,
        date: sp.paymentDate,
        amount: sp.amount,
        title: sp.notes || 'Supplier Payment',
        actorId: sp.paidByUserId || sp.createdBy,
        createdAt: sp.createdAt,
      })
    );

  return items.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}
