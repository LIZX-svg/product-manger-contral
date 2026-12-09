// API 类型定义
// 注：完整的类型定义在 shared/api.interface.ts 中，这里只放 auth 相关的基础类型
// 业务类型直接从 @shared/api.interface 导入

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: UserInfo;
}

export interface UserInfo {
  id: string;
  name: string;
  email: string;
  avatar?: string;
}
