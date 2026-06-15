import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

export type Database = DatabaseSync;

export function openDatabase(dbPath: string): Database {
  if (dbPath !== ":memory:") {
    mkdirSync(dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");
  runMigrations(db);
  recoverRunningTasks(db);
  return db;
}

function runMigrations(db: Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS compare_rule_sets (
      id TEXT PRIMARY KEY,
      ignore_whitespace INTEGER NOT NULL DEFAULT 0,
      ignore_blank_lines INTEGER NOT NULL DEFAULT 0,
      ignore_case INTEGER NOT NULL DEFAULT 0,
      normalize_line_endings INTEGER NOT NULL DEFAULT 1,
      raw_options_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS input_contents (
      id TEXT PRIMARY KEY,
      side TEXT NOT NULL CHECK (side IN ('left', 'right')),
      source_type TEXT NOT NULL CHECK (source_type IN ('upload', 'pasted')),
      file_name TEXT,
      mime_type TEXT NOT NULL DEFAULT 'text/plain',
      encoding TEXT NOT NULL DEFAULT 'utf-8',
      size_bytes INTEGER NOT NULL DEFAULT 0,
      content_text TEXT NOT NULL,
      content_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS diff_tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft_input',
      left_input_id TEXT,
      right_input_id TEXT,
      rule_set_id TEXT NOT NULL,
      latest_result_id TEXT,
      batch_group_id TEXT,
      error_code TEXT,
      error_message TEXT,
      compared_at TEXT,
      deleted_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (left_input_id) REFERENCES input_contents(id),
      FOREIGN KEY (right_input_id) REFERENCES input_contents(id),
      FOREIGN KEY (rule_set_id) REFERENCES compare_rule_sets(id),
      FOREIGN KEY (latest_result_id) REFERENCES diff_results(id),
      FOREIGN KEY (batch_group_id) REFERENCES batch_groups(id)
    );

    CREATE TABLE IF NOT EXISTS diff_results (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      rule_set_snapshot_json TEXT NOT NULL,
      added_count INTEGER NOT NULL DEFAULT 0,
      removed_count INTEGER NOT NULL DEFAULT 0,
      modified_count INTEGER NOT NULL DEFAULT 0,
      unchanged_count INTEGER NOT NULL DEFAULT 0,
      has_diff INTEGER NOT NULL DEFAULT 0,
      stale INTEGER NOT NULL DEFAULT 0,
      computed_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (task_id) REFERENCES diff_tasks(id)
    );

    CREATE TABLE IF NOT EXISTS diff_blocks (
      id TEXT PRIMARY KEY,
      result_id TEXT NOT NULL,
      block_index INTEGER NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('added', 'removed', 'modified', 'context')),
      left_start_line INTEGER,
      left_end_line INTEGER,
      right_start_line INTEGER,
      right_end_line INTEGER,
      left_text TEXT,
      right_text TEXT,
      display_text TEXT,
      table_json TEXT,
      archive_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (result_id) REFERENCES diff_results(id),
      UNIQUE (result_id, block_index)
    );

    CREATE TABLE IF NOT EXISTS diff_reports (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      result_id TEXT NOT NULL,
      format TEXT NOT NULL CHECK (format IN ('txt', 'markdown', 'html')),
      selected_block_id TEXT,
      summary_text TEXT NOT NULL,
      content_text TEXT NOT NULL,
      content_hash TEXT NOT NULL,
      generated_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (task_id) REFERENCES diff_tasks(id),
      FOREIGN KEY (result_id) REFERENCES diff_results(id),
      FOREIGN KEY (selected_block_id) REFERENCES diff_blocks(id)
    );

    CREATE TABLE IF NOT EXISTS batch_groups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'empty',
      total_count INTEGER NOT NULL DEFAULT 0,
      has_diff_count INTEGER NOT NULL DEFAULT 0,
      no_diff_count INTEGER NOT NULL DEFAULT 0,
      failed_count INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS uploaded_files (
      id TEXT PRIMARY KEY,
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
      extension TEXT NOT NULL,
      file_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      content_hash TEXT NOT NULL,
      storage_path TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('ready', 'unsupported', 'unreadable', 'missing')),
      error_message TEXT,
      deleted_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_input_hash ON input_contents(content_hash);
    CREATE INDEX IF NOT EXISTS idx_task_status_updated ON diff_tasks(status, updated_at);
    CREATE INDEX IF NOT EXISTS idx_task_batch ON diff_tasks(batch_group_id);
    CREATE INDEX IF NOT EXISTS idx_result_task_stale ON diff_results(task_id, stale);
    CREATE INDEX IF NOT EXISTS idx_block_result_type ON diff_blocks(result_id, type);
    CREATE INDEX IF NOT EXISTS idx_uploaded_file_hash ON uploaded_files(content_hash, size_bytes, original_name);
    CREATE INDEX IF NOT EXISTS idx_uploaded_file_status ON uploaded_files(status, updated_at);
  `);

  ensureColumn(db, "diff_blocks", "table_json", "TEXT");
  ensureColumn(db, "diff_blocks", "archive_json", "TEXT");
}

function ensureColumn(db: Database, table: string, column: string, definition: string): void {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!rows.some((row) => row.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function recoverRunningTasks(db: Database): void {
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE diff_tasks
    SET status = 'failed',
        error_code = 'DIFF_FAILED',
        error_message = '任务在上次本地进程结束时未完成，可重试。',
        updated_at = ?
    WHERE status = 'comparing'
  `).run(now);
}
