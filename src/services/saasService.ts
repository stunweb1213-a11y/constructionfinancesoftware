import { supabase } from '../lib/supabase';
import { AppState, SaasAdminInfo, SaasClientRecord } from '../types';
import { createCompanyWorkspace } from './seedData';

const SESSION_TOKEN_KEY = 'buildledger_cloud_session_token_v1';

export type SaasLoginResponse =
  | {
      ok: true;
      role: 'superadmin';
      token: string;
      admin: SaasAdminInfo;
    }
  | {
      ok: true;
      role: 'tenant';
      token: string;
      userId: string;
      workspace: AppState;
    }
  | {
      ok: false;
      code?: string;
      error: string;
    };

export type SaasValidateResponse =
  | {
      ok: true;
      role: 'superadmin';
      admin: SaasAdminInfo;
    }
  | {
      ok: true;
      role: 'tenant';
      userId: string;
      workspace: AppState;
    }
  | {
      ok: false;
      code?: string;
      error: string;
    };

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Please check environment variables.');
  }
  return supabase;
}

export const saasService = {
  clearLegacyLocalStorage(): void {
    try {
      localStorage.removeItem('buildledger_pk_saas_registry_v2');
      localStorage.removeItem('buildledger_pk_state_v1');
      localStorage.removeItem('buildledger_pk_lang_v2');
    } catch {
      // ignore storage access issues
    }
  },

  getSessionToken(): string | null {
    try {
      return sessionStorage.getItem(SESSION_TOKEN_KEY);
    } catch {
      return null;
    }
  },

  setSessionToken(token: string | null): void {
    try {
      if (token) {
        sessionStorage.setItem(SESSION_TOKEN_KEY, token);
      } else {
        sessionStorage.removeItem(SESSION_TOKEN_KEY);
      }
    } catch {
      // ignore storage access issues
    }
  },

  async login(username: string, password: string): Promise<SaasLoginResponse> {
    try {
      const sb = requireClient();
      const { data, error } = await sb.rpc('saas_login', {
        p_username: username.trim(),
        p_password: password,
      });
      if (error) {
        return { ok: false, error: error.message || 'Cloud login failed.' };
      }
      return data as SaasLoginResponse;
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to connect to cloud server.',
      };
    }
  },

  async validateSession(token: string): Promise<SaasValidateResponse> {
    try {
      const sb = requireClient();
      const { data, error } = await sb.rpc('saas_validate_session', {
        p_token: token,
      });
      if (error) {
        return { ok: false, error: error.message || 'Session validation failed.' };
      }
      return data as SaasValidateResponse;
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reach cloud server.',
      };
    }
  },

  async logout(token: string | null): Promise<void> {
    this.setSessionToken(null);
    if (!token || !supabase) return;
    try {
      await supabase.rpc('saas_logout', { p_token: token });
    } catch {
      // ignore network error on logout
    }
  },

  async saveWorkspace(
    token: string,
    workspace: AppState
  ): Promise<{ ok: boolean; code?: string; error?: string }> {
    try {
      const sb = requireClient();
      const { data, error } = await sb.rpc('saas_save_workspace', {
        p_token: token,
        p_workspace: workspace,
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      return data as { ok: boolean; code?: string; error?: string };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to save to cloud.',
      };
    }
  },

  async checkUsernameAvailable(token: string, username: string): Promise<boolean> {
    try {
      const sb = requireClient();
      const { data, error } = await sb.rpc('saas_check_username_available', {
        p_token: token,
        p_username: username.trim(),
      });
      if (error || !data) return false;
      return Boolean((data as { available?: boolean }).available);
    } catch {
      return false;
    }
  },

  async adminListClients(
    token: string
  ): Promise<{ ok: boolean; clients?: SaasClientRecord[]; error?: string }> {
    try {
      const sb = requireClient();
      const { data, error } = await sb.rpc('saas_admin_list_clients', {
        p_token: token,
      });
      if (error) return { ok: false, error: error.message };
      return data as { ok: boolean; clients?: SaasClientRecord[]; error?: string };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to load clients.' };
    }
  },

  async adminCreateClient(
    token: string,
    params: {
      companyName: string;
      companyNameUr?: string;
      ownerName: string;
      ownerPhone?: string;
      ownerEmail?: string;
      username: string;
      password: string;
      monthlyFee: number;
      nextDueDate?: string;
    }
  ): Promise<{ ok: boolean; id?: string; error?: string }> {
    try {
      const sb = requireClient();
      const companyId = `comp-${Date.now()}`;
      const cleanUsername = params.username.trim().toLowerCase();
      const workspace = createCompanyWorkspace({
        companyId,
        companyName: params.companyName.trim(),
        companyNameUr: params.companyNameUr?.trim() || params.companyName.trim(),
        phone: params.ownerPhone?.trim() || '',
        email: params.ownerEmail?.trim() || '',
        ownerName: params.ownerName.trim(),
        ownerUsername: cleanUsername,
        ownerEmail: params.ownerEmail?.trim() || `${cleanUsername}@client.local`,
        ownerPhone: params.ownerPhone?.trim() || '',
        ownerPasswordHash: 'pending_server_hash',
      });

      const { data, error } = await sb.rpc('saas_admin_create_client', {
        p_token: token,
        p_company_name: params.companyName.trim(),
        p_company_name_ur: params.companyNameUr?.trim() || '',
        p_owner_name: params.ownerName.trim(),
        p_owner_phone: params.ownerPhone?.trim() || '',
        p_owner_email: params.ownerEmail?.trim() || '',
        p_username: cleanUsername,
        p_password: params.password,
        p_monthly_fee: Number(params.monthlyFee) || 0,
        p_next_due_date: params.nextDueDate || null,
        p_workspace_state: workspace,
      });
      if (error) return { ok: false, error: error.message };
      return data as { ok: boolean; id?: string; error?: string };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to create client.' };
    }
  },

  async adminUpdateClient(
    token: string,
    params: {
      tenantId: string;
      companyName: string;
      ownerName: string;
      ownerPhone?: string;
      ownerEmail?: string;
      monthlyFee: number;
      nextDueDate?: string;
      newPassword?: string;
    }
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const sb = requireClient();
      const { data, error } = await sb.rpc('saas_admin_update_client', {
        p_token: token,
        p_tenant_id: params.tenantId,
        p_company_name: params.companyName.trim(),
        p_owner_name: params.ownerName.trim(),
        p_owner_phone: params.ownerPhone?.trim() || '',
        p_owner_email: params.ownerEmail?.trim() || '',
        p_monthly_fee: Number(params.monthlyFee) || 0,
        p_next_due_date: params.nextDueDate || null,
        p_new_password: params.newPassword || null,
      });
      if (error) return { ok: false, error: error.message };
      return data as { ok: boolean; error?: string };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to update client.' };
    }
  },

  async adminToggleService(
    token: string,
    tenantId: string,
    isActive: boolean,
    suspendReason?: string
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const sb = requireClient();
      const { data, error } = await sb.rpc('saas_admin_toggle_service', {
        p_token: token,
        p_tenant_id: tenantId,
        p_is_active: isActive,
        p_suspend_reason: suspendReason?.trim() || null,
      });
      if (error) return { ok: false, error: error.message };
      return data as { ok: boolean; error?: string };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to update status.' };
    }
  },

  async adminDeleteClient(
    token: string,
    tenantId: string
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const sb = requireClient();
      const { data, error } = await sb.rpc('saas_admin_delete_client', {
        p_token: token,
        p_tenant_id: tenantId,
      });
      if (error) return { ok: false, error: error.message };
      return data as { ok: boolean; error?: string };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to delete client.' };
    }
  },

  async adminChangeCredentials(
    token: string,
    currentPassword: string,
    newUsername: string,
    newPassword: string
  ): Promise<{ ok: boolean; username?: string; error?: string }> {
    try {
      const sb = requireClient();
      const { data, error } = await sb.rpc('saas_admin_change_credentials', {
        p_token: token,
        p_current_password: currentPassword,
        p_new_username: newUsername.trim(),
        p_new_password: newPassword,
      });
      if (error) return { ok: false, error: error.message };
      return data as { ok: boolean; username?: string; error?: string };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to update admin credentials.',
      };
    }
  },
};
