# 本地文件差异工作台

SPI-001 的本地离线单用户文件差异工作台实现。首屏是对比工作台，不包含登录、云同步、外部 API、团队协作或自动合并。

## 本地运行

```bash
npm install
npm run dev
```

开发模式访问 `http://127.0.0.1:5173`，后端 API 运行在 `http://127.0.0.1:4000`。
直接运行生产构建时默认绑定 `127.0.0.1`；Docker 容器内使用 `HOST=0.0.0.0`，Compose 仍只暴露到宿主机 `127.0.0.1:4000`。

## Docker 运行

```bash
docker compose up --build
```

访问 `http://127.0.0.1:4000`。SQLite 数据库保存在 Docker volume `file-diff-data` 中。

## 验证

```bash
npm run build
npm test
npm run test:e2e
```

`npm run docker:smoke` 会构建容器、启动服务并检查 `/api/health`。

## 架构默认值

- 前端：React + TypeScript + Vite
- 后端：Node.js + TypeScript + Express
- Diff 引擎：`diff` 包封装为本地 diff adapter
- 存储：SQLite，本地 Docker volume
- 原始文本：默认仅本地持久化，支持删除任务
- 限制：单侧文本 5MB，批量 50 个任务
- 报告：TXT、Markdown、HTML
