export type Language = 'en' | 'ur' | 'ar';

export type CurrencyCode = 'PKR' | 'AED' | 'SAR' | 'QAR' | 'OMR' | 'KWD' | 'BHD' | 'USD';

export type PageKey =
  | 'dashboard'
  | 'projects'
  | 'project_detail'
  | 'income'
  | 'cash_management'
  | 'expenses'
  | 'salary_account'
  | 'company_assets'
  | 'suppliers'
  | 'categories'
  | 'reports'
  | 'project_closing'
  | 'activity_log'
  | 'settings';

export type UserRole = 'owner' | 'admin' | 'project_manager' | 'accountant' | 'site_supervisor' | 'viewer';

export type AccountStatus = 'active' | 'suspended' | 'inactive';

export interface UserPermissions {
  pages: PageKey[];
  canCreateProject: boolean;
  canEditProject: boolean;
  canCloseProject: boolean;
  canRecordIncome: boolean;
  canEditIncome: boolean;
  canDeleteFinancials: boolean;
  canAllocateCash: boolean;
  canRecordExpense: boolean;
  canEditExpense: boolean;
  canManageSuppliers: boolean;
  canPaySuppliers: boolean;
  canManageCategories: boolean;
  canViewAuditLog: boolean;
  canManageUsers: boolean;
  canViewFinancialTotals: boolean;
  canAllowNegativeCash: boolean;
}

export interface Company {
  id: string;
  name: string;
  nameUr?: string;
  registrationNo: string;
  phone: string;
  email: string;
  address: string;
  subscriptionPlan: 'single' | 'growth' | 'enterprise';
  currency: CurrencyCode;
  createdAt: string;
}

export interface User {
  id: string;
  companyId: string;
  fullName: string;
  username: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: UserRole;
  accountStatus: AccountStatus;
  assignedProjectIds: string[] | null; // null = all projects
  permissions: UserPermissions;
  createdAt: string;
}

export type ProjectStatus = 'active' | 'on_hold' | 'completed' | 'closed';

export interface Project {
  id: string;
  companyId: string;
  name: string;
  code: string;
  clientName: string;
  location: string;
  description: string;
  startDate: string;
  expectedCompletionDate: string;
  actualCompletionDate?: string;
  budget?: number;
  status: ProjectStatus;
  isArchived: boolean;
  closedAt?: string;
  closedBy?: string;
  closingNotes?: string;
  reopenReason?: string;
  createdBy: string;
  createdAt: string;
}

export type IncomeCategory =
  | 'Investor'
  | 'Client Payment'
  | 'FWO'
  | 'Government Department'
  | 'Company Contribution'
  | 'Other';

export interface IncomeEntry {
  id: string;
  txNumber: string;
  companyId: string;
  projectId: string;
  sourceName: string;
  category: IncomeCategory;
  amount: number;
  receivingDate: string;
  receivingAccount: string;
  paymentMethod: string;
  referenceNumber: string;
  description: string;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  deleteReason?: string;
  reversalOfId?: string;
}

export type CashAccountType = 'PROJECT_POOL' | 'USER_CASH';

export interface CashTransfer {
  id: string;
  txNumber: string;
  companyId: string;
  projectId: string;
  fromAccountType: CashAccountType;
  fromUserId?: string;
  toAccountType: CashAccountType;
  toUserId?: string;
  amount: number;
  transferDate: string;
  paymentMethod: string;
  referenceNumber: string;
  notes: string;
  createdBy: string;
  createdAt: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  deleteReason?: string;
}

export interface ExpenseCategory {
  id: string;
  companyId: string;
  name: string;
  nameUr: string;
  description: string;
  isDefault: boolean;
  isActive: boolean;
}

export type PaymentType = 'CASH' | 'CREDIT';
export type ExpensePaymentSource = 'USER_CASH' | 'PROJECT_POOL' | 'SUPPLIER_CREDIT';

export interface Expense {
  id: string;
  txNumber: string;
  companyId: string;
  projectId: string;
  categoryId: string;
  description: string;
  amount: number;
  date: string;
  paymentType: PaymentType;
  paymentSource: ExpensePaymentSource;
  paidByUserId?: string;
  supplierId?: string;
  invoiceNumber: string;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
  editReason?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  deleteReason?: string;
  reversalOfId?: string;
}

export interface Supplier {
  id: string;
  companyId: string;
  name: string;
  contactPerson: string;
  phone: string;
  address: string;
  businessCategory: string;
  openingBalance: number;
  notes: string;
  createdBy: string;
  createdAt: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  deleteReason?: string;
}

export interface SupplierPayment {
  id: string;
  txNumber: string;
  companyId: string;
  projectId: string;
  supplierId: string;
  amount: number;
  paymentDate: string;
  paymentSource: 'PROJECT_POOL' | 'USER_CASH';
  paidByUserId?: string;
  paymentMethod: string;
  referenceNumber: string;
  notes: string;
  createdBy: string;
  createdAt: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  deleteReason?: string;
}

export interface AuditLog {
  id: string;
  companyId: string;
  userId: string;
  userName: string;
  actionType:
    | 'CREATE'
    | 'UPDATE'
    | 'SOFT_DELETE'
    | 'REVERSAL'
    | 'CASH_ALLOCATE'
    | 'CASH_TRANSFER'
    | 'SUPPLIER_PAYMENT'
    | 'PROJECT_CLOSE'
    | 'PROJECT_REOPEN'
    | 'SECURITY_CHANGE';
  moduleName: string;
  recordId: string;
  projectId?: string;
  summary: string;
  previousValues?: Record<string, unknown> | null;
  updatedValues?: Record<string, unknown> | null;
  reason?: string;
  timestamp: string;
}

export interface PageSecurityConfig {
  pageKey: PageKey;
  isPasswordProtected: boolean;
  passwordHash: string;
}

export interface Employee {
  id: string;
  companyId: string;
  fullName: string;
  cnic: string;
  designation: string;
  phone: string;
  monthlySalary: number;
  status: 'active' | 'inactive';
  createdBy: string;
  createdAt: string;
}

export type SalaryPaymentSource = 'USER_CASH' | 'COMPANY_CASH';

export type AssetCategory =
  | 'Machinery'
  | 'Vehicle'
  | 'Equipment & Tools'
  | 'Office / IT'
  | 'Furniture'
  | 'Land / Property'
  | 'Other';

export type AssetStatus = 'active' | 'maintenance' | 'sold' | 'damaged';

export type AssetPaymentSource = 'USER_CASH' | 'COMPANY_CASH' | 'EXISTING';

export interface CompanyAsset {
  id: string;
  txNumber: string;
  companyId: string;
  name: string;
  category: AssetCategory;
  quantity: number;
  purchaseDate: string;
  amount: number;
  paymentSource: AssetPaymentSource;
  paidByUserId?: string;
  paymentMethod: string;
  serialNumber: string;
  location: string;
  status: AssetStatus;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  deleteReason?: string;
}

export interface SalaryPayment {
  id: string;
  txNumber: string;
  companyId: string;
  employeeId: string;
  salaryMonth: string; // YYYY-MM
  amount: number;
  paymentDate: string;
  paymentSource?: SalaryPaymentSource;
  paidByUserId?: string;
  paymentMethod: string;
  notes: string;
  createdBy: string;
  createdAt: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  deleteReason?: string;
}

export interface AppState {
  company: Company;
  users: User[];
  currentUserId: string;
  projects: Project[];
  categories: ExpenseCategory[];
  suppliers: Supplier[];
  employees: Employee[];
  salaryPayments: SalaryPayment[];
  companyAssets?: CompanyAsset[];
  incomes: IncomeEntry[];
  cashTransfers: CashTransfer[];
  expenses: Expense[];
  supplierPayments: SupplierPayment[];
  auditLogs: AuditLog[];
  pageSecurity: Record<PageKey, PageSecurityConfig>;
  txCounter: number;
}

// Derived Financial Snapshots
export interface UserProjectCashSummary {
  userId: string;
  userName: string;
  projectId: string;
  projectName: string;
  totalAllocatedIn: number;
  totalTransferredOut: number;
  totalSpentExpenses: number;
  totalSpentSupplierPayments: number;
  remainingCash: number;
}

export interface UserProjectBreakdown {
  projectId: string;
  projectCode: string;
  projectName: string;
  allocatedIn: number;
  transferredOut: number;
  spentExpenses: number;
  spentSupplierPayments: number;
}

export interface UserGlobalCashSummary {
  userId: string;
  userName: string;
  totalAllocatedIn: number;
  totalTransferredOut: number;
  totalSpentExpenses: number;
  totalSpentSupplierPayments: number;
  totalSpentSalaryPayments: number;
  totalSpentAssetPurchases: number;
  remainingCash: number;
  projectBreakdown: UserProjectBreakdown[];
}

export interface ProjectFinancialSummary {
  projectId: string;
  totalInvestmentReceived: number; // Investor
  totalCompanyContributions: number; // Company Contribution
  totalClientPaymentsReceived: number; // Client Payment + FWO + Gov Dept + Other
  totalFundsReceived: number; // All income entries combined (Cash Inflow)
  recognizedRevenue: number; // Client Payment + FWO + Gov Dept + Other (excludes Investor & Company Contribution)
  totalCashAllocatedToUsers: number;
  totalCashExpenses: number;
  totalCreditExpenses: number;
  totalExpenses: number;
  totalSupplierPayments: number;
  totalSupplierPayables: number; // Credit Expenses in project - Supplier Payments in project
  projectPoolRemainingCash: number; // Funds Received - Net Allocated to Users - Pool Expenses - Pool Supplier Payments
  userCashHeldTotal: number;
  totalCashRemaining: number; // Pool Remaining + User Cash Held Total
  netProfitLoss: number; // Recognized Revenue - Total Expenses
  userBalances: UserProjectCashSummary[];
}

export interface SupplierLedgerSummary {
  supplierId: string;
  openingBalance: number;
  totalCreditPurchases: number;
  totalCashPurchases: number;
  totalPurchases: number;
  totalPayments: number;
  outstandingBalance: number;
}

export interface SaasAdminInfo {
  id: string;
  username: string;
  fullName: string;
}

export interface SaasClientRecord {
  id: string;
  companyName: string;
  companyNameUr: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  ownerUsername: string;
  monthlyFee: number;
  nextDueDate: string | null;
  isActive: boolean;
  suspendReason: string;
  usersCount: number;
  projectsCount: number;
  createdAt: string;
  updatedAt: string;
}
