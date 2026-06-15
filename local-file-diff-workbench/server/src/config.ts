import { basename, join } from "node:path";

export type RuntimeConfig = {
  host: string;
  port: number;
  dataDir: string;
  dbPath: string;
  uploadDir: string;
  clientDist: string | null;
  maxFileBytes: number;
  maxArchiveBytes: number;
  maxBatchTasks: number;
  archiveTextPreviewEnabled: boolean;
  archiveMaxPreviewBytes: number;
  archiveMaxEntries: number;
  jsonLimit: string;
};

const DEFAULT_MAX_FILE_BYTES = 5 * 1024 * 1024;
const DEFAULT_MAX_ARCHIVE_BYTES = 100 * 1024 * 1024;
const DEFAULT_MAX_BATCH_TASKS = 50;
const DEFAULT_ARCHIVE_MAX_PREVIEW_BYTES = 1024 * 1024;
const DEFAULT_ARCHIVE_MAX_ENTRIES = 5000;

function readNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function readBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) {
    return fallback;
  }
  return value === "true" || value === "1" || value.toLocaleLowerCase() === "yes";
}

export function getRuntimeConfig(overrides: Partial<RuntimeConfig> = {}): RuntimeConfig {
  const dataDir = overrides.dataDir ?? process.env.DATA_DIR ?? join(process.cwd(), "data");
  const maxFileBytes = overrides.maxFileBytes ?? readNumber(process.env.MAX_FILE_BYTES, DEFAULT_MAX_FILE_BYTES);
  const maxArchiveBytes = overrides.maxArchiveBytes ?? readNumber(process.env.ARCHIVE_MAX_BYTES, DEFAULT_MAX_ARCHIVE_BYTES);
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
    maxArchiveBytes,
    maxBatchTasks: overrides.maxBatchTasks ?? readNumber(process.env.MAX_BATCH_TASKS, DEFAULT_MAX_BATCH_TASKS),
    archiveTextPreviewEnabled: overrides.archiveTextPreviewEnabled ?? readBoolean(process.env.ARCHIVE_TEXT_PREVIEW_ENABLED, true),
    archiveMaxPreviewBytes: overrides.archiveMaxPreviewBytes ?? readNumber(process.env.ARCHIVE_MAX_PREVIEW_BYTES, DEFAULT_ARCHIVE_MAX_PREVIEW_BYTES),
    archiveMaxEntries: overrides.archiveMaxEntries ?? readNumber(process.env.ARCHIVE_MAX_ENTRIES, DEFAULT_ARCHIVE_MAX_ENTRIES),
    jsonLimit: overrides.jsonLimit ?? `${Math.ceil((maxFileBytes * 2.4) / (1024 * 1024))}mb`
  };
}

function defaultClientDist(): string {
  const cwd = process.cwd();
  return basename(cwd) === "server" ? join(cwd, "..", "client", "dist") : join(cwd, "client", "dist");
}
