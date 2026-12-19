-- ============================================================================
-- BuildLedger PK - Construction Company Management & Financial Control System
-- Multi-Tenant SaaS-Ready PostgreSQL Schema for Supabase (with Row Level Security)
-- Currency: Pakistani Rupees (PKR)
-- ============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. COMPANIES (Multi-Tenant Root)
-- ----------------------------------------------------------------------------
CREATE TABLE companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  registration_no TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  logo_url TEXT,
  currency TEXT NOT NULL DEFAULT 'PKR',
  subscription_plan TEXT NOT NULL DEFAULT 'enterprise',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. USERS / PROFILES (Linked to auth.users in Supabase)
-- ----------------------------------------------------------------------------
CREATE TYPE user_role AS ENUM ('owner', 'admin', 'project_manager', 'accountant', 'site_supervisor', 'viewer');

CREATE TABLE user_profiles (
  id UUID PRIMARY KEY, -- references auth.users(id)
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  username TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  role user_role NOT NULL DEFAULT 'site_supervisor',
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'suspended', 'inactive')),
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  assigned_project_ids UUID[] DEFAULT NULL, -- NULL means all projects (for owner/admin)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, username),
  UNIQUE (company_id, email)
);

-- ----------------------------------------------------------------------------
-- 3. PROJECTS
-- ----------------------------------------------------------------------------
CREATE TYPE project_status AS ENUM ('active', 'on_hold', 'completed', 'closed');

CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  client_name TEXT NOT NULL,
  location TEXT NOT NULL,
  description TEXT,
  start_date DATE NOT NULL,
  expected_completion_date DATE,
  actual_completion_date DATE,
  budget NUMERIC(18, 2),
  status project_status NOT NULL DEFAULT 'active',
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  closed_at TIMESTAMPTZ,
  closed_by UUID REFERENCES user_profiles(id),
  reopened_reason TEXT,
  created_by UUID REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, code)
);

-- ----------------------------------------------------------------------------
-- 4. EXPENSE CATEGORIES
-- ----------------------------------------------------------------------------
CREATE TABLE expense_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  name_ur TEXT,
  description TEXT,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, name)
);

-- ----------------------------------------------------------------------------
-- 5. SUPPLIERS
-- ----------------------------------------------------------------------------
CREATE TABLE suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  contact_person TEXT,
  phone TEXT,
  address TEXT,
  business_category TEXT NOT NULL,
  opening_balance NUMERIC(18, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES user_profiles(id),
  delete_reason TEXT,
  created_by UUID REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. INCOME & INVESTMENT ENTRIES
-- ----------------------------------------------------------------------------
CREATE TYPE income_category AS ENUM (
  'Investor',
  'Client Payment',
  'FWO',
  'Government Department',
  'Company Contribution',
  'Other'
);

CREATE TABLE income_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
  tx_number TEXT NOT NULL,
  source_name TEXT NOT NULL,
  category income_category NOT NULL,
  amount NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  receiving_date DATE NOT NULL,
  receiving_account TEXT NOT NULL,
  payment_method TEXT NOT NULL,
  reference_number TEXT,
  description TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES user_profiles(id),
  delete_reason TEXT,
  reversal_of_id UUID REFERENCES income_entries(id),
  created_by UUID NOT NULL REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, tx_number)
);

-- ----------------------------------------------------------------------------
-- 7. USER CASH TRANSFERS (Allocations, User-to-User, Returns to Project Pool)
-- Note: Transfers are NEVER counted as project expenses.
-- ----------------------------------------------------------------------------
CREATE TABLE cash_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
  tx_number TEXT NOT NULL,
  from_account_type TEXT NOT NULL CHECK (from_account_type IN ('PROJECT_POOL', 'USER_CASH')),
  from_user_id UUID REFERENCES user_profiles(id),
  to_account_type TEXT NOT NULL CHECK (to_account_type IN ('PROJECT_POOL', 'USER_CASH')),
  to_user_id UUID REFERENCES user_profiles(id),
  amount NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  transfer_date DATE NOT NULL,
  payment_method TEXT NOT NULL,
  reference_number TEXT,
  notes TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES user_profiles(id),
  delete_reason TEXT,
  created_by UUID NOT NULL REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, tx_number)
);

-- ----------------------------------------------------------------------------
-- 8. EXPENSES (Cash & Credit Purchases)
-- ----------------------------------------------------------------------------
CREATE TABLE expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
  tx_number TEXT NOT NULL,
  category_id UUID NOT NULL REFERENCES expense_categories(id),
  description TEXT NOT NULL,
  amount NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  expense_date DATE NOT NULL,
  payment_type TEXT NOT NULL CHECK (payment_type IN ('CASH', 'CREDIT')),
  paid_by_user_id UUID REFERENCES user_profiles(id),
  payment_source TEXT NOT NULL CHECK (payment_source IN ('USER_CASH', 'PROJECT_POOL', 'SUPPLIER_CREDIT')),
  supplier_id UUID REFERENCES suppliers(id),
  invoice_number TEXT,
  notes TEXT,
  edit_reason TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES user_profiles(id),
  delete_reason TEXT,
  reversal_of_id UUID REFERENCES expenses(id),
  created_by UUID NOT NULL REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, tx_number)
);

-- ----------------------------------------------------------------------------
-- 9. SUPPLIER PAYMENTS (Reduces payable & cash WITHOUT creating a second expense)
-- ----------------------------------------------------------------------------
CREATE TABLE supplier_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
  supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  tx_number TEXT NOT NULL,
  amount NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  payment_date DATE NOT NULL,
  payment_source TEXT NOT NULL CHECK (payment_source IN ('PROJECT_POOL', 'USER_CASH')),
  paid_by_user_id UUID REFERENCES user_profiles(id),
  payment_method TEXT NOT NULL,
  reference_number TEXT,
  notes TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES user_profiles(id),
  delete_reason TEXT,
  created_by UUID NOT NULL REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, tx_number)
);

-- ----------------------------------------------------------------------------
-- 10. IMMUTABLE AUDIT LOGS
-- ----------------------------------------------------------------------------
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id UUID REFERENCES user_profiles(id),
  user_name TEXT NOT NULL,
  action_type TEXT NOT NULL,
  module_name TEXT NOT NULL,
  record_id TEXT NOT NULL,
  project_id UUID REFERENCES projects(id),
  previous_values JSONB,
  updated_values JSONB,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 11. SECURITY & PAGE PASSWORD SETTINGS (Server-side hashed passwords)
-- ----------------------------------------------------------------------------
CREATE TABLE page_security_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  page_key TEXT NOT NULL,
  is_password_protected BOOLEAN NOT NULL DEFAULT FALSE,
  password_hash TEXT, -- SHA-256 / Argon2 server hash
  updated_by UUID REFERENCES user_profiles(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, page_key)
);

-- ----------------------------------------------------------------------------
-- INDEXES FOR PERFORMANCE
-- ----------------------------------------------------------------------------
CREATE INDEX idx_projects_company ON projects(company_id);
CREATE INDEX idx_income_project ON income_entries(company_id, project_id) WHERE NOT is_deleted;
CREATE INDEX idx_transfers_project ON cash_transfers(company_id, project_id) WHERE NOT is_deleted;
CREATE INDEX idx_expenses_project ON expenses(company_id, project_id) WHERE NOT is_deleted;
CREATE INDEX idx_expenses_category ON expenses(company_id, category_id) WHERE NOT is_deleted;
CREATE INDEX idx_supplier_payments_supplier ON supplier_payments(company_id, supplier_id) WHERE NOT is_deleted;
CREATE INDEX idx_audit_logs_company_time ON audit_logs(company_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- ROW LEVEL SECURITY (MULTI-TENANT DATA ISOLATION)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION get_auth_company_id()
RETURNS UUID AS $$
  SELECT company_id FROM user_profiles WHERE id = auth.uid() LIMIT 1;
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE income_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE cash_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE supplier_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE page_security_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_companies ON companies
  FOR ALL USING (id = get_auth_company_id());

CREATE POLICY tenant_isolation_profiles ON user_profiles
  FOR ALL USING (company_id = get_auth_company_id());

CREATE POLICY tenant_isolation_projects ON projects
  FOR ALL USING (company_id = get_auth_company_id());

CREATE POLICY tenant_isolation_categories ON expense_categories
  FOR ALL USING (company_id = get_auth_company_id());

CREATE POLICY tenant_isolation_suppliers ON suppliers
  FOR ALL USING (company_id = get_auth_company_id());

CREATE POLICY tenant_isolation_income ON income_entries
  FOR ALL USING (company_id = get_auth_company_id());

CREATE POLICY tenant_isolation_transfers ON cash_transfers
  FOR ALL USING (company_id = get_auth_company_id());

CREATE POLICY tenant_isolation_expenses ON expenses
  FOR ALL USING (company_id = get_auth_company_id());

CREATE POLICY tenant_isolation_supplier_payments ON supplier_payments
  FOR ALL USING (company_id = get_auth_company_id());

CREATE POLICY tenant_isolation_audit ON audit_logs
  FOR SELECT USING (company_id = get_auth_company_id());

CREATE POLICY tenant_insert_audit ON audit_logs
  FOR INSERT WITH CHECK (company_id = get_auth_company_id());

CREATE POLICY tenant_isolation_security ON page_security_configs
  FOR ALL USING (company_id = get_auth_company_id());
