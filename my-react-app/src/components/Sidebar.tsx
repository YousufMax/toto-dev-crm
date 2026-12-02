import React from 'react';
import { 
  LayoutDashboard, 
  Clock, 
  ShoppingBag, 
  Receipt, 
  Users, 
  UserCheck, 
  GitBranch, 
  History, 
  Settings,
  Shield,
  UserCog,
  Sliders,
  FileCheck2
} from 'lucide-react';
import { UserRole } from '../types';
import { useAuth } from '../context/AuthContext';

export type NavigationTab = 
  | 'dashboard'
  | 'hourly'
  | 'orders'
  | 'expenses'
  | 'payouts'
  | 'documents'
  | 'employees'
  | 'hr'
  | 'relationships'
  | 'audit'
  | 'users'
  | 'roles'
  | 'settings';

interface SidebarProps {
  currentTab: NavigationTab;
  onSelectTab: (tab: NavigationTab) => void;
  userRole?: UserRole;
  ordersCount?: number;
  expensesCount?: number;
  payoutsCount?: number;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  ordersCount,
  expensesCount,
  payoutsCount,
  isMobileOpen = false,
  onCloseMobile,
}) => {
  const { hasPermission } = useAuth();

  const canDashboard = hasPermission('dashboard', 'view');
  const canReports = hasPermission('reports', 'view');
  const canOrders = hasPermission('orders', 'view');
  const canExpenses = hasPermission('expenses', 'view');
  const canPayouts = hasPermission('payouts', 'view');
  const canEmployees = hasPermission('employees', 'view');
  const canAudit = hasPermission('audit', 'view');
  const canUsers = hasPermission('users', 'view');
  const canRoles = hasPermission('roles', 'view');
  const canSettings = hasPermission('settings', 'view');

  const navItems = [
    {
      id: 'dashboard' as NavigationTab,
      label: 'Executive Dashboard',
      icon: <LayoutDashboard className="h-4 w-4" />,
      visible: canDashboard,
    },
    {
      id: 'hourly' as NavigationTab,
      label: 'Hourly & Time Reports',
      icon: <Clock className="h-4 w-4" />,
      visible: canReports,
    },
    {
      section: 'CORE MODULES',
      visible: canOrders || canExpenses || canPayouts,
    },
    {
      id: 'orders' as NavigationTab,
      label: 'Sales & Orders',
      icon: <ShoppingBag className="h-4 w-4" />,
      badge: ordersCount,
      visible: canOrders,
    },
    {
      id: 'expenses' as NavigationTab,
      label: 'Expenses & Costs',
      icon: <Receipt className="h-4 w-4" />,
      badge: expensesCount,
      visible: canExpenses,
    },
    {
      id: 'payouts' as NavigationTab,
      label: 'Resource Payouts',
      icon: <Users className="h-4 w-4" />,
      badge: payoutsCount,
      visible: canPayouts,
    },
    {
      id: 'documents' as NavigationTab,
      label: 'Official Documents',
      icon: <FileCheck2 className="h-4 w-4" />,
      visible: canDashboard || canOrders || canExpenses || canPayouts || canReports || canSettings,
    },
    {
      section: 'OPERATIONS & TELEMETRY',
      visible: canEmployees || canOrders || canPayouts,
    },
    {
      id: 'employees' as NavigationTab,
      label: 'Employee Directory',
      icon: <UserCheck className="h-4 w-4" />,
      visible: canEmployees,
    },
    {
      id: 'hr' as NavigationTab,
      label: 'HR & Attendance',
      icon: <Clock className="h-4 w-4" />,
      visible: canEmployees || canDashboard,
    },
    {
      id: 'relationships' as NavigationTab,
      label: 'Relationship Inspector',
      icon: <GitBranch className="h-4 w-4" />,
      visible: canOrders || canPayouts,
    },
    {
      id: 'audit' as NavigationTab,
      label: 'Audit History',
      icon: <History className="h-4 w-4" />,
      visible: canAudit,
    },
    {
      section: 'ADMIN PANEL',
      visible: canUsers || canRoles || canSettings,
    },
    {
      id: 'users' as NavigationTab,
      label: 'User Management',
      icon: <UserCog className="h-4 w-4" />,
      visible: canUsers,
    },
    {
      id: 'roles' as NavigationTab,
      label: 'Roles & Permissions',
      icon: <Shield className="h-4 w-4" />,
      visible: canRoles,
    },
    {
      id: 'settings' as NavigationTab,
      label: 'Sync & Bot Settings',
      icon: <Settings className="h-4 w-4" />,
      visible: canSettings,
    },
  ];

  return (
    <>
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm md:hidden"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 flex-shrink-0 border-r border-white/[0.07] bg-[#09090b] flex flex-col justify-between p-3 overflow-y-auto transition-transform duration-200 md:static md:translate-x-0 md:min-h-[calc(100vh-4rem)] ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="space-y-1">
          {navItems.map((item, idx) => {
            if (!item.visible) return null;

            if ('section' in item) {
              return (
                <div key={idx} className="pt-4 pb-1 px-3">
                  <p className="text-[10px] font-bold tracking-wider uppercase text-[#f2f2f4]/35">
                    {item.section}
                  </p>
                </div>
              );
            }

            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile?.();
                }}
                className={`flex w-full items-center justify-between rounded-[11px] px-3 py-2 text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-[#8b7dff]/15 text-[#f2f2f4] border border-[#8b7dff]/35 shadow-[0_0_0_1px_rgba(139,125,255,0.18)] font-semibold'
                    : 'text-[#f2f2f4]/60 border border-transparent hover:bg-white/[0.04] hover:text-[#f2f2f4]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className={isActive ? 'text-[#8b7dff]' : 'text-[#f2f2f4]/50'}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </div>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold font-mono ${
                    isActive ? 'bg-[#8b7dff] text-white' : 'bg-white/[0.07] text-[#f2f2f4]/60'
                  }`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom Footer Info */}
        <div className="rounded-[14px] border border-white/[0.07] bg-[#111113] p-3 mt-4 space-y-2">
          <div className="flex items-center gap-2 pb-2 border-b border-white/[0.06]">
            <img
              src="https://cdn.jsdelivr.net/gh/YousufMax/image-server-001@main/toto%20new%20new%20logo.jpg"
              alt="TOTO Dev"
              className="h-6 w-6 rounded-lg object-cover border border-white/10"
            />
            <span className="text-[11px] font-bold text-[#f2f2f4] tracking-tight">TOTO Dev OS</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#f2f2f4]/50">
            <span>Timezone:</span>
            <span className="font-semibold text-[#f2f2f4]/80">Asia/Dhaka</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#f2f2f4]/50">
            <span>Currency:</span>
            <span className="font-semibold text-[#f2f2f4]/80">BDT (৳)</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#f2f2f4]/50">
            <span>Storage:</span>
            <span className="font-semibold text-[#34d399]">Google Sheets</span>
          </div>
        </div>
      </aside>
    </>
  );
};
