export type CompareRules = {
  ignore_whitespace: boolean;
  ignore_blank_lines: boolean;
  ignore_case: boolean;
  normalize_line_endings: boolean;
};

export type DiffStatistics = {
  added_count: number;
  removed_count: number;
  modified_count: number;
  unchanged_count: number;
  has_diff: boolean;
};

export type InputContent = {
  id: string;
  side: "left" | "right";
  source_type: "pasted" | "upload";
  file_name: string | null;
  mime_type: string;
  encoding: string;
  size_bytes: number;
  content_hash: string;
  content_text?: string;
};

export type TaskStatus =
  | "draft_input"
  | "ready"
  | "comparing"
  | "compared_no_diff"
  | "compared_has_diff"
  | "failed"
  | "deleted";

export type TaskView = {
  id: string;
  title: string;
  status: TaskStatus;
  rules: CompareRules;
  statistics: DiffStatistics | null;
  left?: InputContent | null;
  right?: InputContent | null;
  latest_result_id?: string | null;
  batch_group_id?: string | null;
  error_code?: string | null;
  error_message?: string | null;
  compared_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type DiffBlock = {
  id: string;
  block_index: number;
  type: "added" | "removed" | "modified" | "context";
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
  type: DiffBlock["type"];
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

export type DiffView = {
  task_id: string;
  result_id: string;
  view: "side_by_side" | "unified";
  statistics: DiffStatistics;
  blocks: DiffBlock[];
  next_cursor: number | null;
};

export type ReportFormat = "txt" | "markdown" | "html";

export type ReportPreview = {
  report_id: string;
  task_id: string;
  format: ReportFormat;
  summary: string;
  preview: string;
  download_url: string;
};

export type BatchTaskInput = {
  title?: string;
  left: { source_type?: "pasted" | "upload"; file_name?: string; content_text: string };
  right: { source_type?: "pasted" | "upload"; file_name?: string; content_text: string };
  rules?: Partial<CompareRules>;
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

export type SupportedFileTypeGroup = {
  category: string;
  labels: string[];
  extensions: string[];
};
