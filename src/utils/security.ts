import { PageKey, Project, User, UserPermissions } from '../types';

/**
 * Computes a deterministic SHA-256 hex digest for passwords / PINs.
 * Uses Web Crypto API when available, with a deterministic fallback for non-secure local contexts.
 */
export async function hashSecret(plain: string): Promise<string> {
  const salted = `buildledger_pk_v1::${plain}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(salted);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Deterministic fallback hash if SubtleCrypto is unavailable
  let h1 = 0xdeadbeef ^ salted.length;
  let h2 = 0x41c6ce57 ^ salted.length;
  for (let i = 0; i < salted.length; i++) {
    const ch = salted.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

/**
 * Synchronous deterministic pre-hash for initial seed records (matches hashSecret format via runtime verification or direct check).
 * For initial seed passwords we use a simple verifiable helper.
 */
export function hashSecretSyncFallback(plain: string): string {
  const salted = `buildledger_pk_v1::${plain}`;
  let h1 = 0xdeadbeef ^ salted.length;
  let h2 = 0x41c6ce57 ^ salted.length;
  for (let i = 0; i < salted.length; i++) {
    const ch = salted.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `sync_${(4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16)}`;
}

export async function verifySecret(plain: string, storedHash: string): Promise<boolean> {
  if (!storedHash) return false;
  if (storedHash.startsWith('sync_')) {
    return hashSecretSyncFallback(plain) === storedHash;
  }
  const hashed = await hashSecret(plain);
  return hashed === storedHash;
}

export function canAccessPage(user: User | undefined, page: PageKey): boolean {
  if (!user || user.accountStatus !== 'active') return false;
  if (user.role === 'owner') return true;
  if (page === 'project_detail') {
    return user.permissions.pages.includes('projects') || user.permissions.pages.includes('dashboard');
  }
  return user.permissions.pages.includes(page);
}

export function canAccessProject(user: User | undefined, projectId: string): boolean {
  if (!user || user.accountStatus !== 'active') return false;
  if (user.role === 'owner' || user.assignedProjectIds === null) return true;
  return user.assignedProjectIds.includes(projectId);
}

export function getAccessibleProjects(user: User | undefined, projects: Project[]): Project[] {
  if (!user || user.accountStatus !== 'active') return [];
  if (user.role === 'owner' || user.assignedProjectIds === null) return projects;
  return projects.filter((p) => user.assignedProjectIds!.includes(p.id));
}

export function hasPermission(user: User | undefined, key: keyof Omit<UserPermissions, 'pages'>): boolean {
  if (!user || user.accountStatus !== 'active') return false;
  if (user.role === 'owner') return true;
  return Boolean(user.permissions[key]);
}

export const ALL_PAGES: PageKey[] = [
  'dashboard',
  'projects',
  'income',
  'cash_management',
  'expenses',
  'salary_account',
  'company_assets',
  'suppliers',
  'categories',
  'reports',
  'project_closing',
  'activity_log',
  'settings',
];

export const DEFAULT_ROLE_PERMISSIONS: Record<User['role'], UserPermissions> = {
  owner: {
    pages: [...ALL_PAGES, 'project_detail'],
    canCreateProject: true,
    canEditProject: true,
    canCloseProject: true,
    canRecordIncome: true,
    canEditIncome: true,
    canDeleteFinancials: true,
    canAllocateCash: true,
    canRecordExpense: true,
    canEditExpense: true,
    canManageSuppliers: true,
    canPaySuppliers: true,
    canManageCategories: true,
    canViewAuditLog: true,
    canManageUsers: true,
    canViewFinancialTotals: true,
    canAllowNegativeCash: true,
  },
  admin: {
    pages: [...ALL_PAGES, 'project_detail'],
    canCreateProject: true,
    canEditProject: true,
    canCloseProject: false,
    canRecordIncome: true,
    canEditIncome: true,
    canDeleteFinancials: true,
    canAllocateCash: true,
    canRecordExpense: true,
    canEditExpense: true,
    canManageSuppliers: true,
    canPaySuppliers: true,
    canManageCategories: true,
    canViewAuditLog: true,
    canManageUsers: true,
    canViewFinancialTotals: true,
    canAllowNegativeCash: false,
  },
  project_manager: {
    pages: [
      'dashboard',
      'projects',
      'project_detail',
      'income',
      'cash_management',
      'expenses',
      'salary_account',
      'company_assets',
      'suppliers',
      'categories',
      'reports',
    ],
    canCreateProject: false,
    canEditProject: true,
    canCloseProject: false,
    canRecordIncome: true,
    canEditIncome: false,
    canDeleteFinancials: false,
    canAllocateCash: true,
    canRecordExpense: true,
    canEditExpense: true,
    canManageSuppliers: true,
    canPaySuppliers: true,
    canManageCategories: false,
    canViewAuditLog: false,
    canManageUsers: false,
    canViewFinancialTotals: true,
    canAllowNegativeCash: false,
  },
  accountant: {
    pages: [
      'dashboard',
      'projects',
      'project_detail',
      'income',
      'cash_management',
      'expenses',
      'salary_account',
      'company_assets',
      'suppliers',
      'categories',
      'reports',
      'activity_log',
    ],
    canCreateProject: false,
    canEditProject: false,
    canCloseProject: false,
    canRecordIncome: true,
    canEditIncome: true,
    canDeleteFinancials: false,
    canAllocateCash: true,
    canRecordExpense: true,
    canEditExpense: true,
    canManageSuppliers: true,
    canPaySuppliers: true,
    canManageCategories: true,
    canViewAuditLog: true,
    canManageUsers: false,
    canViewFinancialTotals: true,
    canAllowNegativeCash: false,
  },
  site_supervisor: {
    pages: ['dashboard', 'projects', 'project_detail', 'cash_management', 'expenses', 'categories'],
    canCreateProject: false,
    canEditProject: false,
    canCloseProject: false,
    canRecordIncome: false,
    canEditIncome: false,
    canDeleteFinancials: false,
    canAllocateCash: false,
    canRecordExpense: true,
    canEditExpense: false,
    canManageSuppliers: false,
    canPaySuppliers: false,
    canManageCategories: false,
    canViewAuditLog: false,
    canManageUsers: false,
    canViewFinancialTotals: false,
    canAllowNegativeCash: false,
  },
  viewer: {
    pages: ['dashboard', 'projects', 'project_detail', 'reports'],
    canCreateProject: false,
    canEditProject: false,
    canCloseProject: false,
    canRecordIncome: false,
    canEditIncome: false,
    canDeleteFinancials: false,
    canAllocateCash: false,
    canRecordExpense: false,
    canEditExpense: false,
    canManageSuppliers: false,
    canPaySuppliers: false,
    canManageCategories: false,
    canViewAuditLog: false,
    canManageUsers: false,
    canViewFinancialTotals: true,
    canAllowNegativeCash: false,
  },
};
