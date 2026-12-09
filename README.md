# 新品产品经理工作台

包含月度任务、机会储备库、概念池、五看研究、月度汇报和历史提案。

## 本地运行

1. 安装 Node.js 22.12 或更新版本和 PostgreSQL。
2. 将 .env.example 复制为 .env，配置数据库连接、JWT 密钥和管理员账号。五看研究生成等模型功能需配置模型地址、密钥及名称。
3. 新建空数据库，用 psql 执行 database/schema.sql。服务启动时会执行增量迁移。已有环境继续使用原数据库。
4. 执行 npm ci、npm run build，然后运行 npm run start:prod。
5. 打开 http://localhost:3000，或使用 .env 中 PORT 指定的端口。

仓库包含源码与数据库结构。部署所需的密钥、业务数据、原始附件和依赖由运行环境提供。
