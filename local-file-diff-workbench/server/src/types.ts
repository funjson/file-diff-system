export type SourceType = "pasted" | "upload";
export type TaskStatus =
  | "draft_input"
  | "ready"
  | "comparing"
  | "compared_no_diff"
  | "compared_has_diff"
  | "failed"
  | "deleted";

export type ReportFormat = "txt" | "markdown" | "html";
export type DiffBlockType = "added" | "removed" | "modified" | "context";

export type CompareRules = {
  ignore_whitespace: boolean;
  ignore_blank_lines: boolean;
  ignore_case: boolean;
  normalize_line_endings: boolean;
};

export type InputPayload = {
  source_type?: SourceType;
  file_name?: string | null;
  mime_type?: string | null;
  content_text?: string;
};

export type CreateTaskRequest = {
  title?: string;
  left?: InputPayload;
  right?: InputPayload;
  rules?: Partial<CompareRules>;
  auto_compare?: boolean;
  batch_group_id?: string | null;
};

export type DiffStatistics = {
  added_count: number;
  removed_count: number;
  modified_count: number;
  unchanged_count: number;
  has_diff: boolean;
};

export type DiffBlock = {
  id: string;
  block_index: number;
  type: DiffBlockType;
  left_start_line?: number | null;
  left_end_line?: number | null;
  right_start_line?: number | null;
  right_end_line?: number | null;
  left_text?: string | null;
  right_text?: string | null;
  display_text?: string | null;
  table?: TableDiffPayload | null;
  archive?: ArchiveDiffPayload | null;
};

export type TableCellStatus = "unchanged" | "added" | "removed" | "modified" | "empty";

export type TableDiffCell = {
  value: string;
  status: TableCellStatus;
};

export type TableDiffRow = {
  left_line_number: number | null;
  right_line_number: number | null;
  type: DiffBlockType;
  left_cells: TableDiffCell[];
  right_cells: TableDiffCell[];
};

export type TableDiffPayload = {
  column_count: number;
  rows: TableDiffRow[];
};

export type ArchivePreviewKind = "text" | "markdown" | "html" | "code" | "binary";

export type ArchiveEntry = {
  path: string;
  file_name: string;
  extension: string;
  size_bytes: number;
  content_hash: string;
  preview_kind: ArchivePreviewKind;
  language?: string | null;
  text?: string | null;
  text_truncated: boolean;
};

export type ArchiveEntrySummary = Omit<ArchiveEntry, "text">;

export type ArchiveSnapshot = {
  kind: "archive";
  archive_type: string;
  entries: ArchiveEntry[];
  total_entries: number;
  preview_enabled: boolean;
  max_preview_bytes: number;
};

export type ArchiveDiffPayload = {
  path: string;
  file_name: string;
  preview_kind: ArchivePreviewKind;
  language?: string | null;
  left_entry?: ArchiveEntrySummary | null;
  right_entry?: ArchiveEntrySummary | null;
  left_text_available: boolean;
  right_text_available: boolean;
  text_truncated: boolean;
};

export type InputContentView = {
  id: string;
  side: "left" | "right";
  source_type: SourceType;
  file_name: string | null;
  mime_type: string;
  encoding: string;
  size_bytes: number;
  content_hash: string;
  content_text?: string;
};

export type TaskView = {
  id: string;
  title: string;
  status: TaskStatus;
  rules: CompareRules;
  statistics: DiffStatistics | null;
  left?: InputContentView | null;
  right?: InputContentView | null;
  latest_result_id?: string | null;
  batch_group_id?: string | null;
  error_code?: string | null;
  error_message?: string | null;
  compared_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type BatchSummary = {
  total_count: number;
  has_diff_count: number;
  no_diff_count: number;
  failed_count: number;
};

export type UploadedFileStatus = "ready" | "unsupported" | "unreadable" | "missing";

export type UploadedFileView = {
  id: string;
  original_name: string;
  stored_name: string;
  mime_type: string;
  extension: string;
  file_type: string;
  size_bytes: number;
  content_hash: string;
  storage_path: string;
  status: UploadedFileStatus;
  error_message: string | null;
  duplicate?: boolean;
  created_at: string;
  updated_at: string;
};
