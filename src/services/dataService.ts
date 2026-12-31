import { AppState, Language } from '../types';
import { createCleanInitialState } from './seedData';
import { hashSecretSyncFallback } from '../utils/security';

/**
 * Cloud-only workspace normalizer.
 * Zero company or accounting data is persisted in browser localStorage.
 */
export interface TenantRegistry {
  activeCompanyId: string;
  workspaces: Record<string, AppState>;
  authenticatedUserId: string | null;
}

const LANG_SESSION_KEY = 'buildledger_pk_lang_session_v1';

export function normalizeWorkspaceState(ws: AppState): AppState {
  return {
    ...ws,
    employees: ws.employees || [],
    salaryPayments: ws.salaryPayments || [],
    companyAssets: ws.companyAssets || [],
    pageSecurity: {
      ...ws.pageSecurity,
      salary_account: ws.pageSecurity?.salary_account || {
        pageKey: 'salary_account',
        isPasswordProtected: false,
        passwordHash: hashSecretSyncFallback('1234'),
      },
      company_assets: ws.pageSecurity?.company_assets || {
        pageKey: 'company_assets',
        isPasswordProtected: false,
        passwordHash: hashSecretSyncFallback('1234'),
      },
    },
  };
}

export const dataService = {
  loadRegistry(): TenantRegistry {
    const clean = createCleanInitialState();
    return {
      activeCompanyId: clean.company.id,
      workspaces: { [clean.company.id]: clean },
      authenticatedUserId: null,
    };
  },

  saveRegistry(_registry: TenantRegistry): void {
    // Intentionally a no-op: all persistence is handled in Supabase cloud.
  },

  loadLanguage(): Language {
    try {
      const saved = sessionStorage.getItem(LANG_SESSION_KEY);
      if (saved === 'ur' || saved === 'ar' || saved === 'en') return saved;
      return 'en';
    } catch {
      return 'en';
    }
  },

  saveLanguage(lang: Language): void {
    try {
      sessionStorage.setItem(LANG_SESSION_KEY, lang);
    } catch {
      // ignore storage issues
    }
  },

  clearAllData(): TenantRegistry {
    const clean = createCleanInitialState();
    return {
      activeCompanyId: clean.company.id,
      workspaces: { [clean.company.id]: clean },
      authenticatedUserId: clean.currentUserId,
    };
  },
};
