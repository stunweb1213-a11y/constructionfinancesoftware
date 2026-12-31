import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  AuditLog,
  CashTransfer,
  Company,
  CompanyAsset,
  Employee,
  Expense,
  ExpenseCategory,
  IncomeEntry,
  Language,
  PageKey,
  Project,
  SaasAdminInfo,
  SalaryPayment,
  Supplier,
  SupplierPayment,
  User,
} from '../types';
import { createDefaultCategories, createDefaultPageSecurity } from '../services/seedData';
import { dataService, normalizeWorkspaceState, TenantRegistry } from '../services/dataService';
import { saasService } from '../services/saasService';
import { setActiveCurrency } from '../utils/currency';
import {
  validateAssetPurchase,
  validateCashTransfer,
  validateExpenseTransaction,
  validateSalaryPayment,
  validateSupplierPayment,
} from '../services/accountingEngine';
import { canAccessPage, canAccessProject, hashSecret, hasPermission, verifySecret } from '../utils/security';

interface PrintReportPayload {
  title: string;
  projectName?: string;
  dateRangeLabel: string;
  filtersSummary?: string;
  columns: string[];
  rows: Array<Array<string | number>>;
  totalsRow?: Array<string | number>;
  summaryCards?: Array<{ label: string; value: string }>;
}

interface ActionResult {
  ok: boolean;
  error?: string;
  code?: string;
  id?: string;
}

interface AppContextValue {
  state: AppState;
  companies: Company[];
  isAuthenticated: boolean;
  authChecking: boolean;
  authRole: 'superadmin' | 'tenant' | null;
  superAdmin: SaasAdminInfo | null;
  sessionToken: string | null;
  suspendedNotice: string;
  clearSuspendedNotice: () => void;
  updateSuperAdminUsername: (username: string) => void;
  lang: Language;
  setLang: (lang: Language) => void;
  currentUser: User;
  activePage: PageKey;
  selectedProjectId: string | null;
  unlockedPages: Set<PageKey>;
  navigate: (page: PageKey, projectId?: string | null) => void;
  unlockPage: (page: PageKey, password: string) => Promise<boolean>;
  lockAllProtectedPages: () => void;
  login: (username: string, password: string) => Promise<ActionResult>;
  logout: () => void;
  registerCompany: (params: {
    companyName: string;
    companyNameUr?: string;
    ownerName: string;
    ownerEmail: string;
    ownerUsername: string;
    ownerPassword: string;
  }) => Promise<ActionResult>;
  switchCompany: (companyId: string) => void;
  switchUser: (userId: string) => void;
  resetDemoData: () => void;
  restoreWorkspaceBackup: (backupState: AppState) => Promise<ActionResult>;
  // Print / PDF
  printModalData: PrintReportPayload | null;
  openPrintReport: (payload: PrintReportPayload) => void;
  closePrintReport: () => void;
  // CRUD & Financial Actions
  createProject: (data: Omit<Project, 'id' | 'companyId' | 'createdBy' | 'createdAt' | 'isArchived'>) => ActionResult;
  updateProject: (id: string, updates: Partial<Project>, reason?: string) => ActionResult;
  closeProject: (id: string, actualCompletionDate: string, notes: string) => ActionResult;
  reopenProject: (id: string, reason: string) => ActionResult;
  recordIncome: (data: Omit<IncomeEntry, 'id' | 'txNumber' | 'companyId' | 'createdBy' | 'createdAt'>) => ActionResult;
  updateIncome: (id: string, updates: Partial<IncomeEntry>, reason: string) => ActionResult;
  softDeleteIncome: (id: string, reason: string) => ActionResult;
  recordCashTransfer: (data: Omit<CashTransfer, 'id' | 'txNumber' | 'companyId' | 'createdBy' | 'createdAt'>) => ActionResult;
  softDeleteCashTransfer: (id: string, reason: string) => ActionResult;
  recordExpense: (data: Omit<Expense, 'id' | 'txNumber' | 'companyId' | 'createdBy' | 'createdAt'>) => ActionResult;
  updateExpense: (id: string, updates: Partial<Expense>, reason: string) => ActionResult;
  softDeleteExpense: (id: string, reason: string) => ActionResult;
  reverseExpense: (id: string, reason: string) => ActionResult;
  createSupplier: (data: Omit<Supplier, 'id' | 'companyId' | 'createdBy' | 'createdAt'>) => ActionResult;
  updateSupplier: (id: string, updates: Partial<Supplier>) => ActionResult;
  softDeleteSupplier: (id: string, reason: string) => ActionResult;
  recordSupplierPayment: (data: Omit<SupplierPayment, 'id' | 'txNumber' | 'companyId' | 'createdBy' | 'createdAt'>) => ActionResult;
  softDeleteSupplierPayment: (id: string, reason: string) => ActionResult;
  createCategory: (data: Omit<ExpenseCategory, 'id' | 'companyId' | 'isDefault'>) => ActionResult;
  updateCategory: (id: string, updates: Partial<ExpenseCategory>) => ActionResult;
  createEmployee: (data: Omit<Employee, 'id' | 'companyId' | 'createdBy' | 'createdAt'>) => ActionResult;
  updateEmployee: (id: string, updates: Partial<Employee>) => ActionResult;
  recordSalaryPayment: (data: Omit<SalaryPayment, 'id' | 'txNumber' | 'companyId' | 'createdBy' | 'createdAt'>) => ActionResult;
  softDeleteSalaryPayment: (id: string, reason: string) => ActionResult;
  createCompanyAsset: (data: Omit<CompanyAsset, 'id' | 'txNumber' | 'companyId' | 'createdBy' | 'createdAt'>) => ActionResult;
  updateCompanyAsset: (id: string, updates: Partial<CompanyAsset>) => ActionResult;
  softDeleteCompanyAsset: (id: string, reason: string) => ActionResult;
  createUser: (data: Omit<User, 'id' | 'companyId' | 'createdAt' | 'passwordHash'> & { plainPassword: string }) => Promise<ActionResult>;
  updateUser: (id: string, updates: Partial<User> & { plainPassword?: string }) => Promise<ActionResult>;
  updatePageSecurity: (pageKey: PageKey, isProtected: boolean, newPassword?: string) => Promise<ActionResult>;
  updateCompanySettings: (updates: Partial<Company>) => ActionResult;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [registry, setRegistry] = useState<TenantRegistry>(() => dataService.loadRegistry());
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [authRole, setAuthRole] = useState<'superadmin' | 'tenant' | null>(null);
  const [superAdmin, setSuperAdmin] = useState<SaasAdminInfo | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [suspendedNotice, setSuspendedNotice] = useState<string>('');
  const [lang, setLangState] = useState<Language>(() => dataService.loadLanguage());
  const [activePage, setActivePage] = useState<PageKey>('dashboard');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [unlockedPages, setUnlockedPages] = useState<Set<PageKey>>(new Set());
  const [printModalData, setPrintModalData] = useState<PrintReportPayload | null>(null);

  const shouldSyncToCloudRef = useRef(false);

  const forceClearSession = (notice?: string) => {
    saasService.setSessionToken(null);
    shouldSyncToCloudRef.current = false;
    setSessionToken(null);
    setAuthRole(null);
    setSuperAdmin(null);
    setRegistry(dataService.loadRegistry());
    setUnlockedPages(new Set());
    setSelectedProjectId(null);
    setActivePage('dashboard');
    if (notice) {
      setSuspendedNotice(notice);
    }
  };

  // Boot: purge any legacy localStorage company data & validate existing cloud session
  useEffect(() => {
    saasService.clearLegacyLocalStorage();
    const existingToken = saasService.getSessionToken();
    if (!existingToken) {
      setAuthChecking(false);
      return;
    }

    let cancelled = false;
    (async () => {
      const res = await saasService.validateSession(existingToken);
      if (cancelled) return;
      if (!res.ok) {
        forceClearSession(res.code === 'SERVICE_SUSPENDED' ? res.error : undefined);
      } else if (res.role === 'superadmin') {
        setSessionToken(existingToken);
        setAuthRole('superadmin');
        setSuperAdmin(res.admin);
      } else if (res.role === 'tenant') {
        const ws = normalizeWorkspaceState(res.workspace);
        shouldSyncToCloudRef.current = false;
        setSessionToken(existingToken);
        setAuthRole('tenant');
        setRegistry({
          activeCompanyId: ws.company.id,
          workspaces: { [ws.company.id]: ws },
          authenticatedUserId: res.userId,
        });
      }
      setAuthChecking(false);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    dataService.saveLanguage(lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ur' || lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  const state = registry.workspaces[registry.activeCompanyId];

  useEffect(() => {
    setActiveCurrency(state?.company?.currency);
  }, [state?.company?.currency]);
  const companies = useMemo(
    () => Object.values(registry.workspaces).map((w) => w.company),
    [registry.workspaces]
  );

  const isAuthenticated = Boolean(
    authRole === 'tenant' &&
      sessionToken &&
      registry.authenticatedUserId &&
      state.users.some(
        (u) => u.id === registry.authenticatedUserId && u.accountStatus === 'active'
      )
  );

  // Sync every tenant state mutation directly to Supabase Cloud
  useEffect(() => {
    if (authRole !== 'tenant' || !sessionToken || !shouldSyncToCloudRef.current) return;
    shouldSyncToCloudRef.current = false;
    const token = sessionToken;
    const snapshot = state;
    void (async () => {
      const res = await saasService.saveWorkspace(token, snapshot);
      if (!res.ok && (res.code === 'SERVICE_SUSPENDED' || res.code === 'SESSION_INVALID')) {
        forceClearSession(res.error);
      }
    })();
  }, [state, authRole, sessionToken]);

  // Periodic & window-focus service status check so suspended clients lock out live
  useEffect(() => {
    if (authRole !== 'tenant' || !sessionToken) return;
    const checkStatus = async () => {
      const res = await saasService.validateSession(sessionToken);
      if (!res.ok && (res.code === 'SERVICE_SUSPENDED' || res.code === 'SESSION_INVALID')) {
        forceClearSession(res.error);
      }
    };
    const interval = window.setInterval(checkStatus, 30000);
    window.addEventListener('focus', checkStatus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', checkStatus);
    };
  }, [authRole, sessionToken]);

  const currentUser = useMemo(() => {
    return (
      state.users.find((u) => u.id === (registry.authenticatedUserId || state.currentUserId)) ||
      state.users[0]
    );
  }, [state.users, state.currentUserId, registry.authenticatedUserId]);

  const setState = (updater: (prev: AppState) => AppState) => {
    shouldSyncToCloudRef.current = true;
    setRegistry((prevReg) => {
      const current = prevReg.workspaces[prevReg.activeCompanyId];
      const next = updater(current);
      return {
        ...prevReg,
        workspaces: {
          ...prevReg.workspaces,
          [prevReg.activeCompanyId]: next,
        },
      };
    });
  };

  const setLang = (nextLang: Language) => setLangState(nextLang);
  const clearSuspendedNotice = () => setSuspendedNotice('');
  const updateSuperAdminUsername = (username: string) =>
    setSuperAdmin((prev) => (prev ? { ...prev, username } : prev));

  const navigate = (page: PageKey, projectId?: string | null) => {
    if (projectId !== undefined) {
      setSelectedProjectId(projectId);
    }
    setActivePage(page);
  };

  const login: AppContextValue['login'] = async (username, password) => {
    setSuspendedNotice('');
    const res = await saasService.login(username, password);
    if (!res.ok) {
      if (res.code === 'SERVICE_SUSPENDED') {
        setSuspendedNotice(res.error);
      }
      return { ok: false, error: res.error, code: res.code };
    }

    saasService.setSessionToken(res.token);
    setSessionToken(res.token);

    if (res.role === 'superadmin') {
      setAuthRole('superadmin');
      setSuperAdmin(res.admin);
      return { ok: true };
    }

    const ws = normalizeWorkspaceState(res.workspace);
    shouldSyncToCloudRef.current = false;
    setAuthRole('tenant');
    setSuperAdmin(null);
    setRegistry({
      activeCompanyId: ws.company.id,
      workspaces: { [ws.company.id]: ws },
      authenticatedUserId: res.userId,
    });
    setUnlockedPages(new Set());
    setSelectedProjectId(null);
    setActivePage('dashboard');
    return { ok: true };
  };

  const logout = () => {
    const token = sessionToken;
    void saasService.logout(token);
    forceClearSession();
  };

  const registerCompany: AppContextValue['registerCompany'] = async () => {
    return {
      ok: false,
      error: 'New client workspaces can only be created by Super Admin.',
    };
  };

  const switchCompany = (companyId: string) => {
    if (companyId !== state.company.id) return;
  };

  const unlockPage = async (page: PageKey, password: string): Promise<boolean> => {
    const cfg = state.pageSecurity[page];
    if (!cfg || !cfg.isPasswordProtected) return true;
    const valid = await verifySecret(password, cfg.passwordHash);
    if (valid) {
      setUnlockedPages((prev) => new Set(prev).add(page));
      return true;
    }
    return false;
  };

  const lockAllProtectedPages = () => setUnlockedPages(new Set());

  const switchUser = (userId: string) => {
    const target = state.users.find((u) => u.id === userId && u.accountStatus === 'active');
    if (!target) return;
    setRegistry((prev) => ({
      ...prev,
      authenticatedUserId: userId,
      workspaces: {
        ...prev.workspaces,
        [prev.activeCompanyId]: {
          ...prev.workspaces[prev.activeCompanyId],
          currentUserId: userId,
        },
      },
    }));
    setUnlockedPages(new Set());
    if (!canAccessPage(target, activePage)) {
      setActivePage('dashboard');
    }
    if (selectedProjectId && !canAccessProject(target, selectedProjectId)) {
      setSelectedProjectId(null);
      if (activePage === 'project_detail') setActivePage('dashboard');
    }
  };

  const resetDemoData = () => {
    setState((prev) => ({
      ...prev,
      projects: [],
      categories: createDefaultCategories(prev.company.id),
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
    }));
    setUnlockedPages(new Set());
    setSelectedProjectId(null);
    setActivePage('dashboard');
  };

  const restoreWorkspaceBackup = async (backupState: AppState): Promise<ActionResult> => {
    if (
      !backupState ||
      typeof backupState !== 'object' ||
      !backupState.company?.id ||
      !Array.isArray(backupState.users) ||
      !Array.isArray(backupState.projects) ||
      !Array.isArray(backupState.categories) ||
      !Array.isArray(backupState.suppliers) ||
      !Array.isArray(backupState.incomes) ||
      !Array.isArray(backupState.cashTransfers) ||
      !Array.isArray(backupState.expenses) ||
      !Array.isArray(backupState.supplierPayments) ||
      !Array.isArray(backupState.auditLogs)
    ) {
      return { ok: false, error: 'Invalid backup file structure.' };
    }

    if (backupState.company.id !== state.company.id) {
      return {
        ok: false,
        error: 'This backup belongs to a different company account and cannot be restored here.',
      };
    }

    const normalized = normalizeWorkspaceState(backupState);
    const activeUserId = registry.authenticatedUserId || state.currentUserId;
    const hasCurrentUser = normalized.users.some(
      (u) => u.id === activeUserId && u.accountStatus === 'active'
    );
    const currentLoggedInUser = state.users.find((u) => u.id === activeUserId);
    const mergedUsers =
      !hasCurrentUser && currentLoggedInUser
        ? [
            ...normalized.users.filter((u) => u.id !== currentLoggedInUser.id),
            { ...currentLoggedInUser, accountStatus: 'active' as const },
          ]
        : normalized.users;

    const restoredState: AppState = {
      ...normalized,
      users: mergedUsers,
      currentUserId: activeUserId,
      auditLogs: [
        makeAudit(normalized, {
          actionType: 'UPDATE',
          moduleName: 'BackupRestore',
          recordId: normalized.company.id,
          summary: `Restored full company backup (${normalized.projects.length} projects, ${normalized.incomes.length} incomes, ${normalized.expenses.length} expenses)`,
        }),
        ...normalized.auditLogs,
      ],
    };

    if (authRole === 'tenant' && sessionToken) {
      const res = await saasService.saveWorkspace(sessionToken, restoredState);
      if (!res.ok) {
        if (res.code === 'SERVICE_SUSPENDED' || res.code === 'SESSION_INVALID') {
          forceClearSession(res.error);
        }
        return { ok: false, error: res.error || 'Failed to save restored backup to cloud.' };
      }
      shouldSyncToCloudRef.current = false;
      setRegistry((prevReg) => ({
        ...prevReg,
        workspaces: {
          ...prevReg.workspaces,
          [prevReg.activeCompanyId]: restoredState,
        },
      }));
    } else {
      setState(() => restoredState);
    }

    setUnlockedPages(new Set());
    setSelectedProjectId(null);
    return { ok: true };
  };

  const nextTx = (prefix: string, counter: number) => {
    const year = new Date().getFullYear();
    return `${prefix}-${year}-${String(counter).padStart(4, '0')}`;
  };

  const makeAudit = (
    prev: AppState,
    entry: Omit<AuditLog, 'id' | 'companyId' | 'userId' | 'userName' | 'timestamp'>
  ): AuditLog => ({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    companyId: prev.company.id,
    userId: currentUser.id,
    userName: currentUser.fullName,
    timestamp: new Date().toISOString(),
    ...entry,
  });

  const createProject: AppContextValue['createProject'] = (data) => {
    if (!hasPermission(currentUser, 'canCreateProject')) {
      return { ok: false, error: 'Permission denied: cannot create projects.' };
    }
    if (state.projects.some((p) => p.code.toLowerCase() === data.code.trim().toLowerCase())) {
      return { ok: false, error: 'Project code already exists.' };
    }
    const id = `proj-${Date.now()}`;
    const newProj: Project = {
      ...data,
      id,
      companyId: state.company.id,
      isArchived: false,
      createdBy: currentUser.id,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      projects: [newProj, ...prev.projects],
      auditLogs: [
        makeAudit(prev, {
          actionType: 'CREATE',
          moduleName: 'Projects',
          recordId: newProj.code,
          projectId: id,
          summary: `Created project ${newProj.name} (${newProj.code})`,
          previousValues: null,
          updatedValues: { name: newProj.name, code: newProj.code, status: newProj.status },
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true, id };
  };

  const updateProject: AppContextValue['updateProject'] = (id, updates, reason) => {
    if (!hasPermission(currentUser, 'canEditProject')) {
      return { ok: false, error: 'Permission denied: cannot edit projects.' };
    }
    const existing = state.projects.find((p) => p.id === id);
    if (!existing) return { ok: false, error: 'Project not found.' };
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === id ? { ...p, ...updates } : p)),
      auditLogs: [
        makeAudit(prev, {
          actionType: 'UPDATE',
          moduleName: 'Projects',
          recordId: existing.code,
          projectId: id,
          summary: `Updated project ${existing.name}`,
          previousValues: { name: existing.name, status: existing.status, budget: existing.budget },
          updatedValues: updates as Record<string, unknown>,
          reason,
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const closeProject: AppContextValue['closeProject'] = (id, actualCompletionDate, notes) => {
    if (!hasPermission(currentUser, 'canCloseProject')) {
      return { ok: false, error: 'Only authorized owners can close a project.' };
    }
    const existing = state.projects.find((p) => p.id === id);
    if (!existing) return { ok: false, error: 'Project not found.' };
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === id
          ? {
              ...p,
              status: 'closed',
              actualCompletionDate,
              closedAt: new Date().toISOString(),
              closedBy: currentUser.id,
              closingNotes: notes,
            }
          : p
      ),
      auditLogs: [
        makeAudit(prev, {
          actionType: 'PROJECT_CLOSE',
          moduleName: 'Project Closing',
          recordId: existing.code,
          projectId: id,
          summary: `Closed project ${existing.name} & locked financial transactions`,
          previousValues: { status: existing.status },
          updatedValues: { status: 'closed', actualCompletionDate },
          reason: notes,
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const reopenProject: AppContextValue['reopenProject'] = (id, reason) => {
    if (!hasPermission(currentUser, 'canCloseProject')) {
      return { ok: false, error: 'Only authorized owners can reopen a closed project.' };
    }
    if (!reason.trim()) return { ok: false, error: 'Reason is mandatory to reopen a project.' };
    const existing = state.projects.find((p) => p.id === id);
    if (!existing) return { ok: false, error: 'Project not found.' };
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === id ? { ...p, status: 'active', reopenReason: reason } : p
      ),
      auditLogs: [
        makeAudit(prev, {
          actionType: 'PROJECT_REOPEN',
          moduleName: 'Project Closing',
          recordId: existing.code,
          projectId: id,
          summary: `Reopened closed project ${existing.name}`,
          previousValues: { status: existing.status },
          updatedValues: { status: 'active' },
          reason,
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const recordIncome: AppContextValue['recordIncome'] = (data) => {
    if (!hasPermission(currentUser, 'canRecordIncome')) {
      return { ok: false, error: 'Permission denied: cannot record income.' };
    }
    const proj = state.projects.find((p) => p.id === data.projectId);
    if (!proj) return { ok: false, error: 'Project not found.' };
    if (proj.status === 'closed') {
      return { ok: false, error: 'Project is closed. Financial transactions are locked.' };
    }
    if (!Number.isFinite(data.amount) || data.amount <= 0) {
      return { ok: false, error: 'Amount must be greater than zero.' };
    }
    const id = `inc-${Date.now()}`;
    setState((prev) => {
      const nextCounter = prev.txCounter + 1;
      const txNumber = nextTx('INC', nextCounter);
      const entry: IncomeEntry = {
        ...data,
        id,
        txNumber,
        companyId: prev.company.id,
        createdBy: currentUser.id,
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        txCounter: nextCounter,
        incomes: [entry, ...prev.incomes],
        auditLogs: [
          makeAudit(prev, {
            actionType: 'CREATE',
            moduleName: 'Income',
            recordId: txNumber,
            projectId: data.projectId,
            summary: `Recorded ${data.category} income Rs. ${data.amount.toLocaleString('en-IN')} from ${data.sourceName}`,
            previousValues: null,
            updatedValues: { amount: data.amount, category: data.category, sourceName: data.sourceName },
          }),
          ...prev.auditLogs,
        ],
      };
    });
    return { ok: true, id };
  };

  const updateIncome: AppContextValue['updateIncome'] = (id, updates, reason) => {
    if (!hasPermission(currentUser, 'canEditIncome')) {
      return { ok: false, error: 'Permission denied: cannot edit income.' };
    }
    const existing = state.incomes.find((i) => i.id === id && !i.isDeleted);
    if (!existing) return { ok: false, error: 'Income record not found.' };
    const proj = state.projects.find((p) => p.id === existing.projectId);
    if (proj?.status === 'closed') return { ok: false, error: 'Project is closed.' };
    if (!reason.trim()) return { ok: false, error: 'Edit reason is mandatory.' };

    setState((prev) => ({
      ...prev,
      incomes: prev.incomes.map((i) =>
        i.id === id ? { ...i, ...updates, updatedAt: new Date().toISOString() } : i
      ),
      auditLogs: [
        makeAudit(prev, {
          actionType: 'UPDATE',
          moduleName: 'Income',
          recordId: existing.txNumber,
          projectId: existing.projectId,
          summary: `Edited income entry ${existing.txNumber}`,
          previousValues: { amount: existing.amount, sourceName: existing.sourceName, category: existing.category },
          updatedValues: updates as Record<string, unknown>,
          reason,
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const softDeleteIncome: AppContextValue['softDeleteIncome'] = (id, reason) => {
    if (!hasPermission(currentUser, 'canDeleteFinancials')) {
      return { ok: false, error: 'Permission denied: cannot delete financial records.' };
    }
    if (!reason.trim()) return { ok: false, error: 'Deletion reason is mandatory.' };
    const existing = state.incomes.find((i) => i.id === id && !i.isDeleted);
    if (!existing) return { ok: false, error: 'Record not found.' };
    const proj = state.projects.find((p) => p.id === existing.projectId);
    if (proj?.status === 'closed') return { ok: false, error: 'Project is closed.' };

    setState((prev) => ({
      ...prev,
      incomes: prev.incomes.map((i) =>
        i.id === id
          ? {
              ...i,
              isDeleted: true,
              deletedAt: new Date().toISOString(),
              deletedBy: currentUser.id,
              deleteReason: reason,
            }
          : i
      ),
      auditLogs: [
        makeAudit(prev, {
          actionType: 'SOFT_DELETE',
          moduleName: 'Income',
          recordId: existing.txNumber,
          projectId: existing.projectId,
          summary: `Soft-deleted income ${existing.txNumber} (Rs. ${existing.amount.toLocaleString('en-IN')})`,
          previousValues: { amount: existing.amount, sourceName: existing.sourceName },
          updatedValues: { isDeleted: true },
          reason,
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const recordCashTransfer: AppContextValue['recordCashTransfer'] = (data) => {
    if (!hasPermission(currentUser, 'canAllocateCash')) {
      return { ok: false, error: 'Permission denied: cannot allocate or transfer cash.' };
    }
    const validation = validateCashTransfer(state, {
      ...data,
      allowNegativeCash: false,
    });
    if (!validation.valid) {
      return { ok: false, error: validation.errorMessage };
    }
    const id = `trf-${Date.now()}`;
    setState((prev) => {
      const nextCounter = prev.txCounter + 1;
      const txNumber = nextTx('TRF', nextCounter);
      const entry: CashTransfer = {
        ...data,
        id,
        txNumber,
        companyId: prev.company.id,
        createdBy: currentUser.id,
        createdAt: new Date().toISOString(),
      };
      const fromLabel =
        data.fromAccountType === 'PROJECT_POOL'
          ? 'Project Pool'
          : prev.users.find((u) => u.id === data.fromUserId)?.fullName || 'User';
      const toLabel =
        data.toAccountType === 'PROJECT_POOL'
          ? 'Project Pool'
          : prev.users.find((u) => u.id === data.toUserId)?.fullName || 'User';

      return {
        ...prev,
        txCounter: nextCounter,
        cashTransfers: [entry, ...prev.cashTransfers],
        auditLogs: [
          makeAudit(prev, {
            actionType: data.fromAccountType === 'PROJECT_POOL' ? 'CASH_ALLOCATE' : 'CASH_TRANSFER',
            moduleName: 'User Cash',
            recordId: txNumber,
            projectId: data.projectId,
            summary: `Transferred Rs. ${data.amount.toLocaleString('en-IN')} from ${fromLabel} to ${toLabel}`,
            previousValues: null,
            updatedValues: { from: fromLabel, to: toLabel, amount: data.amount },
          }),
          ...prev.auditLogs,
        ],
      };
    });
    return { ok: true, id };
  };

  const softDeleteCashTransfer: AppContextValue['softDeleteCashTransfer'] = (id, reason) => {
    if (!hasPermission(currentUser, 'canDeleteFinancials')) {
      return { ok: false, error: 'Permission denied.' };
    }
    if (!reason.trim()) return { ok: false, error: 'Reason is mandatory.' };
    const existing = state.cashTransfers.find((t) => t.id === id && !t.isDeleted);
    if (!existing) return { ok: false, error: 'Transfer not found.' };
    setState((prev) => ({
      ...prev,
      cashTransfers: prev.cashTransfers.map((t) =>
        t.id === id
          ? {
              ...t,
              isDeleted: true,
              deletedAt: new Date().toISOString(),
              deletedBy: currentUser.id,
              deleteReason: reason,
            }
          : t
      ),
      auditLogs: [
        makeAudit(prev, {
          actionType: 'SOFT_DELETE',
          moduleName: 'User Cash',
          recordId: existing.txNumber,
          projectId: existing.projectId,
          summary: `Soft-deleted cash transfer ${existing.txNumber}`,
          previousValues: { amount: existing.amount },
          updatedValues: { isDeleted: true },
          reason,
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const recordExpense: AppContextValue['recordExpense'] = (data) => {
    if (!hasPermission(currentUser, 'canRecordExpense')) {
      return { ok: false, error: 'Permission denied: cannot record expenses.' };
    }
    if (data.invoiceNumber.trim()) {
      const dup = state.expenses.find(
        (e) =>
          !e.isDeleted &&
          e.projectId === data.projectId &&
          e.invoiceNumber.trim().toLowerCase() === data.invoiceNumber.trim().toLowerCase() &&
          e.amount === data.amount &&
          e.date === data.date
      );
      if (dup) {
        return {
          ok: false,
          error: `Duplicate entry prevented: Invoice ${data.invoiceNumber} with identical amount & date already exists (${dup.txNumber}).`,
        };
      }
    }

    const validation = validateExpenseTransaction(state, {
      projectId: data.projectId,
      amount: data.amount,
      paymentType: data.paymentType,
      paymentSource: data.paymentSource,
      paidByUserId: data.paidByUserId,
      supplierId: data.supplierId,
      allowNegativeCash: false,
    });
    if (!validation.valid) {
      return { ok: false, error: validation.errorMessage };
    }

    const id = `exp-${Date.now()}`;
    setState((prev) => {
      const nextCounter = prev.txCounter + 1;
      const txNumber = nextTx('EXP', nextCounter);
      const entry: Expense = {
        ...data,
        id,
        txNumber,
        companyId: prev.company.id,
        createdBy: currentUser.id,
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        txCounter: nextCounter,
        expenses: [entry, ...prev.expenses],
        auditLogs: [
          makeAudit(prev, {
            actionType: 'CREATE',
            moduleName: 'Expenses',
            recordId: txNumber,
            projectId: data.projectId,
            summary: `Recorded ${data.paymentType} expense Rs. ${data.amount.toLocaleString('en-IN')} (${data.description})`,
            previousValues: null,
            updatedValues: {
              amount: data.amount,
              paymentType: data.paymentType,
              paymentSource: data.paymentSource,
              paidByUserId: data.paidByUserId,
              supplierId: data.supplierId,
            },
          }),
          ...prev.auditLogs,
        ],
      };
    });
    return { ok: true, id };
  };

  const updateExpense: AppContextValue['updateExpense'] = (id, updates, reason) => {
    if (!hasPermission(currentUser, 'canEditExpense')) {
      return { ok: false, error: 'Permission denied: cannot edit expenses.' };
    }
    if (!reason.trim()) return { ok: false, error: 'Edit reason is mandatory.' };
    const existing = state.expenses.find((e) => e.id === id && !e.isDeleted);
    if (!existing) return { ok: false, error: 'Expense not found.' };

    const merged = { ...existing, ...updates };
    const validation = validateExpenseTransaction(state, {
      projectId: merged.projectId,
      amount: merged.amount,
      paymentType: merged.paymentType,
      paymentSource: merged.paymentSource,
      paidByUserId: merged.paidByUserId,
      supplierId: merged.supplierId,
      editingExpenseId: id,
    });
    if (!validation.valid) return { ok: false, error: validation.errorMessage };

    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) =>
        e.id === id ? { ...merged, editReason: reason, updatedAt: new Date().toISOString() } : e
      ),
      auditLogs: [
        makeAudit(prev, {
          actionType: 'UPDATE',
          moduleName: 'Expenses',
          recordId: existing.txNumber,
          projectId: existing.projectId,
          summary: `Edited expense ${existing.txNumber}`,
          previousValues: {
            amount: existing.amount,
            description: existing.description,
            paymentType: existing.paymentType,
          },
          updatedValues: updates as Record<string, unknown>,
          reason,
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const softDeleteExpense: AppContextValue['softDeleteExpense'] = (id, reason) => {
    if (!hasPermission(currentUser, 'canDeleteFinancials')) {
      return { ok: false, error: 'Permission denied: cannot delete financial records.' };
    }
    if (!reason.trim()) return { ok: false, error: 'Deletion reason is mandatory.' };
    const existing = state.expenses.find((e) => e.id === id && !e.isDeleted);
    if (!existing) return { ok: false, error: 'Expense not found.' };
    const proj = state.projects.find((p) => p.id === existing.projectId);
    if (proj?.status === 'closed') return { ok: false, error: 'Project is closed.' };

    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) =>
        e.id === id
          ? {
              ...e,
              isDeleted: true,
              deletedAt: new Date().toISOString(),
              deletedBy: currentUser.id,
              deleteReason: reason,
            }
          : e
      ),
      auditLogs: [
        makeAudit(prev, {
          actionType: 'SOFT_DELETE',
          moduleName: 'Expenses',
          recordId: existing.txNumber,
          projectId: existing.projectId,
          summary: `Soft-deleted expense ${existing.txNumber} (Rs. ${existing.amount.toLocaleString('en-IN')})`,
          previousValues: { amount: existing.amount, description: existing.description },
          updatedValues: { isDeleted: true },
          reason,
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const reverseExpense: AppContextValue['reverseExpense'] = (id, reason) => {
    if (!hasPermission(currentUser, 'canEditExpense')) {
      return { ok: false, error: 'Permission denied.' };
    }
    if (!reason.trim()) return { ok: false, error: 'Reversal reason is mandatory.' };
    const existing = state.expenses.find((e) => e.id === id && !e.isDeleted);
    if (!existing) return { ok: false, error: 'Expense not found.' };
    const proj = state.projects.find((p) => p.id === existing.projectId);
    if (proj?.status === 'closed') return { ok: false, error: 'Project is closed.' };

    setState((prev) => {
      const nextCounter = prev.txCounter + 1;
      const revTx = nextTx('ADJ', nextCounter);
      const reversalEntry: Expense = {
        ...existing,
        id: `exp-rev-${Date.now()}`,
        txNumber: revTx,
        amount: -existing.amount,
        description: `[REVERSAL of ${existing.txNumber}] ${existing.description}`,
        notes: `Authorized reversal reason: ${reason}`,
        reversalOfId: existing.id,
        createdBy: currentUser.id,
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        txCounter: nextCounter,
        expenses: [reversalEntry, ...prev.expenses],
        auditLogs: [
          makeAudit(prev, {
            actionType: 'REVERSAL',
            moduleName: 'Expenses',
            recordId: revTx,
            projectId: existing.projectId,
            summary: `Created adjustment reversal ${revTx} for ${existing.txNumber}`,
            previousValues: { originalTx: existing.txNumber, amount: existing.amount },
            updatedValues: { reversalTx: revTx, amount: -existing.amount },
            reason,
          }),
          ...prev.auditLogs,
        ],
      };
    });
    return { ok: true };
  };

  const createSupplier: AppContextValue['createSupplier'] = (data) => {
    if (!hasPermission(currentUser, 'canManageSuppliers')) {
      return { ok: false, error: 'Permission denied: cannot manage suppliers.' };
    }
    const id = `sup-${Date.now()}`;
    const supplier: Supplier = {
      ...data,
      id,
      companyId: state.company.id,
      createdBy: currentUser.id,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      suppliers: [supplier, ...prev.suppliers],
      auditLogs: [
        makeAudit(prev, {
          actionType: 'CREATE',
          moduleName: 'Suppliers',
          recordId: supplier.name,
          summary: `Added new supplier ${supplier.name} (${supplier.businessCategory})`,
          previousValues: null,
          updatedValues: { name: supplier.name, openingBalance: supplier.openingBalance },
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true, id };
  };

  const updateSupplier: AppContextValue['updateSupplier'] = (id, updates) => {
    if (!hasPermission(currentUser, 'canManageSuppliers')) {
      return { ok: false, error: 'Permission denied.' };
    }
    const existing = state.suppliers.find((s) => s.id === id);
    if (!existing) return { ok: false, error: 'Supplier not found.' };
    setState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((s) => (s.id === id ? { ...s, ...updates } : s)),
      auditLogs: [
        makeAudit(prev, {
          actionType: 'UPDATE',
          moduleName: 'Suppliers',
          recordId: existing.name,
          summary: `Updated supplier details for ${existing.name}`,
          previousValues: { name: existing.name, phone: existing.phone, openingBalance: existing.openingBalance },
          updatedValues: updates as Record<string, unknown>,
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const softDeleteSupplier: AppContextValue['softDeleteSupplier'] = (id, reason) => {
    if (!hasPermission(currentUser, 'canManageSuppliers')) {
      return { ok: false, error: 'Permission denied.' };
    }
    if (!reason.trim()) return { ok: false, error: 'Deletion reason is mandatory.' };
    const existing = state.suppliers.find((s) => s.id === id && !s.isDeleted);
    if (!existing) return { ok: false, error: 'Supplier not found.' };
    setState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((s) =>
        s.id === id
          ? {
              ...s,
              isDeleted: true,
              deletedAt: new Date().toISOString(),
              deletedBy: currentUser.id,
              deleteReason: reason,
            }
          : s
      ),
      auditLogs: [
        makeAudit(prev, {
          actionType: 'SOFT_DELETE',
          moduleName: 'Suppliers',
          recordId: existing.name,
          summary: `Soft-deleted supplier ${existing.name}`,
          previousValues: { name: existing.name, businessCategory: existing.businessCategory },
          updatedValues: { isDeleted: true },
          reason,
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const recordSupplierPayment: AppContextValue['recordSupplierPayment'] = (data) => {
    if (!hasPermission(currentUser, 'canPaySuppliers')) {
      return { ok: false, error: 'Permission denied: cannot record supplier payments.' };
    }
    const validation = validateSupplierPayment(state, {
      projectId: data.projectId,
      supplierId: data.supplierId,
      amount: data.amount,
      paymentSource: data.paymentSource,
      paidByUserId: data.paidByUserId,
    });
    if (!validation.valid) return { ok: false, error: validation.errorMessage };

    const id = `spay-${Date.now()}`;
    setState((prev) => {
      const nextCounter = prev.txCounter + 1;
      const txNumber = nextTx('PAY', nextCounter);
      const entry: SupplierPayment = {
        ...data,
        id,
        txNumber,
        companyId: prev.company.id,
        createdBy: currentUser.id,
        createdAt: new Date().toISOString(),
      };
      const supName = prev.suppliers.find((s) => s.id === data.supplierId)?.name || 'Supplier';
      return {
        ...prev,
        txCounter: nextCounter,
        supplierPayments: [entry, ...prev.supplierPayments],
        auditLogs: [
          makeAudit(prev, {
            actionType: 'SUPPLIER_PAYMENT',
            moduleName: 'Suppliers',
            recordId: txNumber,
            projectId: data.projectId,
            summary: `Paid Rs. ${data.amount.toLocaleString('en-IN')} to ${supName} (reduces payable without duplicate expense)`,
            previousValues: null,
            updatedValues: { amount: data.amount, paymentSource: data.paymentSource, supplier: supName },
          }),
          ...prev.auditLogs,
        ],
      };
    });
    return { ok: true, id };
  };

  const softDeleteSupplierPayment: AppContextValue['softDeleteSupplierPayment'] = (id, reason) => {
    if (!hasPermission(currentUser, 'canDeleteFinancials')) {
      return { ok: false, error: 'Permission denied.' };
    }
    if (!reason.trim()) return { ok: false, error: 'Reason is mandatory.' };
    const existing = state.supplierPayments.find((sp) => sp.id === id && !sp.isDeleted);
    if (!existing) return { ok: false, error: 'Payment not found.' };
    setState((prev) => ({
      ...prev,
      supplierPayments: prev.supplierPayments.map((sp) =>
        sp.id === id
          ? {
              ...sp,
              isDeleted: true,
              deletedAt: new Date().toISOString(),
              deletedBy: currentUser.id,
              deleteReason: reason,
            }
          : sp
      ),
      auditLogs: [
        makeAudit(prev, {
          actionType: 'SOFT_DELETE',
          moduleName: 'Suppliers',
          recordId: existing.txNumber,
          projectId: existing.projectId,
          summary: `Soft-deleted supplier payment ${existing.txNumber}`,
          previousValues: { amount: existing.amount },
          updatedValues: { isDeleted: true },
          reason,
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const createEmployee: AppContextValue['createEmployee'] = (data) => {
    if (!hasPermission(currentUser, 'canRecordExpense') && !hasPermission(currentUser, 'canManageUsers')) {
      return { ok: false, error: 'Permission denied: cannot add employees.' };
    }
    const fullName = data.fullName.trim();
    const cnic = data.cnic.trim();
    if (!fullName || !cnic) {
      return { ok: false, error: 'Employee name and CNIC are required.' };
    }
    if (!Number.isFinite(data.monthlySalary) || data.monthlySalary <= 0) {
      return { ok: false, error: 'Monthly salary must be greater than zero.' };
    }
    const normCnic = cnic.replace(/\s+/g, '').toLowerCase();
    const dup = (state.employees || []).find(
      (e) => e.cnic.replace(/\s+/g, '').toLowerCase() === normCnic
    );
    if (dup) {
      return { ok: false, error: `An employee with CNIC ${cnic} already exists (${dup.fullName}).` };
    }
    const id = `emp-${Date.now()}`;
    const employee: Employee = {
      ...data,
      fullName,
      cnic,
      designation: data.designation.trim(),
      phone: data.phone.trim(),
      id,
      companyId: state.company.id,
      createdBy: currentUser.id,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      employees: [employee, ...(prev.employees || [])],
      auditLogs: [
        makeAudit(prev, {
          actionType: 'CREATE',
          moduleName: 'Salary Account',
          recordId: employee.cnic,
          summary: `Added employee ${employee.fullName} (CNIC: ${employee.cnic}, Monthly Salary: Rs. ${employee.monthlySalary.toLocaleString('en-IN')})`,
          previousValues: null,
          updatedValues: { fullName: employee.fullName, cnic: employee.cnic, monthlySalary: employee.monthlySalary },
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true, id };
  };

  const updateEmployee: AppContextValue['updateEmployee'] = (id, updates) => {
    if (!hasPermission(currentUser, 'canRecordExpense') && !hasPermission(currentUser, 'canManageUsers')) {
      return { ok: false, error: 'Permission denied: cannot update employees.' };
    }
    const existing = (state.employees || []).find((e) => e.id === id);
    if (!existing) return { ok: false, error: 'Employee not found.' };
    if (updates.monthlySalary !== undefined && (!Number.isFinite(updates.monthlySalary) || updates.monthlySalary <= 0)) {
      return { ok: false, error: 'Monthly salary must be greater than zero.' };
    }
    if (updates.cnic !== undefined) {
      const norm = updates.cnic.trim().replace(/\s+/g, '').toLowerCase();
      if (!norm) return { ok: false, error: 'CNIC is required.' };
      const dup = (state.employees || []).find(
        (e) => e.id !== id && e.cnic.replace(/\s+/g, '').toLowerCase() === norm
      );
      if (dup) {
        return { ok: false, error: `Another employee already uses CNIC ${updates.cnic}.` };
      }
    }
    setState((prev) => ({
      ...prev,
      employees: (prev.employees || []).map((e) => (e.id === id ? { ...e, ...updates } : e)),
      auditLogs: [
        makeAudit(prev, {
          actionType: 'UPDATE',
          moduleName: 'Salary Account',
          recordId: existing.cnic,
          summary: `Updated employee ${updates.fullName || existing.fullName}`,
          previousValues: { monthlySalary: existing.monthlySalary, status: existing.status },
          updatedValues: updates as Record<string, unknown>,
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const recordSalaryPayment: AppContextValue['recordSalaryPayment'] = (data) => {
    if (!hasPermission(currentUser, 'canRecordExpense')) {
      return { ok: false, error: 'Permission denied: cannot record salary payments.' };
    }
    const employee = (state.employees || []).find((e) => e.id === data.employeeId);
    if (!employee) return { ok: false, error: 'Employee not found.' };
    if (!data.salaryMonth) return { ok: false, error: 'Salary month is required.' };
    if (!Number.isFinite(data.amount) || data.amount <= 0) {
      return { ok: false, error: 'Salary amount must be greater than zero.' };
    }
    const alreadyPaid = (state.salaryPayments || []).find(
      (sp) => !sp.isDeleted && sp.employeeId === data.employeeId && sp.salaryMonth === data.salaryMonth
    );
    if (alreadyPaid) {
      return {
        ok: false,
        error: `${employee.fullName} has already received salary for ${data.salaryMonth} (${alreadyPaid.txNumber}).`,
      };
    }

    const effectiveSource = data.paymentSource || 'COMPANY_CASH';
    const effectiveUserId = effectiveSource === 'USER_CASH' ? data.paidByUserId : undefined;
    const validation = validateSalaryPayment(state, {
      amount: data.amount,
      paymentSource: effectiveSource,
      paidByUserId: effectiveUserId,
      allowNegativeCash: false,
    });
    if (!validation.valid) {
      return { ok: false, error: validation.errorMessage };
    }

    const payerUser = effectiveUserId
      ? state.users.find((u) => u.id === effectiveUserId)
      : undefined;
    const sourceLabel =
      effectiveSource === 'USER_CASH'
        ? `User Cash (${payerUser?.fullName || 'Unknown User'})`
        : 'Company Cash';

    const id = `sal-${Date.now()}`;
    setState((prev) => {
      const nextCounter = prev.txCounter + 1;
      const txNumber = nextTx('SAL', nextCounter);
      const entry: SalaryPayment = {
        ...data,
        paymentSource: effectiveSource,
        paidByUserId: effectiveUserId,
        id,
        txNumber,
        companyId: prev.company.id,
        createdBy: currentUser.id,
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        txCounter: nextCounter,
        salaryPayments: [entry, ...(prev.salaryPayments || [])],
        auditLogs: [
          makeAudit(prev, {
            actionType: 'CREATE',
            moduleName: 'Salary Account',
            recordId: txNumber,
            summary: `Paid ${data.salaryMonth} salary Rs. ${data.amount.toLocaleString('en-IN')} to ${employee.fullName} (CNIC: ${employee.cnic}) via ${sourceLabel}`,
            previousValues: null,
            updatedValues: {
              employeeId: employee.id,
              salaryMonth: data.salaryMonth,
              amount: data.amount,
              paymentSource: effectiveSource,
              paidByUserId: effectiveUserId,
            },
          }),
          ...prev.auditLogs,
        ],
      };
    });
    return { ok: true, id };
  };

  const softDeleteSalaryPayment: AppContextValue['softDeleteSalaryPayment'] = (id, reason) => {
    if (!hasPermission(currentUser, 'canDeleteFinancials')) {
      return { ok: false, error: 'Permission denied: cannot delete salary records.' };
    }
    if (!reason.trim()) return { ok: false, error: 'Deletion reason is mandatory.' };
    const existing = (state.salaryPayments || []).find((sp) => sp.id === id && !sp.isDeleted);
    if (!existing) return { ok: false, error: 'Salary record not found.' };
    setState((prev) => ({
      ...prev,
      salaryPayments: (prev.salaryPayments || []).map((sp) =>
        sp.id === id
          ? {
              ...sp,
              isDeleted: true,
              deletedAt: new Date().toISOString(),
              deletedBy: currentUser.id,
              deleteReason: reason,
            }
          : sp
      ),
      auditLogs: [
        makeAudit(prev, {
          actionType: 'SOFT_DELETE',
          moduleName: 'Salary Account',
          recordId: existing.txNumber,
          summary: `Soft-deleted salary payment ${existing.txNumber} (Rs. ${existing.amount.toLocaleString('en-IN')})`,
          previousValues: { amount: existing.amount, salaryMonth: existing.salaryMonth },
          updatedValues: { isDeleted: true },
          reason,
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const createCompanyAsset: AppContextValue['createCompanyAsset'] = (data) => {
    if (!hasPermission(currentUser, 'canRecordExpense')) {
      return { ok: false, error: 'Permission denied: cannot record company assets.' };
    }
    if (!data.name.trim()) return { ok: false, error: 'Asset name is required.' };
    if (!Number.isFinite(data.quantity) || data.quantity <= 0) {
      return { ok: false, error: 'Quantity must be at least 1.' };
    }
    const effectiveUserId = data.paymentSource === 'USER_CASH' ? data.paidByUserId : undefined;
    const validation = validateAssetPurchase(state, {
      amount: data.amount,
      paymentSource: data.paymentSource,
      paidByUserId: effectiveUserId,
      allowNegativeCash: hasPermission(currentUser, 'canAllowNegativeCash'),
    });
    if (!validation.valid) {
      return { ok: false, error: validation.errorMessage };
    }

    const payerUser = effectiveUserId
      ? state.users.find((u) => u.id === effectiveUserId)
      : undefined;
    const sourceLabel =
      data.paymentSource === 'USER_CASH'
        ? `User Cash (${payerUser?.fullName || 'Unknown User'})`
        : data.paymentSource === 'COMPANY_CASH'
        ? 'Company Pool Cash'
        : 'Existing Asset (No Cash Deducted)';

    const id = `ast-${Date.now()}`;
    setState((prev) => {
      const nextCounter = prev.txCounter + 1;
      const txNumber = nextTx('AST', nextCounter);
      const entry: CompanyAsset = {
        ...data,
        name: data.name.trim(),
        serialNumber: data.serialNumber.trim(),
        location: data.location.trim(),
        notes: data.notes.trim(),
        paidByUserId: effectiveUserId,
        id,
        txNumber,
        companyId: prev.company.id,
        createdBy: currentUser.id,
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        txCounter: nextCounter,
        companyAssets: [entry, ...(prev.companyAssets || [])],
        auditLogs: [
          makeAudit(prev, {
            actionType: 'CREATE',
            moduleName: 'Company Assets',
            recordId: txNumber,
            summary: `Added asset "${entry.name}" (${entry.category}, Qty ${entry.quantity}) — Rs. ${entry.amount.toLocaleString('en-IN')} via ${sourceLabel}`,
            previousValues: null,
            updatedValues: {
              name: entry.name,
              category: entry.category,
              quantity: entry.quantity,
              amount: entry.amount,
              paymentSource: entry.paymentSource,
              paidByUserId: effectiveUserId,
              status: entry.status,
            },
          }),
          ...prev.auditLogs,
        ],
      };
    });
    return { ok: true, id };
  };

  const updateCompanyAsset: AppContextValue['updateCompanyAsset'] = (id, updates) => {
    if (!hasPermission(currentUser, 'canRecordExpense')) {
      return { ok: false, error: 'Permission denied: cannot edit company assets.' };
    }
    const existing = (state.companyAssets || []).find((a) => a.id === id && !a.isDeleted);
    if (!existing) return { ok: false, error: 'Asset not found.' };

    const nextName = updates.name !== undefined ? updates.name.trim() : existing.name;
    if (!nextName) return { ok: false, error: 'Asset name is required.' };
    const nextQty = updates.quantity !== undefined ? updates.quantity : existing.quantity;
    if (!Number.isFinite(nextQty) || nextQty <= 0) {
      return { ok: false, error: 'Quantity must be at least 1.' };
    }
    const nextSource = updates.paymentSource ?? existing.paymentSource;
    const nextAmount = updates.amount !== undefined ? updates.amount : existing.amount;
    const nextUserId = nextSource === 'USER_CASH' ? (updates.paidByUserId ?? existing.paidByUserId) : undefined;

    const validation = validateAssetPurchase(state, {
      amount: nextAmount,
      paymentSource: nextSource,
      paidByUserId: nextUserId,
      allowNegativeCash: hasPermission(currentUser, 'canAllowNegativeCash'),
      editingAssetId: id,
    });
    if (!validation.valid) {
      return { ok: false, error: validation.errorMessage };
    }

    setState((prev) => ({
      ...prev,
      companyAssets: (prev.companyAssets || []).map((a) =>
        a.id === id
          ? {
              ...a,
              ...updates,
              name: nextName,
              quantity: nextQty,
              amount: nextAmount,
              paymentSource: nextSource,
              paidByUserId: nextUserId,
              serialNumber: updates.serialNumber !== undefined ? updates.serialNumber.trim() : a.serialNumber,
              location: updates.location !== undefined ? updates.location.trim() : a.location,
              notes: updates.notes !== undefined ? updates.notes.trim() : a.notes,
              updatedAt: new Date().toISOString(),
            }
          : a
      ),
      auditLogs: [
        makeAudit(prev, {
          actionType: 'UPDATE',
          moduleName: 'Company Assets',
          recordId: existing.txNumber,
          summary: `Updated asset "${nextName}" (${existing.txNumber})`,
          previousValues: {
            name: existing.name,
            amount: existing.amount,
            status: existing.status,
            paymentSource: existing.paymentSource,
          },
          updatedValues: {
            name: nextName,
            amount: nextAmount,
            status: updates.status ?? existing.status,
            paymentSource: nextSource,
          },
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const softDeleteCompanyAsset: AppContextValue['softDeleteCompanyAsset'] = (id, reason) => {
    if (!hasPermission(currentUser, 'canDeleteFinancials')) {
      return { ok: false, error: 'Permission denied: cannot delete company assets.' };
    }
    if (!reason.trim()) return { ok: false, error: 'Deletion reason is mandatory.' };
    const existing = (state.companyAssets || []).find((a) => a.id === id && !a.isDeleted);
    if (!existing) return { ok: false, error: 'Asset not found.' };
    setState((prev) => ({
      ...prev,
      companyAssets: (prev.companyAssets || []).map((a) =>
        a.id === id
          ? {
              ...a,
              isDeleted: true,
              deletedAt: new Date().toISOString(),
              deletedBy: currentUser.id,
              deleteReason: reason,
            }
          : a
      ),
      auditLogs: [
        makeAudit(prev, {
          actionType: 'SOFT_DELETE',
          moduleName: 'Company Assets',
          recordId: existing.txNumber,
          summary: `Soft-deleted asset "${existing.name}" (${existing.txNumber}, Rs. ${existing.amount.toLocaleString('en-IN')})`,
          previousValues: { name: existing.name, amount: existing.amount, paymentSource: existing.paymentSource },
          updatedValues: { isDeleted: true },
          reason,
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const createCategory: AppContextValue['createCategory'] = (data) => {
    if (!hasPermission(currentUser, 'canManageCategories')) {
      return { ok: false, error: 'Permission denied: cannot manage categories.' };
    }
    if (state.categories.some((c) => c.name.toLowerCase() === data.name.trim().toLowerCase())) {
      return { ok: false, error: 'Category already exists.' };
    }
    const id = `cat-${Date.now()}`;
    const cat: ExpenseCategory = {
      ...data,
      id,
      companyId: state.company.id,
      isDefault: false,
    };
    setState((prev) => ({
      ...prev,
      categories: [...prev.categories, cat],
      auditLogs: [
        makeAudit(prev, {
          actionType: 'CREATE',
          moduleName: 'Categories',
          recordId: cat.name,
          summary: `Added expense category ${cat.name}`,
          previousValues: null,
          updatedValues: { name: cat.name, nameUr: cat.nameUr },
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true, id };
  };

  const updateCategory: AppContextValue['updateCategory'] = (id, updates) => {
    if (!hasPermission(currentUser, 'canManageCategories')) {
      return { ok: false, error: 'Permission denied.' };
    }
    const existing = state.categories.find((c) => c.id === id);
    if (!existing) return { ok: false, error: 'Category not found.' };
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) => (c.id === id ? { ...c, ...updates } : c)),
      auditLogs: [
        makeAudit(prev, {
          actionType: 'UPDATE',
          moduleName: 'Categories',
          recordId: existing.name,
          summary: `Updated category ${existing.name}`,
          previousValues: { name: existing.name, isActive: existing.isActive },
          updatedValues: updates as Record<string, unknown>,
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const createUser: AppContextValue['createUser'] = async (data) => {
    if (!hasPermission(currentUser, 'canManageUsers')) {
      return { ok: false, error: 'Permission denied: cannot manage users.' };
    }
    const cleanUsername = data.username.trim().toLowerCase();
    if (!cleanUsername) {
      return { ok: false, error: 'Username is required.' };
    }
    if (state.users.some((u) => u.username.toLowerCase() === cleanUsername)) {
      return { ok: false, error: 'Username already exists.' };
    }
    if (sessionToken) {
      const available = await saasService.checkUsernameAvailable(sessionToken, cleanUsername);
      if (!available) {
        return { ok: false, error: 'Username is already taken. Choose another username.' };
      }
    }
    const passwordHash = await hashSecret(data.plainPassword || '123456');
    const id = `usr-${Date.now()}`;
    const { plainPassword: _, ...rest } = data;
    const newUser: User = {
      ...rest,
      username: cleanUsername,
      id,
      companyId: state.company.id,
      passwordHash,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
      auditLogs: [
        makeAudit(prev, {
          actionType: 'CREATE',
          moduleName: 'Users',
          recordId: newUser.username,
          summary: `Created user ${newUser.fullName} (${newUser.role})`,
          previousValues: null,
          updatedValues: { username: newUser.username, role: newUser.role },
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true, id };
  };

  const updateUser: AppContextValue['updateUser'] = async (id, updates) => {
    if (!hasPermission(currentUser, 'canManageUsers')) {
      return { ok: false, error: 'Permission denied: cannot update users.' };
    }
    const existing = state.users.find((u) => u.id === id);
    if (!existing) return { ok: false, error: 'User not found.' };
    const { plainPassword, ...rest } = updates;
    const passwordHash = plainPassword ? await hashSecret(plainPassword) : existing.passwordHash;
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === id ? { ...u, ...rest, passwordHash } : u)),
      auditLogs: [
        makeAudit(prev, {
          actionType: 'SECURITY_CHANGE',
          moduleName: 'Users & Permissions',
          recordId: existing.username,
          summary: `Updated user profile/permissions for ${existing.fullName}`,
          previousValues: { role: existing.role, status: existing.accountStatus },
          updatedValues: { role: rest.role || existing.role, status: rest.accountStatus || existing.accountStatus },
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const updatePageSecurity: AppContextValue['updatePageSecurity'] = async (
    pageKey,
    isProtected,
    newPassword
  ) => {
    if (currentUser.role !== 'owner' && !hasPermission(currentUser, 'canManageUsers')) {
      return { ok: false, error: 'Only authorized owners/admins can configure page passwords.' };
    }
    const existingCfg = state.pageSecurity[pageKey];
    const passwordHash = newPassword
      ? await hashSecret(newPassword)
      : existingCfg?.passwordHash || '';
    setState((prev) => ({
      ...prev,
      pageSecurity: {
        ...prev.pageSecurity,
        [pageKey]: {
          pageKey,
          isPasswordProtected: isProtected,
          passwordHash,
        },
      },
      auditLogs: [
        makeAudit(prev, {
          actionType: 'SECURITY_CHANGE',
          moduleName: 'Page Security',
          recordId: pageKey,
          summary: `${isProtected ? 'Enabled' : 'Disabled'} password protection for ${pageKey}`,
          previousValues: { isPasswordProtected: existingCfg?.isPasswordProtected },
          updatedValues: { isPasswordProtected: isProtected },
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  const updateCompanySettings: AppContextValue['updateCompanySettings'] = (updates) => {
    if (currentUser.role !== 'owner' && !hasPermission(currentUser, 'canManageUsers')) {
      return { ok: false, error: 'Permission denied.' };
    }
    setState((prev) => ({
      ...prev,
      company: { ...prev.company, ...updates },
      auditLogs: [
        makeAudit(prev, {
          actionType: 'UPDATE',
          moduleName: 'Company Settings',
          recordId: prev.company.id,
          summary: 'Updated company profile details',
          previousValues: { name: prev.company.name },
          updatedValues: updates as Record<string, unknown>,
        }),
        ...prev.auditLogs,
      ],
    }));
    return { ok: true };
  };

  return (
    <AppContext.Provider
      value={{
        state,
        companies,
        isAuthenticated,
        authChecking,
        authRole,
        superAdmin,
        sessionToken,
        suspendedNotice,
        clearSuspendedNotice,
        updateSuperAdminUsername,
        lang,
        setLang,
        currentUser,
        activePage,
        selectedProjectId,
        unlockedPages,
        navigate,
        unlockPage,
        lockAllProtectedPages,
        login,
        logout,
        registerCompany,
        switchCompany,
        switchUser,
        resetDemoData,
        restoreWorkspaceBackup,
        printModalData,
        openPrintReport: setPrintModalData,
        closePrintReport: () => setPrintModalData(null),
        createProject,
        updateProject,
        closeProject,
        reopenProject,
        recordIncome,
        updateIncome,
        softDeleteIncome,
        recordCashTransfer,
        softDeleteCashTransfer,
        recordExpense,
        updateExpense,
        softDeleteExpense,
        reverseExpense,
        createSupplier,
        updateSupplier,
        softDeleteSupplier,
        recordSupplierPayment,
        softDeleteSupplierPayment,
        createCategory,
        updateCategory,
        createEmployee,
        updateEmployee,
        recordSalaryPayment,
        softDeleteSalaryPayment,
        createCompanyAsset,
        updateCompanyAsset,
        softDeleteCompanyAsset,
        createUser,
        updateUser,
        updatePageSecurity,
        updateCompanySettings,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
