import { ReactNode } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Home, Monitor, User, Settings, LogOut, Building2 } from 'lucide-react';
import { useStore } from '../store';
import { cn } from '../lib/utils';

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, isAuthenticated, isStaff, isAdmin, wsConnected } = useStore();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const navItems = [
    { path: '/', label: '首页', icon: Home, public: true },
    { path: '/display', label: '叫号大屏', icon: Monitor, public: true },
    { path: '/staff', label: '工作台', icon: User, staff: true },
    { path: '/admin', label: '管理后台', icon: Settings, admin: true },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-gradient-to-r from-blue-700 to-blue-900 text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <Building2 className="w-10 h-10" />
              <div>
                <h1 className="text-2xl font-bold">政务服务中心</h1>
                <p className="text-blue-200 text-sm">智能排队叫号系统</p>
              </div>
            </div>

            <div className="flex items-center space-x-4">
              {wsConnected ? (
                <span className="flex items-center text-green-400 text-sm">
                  <span className="w-2 h-2 bg-green-400 rounded-full mr-2 animate-pulse" />
                  实时连接
                </span>
              ) : (
                <span className="flex items-center text-yellow-400 text-sm">
                  <span className="w-2 h-2 bg-yellow-400 rounded-full mr-2" />
                  连接中...
                </span>
              )}

              {isAuthenticated && user && (
                <div className="flex items-center space-x-3">
                  <span className="text-sm">
                    {user.role}：{user.username}
                  </span>
                  <button
                    onClick={handleLogout}
                    className="flex items-center space-x-1 px-3 py-1 bg-white/10 hover:bg-white/20 rounded-lg transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>退出</span>
                  </button>
                </div>
              )}

              {!isAuthenticated && (
                <Link
                  to="/login"
                  className="px-4 py-2 bg-white text-blue-700 font-medium rounded-lg hover:bg-blue-50 transition-colors"
                >
                  登录
                </Link>
              )}
            </div>
          </div>

          <nav className="mt-4 flex space-x-1">
            {navItems.map((item) => {
              if (!item.public) {
                if (item.staff && !isStaff) return null;
                if (item.admin && !isAdmin) return null;
              }

              const Icon = item.icon;
              const isActive = location.pathname === item.path;

              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={cn(
                    'flex items-center space-x-2 px-4 py-2 rounded-lg transition-all',
                    isActive
                      ? 'bg-white text-blue-700 font-medium'
                      : 'text-white/80 hover:bg-white/10 hover:text-white'
                  )}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        {children}
      </main>

      <footer className="bg-gray-800 text-gray-400 py-6 mt-12">
        <div className="max-w-7xl mx-auto px-4 text-center text-sm">
          <p>© 2025 政务服务中心 智能排队叫号系统</p>
          <p className="mt-1">技术支持：政务信息化办公室</p>
        </div>
      </footer>
    </div>
  );
}
