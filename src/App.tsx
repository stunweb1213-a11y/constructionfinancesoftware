import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { PageSecurityGuard } from './components/ui/PageSecurityGuard';
import { PrintReportModal } from './components/print/PrintReportModal';
import { LoginPage } from './pages/LoginPage';
import { SuperAdminPage } from './pages/SuperAdminPage';
import { DashboardPage } from './pages/DashboardPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { IncomePage } from './pages/IncomePage';
import { CashManagementPage } from './pages/CashManagementPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { SalaryAccountPage } from './pages/SalaryAccountPage';
import { CompanyAssetsPage } from './pages/CompanyAssetsPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { ReportsPage } from './pages/ReportsPage';
import { ProjectClosingPage } from './pages/ProjectClosingPage';
import { ActivityLogPage } from './pages/ActivityLogPage';
import { SettingsPage } from './pages/SettingsPage';

const PageRouter: React.FC = () => {
  const { activePage } = useApp();

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage />;
      case 'projects':
        return <ProjectsPage />;
      case 'project_detail':
        return <ProjectDetailPage />;
      case 'income':
        return <IncomePage />;
      case 'cash_management':
        return <CashManagementPage />;
      case 'expenses':
        return <ExpensesPage />;
      case 'salary_account':
        return <SalaryAccountPage />;
      case 'company_assets':
        return <CompanyAssetsPage />;
      case 'suppliers':
        return <SuppliersPage />;
      case 'categories':
        return <CategoriesPage />;
      case 'reports':
        return <ReportsPage />;
      case 'project_closing':
        return <ProjectClosingPage />;
      case 'activity_log':
        return <ActivityLogPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage />;
    }
  };

  return <PageSecurityGuard page={activePage}>{renderPage()}</PageSecurityGuard>;
};

const RootView: React.FC = () => {
  const { isAuthenticated, authChecking, authRole } = useApp();

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-xs font-medium text-slate-600">
        Connecting to cloud workspace...
      </div>
    );
  }

  if (authRole === 'superadmin') {
    return <SuperAdminPage />;
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <>
      <AppShell>
        <PageRouter />
      </AppShell>
      <PrintReportModal />
    </>
  );
};

export function App() {
  return (
    <AppProvider>
      <RootView />
    </AppProvider>
  );
}

export default App;
