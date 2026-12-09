import { useState, useEffect } from 'react';
import { NavLink, useLocation, Outlet, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  Lightbulb,
  FlaskConical,
  FileBarChart,
  Archive,
  Menu,
  X,
  Search,
  LogOut,
  ChevronDown,
} from 'lucide-react';
import { useCurrentUser, useLogout } from '@/hooks/useAuth';

const navItems = [
  { to: '/', label: '月度任务', icon: CalendarDays, code: 'MONTHLY' },
  { to: '/opportunity-library', label: '机会储备库', icon: Lightbulb, code: 'LIBRARY' },
  { to: '/concepts', label: '概念池', icon: FlaskConical, code: 'CONCEPTS' },
  { to: '/research-projects', label: '五看研究', icon: Search, code: 'RESEARCH' },
  { to: '/report', label: '月度汇报', icon: FileBarChart, code: 'REPORT' },
  { to: '/proposals', label: '历史提案', icon: Archive, code: 'ARCHIVE' },
];

const bottomNavItems = [
  { to: '/', label: '月度任务', icon: CalendarDays },
  { to: '/opportunity-library', label: '机会库', icon: Lightbulb },
  { to: '/concepts', label: '概念池', icon: FlaskConical },
  { to: '/research-projects', label: '五看研究', icon: Search },
  { to: '/report', label: '月度汇报', icon: FileBarChart },
];

const pageTitleMap: Record<string, string> = {
  '/': '月度任务',
  '/monthly-tasks': '月度任务',
  '/opportunity-library': '机会储备库',
  '/concepts': '概念池',
  '/research-projects': '五看研究',
  '/report': '月度汇报',
  '/proposals': '历史提案',
  '/generator': '生成器',
  '/sources': '情报源管理',
};

const getPageTitle = (pathname: string): string => {
  if (pathname.startsWith('/concepts/') && pathname !== '/concepts/compare') return '概念详情';
  if (pathname.startsWith('/research-projects/')) return '五看研究';
  if (pathname.startsWith('/proposals/')) return '提案详情';
  return pageTitleMap[pathname] || 'PM 工作台';
};

const Layout = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const { data: user } = useCurrentUser();
  const logoutMutation = useLogout();

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (drawerOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [drawerOpen]);

  const pageTitle = getPageTitle(location.pathname);

  const handleLogout = async () => {
    setUserMenuOpen(false);
    await logoutMutation.mutateAsync();
    navigate('/login', { replace: true });
  };

  const displayName = user?.name || user?.email || '用户';
  const avatarLetter = displayName.charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-background text-foreground font-sans md:grid md:grid-cols-[220px_1fr]">
      {/* 桌面侧栏 */}
      <aside className="hidden md:flex sticky top-0 h-screen border-r border-border bg-card flex-col overflow-y-auto">
        <div className="px-4 pt-4 pb-5">
          <h1 className="text-[15px] font-semibold text-foreground">
            PM 工作台
          </h1>
          <p className="mt-1 text-[11px] uppercase tracking-wider text-muted-foreground">
            Product Ops Console
          </p>
        </div>
        <nav className="flex-1 px-2 pb-2">
          <div className="px-2.5 pt-2 pb-1.5 text-[11px] uppercase tracking-wider text-muted-foreground">
            工作流
          </div>
          {navItems.map(({ to, label, icon: Icon, code }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className="block"
            >
              {({ isActive }) => (
                <div
                  className={`flex items-center gap-2.5 px-2.5 py-[7px] rounded-[6px] text-[14px] transition-colors ${
                    isActive
                      ? 'bg-background font-medium text-foreground'
                      : 'text-foreground hover:bg-background'
                  }`}
                >
                  <Icon className="size-4 flex-shrink-0 text-muted-foreground" />
                  <span className="flex-1">{label}</span>
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    {code}
                  </span>
                </div>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="px-4 py-3 border-t border-border">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
            v1.0 · ready
          </div>
        </div>
      </aside>

      <div className="flex flex-col min-w-0">
        {/* 桌面顶栏 */}
        <header className="hidden md:flex sticky top-0 z-10 bg-background border-b border-border items-center justify-between">
          <div className="px-7 py-4 flex items-center justify-between w-full">
            <h1 className="text-[20px] font-medium tracking-[-0.01em] text-foreground">
              {pageTitle}
            </h1>
            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-card transition-colors"
                aria-label="用户菜单"
              >
                <span className="w-7 h-7 rounded-full bg-border text-foreground text-xs font-medium inline-flex items-center justify-center">
                  {avatarLetter}
                </span>
                <span className="text-sm text-foreground">{displayName}</span>
                <ChevronDown className="w-4 h-4 text-muted-foreground" />
              </button>
              {userMenuOpen && (
                <div className="absolute right-0 top-full mt-1 w-44 bg-card border border-border rounded-md shadow-sm z-50">
                  <div className="px-3 py-2 border-b border-border">
                    <div className="text-sm font-medium text-foreground truncate">{displayName}</div>
                    {user?.email && (
                      <div className="text-xs text-muted-foreground truncate">{user.email}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-background text-left"
                  >
                    <LogOut className="w-4 h-4 text-muted-foreground" />
                    退出登录
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* 移动端顶栏 */}
        <header className="md:hidden flex sticky top-0 z-20 bg-background border-b border-border items-center h-12 px-3 gap-3">
          <button
            type="button"
            aria-label="打开导航"
            onClick={() => setDrawerOpen(true)}
            className="size-10 -ml-1.5 flex items-center justify-center rounded-md text-foreground hover:bg-card active:bg-card/80"
          >
            <Menu className="size-5" />
          </button>
          <h1 className="flex-1 text-[16px] font-medium text-foreground truncate">
            {pageTitle}
          </h1>
        </header>

        {/* 主内容 */}
        <main className="flex-1 overflow-auto">
          <div className="px-4 pb-40 pt-4 md:px-7 md:pb-14 md:pt-6">
            <Outlet />
          </div>
        </main>

        {/* 移动端底部导航 */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-20 bg-card border-t border-border safe-area-bottom">
          <div className="flex items-center justify-around">
            {bottomNavItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className="flex-1"
              >
                {({ isActive }) => (
                  <div
                    className={`flex flex-col items-center justify-center gap-0.5 py-2 min-h-12 ${
                      isActive
                        ? 'text-foreground font-medium'
                        : 'text-muted-foreground'
                    }`}
                  >
                    <Icon className="size-5" />
                    <span className="text-[11px] leading-tight">{label}</span>
                  </div>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>

      {/* 移动端导航抽屉遮罩 */}
      {drawerOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/40"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* 移动端导航抽屉 */}
      <aside
        className={`md:hidden fixed top-0 left-0 z-50 h-screen w-72 bg-card border-r border-border flex flex-col transform transition-transform duration-300 ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-border">
          <div>
            <h2 className="text-[15px] font-semibold text-foreground">
              PM 工作台
            </h2>
            <p className="mt-0.5 text-[11px] uppercase tracking-wider text-muted-foreground">
              Product Ops Console
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭导航"
            onClick={() => setDrawerOpen(false)}
            className="size-9 flex items-center justify-center rounded-md text-muted-foreground hover:bg-background"
          >
            <X className="size-5" />
          </button>
        </div>
        <nav className="flex-1 px-2 py-2 overflow-y-auto">
          <div className="px-2.5 pt-2 pb-1.5 text-[11px] uppercase tracking-wider text-muted-foreground">
            工作流
          </div>
          {navItems.map(({ to, label, icon: Icon, code }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className="block"
            >
              {({ isActive }) => (
                <div
                  className={`flex items-center gap-2.5 px-2.5 py-2.5 rounded-[6px] text-[14px] transition-colors ${
                    isActive
                      ? 'bg-background font-medium text-foreground'
                      : 'text-foreground hover:bg-background'
                  }`}
                >
                  <Icon className="size-5 flex-shrink-0 text-muted-foreground" />
                  <span className="flex-1">{label}</span>
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    {code}
                  </span>
                </div>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="px-4 py-3 border-t border-border">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-7 h-7 rounded-full bg-border text-foreground text-xs font-medium inline-flex items-center justify-center">
              {avatarLetter}
            </span>
            <span className="text-sm text-foreground truncate">{displayName}</span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <LogOut className="w-4 h-4" />
            退出登录
          </button>
        </div>
      </aside>
    </div>
  );
};

export default Layout;
