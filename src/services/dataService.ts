import { AppState } from '../types';
import { createCleanInitialState } from './seedData';
import { hashSecretSyncFallback } from '../utils/security';

/**
 * Multi-Tenant Workspace Registry & Data Service Abstraction.
 * Currently backed by localStorage; structured so Phase 3-4 Supabase REST/RPC
 * calls can replace load/save methods without modifying UI components.
 */
export interface TenantRegistry {
  activeCompanyId: string;
  workspaces: Record<string, AppState>;
  authenticatedUserId: string | null;
}

const REGISTRY_KEY = 'buildledger_pk_saas_registry_v2';
const LANG_KEY = 'buildledger_pk_lang_v2';

export const dataService = {
  loadRegistry(): TenantRegistry {
    try {
      const raw = localStorage.getItem(REGISTRY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as TenantRegistry;
        if (
          parsed &&
          parsed.activeCompanyId &&
          parsed.workspaces &&
          parsed.workspaces[parsed.activeCompanyId]
        ) {
          const normalizedWorkspaces: Record<string, AppState> = {};
          Object.entries(parsed.workspaces).forEach(([cid, ws]) => {
            normalizedWorkspaces[cid] = {
              ...ws,
              employees: ws.employees || [],
              salaryPayments: ws.salaryPayments || [],
              pageSecurity: {
                ...ws.pageSecurity,
                salary_account: ws.pageSecurity?.salary_account || {
                  pageKey: 'salary_account',
                  isPasswordProtected: false,
                  passwordHash: hashSecretSyncFallback('1234'),
                },
              },
            };
          });
          return {
            ...parsed,
            workspaces: normalizedWorkspaces,
          };
        }
      }
    } catch {
      // ignore corrupted local storage and initialize clean workspace
    }

    const clean = createCleanInitialState();
    return {
      activeCompanyId: clean.company.id,
      workspaces: { [clean.company.id]: clean },
      authenticatedUserId: null,
    };
  },

  saveRegistry(registry: TenantRegistry): void {
    localStorage.setItem(REGISTRY_KEY, JSON.stringify(registry));
  },

  loadLanguage(): 'en' | 'ur' {
    return localStorage.getItem(LANG_KEY) === 'ur' ? 'ur' : 'en';
  },

  saveLanguage(lang: 'en' | 'ur'): void {
    localStorage.setItem(LANG_KEY, lang);
  },

  clearAllData(): TenantRegistry {
    localStorage.removeItem(REGISTRY_KEY);
    // Also clean any old v1 keys if present
    localStorage.removeItem('buildledger_pk_state_v1');
    const clean = createCleanInitialState();
    const fresh: TenantRegistry = {
      activeCompanyId: clean.company.id,
      workspaces: { [clean.company.id]: clean },
      authenticatedUserId: clean.currentUserId,
    };
    this.saveRegistry(fresh);
    return fresh;
  },
};
