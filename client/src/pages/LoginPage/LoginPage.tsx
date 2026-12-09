import { useState, FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLogin } from '@/hooks/useAuth';
import { logger } from '@/utils/logger';

const LoginPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const loginMutation = useLogin();

  const redirect = searchParams.get('redirect') || '/';

  const validate = (): boolean => {
    const newErrors: { email?: string; password?: string } = {};

    if (!email) {
      newErrors.email = '请输入邮箱';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      newErrors.email = '邮箱格式不正确';
    }

    if (!password) {
      newErrors.password = '请输入密码';
    } else if (password.length < 6) {
      newErrors.password = '密码至少 6 位';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!validate()) return;

    try {
      await loginMutation.mutateAsync({ email, password });
      logger.info('登录成功', { email });
      navigate(decodeURIComponent(redirect), { replace: true });
    } catch (err: unknown) {
      logger.error('登录失败', err);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="w-full max-w-md p-8 panel-card">
        <div className="text-center mb-8">
          <h1 className="text-[20px] font-semibold text-foreground tracking-[-0.01em]">
            快消新品产品经理工作台
          </h1>
          <p className="mt-2 micro-label">Product Ops Console</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="email"
              className="block text-[14px] font-medium text-foreground mb-1.5"
            >
              邮箱
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="your@email.com"
              className="w-full h-10 px-3 rounded-md border border-border bg-white text-foreground text-[14px] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              disabled={loginMutation.isPending}
            />
            {errors.email && (
              <p className="mt-1 text-[12px] text-destructive">{errors.email}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-[14px] font-medium text-foreground mb-1.5"
            >
              密码
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              className="w-full h-10 px-3 rounded-md border border-border bg-white text-foreground text-[14px] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              disabled={loginMutation.isPending}
            />
            {errors.password && (
              <p className="mt-1 text-[12px] text-destructive">{errors.password}</p>
            )}
          </div>

          {loginMutation.isError && (
            <p className="text-[13px] text-destructive text-center">
              登录失败，请检查邮箱和密码
            </p>
          )}

          <button
            type="submit"
            disabled={loginMutation.isPending}
            className="w-full h-10 rounded-md bg-primary text-primary-foreground text-[14px] font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {loginMutation.isPending ? '登录中...' : '登录'}
          </button>
        </form>

        <p className="mt-6 text-center text-[12px] text-muted-foreground">
          登录即表示同意服务条款与隐私政策
        </p>
      </div>
    </div>
  );
};

export default LoginPage;
