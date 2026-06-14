import { basename, join } from "node:path";

export type RuntimeConfig = {
  host: string;
  port: number;
  dataDir: string;
  dbPath: string;
  uploadDir: string;
  clientDist: string | null;
  maxFileBytes: number;
  maxBatchTasks: number;
  jsonLimit: string;
};

const DEFAULT_MAX_FILE_BYTES = 5 * 1024 * 1024;
const DEFAULT_MAX_BATCH_TASKS = 50;

function readNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getRuntimeConfig(overrides: Partial<RuntimeConfig> = {}): RuntimeConfig {
  const dataDir = overrides.dataDir ?? process.env.DATA_DIR ?? join(process.cwd(), "data");
  const maxFileBytes = overrides.maxFileBytes ?? readNumber(process.env.MAX_FILE_BYTES, DEFAULT_MAX_FILE_BYTES);
  const clientDist = Object.hasOwn(overrides, "clientDist")
    ? overrides.clientDist ?? null
    : process.env.CLIENT_DIST ?? defaultClientDist();

  return {
    host: overrides.host ?? process.env.HOST ?? "127.0.0.1",
    port: overrides.port ?? readNumber(process.env.PORT, 4000),
    dataDir,
    dbPath: overrides.dbPath ?? process.env.DB_PATH ?? join(dataDir, "file-diff.sqlite"),
    uploadDir: overrides.uploadDir ?? process.env.UPLOAD_DIR ?? join(dataDir, "uploads"),
    clientDist,
    maxFileBytes,
    maxBatchTasks: overrides.maxBatchTasks ?? readNumber(process.env.MAX_BATCH_TASKS, DEFAULT_MAX_BATCH_TASKS),
    jsonLimit: overrides.jsonLimit ?? `${Math.ceil((maxFileBytes * 2.4) / (1024 * 1024))}mb`
  };
}

function defaultClientDist(): string {
  const cwd = process.cwd();
  return basename(cwd) === "server" ? join(cwd, "..", "client", "dist") : join(cwd, "client", "dist");
}
