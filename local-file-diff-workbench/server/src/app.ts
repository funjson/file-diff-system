import cors from "cors";
import express from "express";
import multer from "multer";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { getRuntimeConfig, type RuntimeConfig } from "./config.js";
import { openDatabase } from "./db.js";
import { asyncHandler, errorMiddleware } from "./common/errors.js";
import { FileDiffService } from "./service.js";

export type CreateAppOptions = Partial<RuntimeConfig>;

export function createApp(options: CreateAppOptions = {}) {
  const config = getRuntimeConfig(options);
  const db = openDatabase(config.dbPath);
  const service = new FileDiffService(db, {
    maxFileBytes: config.maxFileBytes,
    maxArchiveBytes: config.maxArchiveBytes,
    maxBatchTasks: config.maxBatchTasks,
    uploadDir: config.uploadDir,
    archiveTextPreviewEnabled: config.archiveTextPreviewEnabled,
    archiveMaxPreviewBytes: config.archiveMaxPreviewBytes,
    archiveMaxEntries: config.archiveMaxEntries
  });
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: Math.max(config.maxFileBytes, config.maxArchiveBytes),
      files: config.maxBatchTasks
    }
  });

  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: config.jsonLimit }));
  app.use(cors({ origin: [/^http:\/\/127\.0\.0\.1:\d+$/, /^http:\/\/localhost:\d+$/] }));

  const api = express.Router();

  api.get("/health", (_req, res) => {
    res.json(service.health());
  });

  api.get("/files", asyncHandler((_req, res) => {
    res.json(service.listUploadedFiles());
  }));

  api.post("/files", upload.array("files"), asyncHandler(async (req, res) => {
    res.status(201).json(await service.uploadFiles(req.files as Express.Multer.File[] | undefined));
  }));

  api.post("/files/refresh", asyncHandler(async (_req, res) => {
    res.json(await service.refreshUploadedFiles());
  }));

  api.get("/files/:fileId/content", asyncHandler(async (req, res) => {
    res.json(await service.getUploadedFileContent(String(req.params.fileId)));
  }));

  api.delete("/files/:fileId", asyncHandler((req, res) => {
    res.json(service.deleteUploadedFile(String(req.params.fileId)));
  }));

  api.post("/tasks", asyncHandler((req, res) => {
    const task = service.createTask(req.body);
    res.status(201).json({ task });
  }));

  api.get("/tasks", asyncHandler((req, res) => {
    res.json(service.listTasks({
      page: req.query.page ? Number(req.query.page) : undefined,
      pageSize: req.query.page_size ? Number(req.query.page_size) : undefined,
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      hasDiff: parseOptionalBoolean(req.query.has_diff),
      batchGroupId: typeof req.query.batch_group_id === "string" ? req.query.batch_group_id : undefined
    }));
  }));

  api.get("/tasks/:taskId", asyncHandler((req, res) => {
    res.json({ task: service.getTask(String(req.params.taskId), req.query.include_content === "true") });
  }));

  api.patch("/tasks/:taskId/title", asyncHandler((req, res) => {
    res.json({ task: service.updateTaskTitle(String(req.params.taskId), req.body?.title) });
  }));

  api.patch("/tasks/:taskId/rules", asyncHandler((req, res) => {
    res.json(service.updateRules(String(req.params.taskId), req.body?.rules, req.body?.recompute === true));
  }));

  api.post("/tasks/:taskId/compare", asyncHandler((req, res) => {
    const task = service.compareTask(String(req.params.taskId), req.body?.force !== false);
    res.json({
      result_id: task.latest_result_id,
      task_id: task.id,
      status: task.status,
      statistics: task.statistics
    });
  }));

  api.get("/tasks/:taskId/diff", asyncHandler((req, res) => {
    res.json(service.getDiff(String(req.params.taskId), {
      view: typeof req.query.view === "string" ? req.query.view : undefined,
      onlyDiffs: req.query.only_diffs === "true",
      cursor: req.query.cursor ? Number(req.query.cursor) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined
    }));
  }));

  api.get("/tasks/:taskId/diff/blocks/:blockId", asyncHandler((req, res) => {
    res.json(service.getDiffBlock(String(req.params.taskId), String(req.params.blockId)));
  }));

  api.post("/reports", asyncHandler((req, res) => {
    res.status(201).json(service.createReport(req.body));
  }));

  api.get("/reports/:reportId/download", asyncHandler((req, res) => {
    const report = service.downloadReport(String(req.params.reportId));
    res.setHeader("Content-Type", report.contentType);
    res.setHeader("Content-Disposition", contentDispositionAttachment(report.fileName));
    res.send(Buffer.from(withUtf8Bom(report.content), "utf8"));
  }));

  api.post("/batch-groups", asyncHandler((req, res) => {
    res.status(201).json(service.createBatch(req.body));
  }));

  api.get("/batch-groups/:batchGroupId", asyncHandler((req, res) => {
    res.json(service.getBatchGroup(String(req.params.batchGroupId)));
  }));

  api.post("/tasks/:taskId/retry", asyncHandler((req, res) => {
    res.json(service.retryTask(String(req.params.taskId)));
  }));

  api.delete("/tasks/:taskId", asyncHandler((req, res) => {
    res.json(service.deleteTask(String(req.params.taskId)));
  }));

  app.use("/api", api);

  const staticDir = config.clientDist && resolve(config.clientDist);
  if (staticDir && existsSync(staticDir)) {
    app.use(express.static(staticDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(join(staticDir, "index.html"));
    });
  }

  app.use(errorMiddleware);
  return { app, db, service, config };
}

function parseOptionalBoolean(value: unknown): boolean | undefined {
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }
  return undefined;
}

function withUtf8Bom(content: string): string {
  return content.startsWith("\uFEFF") ? content : `\uFEFF${content}`;
}

function contentDispositionAttachment(fileName: string): string {
  const fallbackName = fileName.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${fallbackName}"; filename*=UTF-8''${encodeRfc5987Value(fileName)}`;
}

function encodeRfc5987Value(value: string): string {
  return encodeURIComponent(value).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { app, config } = createApp();
  app.listen(config.port, config.host, () => {
    console.log(`Local file diff workbench listening on http://${config.host}:${config.port}`);
  });
}
