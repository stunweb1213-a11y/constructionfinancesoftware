import { AppState, Company, ExpenseCategory, PageKey, PageSecurityConfig, User } from '../types';
import { ALL_PAGES, DEFAULT_ROLE_PERMISSIONS, hashSecretSyncFallback } from '../utils/security';

export function createDefaultCategories(companyId: string): ExpenseCategory[] {
  return [
    { id: `${companyId}-cat-diesel`, companyId, name: 'Diesel', nameUr: 'ڈیزل', description: 'Fuel for machinery, vehicles, and generators', isDefault: true, isActive: true },
    { id: `${companyId}-cat-aggregate`, companyId, name: 'Aggregate', nameUr: 'بجری', description: 'Crushed stone and road base aggregate', isDefault: true, isActive: true },
    { id: `${companyId}-cat-sand`, companyId, name: 'Sand', nameUr: 'ریت', description: 'Construction and fill sand', isDefault: true, isActive: true },
    { id: `${companyId}-cat-cement`, companyId, name: 'Cement', nameUr: 'سیمنٹ', description: 'OPC and SRC cement', isDefault: true, isActive: true },
    { id: `${companyId}-cat-steel`, companyId, name: 'Steel', nameUr: 'سریا / سٹیل', description: 'Deformed steel bars and structural steel', isDefault: true, isActive: true },
    { id: `${companyId}-cat-machinery`, companyId, name: 'Machinery', nameUr: 'مشینری', description: 'Heavy machinery maintenance and parts', isDefault: true, isActive: true },
    { id: `${companyId}-cat-labour`, companyId, name: 'Labour', nameUr: 'مزدوری', description: 'Daily wages, masons, and site labour', isDefault: true, isActive: true },
    { id: `${companyId}-cat-transport`, companyId, name: 'Transportation', nameUr: 'ٹرانسپورٹیشن', description: 'Material haulage and freight charges', isDefault: true, isActive: true },
    { id: `${companyId}-cat-rental`, companyId, name: 'Equipment Rental', nameUr: 'آلات کا کرایہ', description: 'Rented cranes, rollers, and mixers', isDefault: true, isActive: true },
    { id: `${companyId}-cat-food`, companyId, name: 'Food', nameUr: 'خوراک / راشن', description: 'Site mess and staff meals', isDefault: true, isActive: true },
    { id: `${companyId}-cat-accommodation`, companyId, name: 'Accommodation', nameUr: 'رہائش', description: 'Site camp and staff quarters rent', isDefault: true, isActive: true },
    { id: `${companyId}-cat-office`, companyId, name: 'Office Expenses', nameUr: 'دفتری اخراجات', description: 'Utilities, stationery, and office supplies', isDefault: true, isActive: true },
    { id: `${companyId}-cat-other`, companyId, name: 'Other Expenses', nameUr: 'دیگر اخراجات', description: 'Miscellaneous approved expenses', isDefault: true, isActive: true },
  ];
}

export function createDefaultPageSecurity(): Record<PageKey, PageSecurityConfig> {
  const map = {} as Record<PageKey, PageSecurityConfig>;
  const defaultHash = hashSecretSyncFallback('1234');
  ALL_PAGES.forEach((p) => {
    map[p] = {
      pageKey: p,
      isPasswordProtected: false,
      passwordHash: defaultHash,
    };
  });
  map['project_detail'] = {
    pageKey: 'project_detail',
    isPasswordProtected: false,
    passwordHash: defaultHash,
  };
  return map;
}

export function createCompanyWorkspace(params: {
  companyId: string;
  companyName: string;
  companyNameUr?: string;
  registrationNo?: string;
  phone?: string;
  email?: string;
  address?: string;
  ownerName: string;
  ownerUsername: string;
  ownerEmail: string;
  ownerPhone?: string;
  ownerPasswordHash: string;
}): AppState {
  const now = new Date().toISOString();
  const company: Company = {
    id: params.companyId,
    name: params.companyName,
    nameUr: params.companyNameUr || params.companyName,
    registrationNo: params.registrationNo || '',
    phone: params.phone || '',
    email: params.email || params.ownerEmail,
    address: params.address || '',
    subscriptionPlan: 'enterprise',
    currency: 'PKR',
    createdAt: now,
  };

  const ownerUser: User = {
    id: `${params.companyId}-usr-owner`,
    companyId: params.companyId,
    fullName: params.ownerName,
    username: params.ownerUsername,
    email: params.ownerEmail,
    phone: params.ownerPhone || '',
    passwordHash: params.ownerPasswordHash,
    role: 'owner',
    accountStatus: 'active',
    assignedProjectIds: null,
    permissions: DEFAULT_ROLE_PERMISSIONS.owner,
    createdAt: now,
  };

  return {
    company,
    users: [ownerUser],
    currentUserId: ownerUser.id,
    projects: [],
    categories: createDefaultCategories(params.companyId),
    suppliers: [],
    employees: [],
    salaryPayments: [],
    companyAssets: [],
    incomes: [],
    cashTransfers: [],
    expenses: [],
    supplierPayments: [],
    auditLogs: [],
    pageSecurity: createDefaultPageSecurity(),
    txCounter: 0,
  };
}

/**
 * Clean initial state with ZERO sample projects, ZERO sample transactions,
 * ZERO sample suppliers, and ONLY the default Owner account + 13 standard expense categories.
 */
export function createCleanInitialState(): AppState {
  return createCompanyWorkspace({
    companyId: 'comp-1',
    companyName: 'My Construction Company',
    companyNameUr: 'مائی کنسٹرکشن کمپنی',
    registrationNo: '',
    phone: '',
    email: 'owner@company.pk',
    address: '',
    ownerName: 'Company Owner',
    ownerUsername: 'owner',
    ownerEmail: 'owner@company.pk',
    ownerPhone: '',
    ownerPasswordHash: hashSecretSyncFallback('admin123'),
  });
}
