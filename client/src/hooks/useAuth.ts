import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend } from '@/api/client';
import type { LoginRequest, LoginResponse, UserInfo } from '@/api/types';

const TOKEN_KEY = 'auth_token';
const USER_QUERY_KEY = ['auth', 'user'];

// 从 localStorage 读取 token
export const getToken = (): string | null => {
  return localStorage.getItem(TOKEN_KEY);
};

// 写入 token 到 localStorage
export const setToken = (token: string): void => {
  localStorage.setItem(TOKEN_KEY, token);
};

// 清除 token
export const clearToken = (): void => {
  localStorage.removeItem(TOKEN_KEY);
};

// 登录 mutation
export const useLogin = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (credentials: LoginRequest): Promise<LoginResponse> => {
      const { data } = await axiosForBackend.post<LoginResponse>('/auth/login', credentials);
      return data;
    },
    onSuccess: (data) => {
      setToken(data.token);
      queryClient.setQueryData(USER_QUERY_KEY, data.user);
    },
    retry: false,
  });
};

// 登出 mutation
export const useLogout = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<void> => {
      try {
        await axiosForBackend.post('/auth/logout');
      } catch {
        // 忽略登出接口错误，本地清理即可
      }
    },
    onSuccess: () => {
      clearToken();
      queryClient.setQueryData(USER_QUERY_KEY, null);
      queryClient.clear();
    },
    retry: false,
  });
};

// 获取当前用户
export const useCurrentUser = () => {
  return useQuery<UserInfo | null>({
    queryKey: USER_QUERY_KEY,
    queryFn: async (): Promise<UserInfo | null> => {
      const token = getToken();
      if (!token) return null;
      try {
        const { data } = await axiosForBackend.get<UserInfo>('/auth/me');
        return data;
      } catch {
        clearToken();
        return null;
      }
    },
    initialData: null,
    staleTime: Infinity,
  });
};

export { TOKEN_KEY, USER_QUERY_KEY };
