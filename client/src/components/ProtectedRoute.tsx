import { Navigate, useLocation, Outlet } from 'react-router-dom';
import { useCurrentUser, getToken } from '@/hooks/useAuth';

const ProtectedRoute = () => {
  const location = useLocation();
  const { data: user } = useCurrentUser();
  const token = getToken();

  // 有 token 但用户信息还在加载中，先放行（让页面自己处理 loading）
  if (token && user === null) {
    return <Outlet />;
  }

  // 有用户信息，放行
  if (user) {
    return <Outlet />;
  }

  // 未登录，跳转到登录页
  const redirect = encodeURIComponent(location.pathname + location.search);
  return <Navigate to={`/login?redirect=${redirect}`} replace />;
};

export default ProtectedRoute;
