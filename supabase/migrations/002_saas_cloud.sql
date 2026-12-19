-- ============================================================================
-- BuildLedger PK - SaaS Cloud Multi-Tenant Control & Isolation Layer
-- Run this script once in Supabase SQL Editor
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Deterministic password hash matching frontend hashSecret()
CREATE OR REPLACE FUNCTION saas_hash_password(p_plain TEXT)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
SET search_path = public, extensions
AS $$
  SELECT encode(digest('buildledger_pk_v1::' || p_plain, 'sha256'), 'hex');
$$;

-- ----------------------------------------------------------------------------
-- 1. SAAS TABLES (Strictly locked down via RLS; accessed only via RPC)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saas_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT 'Super Admin',
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saas_tenants (
  id TEXT PRIMARY KEY,
  company_name TEXT NOT NULL,
  company_name_ur TEXT,
  owner_name TEXT NOT NULL,
  owner_phone TEXT NOT NULL DEFAULT '',
  owner_email TEXT NOT NULL DEFAULT '',
  owner_username TEXT NOT NULL,
  monthly_fee NUMERIC(18, 2) NOT NULL DEFAULT 0,
  next_due_date DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  suspend_reason TEXT NOT NULL DEFAULT 'Monthly subscription fee due. Please contact Super Admin.',
  workspace_state JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saas_user_index (
  username_lower TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES saas_tenants(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  account_status TEXT NOT NULL DEFAULT 'active',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saas_sessions (
  token UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role TEXT NOT NULL CHECK (role IN ('superadmin', 'tenant')),
  admin_id UUID REFERENCES saas_admins(id) ON DELETE CASCADE,
  tenant_id TEXT REFERENCES saas_tenants(id) ON DELETE CASCADE,
  user_id TEXT,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE saas_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE saas_tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE saas_user_index ENABLE ROW LEVEL SECURITY;
ALTER TABLE saas_sessions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE saas_admins, saas_tenants, saas_user_index, saas_sessions FROM PUBLIC, anon, authenticated;

-- Seed default Super Admin (change password immediately from Super Admin Dashboard)
INSERT INTO saas_admins (username, full_name, password_hash)
VALUES ('superadmin', 'Super Admin', saas_hash_password('Admin@1234'))
ON CONFLICT (username) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. AUTHENTICATION & SESSION RPCS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION saas_login(p_username TEXT, p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uname TEXT := LOWER(TRIM(COALESCE(p_username, '')));
  v_hash TEXT := saas_hash_password(COALESCE(p_password, ''));
  v_admin saas_admins%ROWTYPE;
  v_user saas_user_index%ROWTYPE;
  v_tenant saas_tenants%ROWTYPE;
  v_token UUID;
BEGIN
  IF v_uname = '' OR COALESCE(p_password, '') = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Username and password are required.');
  END IF;

  DELETE FROM saas_sessions WHERE expires_at <= NOW();

  -- 1. Check Super Admin
  SELECT * INTO v_admin FROM saas_admins WHERE LOWER(username) = v_uname LIMIT 1;
  IF FOUND THEN
    IF v_admin.password_hash <> v_hash THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Invalid username or password.');
    END IF;

    INSERT INTO saas_sessions (role, admin_id)
    VALUES ('superadmin', v_admin.id)
    RETURNING token INTO v_token;

    RETURN jsonb_build_object(
      'ok', true,
      'role', 'superadmin',
      'token', v_token,
      'admin', jsonb_build_object(
        'id', v_admin.id,
        'username', v_admin.username,
        'fullName', v_admin.full_name
      )
    );
  END IF;

  -- 2. Check Tenant / Staff User
  SELECT * INTO v_user FROM saas_user_index WHERE username_lower = v_uname LIMIT 1;
  IF NOT FOUND OR v_user.password_hash <> v_hash THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid username or password.');
  END IF;

  IF v_user.account_status <> 'active' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Account is suspended or inactive.');
  END IF;

  SELECT * INTO v_tenant FROM saas_tenants WHERE id = v_user.tenant_id LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Company workspace not found.');
  END IF;

  IF NOT v_tenant.is_active THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'SERVICE_SUSPENDED',
      'error', COALESCE(NULLIF(v_tenant.suspend_reason, ''), 'Service suspended. Please contact administrator.')
    );
  END IF;

  INSERT INTO saas_sessions (role, tenant_id, user_id)
  VALUES ('tenant', v_tenant.id, v_user.user_id)
  RETURNING token INTO v_token;

  RETURN jsonb_build_object(
    'ok', true,
    'role', 'tenant',
    'token', v_token,
    'userId', v_user.user_id,
    'workspace', v_tenant.workspace_state
  );
END;
$$;

CREATE OR REPLACE FUNCTION saas_validate_session(p_token UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session saas_sessions%ROWTYPE;
  v_admin saas_admins%ROWTYPE;
  v_tenant saas_tenants%ROWTYPE;
  v_user saas_user_index%ROWTYPE;
BEGIN
  IF p_token IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'SESSION_INVALID', 'error', 'No session token.');
  END IF;

  SELECT * INTO v_session FROM saas_sessions WHERE token = p_token AND expires_at > NOW() LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'SESSION_INVALID', 'error', 'Session expired. Please sign in again.');
  END IF;

  IF v_session.role = 'superadmin' THEN
    SELECT * INTO v_admin FROM saas_admins WHERE id = v_session.admin_id LIMIT 1;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'code', 'SESSION_INVALID', 'error', 'Admin not found.');
    END IF;
    RETURN jsonb_build_object(
      'ok', true,
      'role', 'superadmin',
      'admin', jsonb_build_object(
        'id', v_admin.id,
        'username', v_admin.username,
        'fullName', v_admin.full_name
      )
    );
  END IF;

  SELECT * INTO v_tenant FROM saas_tenants WHERE id = v_session.tenant_id LIMIT 1;
  IF NOT FOUND THEN
    DELETE FROM saas_sessions WHERE token = p_token;
    RETURN jsonb_build_object('ok', false, 'code', 'SESSION_INVALID', 'error', 'Workspace not found.');
  END IF;

  IF NOT v_tenant.is_active THEN
    DELETE FROM saas_sessions WHERE tenant_id = v_tenant.id;
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'SERVICE_SUSPENDED',
      'error', COALESCE(NULLIF(v_tenant.suspend_reason, ''), 'Service suspended. Please contact administrator.')
    );
  END IF;

  SELECT * INTO v_user FROM saas_user_index
  WHERE tenant_id = v_tenant.id AND user_id = v_session.user_id LIMIT 1;
  IF NOT FOUND OR v_user.account_status <> 'active' THEN
    DELETE FROM saas_sessions WHERE token = p_token;
    RETURN jsonb_build_object('ok', false, 'code', 'SESSION_INVALID', 'error', 'Account is suspended or inactive.');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'role', 'tenant',
    'userId', v_session.user_id,
    'workspace', v_tenant.workspace_state
  );
END;
$$;

CREATE OR REPLACE FUNCTION saas_logout(p_token UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF p_token IS NOT NULL THEN
    DELETE FROM saas_sessions WHERE token = p_token;
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. TENANT WORKSPACE SYNC RPC (Isolated to caller's session tenant_id)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION saas_save_workspace(p_token UUID, p_workspace JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session saas_sessions%ROWTYPE;
  v_tenant saas_tenants%ROWTYPE;
  v_elem JSONB;
  v_uname TEXT;
  v_conflict_tenant TEXT;
BEGIN
  SELECT * INTO v_session FROM saas_sessions
  WHERE token = p_token AND role = 'tenant' AND expires_at > NOW() LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'SESSION_INVALID', 'error', 'Session expired.');
  END IF;

  SELECT * INTO v_tenant FROM saas_tenants WHERE id = v_session.tenant_id LIMIT 1;
  IF NOT FOUND OR NOT v_tenant.is_active THEN
    DELETE FROM saas_sessions WHERE tenant_id = v_session.tenant_id;
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'SERVICE_SUSPENDED',
      'error', COALESCE(NULLIF(v_tenant.suspend_reason, ''), 'Service suspended. Please contact administrator.')
    );
  END IF;

  IF (p_workspace->'company'->>'id') IS DISTINCT FROM v_session.tenant_id THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Tenant isolation violation.');
  END IF;

  -- Check username uniqueness across admins and other tenants
  FOR v_elem IN SELECT * FROM jsonb_array_elements(COALESCE(p_workspace->'users', '[]'::jsonb))
  LOOP
    v_uname := LOWER(TRIM(COALESCE(v_elem->>'username', '')));
    IF v_uname = '' THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Username cannot be empty.');
    END IF;
    IF EXISTS (SELECT 1 FROM saas_admins WHERE LOWER(username) = v_uname) THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Username "' || v_uname || '" is reserved.');
    END IF;
    SELECT tenant_id INTO v_conflict_tenant FROM saas_user_index
    WHERE username_lower = v_uname AND tenant_id <> v_session.tenant_id LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Username "' || v_uname || '" is already taken.');
    END IF;
  END LOOP;

  -- Sync user index for this tenant
  DELETE FROM saas_user_index WHERE tenant_id = v_session.tenant_id;
  FOR v_elem IN SELECT * FROM jsonb_array_elements(COALESCE(p_workspace->'users', '[]'::jsonb))
  LOOP
    INSERT INTO saas_user_index (username_lower, tenant_id, user_id, password_hash, account_status, updated_at)
    VALUES (
      LOWER(TRIM(v_elem->>'username')),
      v_session.tenant_id,
      v_elem->>'id',
      v_elem->>'passwordHash',
      COALESCE(v_elem->>'accountStatus', 'active'),
      NOW()
    )
    ON CONFLICT (username_lower) DO UPDATE SET
      user_id = EXCLUDED.user_id,
      password_hash = EXCLUDED.password_hash,
      account_status = EXCLUDED.account_status,
      updated_at = NOW();
  END LOOP;

  UPDATE saas_tenants
  SET
    company_name = COALESCE(NULLIF(p_workspace->'company'->>'name', ''), company_name),
    company_name_ur = COALESCE(p_workspace->'company'->>'nameUr', company_name_ur),
    workspace_state = p_workspace,
    updated_at = NOW()
  WHERE id = v_session.tenant_id;

  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION saas_check_username_available(p_token UUID, p_username TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session saas_sessions%ROWTYPE;
  v_uname TEXT := LOWER(TRIM(COALESCE(p_username, '')));
BEGIN
  SELECT * INTO v_session FROM saas_sessions WHERE token = p_token AND expires_at > NOW() LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('available', false, 'error', 'Unauthorized');
  END IF;

  IF v_uname = '' THEN
    RETURN jsonb_build_object('available', false);
  END IF;

  IF EXISTS (SELECT 1 FROM saas_admins WHERE LOWER(username) = v_uname)
     OR EXISTS (SELECT 1 FROM saas_user_index WHERE username_lower = v_uname) THEN
    RETURN jsonb_build_object('available', false);
  END IF;

  RETURN jsonb_build_object('available', true);
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. SUPER ADMIN CLIENT MANAGEMENT RPCS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION saas_admin_list_clients(p_token UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session saas_sessions%ROWTYPE;
  v_rows JSONB;
BEGIN
  SELECT * INTO v_session FROM saas_sessions
  WHERE token = p_token AND role = 'superadmin' AND expires_at > NOW() LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Super Admin authorization required.');
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', t.id,
      'companyName', t.company_name,
      'companyNameUr', COALESCE(t.company_name_ur, ''),
      'ownerName', t.owner_name,
      'ownerPhone', t.owner_phone,
      'ownerEmail', t.owner_email,
      'ownerUsername', t.owner_username,
      'monthlyFee', t.monthly_fee,
      'nextDueDate', t.next_due_date,
      'isActive', t.is_active,
      'suspendReason', t.suspend_reason,
      'usersCount', jsonb_array_length(COALESCE(t.workspace_state->'users', '[]'::jsonb)),
      'projectsCount', jsonb_array_length(COALESCE(t.workspace_state->'projects', '[]'::jsonb)),
      'createdAt', t.created_at,
      'updatedAt', t.updated_at
    ) ORDER BY t.created_at DESC
  ), '[]'::jsonb)
  INTO v_rows
  FROM saas_tenants t;

  RETURN jsonb_build_object('ok', true, 'clients', v_rows);
END;
$$;

CREATE OR REPLACE FUNCTION saas_admin_create_client(
  p_token UUID,
  p_company_name TEXT,
  p_company_name_ur TEXT,
  p_owner_name TEXT,
  p_owner_phone TEXT,
  p_owner_email TEXT,
  p_username TEXT,
  p_password TEXT,
  p_monthly_fee NUMERIC,
  p_next_due_date DATE,
  p_workspace_state JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session saas_sessions%ROWTYPE;
  v_uname TEXT := LOWER(TRIM(COALESCE(p_username, '')));
  v_hash TEXT := saas_hash_password(COALESCE(p_password, ''));
  v_tenant_id TEXT := COALESCE(NULLIF(p_workspace_state->'company'->>'id', ''), 'comp-' || (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT::TEXT);
  v_owner_id TEXT := COALESCE(NULLIF(p_workspace_state->'users'->0->>'id', ''), v_tenant_id || '-usr-owner');
  v_patched_ws JSONB;
BEGIN
  SELECT * INTO v_session FROM saas_sessions
  WHERE token = p_token AND role = 'superadmin' AND expires_at > NOW() LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Super Admin authorization required.');
  END IF;

  IF TRIM(COALESCE(p_company_name, '')) = '' OR TRIM(COALESCE(p_owner_name, '')) = '' OR v_uname = '' OR COALESCE(p_password, '') = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Company name, owner name, username, and password are required.');
  END IF;

  IF EXISTS (SELECT 1 FROM saas_admins WHERE LOWER(username) = v_uname)
     OR EXISTS (SELECT 1 FROM saas_user_index WHERE username_lower = v_uname) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Username "' || v_uname || '" is already taken.');
  END IF;

  -- Ensure owner user passwordHash inside workspace_state matches server hash
  v_patched_ws := jsonb_set(
    p_workspace_state,
    '{users,0,passwordHash}',
    to_jsonb(v_hash)
  );

  INSERT INTO saas_tenants (
    id, company_name, company_name_ur, owner_name, owner_phone, owner_email,
    owner_username, monthly_fee, next_due_date, is_active, workspace_state
  )
  VALUES (
    v_tenant_id,
    TRIM(p_company_name),
    NULLIF(TRIM(COALESCE(p_company_name_ur, '')), ''),
    TRIM(p_owner_name),
    TRIM(COALESCE(p_owner_phone, '')),
    TRIM(COALESCE(p_owner_email, '')),
    v_uname,
    COALESCE(p_monthly_fee, 0),
    p_next_due_date,
    TRUE,
    v_patched_ws
  );

  INSERT INTO saas_user_index (username_lower, tenant_id, user_id, password_hash, account_status)
  VALUES (v_uname, v_tenant_id, v_owner_id, v_hash, 'active');

  RETURN jsonb_build_object('ok', true, 'id', v_tenant_id);
END;
$$;

CREATE OR REPLACE FUNCTION saas_admin_update_client(
  p_token UUID,
  p_tenant_id TEXT,
  p_company_name TEXT,
  p_owner_name TEXT,
  p_owner_phone TEXT,
  p_owner_email TEXT,
  p_monthly_fee NUMERIC,
  p_next_due_date DATE,
  p_new_password TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session saas_sessions%ROWTYPE;
  v_tenant saas_tenants%ROWTYPE;
  v_hash TEXT;
  v_new_ws JSONB;
  v_owner_id TEXT;
BEGIN
  SELECT * INTO v_session FROM saas_sessions
  WHERE token = p_token AND role = 'superadmin' AND expires_at > NOW() LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Super Admin authorization required.');
  END IF;

  SELECT * INTO v_tenant FROM saas_tenants WHERE id = p_tenant_id LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Client not found.');
  END IF;

  v_new_ws := jsonb_set(v_tenant.workspace_state, '{company,name}', to_jsonb(TRIM(p_company_name)));

  IF COALESCE(p_new_password, '') <> '' THEN
    v_hash := saas_hash_password(p_new_password);
    v_owner_id := v_tenant.workspace_state->'users'->0->>'id';
    v_new_ws := jsonb_set(v_new_ws, '{users,0,passwordHash}', to_jsonb(v_hash));

    UPDATE saas_user_index
    SET password_hash = v_hash, updated_at = NOW()
    WHERE tenant_id = p_tenant_id AND (user_id = v_owner_id OR username_lower = LOWER(v_tenant.owner_username));
  END IF;

  UPDATE saas_tenants
  SET
    company_name = TRIM(p_company_name),
    owner_name = TRIM(p_owner_name),
    owner_phone = TRIM(COALESCE(p_owner_phone, '')),
    owner_email = TRIM(COALESCE(p_owner_email, '')),
    monthly_fee = COALESCE(p_monthly_fee, 0),
    next_due_date = p_next_due_date,
    workspace_state = v_new_ws,
    updated_at = NOW()
  WHERE id = p_tenant_id;

  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION saas_admin_toggle_service(
  p_token UUID,
  p_tenant_id TEXT,
  p_is_active BOOLEAN,
  p_suspend_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session saas_sessions%ROWTYPE;
BEGIN
  SELECT * INTO v_session FROM saas_sessions
  WHERE token = p_token AND role = 'superadmin' AND expires_at > NOW() LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Super Admin authorization required.');
  END IF;

  UPDATE saas_tenants
  SET
    is_active = p_is_active,
    suspend_reason = CASE
      WHEN p_suspend_reason IS NOT NULL AND TRIM(p_suspend_reason) <> '' THEN TRIM(p_suspend_reason)
      ELSE suspend_reason
    END,
    updated_at = NOW()
  WHERE id = p_tenant_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Client not found.');
  END IF;

  IF NOT p_is_active THEN
    DELETE FROM saas_sessions WHERE tenant_id = p_tenant_id;
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION saas_admin_delete_client(p_token UUID, p_tenant_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session saas_sessions%ROWTYPE;
BEGIN
  SELECT * INTO v_session FROM saas_sessions
  WHERE token = p_token AND role = 'superadmin' AND expires_at > NOW() LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Super Admin authorization required.');
  END IF;

  DELETE FROM saas_tenants WHERE id = p_tenant_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Client not found.');
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION saas_admin_change_credentials(
  p_token UUID,
  p_current_password TEXT,
  p_new_username TEXT,
  p_new_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session saas_sessions%ROWTYPE;
  v_admin saas_admins%ROWTYPE;
  v_curr_hash TEXT := saas_hash_password(COALESCE(p_current_password, ''));
  v_new_uname TEXT := LOWER(TRIM(COALESCE(p_new_username, '')));
BEGIN
  SELECT * INTO v_session FROM saas_sessions
  WHERE token = p_token AND role = 'superadmin' AND expires_at > NOW() LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Super Admin authorization required.');
  END IF;

  SELECT * INTO v_admin FROM saas_admins WHERE id = v_session.admin_id LIMIT 1;
  IF NOT FOUND OR v_admin.password_hash <> v_curr_hash THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Current password is incorrect.');
  END IF;

  IF v_new_uname = '' THEN
    v_new_uname := LOWER(v_admin.username);
  END IF;

  IF EXISTS (SELECT 1 FROM saas_user_index WHERE username_lower = v_new_uname) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'That username is already used by a client user.');
  END IF;

  UPDATE saas_admins
  SET
    username = v_new_uname,
    password_hash = CASE
      WHEN COALESCE(p_new_password, '') <> '' THEN saas_hash_password(p_new_password)
      ELSE password_hash
    END,
    updated_at = NOW()
  WHERE id = v_admin.id;

  RETURN jsonb_build_object('ok', true, 'username', v_new_uname);
END;
$$;

-- Grant execute on RPCs only
GRANT EXECUTE ON FUNCTION
  saas_hash_password(TEXT),
  saas_login(TEXT, TEXT),
  saas_validate_session(UUID),
  saas_logout(UUID),
  saas_save_workspace(UUID, JSONB),
  saas_check_username_available(UUID, TEXT),
  saas_admin_list_clients(UUID),
  saas_admin_create_client(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, DATE, JSONB),
  saas_admin_update_client(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, DATE, TEXT),
  saas_admin_toggle_service(UUID, TEXT, BOOLEAN, TEXT),
  saas_admin_delete_client(UUID, TEXT),
  saas_admin_change_credentials(UUID, TEXT, TEXT, TEXT)
TO anon, authenticated;
