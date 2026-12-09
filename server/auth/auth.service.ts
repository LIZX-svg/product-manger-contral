import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { UnauthorizedException } from '@nestjs/common';

import { UsersService } from './users.service';
import { users, type User } from './users.schema';
import { DRIZZLE_DATABASE } from '@server/database/db.module';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';

export interface JwtPayload {
  sub: string;
  email: string;
}

export interface LoginResponse {
  token: string;
  user: {
    id: string;
    email: string;
    name: string;
  };
}

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.seedAdminIfEmpty();
  }

  async validateUser(email: string, password: string): Promise<User | null> {
    const user = await this.usersService.findByEmail(email);
    if (!user) return null;

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) return null;

    return user;
  }

  async login(email: string, password: string): Promise<LoginResponse> {
    const user = await this.validateUser(email, password);
    if (!user) {
      throw new UnauthorizedException('邮箱或密码错误');
    }

    const payload: JwtPayload = { sub: user.id, email: user.email };
    const token = await this.jwtService.signAsync(payload);

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
    };
  }

  async seedAdminIfEmpty(): Promise<void> {
    const userCount = await this.usersService.count();
    if (userCount > 0) return;

    const adminEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
    const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
    const adminName = '管理员';

    const passwordHash = await bcrypt.hash(adminPassword, 10);

    await this.db.insert(users).values({
      email: adminEmail,
      name: adminName,
      passwordHash,
    });

    this.logger.warn(
      `初始管理员账号已创建: ${adminEmail}`,
    );
    this.logger.warn('请在首次登录后及时修改密码！');
  }
}
