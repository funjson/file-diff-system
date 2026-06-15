import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import type { Database } from "./db.js";
import { computeArchiveDiff, computeLineDiff, computeTableDiff } from "./diffEngine.js";
import { AppError, notFound } from "./common/errors.js";
import { archiveExtensionOf, isArchiveExtension, isArchiveInput, parseArchiveSnapshot } from "./archiveContent.js";
import {
  detectedFileTypeLabel,
  isArchiveContentText,
  isSpreadsheetInput,
  parseTableText,
  readUploadedContent,
  sha256Buffer,
  supportedFileTypeGroups,
  supportedFileTypeLabels,
  validateUploadedBuffer
} from "./uploadContent.js";
import type {
  BatchSummary,
  CompareRules,
  CreateTaskRequest,
  DiffBlock,
  DiffStatistics,
  InputContentView,
  InputPayload,
  ReportFormat,
  TableDiffCell,
  TableDiffRow,
  TaskStatus,
  TaskView,
  UploadedFileStatus,
  UploadedFileView
} from "./types.js";

type ServiceConfig = {
  maxFileBytes: number;
  maxArchiveBytes: number;
  maxBatchTasks: number;
  uploadDir: string;
  archiveTextPreviewEnabled: boolean;
  archiveMaxPreviewBytes: number;
  archiveMaxEntries: number;
};

type Row = Record<string, any>;

const DEFAULT_RULES: CompareRules = {
  ignore_whitespace: false,
  ignore_blank_lines: false,
  ignore_case: false,
  normalize_line_endings: true
};

export class FileDiffService {
  constructor(
    private readonly db: Database,
    private readonly config: ServiceConfig
  ) {}

  health() {
    return {
      status: "ok",
      offline_mode: true,
      storage: "sqlite",
      version: "0.1.0"
    };
  }

  async uploadFiles(files: Express.Multer.File[] | undefined) {
    const inputFiles = files ?? [];
    if (inputFiles.length === 0) {
      throw new AppError("FILE_UPLOAD_EMPTY", "Choose at least one file to upload.", 400);
    }
    mkdirSync(this.config.uploadDir, { recursive: true });
    const items: UploadedFileView[] = [];

    for (const file of inputFiles) {
      items.push(await this.saveUploadedFile(file));
    }

    return { items };
  }

  listUploadedFiles(): { items: UploadedFileView[]; supported_types: string[]; supported_type_groups: ReturnType<typeof supportedFileTypeGroups> } {
    const rows = all<Row>(this.db, `
      SELECT *
      FROM uploaded_files
      WHERE deleted_at IS NULL
      ORDER BY updated_at DESC
    `);
    return {
      items: rows.map(mapUploadedFile),
      supported_types: supportedFileTypeLabels(),
      supported_type_groups: supportedFileTypeGroups()
    };
  }

  async refreshUploadedFiles(): Promise<{ items: UploadedFileView[]; supported_types: string[]; supported_type_groups: ReturnType<typeof supportedFileTypeGroups> }> {
    const rows = all<Row>(this.db, "SELECT * FROM uploaded_files WHERE deleted_at IS NULL");
    for (const row of rows) {
      await this.refreshUploadedFile(row.id);
    }
    return this.listUploadedFiles();
  }

  async getUploadedFileContent(fileId: string) {
    const file = await this.refreshUploadedFile(fileId);
    if (file.status !== "ready") {
      throw new AppError("FILE_UNREADABLE", file.error_message ?? "File is not ready for comparison.", 400, {
        file_id: file.id,
        status: file.status
      });
    }

    try {
      const content = await readUploadedContent(readFileSync(file.storage_path), file.extension, this.archiveReadOptions());
      return {
        file,
        content_text: content.contentText,
        encoding: content.encoding,
        content_kind: content.contentKind,
        archive: content.archive,
        archive_tree: content.archiveTree
      };
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      const message = error instanceof Error ? error.message : "文件读取失败，可能已损坏或无权限访问。";
      const updated = this.markUploadedFile(file.id, "unreadable", message);
      throw new AppError("FILE_UNREADABLE", updated.error_message ?? "File is unreadable.", 400);
    }
  }

  deleteUploadedFile(fileId: string) {
    const row = get<Row>(this.db, "SELECT * FROM uploaded_files WHERE id = ? AND deleted_at IS NULL", [fileId]);
    if (!row) {
      throw new AppError("FILE_NOT_FOUND", "Uploaded file not found.", 404);
    }
    const now = timestamp();
    run(this.db, "UPDATE uploaded_files SET deleted_at = ?, updated_at = ? WHERE id = ?", [now, now, fileId]);
    try {
      if (existsSync(row.storage_path)) {
        unlinkSync(row.storage_path);
      }
    } catch {
      // Keep the soft-deleted row even when local cleanup cannot remove the file.
    }
    return { deleted: true, file_id: fileId };
  }

  createTask(request: CreateTaskRequest, options: { batchGroupId?: string | null } = {}): TaskView {
    const left = this.validateInput("left", request.left);
    const right = this.validateInput("right", request.right);
    const rules = normalizeRules(request.rules);
    const now = timestamp();
    const leftId = this.insertInput("left", left, now);
    const rightId = this.insertInput("right", right, now);
    const ruleSetId = this.insertRuleSet(rules, now);
    const taskId = id("task");
    const title = request.title?.trim() || deriveTitle(left, right);
    const batchGroupId = request.batch_group_id ?? options.batchGroupId ?? null;

    run(this.db, `
      INSERT INTO diff_tasks (
        id, title, status, left_input_id, right_input_id, rule_set_id, batch_group_id,
        created_at, updated_at
      )
      VALUES (?, ?, 'ready', ?, ?, ?, ?, ?, ?)
    `, [taskId, title, leftId, rightId, ruleSetId, batchGroupId, now, now]);

    if (request.auto_compare ?? true) {
      return this.compareTask(taskId, true);
    }

    return this.getTask(taskId);
  }

  getTask(taskId: string, includeContent = false): TaskView {
    const row = this.getTaskRow(taskId, includeContent);
    if (!row) {
      throw notFound("task");
    }
    return mapTask(row, includeContent);
  }

  updateTaskTitle(taskId: string, titleInput: unknown): TaskView {
    this.getTask(taskId);
    if (typeof titleInput !== "string") {
      throw new AppError("TASK_TITLE_INVALID", "Task title must be a string.", 400);
    }
    const title = titleInput.trim();
    if (title.length === 0 || title.length > 160) {
      throw new AppError("TASK_TITLE_INVALID", "Task title must be 1-160 characters.", 400);
    }
    const now = timestamp();
    run(this.db, `
      UPDATE diff_tasks
      SET title = ?, updated_at = ?
      WHERE id = ? AND deleted_at IS NULL
    `, [title, now, taskId]);
    return this.getTask(taskId);
  }

  listTasks(query: {
    page?: number;
    pageSize?: number;
    status?: string;
    hasDiff?: boolean;
    batchGroupId?: string;
  }) {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
    const where = ["t.deleted_at IS NULL"];
    const params: any[] = [];

    if (query.status) {
      where.push("t.status = ?");
      params.push(query.status);
    }
    if (typeof query.hasDiff === "boolean") {
      where.push("dr.has_diff = ?");
      params.push(query.hasDiff ? 1 : 0);
    }
    if (query.batchGroupId) {
      where.push("t.batch_group_id = ?");
      params.push(query.batchGroupId);
    }

    const whereSql = where.join(" AND ");
    const totalRow = get<Row>(this.db, `
      SELECT COUNT(*) AS total
      FROM diff_tasks t
      LEFT JOIN diff_results dr ON dr.id = t.latest_result_id
      WHERE ${whereSql}
    `, params);
    const rows = all<Row>(this.db, `
      SELECT ${taskSelectColumns(false)}
      FROM diff_tasks t
      JOIN compare_rule_sets r ON r.id = t.rule_set_id
      LEFT JOIN input_contents li ON li.id = t.left_input_id
      LEFT JOIN input_contents ri ON ri.id = t.right_input_id
      LEFT JOIN diff_results dr ON dr.id = t.latest_result_id
      WHERE ${whereSql}
      ORDER BY t.updated_at DESC
      LIMIT ? OFFSET ?
    `, [...params, pageSize, (page - 1) * pageSize]);

    return {
      page,
      page_size: pageSize,
      total: Number(totalRow?.total ?? 0),
      items: rows.map((row) => mapTask(row, false))
    };
  }

  updateRules(taskId: string, rulesInput: Partial<CompareRules> | undefined, recompute = false) {
    const current = this.getTask(taskId);
    const rules = normalizeRules({ ...current.rules, ...rulesInput });
    const now = timestamp();
    const ruleSetId = this.insertRuleSet(rules, now);

    run(this.db, "UPDATE diff_results SET stale = 1, updated_at = ? WHERE task_id = ?", [now, taskId]);
    run(this.db, `
      UPDATE diff_tasks
      SET rule_set_id = ?, updated_at = ?
      WHERE id = ? AND deleted_at IS NULL
    `, [ruleSetId, now, taskId]);

    if (recompute) {
      const task = this.compareTask(taskId, true);
      return {
        task_id: task.id,
        status: task.status,
        result_stale: false,
        statistics: task.statistics
      };
    }

    const task = this.getTask(taskId);
    return {
      task_id: task.id,
      status: task.status,
      result_stale: Boolean(task.latest_result_id),
      statistics: task.statistics
    };
  }

  compareTask(taskId: string, _force = true): TaskView {
    const task = this.getTask(taskId, true);
    if (!task.left?.content_text || !task.right?.content_text) {
      throw new AppError("INPUT_INCOMPLETE", "Left and right text are required before compare.", 400);
    }

    const now = timestamp();
    run(this.db, `
      UPDATE diff_tasks
      SET status = 'comparing', error_code = NULL, error_message = NULL, updated_at = ?
      WHERE id = ? AND deleted_at IS NULL
    `, [now, taskId]);

    try {
      const result =
        isArchiveComparable(task.left, task.right)
          ? computeArchiveDiff(parseArchiveSnapshot(task.left.content_text), parseArchiveSnapshot(task.right.content_text), task.rules)
          : isSpreadsheetInput(task.left) && isSpreadsheetInput(task.right)
          ? computeTableDiff(parseTableText(task.left.content_text), parseTableText(task.right.content_text), task.rules)
          : computeLineDiff(task.left.content_text, task.right.content_text, task.rules);
      const resultId = id("result");
      const status: TaskStatus = result.statistics.has_diff ? "compared_has_diff" : "compared_no_diff";
      const computedAt = timestamp();

      run(this.db, "UPDATE diff_results SET stale = 1, updated_at = ? WHERE task_id = ?", [computedAt, taskId]);
      run(this.db, `
        INSERT INTO diff_results (
          id, task_id, rule_set_snapshot_json, added_count, removed_count, modified_count,
          unchanged_count, has_diff, stale, computed_at, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
      `, [
        resultId,
        taskId,
        JSON.stringify(task.rules),
        result.statistics.added_count,
        result.statistics.removed_count,
        result.statistics.modified_count,
        result.statistics.unchanged_count,
        result.statistics.has_diff ? 1 : 0,
        computedAt,
        computedAt,
        computedAt
      ]);

      for (const block of result.blocks) {
        const blockId = id("block");
        run(this.db, `
          INSERT INTO diff_blocks (
            id, result_id, block_index, type, left_start_line, left_end_line,
            right_start_line, right_end_line, left_text, right_text, display_text,
            table_json, archive_json, created_at, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          blockId,
          resultId,
          block.block_index,
          block.type,
          block.left_start_line ?? null,
          block.left_end_line ?? null,
          block.right_start_line ?? null,
          block.right_end_line ?? null,
          block.left_text ?? null,
          block.right_text ?? null,
          block.display_text ?? null,
          block.table ? JSON.stringify(block.table) : null,
          block.archive ? JSON.stringify(block.archive) : null,
          computedAt,
          computedAt
        ]);
      }

      run(this.db, `
        UPDATE diff_tasks
        SET status = ?, latest_result_id = ?, compared_at = ?, updated_at = ?
        WHERE id = ?
      `, [status, resultId, computedAt, computedAt, taskId]);

      if (task.batch_group_id) {
        this.refreshBatchSummary(task.batch_group_id);
      }

      return this.getTask(taskId);
    } catch (error) {
      const failedAt = timestamp();
      const message = error instanceof Error ? error.message : "Diff calculation failed.";
      run(this.db, `
        UPDATE diff_tasks
        SET status = 'failed', error_code = 'DIFF_FAILED', error_message = ?, updated_at = ?
        WHERE id = ?
      `, [message, failedAt, taskId]);
      if (task.batch_group_id) {
        this.refreshBatchSummary(task.batch_group_id);
      }
      throw error instanceof AppError ? error : new AppError("DIFF_FAILED", message, 500);
    }
  }

  getDiff(taskId: string, options: { view?: string; onlyDiffs?: boolean; cursor?: number; limit?: number }) {
    const task = this.getTask(taskId);
    if (!task.latest_result_id) {
      throw new AppError("RESULT_NOT_FOUND", "No diff result exists for this task.", 404);
    }
    const result = get<Row>(this.db, "SELECT * FROM diff_results WHERE id = ?", [task.latest_result_id]);
    if (!result) {
      throw new AppError("RESULT_NOT_FOUND", "No diff result exists for this task.", 404);
    }
    if (Number(result.stale) === 1) {
      throw new AppError("RESULT_STALE", "The current diff result is stale. Recompute before reading.", 409);
    }

    const limit = Math.min(500, Math.max(1, options.limit ?? 100));
    const cursor = Math.max(0, options.cursor ?? 0);
    const typeFilter = options.onlyDiffs ? "AND type <> 'context'" : "";
    const rows = all<Row>(this.db, `
      SELECT *
      FROM diff_blocks
      WHERE result_id = ? ${typeFilter}
      ORDER BY block_index ASC
      LIMIT ? OFFSET ?
    `, [task.latest_result_id, limit + 1, cursor]);

    const visibleRows = rows.slice(0, limit);
    const blocks = this.hydrateArchiveBlockTexts(taskId, visibleRows.map(mapBlock));
    return {
      task_id: taskId,
      result_id: task.latest_result_id,
      view: options.view === "unified" ? "unified" : "side_by_side",
      statistics: task.statistics,
      blocks,
      next_cursor: rows.length > limit ? cursor + limit : null
    };
  }

  getDiffBlock(taskId: string, blockId: string) {
    const task = this.getTask(taskId);
    if (!task.latest_result_id) {
      throw new AppError("RESULT_NOT_FOUND", "No diff result exists for this task.", 404);
    }
    const blocks = all<Row>(this.db, `
      SELECT *
      FROM diff_blocks
      WHERE result_id = ? AND type <> 'context'
      ORDER BY block_index ASC
    `, [task.latest_result_id]).map(mapBlock);
    const index = blocks.findIndex((block) => block.id === blockId);
    if (index === -1) {
      throw new AppError("BLOCK_NOT_FOUND", "Diff block not found.", 404);
    }
    return {
      block: blocks[index],
      previous_block_id: blocks[index - 1]?.id ?? null,
      next_block_id: blocks[index + 1]?.id ?? null
    };
  }

  createReport(request: { task_id?: string; format?: string; selected_block_id?: string | null }) {
    if (!request.task_id) {
      throw new AppError("TASK_NOT_FOUND", "task_id is required.", 400);
    }
    const format = parseReportFormat(request.format);
    const task = this.getTask(request.task_id);
    if (!task.latest_result_id) {
      throw new AppError("RESULT_NOT_FOUND", "No diff result exists for this task.", 404);
    }
    const result = get<Row>(this.db, "SELECT * FROM diff_results WHERE id = ?", [task.latest_result_id]);
    if (!result) {
      throw new AppError("RESULT_NOT_FOUND", "No diff result exists for this task.", 404);
    }
    if (Number(result.stale) === 1) {
      throw new AppError("RESULT_STALE", "Recompute diff before generating report.", 409);
    }
    const blocks = all<Row>(this.db, `
      SELECT *
      FROM diff_blocks
      WHERE result_id = ?
      ORDER BY block_index ASC
    `, [task.latest_result_id]).map(mapBlock);

    const selectedBlock = request.selected_block_id
      ? blocks.find((block) => block.id === request.selected_block_id) ?? null
      : null;
    const summary = formatSummary(task);
    const content = renderReport(format, task, blocks, selectedBlock);
    const now = timestamp();
    const reportId = id("report");

    run(this.db, `
      INSERT INTO diff_reports (
        id, task_id, result_id, format, selected_block_id, summary_text,
        content_text, content_hash, generated_at, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      reportId,
      task.id,
      task.latest_result_id,
      format,
      selectedBlock?.id ?? null,
      summary,
      content,
      sha256(content),
      now,
      now,
      now
    ]);

    return {
      report_id: reportId,
      task_id: task.id,
      format,
      summary,
      preview: content,
      download_url: `/api/reports/${reportId}/download`
    };
  }

  downloadReport(reportId: string) {
    const row = get<Row>(this.db, "SELECT * FROM diff_reports WHERE id = ?", [reportId]);
    if (!row) {
      throw new AppError("REPORT_NOT_FOUND", "Report not found.", 404);
    }
    return {
      fileName: `diff-report-${reportId}.${extensionFor(row.format)}`,
      contentType: contentTypeFor(row.format),
      content: String(row.content_text)
    };
  }

  createBatch(request: { name?: string; tasks?: CreateTaskRequest[]; auto_compare?: boolean }) {
    const tasks = request.tasks ?? [];
    if (tasks.length === 0) {
      throw new AppError("BATCH_EMPTY", "Batch must include at least one task.", 400);
    }
    if (tasks.length > this.config.maxBatchTasks) {
      throw new AppError("PAYLOAD_TOO_LARGE", "Batch task count exceeds the configured local limit.", 413, {
        max_batch_tasks: this.config.maxBatchTasks
      });
    }

    const now = timestamp();
    const batchId = id("batch");
    const name = request.name?.trim() || `批量对比 ${new Date().toLocaleString("zh-CN")}`;
    run(this.db, `
      INSERT INTO batch_groups (
        id, name, status, total_count, has_diff_count, no_diff_count, failed_count, created_at, updated_at
      )
      VALUES (?, ?, 'running', 0, 0, 0, 0, ?, ?)
    `, [batchId, name, now, now]);

    const taskIds: string[] = [];
    for (const item of tasks) {
      try {
        const task = this.createTask(
          { ...item, auto_compare: request.auto_compare ?? item.auto_compare ?? true, batch_group_id: batchId },
          { batchGroupId: batchId }
        );
        taskIds.push(task.id);
      } catch (error) {
        const failed = this.createFailedBatchTask(batchId, item, error);
        taskIds.push(failed.id);
      }
    }

    const summary = this.refreshBatchSummary(batchId);
    const group = this.getBatchGroup(batchId);
    return {
      batch_group_id: batchId,
      status: group.status,
      summary,
      task_ids: taskIds
    };
  }

  getBatchGroup(batchId: string) {
    const group = get<Row>(this.db, "SELECT * FROM batch_groups WHERE id = ? AND deleted_at IS NULL", [batchId]);
    if (!group) {
      throw new AppError("BATCH_GROUP_NOT_FOUND", "Batch group not found.", 404);
    }
    const tasks = all<Row>(this.db, `
      SELECT ${taskSelectColumns(false)}
      FROM diff_tasks t
      JOIN compare_rule_sets r ON r.id = t.rule_set_id
      LEFT JOIN input_contents li ON li.id = t.left_input_id
      LEFT JOIN input_contents ri ON ri.id = t.right_input_id
      LEFT JOIN diff_results dr ON dr.id = t.latest_result_id
      WHERE t.batch_group_id = ? AND t.deleted_at IS NULL
      ORDER BY t.created_at ASC
    `, [batchId]).map((row) => mapTask(row, false));

    return {
      id: group.id,
      name: group.name,
      status: group.status,
      summary: {
        total_count: Number(group.total_count),
        has_diff_count: Number(group.has_diff_count),
        no_diff_count: Number(group.no_diff_count),
        failed_count: Number(group.failed_count)
      },
      tasks
    };
  }

  retryTask(taskId: string) {
    const task = this.getTask(taskId, true);
    if (task.status !== "failed") {
      throw new AppError("TASK_NOT_RETRYABLE", "Only failed tasks can be retried.", 409);
    }
    if (!task.left?.content_text || !task.right?.content_text) {
      throw new AppError("TASK_NOT_RETRYABLE", "Task has no persisted left/right input to retry.", 409);
    }
    const compared = this.compareTask(taskId, true);
    return {
      task_id: compared.id,
      status: compared.status
    };
  }

  deleteTask(taskId: string) {
    const task = this.getTask(taskId);
    const now = timestamp();
    run(this.db, `
      UPDATE diff_tasks
      SET status = 'deleted', deleted_at = ?, updated_at = ?
      WHERE id = ? AND deleted_at IS NULL
    `, [now, now, taskId]);
    if (task.batch_group_id) {
      this.refreshBatchSummary(task.batch_group_id);
    }
    return { deleted: true, task_id: taskId };
  }

  private validateInput(side: "left" | "right", input: InputPayload | undefined): Required<InputPayload> {
    const contentText = input?.content_text ?? "";
    if (contentText.trim().length === 0) {
      throw new AppError("INPUT_INCOMPLETE", `${side} text is required.`, 400, { side });
    }
    if (contentText.includes("\u0000")) {
      throw new AppError("FILE_UNREADABLE", "Binary-like content is not supported in v0.1.", 400, { side });
    }
    const sizeBytes = Buffer.byteLength(contentText, "utf8");
    if (sizeBytes > this.config.maxFileBytes) {
      throw new AppError("PAYLOAD_TOO_LARGE", "Input text exceeds the configured local limit.", 413, {
        side,
        max_file_bytes: this.config.maxFileBytes
      });
    }
    const sourceType = input?.source_type ?? "pasted";
    if (sourceType !== "pasted" && sourceType !== "upload") {
      throw new AppError("FILE_UNREADABLE", "Unsupported input source type.", 400, { side });
    }

    return {
      source_type: sourceType,
      file_name: input?.file_name ?? null,
      mime_type: input?.mime_type ?? "text/plain",
      content_text: contentText
    };
  }

  private insertInput(side: "left" | "right", input: Required<InputPayload>, now: string): string {
    const inputId = id("input");
    const sizeBytes = Buffer.byteLength(input.content_text, "utf8");
    run(this.db, `
      INSERT INTO input_contents (
        id, side, source_type, file_name, mime_type, encoding, size_bytes,
        content_text, content_hash, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, 'utf-8', ?, ?, ?, ?, ?)
    `, [
      inputId,
      side,
      input.source_type,
      input.file_name,
      input.mime_type,
      sizeBytes,
      input.content_text,
      sha256(input.content_text),
      now,
      now
    ]);
    return inputId;
  }

  private insertRuleSet(rules: CompareRules, now: string): string {
    const ruleSetId = id("rules");
    run(this.db, `
      INSERT INTO compare_rule_sets (
        id, ignore_whitespace, ignore_blank_lines, ignore_case, normalize_line_endings,
        raw_options_json, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, '{}', ?, ?)
    `, [
      ruleSetId,
      boolToInt(rules.ignore_whitespace),
      boolToInt(rules.ignore_blank_lines),
      boolToInt(rules.ignore_case),
      boolToInt(rules.normalize_line_endings),
      now,
      now
    ]);
    return ruleSetId;
  }

  private getTaskRow(taskId: string, includeContent: boolean): Row | undefined {
    return get<Row>(this.db, `
      SELECT ${taskSelectColumns(includeContent)}
      FROM diff_tasks t
      JOIN compare_rule_sets r ON r.id = t.rule_set_id
      LEFT JOIN input_contents li ON li.id = t.left_input_id
      LEFT JOIN input_contents ri ON ri.id = t.right_input_id
      LEFT JOIN diff_results dr ON dr.id = t.latest_result_id
      WHERE t.id = ? AND t.deleted_at IS NULL
    `, [taskId]);
  }

  private createFailedBatchTask(batchId: string, request: CreateTaskRequest, error: unknown): TaskView {
    const now = timestamp();
    const ruleSetId = this.insertRuleSet(normalizeRules(request.rules), now);
    const taskId = id("task");
    const appError = error instanceof AppError ? error : new AppError("BATCH_ITEM_FAILED", "Batch item failed.", 400);

    run(this.db, `
      INSERT INTO diff_tasks (
        id, title, status, rule_set_id, batch_group_id, error_code, error_message, created_at, updated_at
      )
      VALUES (?, ?, 'failed', ?, ?, ?, ?, ?, ?)
    `, [
      taskId,
      request.title?.trim() || "批量任务",
      ruleSetId,
      batchId,
      appError.code,
      appError.message,
      now,
      now
    ]);

    return this.getTask(taskId);
  }

  private refreshBatchSummary(batchId: string): BatchSummary {
    const rows = all<Row>(this.db, `
      SELECT status
      FROM diff_tasks
      WHERE batch_group_id = ? AND deleted_at IS NULL
    `, [batchId]);
    const summary: BatchSummary = {
      total_count: rows.length,
      has_diff_count: rows.filter((row) => row.status === "compared_has_diff").length,
      no_diff_count: rows.filter((row) => row.status === "compared_no_diff").length,
      failed_count: rows.filter((row) => row.status === "failed").length
    };
    const finishedCount = summary.has_diff_count + summary.no_diff_count + summary.failed_count;
    const status =
      summary.total_count === 0
        ? "empty"
        : summary.failed_count > 0 && finishedCount === summary.total_count
          ? "completed_with_failures"
          : finishedCount === summary.total_count
            ? "completed"
            : "running";
    const now = timestamp();

    run(this.db, `
      UPDATE batch_groups
      SET status = ?, total_count = ?, has_diff_count = ?, no_diff_count = ?, failed_count = ?, updated_at = ?
      WHERE id = ?
    `, [
      status,
      summary.total_count,
      summary.has_diff_count,
      summary.no_diff_count,
      summary.failed_count,
      now,
      batchId
    ]);
    return summary;
  }

  private async saveUploadedFile(file: Express.Multer.File): Promise<UploadedFileView> {
    const now = timestamp();
    const originalName = normalizeOriginalName(file.originalname || "untitled");
    const extension = normalizeExtension(originalName);
    const contentHash = sha256Buffer(file.buffer);
    const duplicate = get<Row>(this.db, `
      SELECT *
      FROM uploaded_files
      WHERE deleted_at IS NULL
        AND original_name = ?
        AND size_bytes = ?
        AND content_hash = ?
      ORDER BY updated_at DESC
      LIMIT 1
    `, [originalName, file.size, contentHash]);

    if (duplicate) {
      return { ...mapUploadedFile(duplicate), duplicate: true };
    }

    const validation = this.validateUploadSize(file.size, extension) ?? await validateUploadedBuffer(file.buffer, extension, this.archiveReadOptions());
    const fileId = id("file");
    const storedName = `${fileId}${extension || ".txt"}`;
    const storagePath = resolve(join(this.config.uploadDir, storedName));
    mkdirSync(this.config.uploadDir, { recursive: true });
    writeFileSync(storagePath, file.buffer);

    run(this.db, `
      INSERT INTO uploaded_files (
        id, original_name, stored_name, mime_type, extension, file_type, size_bytes,
        content_hash, storage_path, status, error_message, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      fileId,
      originalName,
      storedName,
      file.mimetype || "application/octet-stream",
      extension,
      detectedFileTypeLabel(file.buffer, extension),
      file.size,
      contentHash,
      storagePath,
      validation.status,
      validation.errorMessage,
      now,
      now
    ]);

    return this.refreshUploadedFile(fileId);
  }

  private async refreshUploadedFile(fileId: string): Promise<UploadedFileView> {
    const row = get<Row>(this.db, "SELECT * FROM uploaded_files WHERE id = ? AND deleted_at IS NULL", [fileId]);
    if (!row) {
      throw new AppError("FILE_NOT_FOUND", "Uploaded file not found.", 404);
    }

    if (!existsSync(row.storage_path)) {
      return this.markUploadedFile(fileId, "missing", "后端保存的文件不存在，可能已被手动删除。");
    }

    try {
      const buffer = readFileSync(row.storage_path);
      const validation = this.validateUploadSize(Number(row.size_bytes), row.extension) ?? await validateUploadedBuffer(buffer, row.extension, this.archiveReadOptions());
      return this.markUploadedFile(fileId, validation.status, validation.errorMessage);
    } catch {
      return this.markUploadedFile(fileId, "unreadable", "文件读取失败，可能已损坏或无权限访问。");
    }
  }

  private markUploadedFile(fileId: string, status: UploadedFileStatus, errorMessage: string | null): UploadedFileView {
    const now = timestamp();
    run(this.db, `
      UPDATE uploaded_files
      SET status = ?, error_message = ?, updated_at = ?
      WHERE id = ? AND deleted_at IS NULL
    `, [status, errorMessage, now, fileId]);
    const row = get<Row>(this.db, "SELECT * FROM uploaded_files WHERE id = ?", [fileId]);
    if (!row) {
      throw new AppError("FILE_NOT_FOUND", "Uploaded file not found.", 404);
    }
    return mapUploadedFile(row);
  }

  private archiveReadOptions() {
    return {
      previewEnabled: this.config.archiveTextPreviewEnabled,
      maxPreviewBytes: this.config.archiveMaxPreviewBytes,
      maxEntries: this.config.archiveMaxEntries
    };
  }

  private validateUploadSize(sizeBytes: number, extension: string) {
    const archive = isArchiveExtension(extension);
    const maxBytes = archive ? this.config.maxArchiveBytes : this.config.maxFileBytes;
    if (sizeBytes <= maxBytes) {
      return null;
    }
    return {
      status: "unreadable" as const,
      errorMessage: archive
        ? `压缩包超过配置限制，当前最大支持 ${formatBytes(maxBytes)}。`
        : `文件超过配置限制，当前最大支持 ${formatBytes(maxBytes)}。`
    };
  }

  private hydrateArchiveBlockTexts(taskId: string, blocks: DiffBlock[]): DiffBlock[] {
    const needsHydration = blocks.some((block) => (
      block.archive &&
      ((block.archive.left_entry && block.left_text === null) || (block.archive.right_entry && block.right_text === null))
    ));
    if (!needsHydration) {
      return blocks;
    }

    try {
      const task = this.getTask(taskId, true);
      const leftArchive = task.left?.content_text ? parseArchiveSnapshot(task.left.content_text) : null;
      const rightArchive = task.right?.content_text ? parseArchiveSnapshot(task.right.content_text) : null;
      const leftEntries = new Map(leftArchive?.entries.map((entry) => [entry.path, entry]) ?? []);
      const rightEntries = new Map(rightArchive?.entries.map((entry) => [entry.path, entry]) ?? []);

      return blocks.map((block) => {
        if (!block.archive) {
          return block;
        }
        const leftText = block.left_text ?? leftEntries.get(block.archive.path)?.text ?? null;
        const rightText = block.right_text ?? rightEntries.get(block.archive.path)?.text ?? null;
        return {
          ...block,
          left_text: leftText,
          right_text: rightText,
          archive: {
            ...block.archive,
            left_text_available: leftText !== null,
            right_text_available: rightText !== null
          }
        };
      });
    } catch {
      return blocks;
    }
  }
}

function taskSelectColumns(includeContent: boolean): string {
  const leftContentColumn = includeContent ? ", li.content_text AS left_content_text" : "";
  const rightContentColumn = includeContent ? ", ri.content_text AS right_content_text" : "";
  return `
    t.id, t.title, t.status, t.latest_result_id, t.batch_group_id, t.error_code,
    t.error_message, t.compared_at, t.created_at, t.updated_at,
    r.ignore_whitespace AS rule_ignore_whitespace,
    r.ignore_blank_lines AS rule_ignore_blank_lines,
    r.ignore_case AS rule_ignore_case,
    r.normalize_line_endings AS rule_normalize_line_endings,
    li.id AS left_id, li.source_type AS left_source_type, li.file_name AS left_file_name,
    li.mime_type AS left_mime_type, li.encoding AS left_encoding, li.size_bytes AS left_size_bytes,
    li.content_hash AS left_content_hash${leftContentColumn},
    ri.id AS right_id, ri.source_type AS right_source_type, ri.file_name AS right_file_name,
    ri.mime_type AS right_mime_type, ri.encoding AS right_encoding, ri.size_bytes AS right_size_bytes,
    ri.content_hash AS right_content_hash${rightContentColumn},
    dr.id AS result_id, dr.added_count, dr.removed_count, dr.modified_count,
    dr.unchanged_count, dr.has_diff
  `;
}

function mapTask(row: Row, includeContent: boolean): TaskView {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    rules: {
      ignore_whitespace: intToBool(row.rule_ignore_whitespace),
      ignore_blank_lines: intToBool(row.rule_ignore_blank_lines),
      ignore_case: intToBool(row.rule_ignore_case),
      normalize_line_endings: intToBool(row.rule_normalize_line_endings)
    },
    statistics: row.result_id ? mapStatistics(row) : null,
    left: row.left_id ? mapInput(row, "left", includeContent) : null,
    right: row.right_id ? mapInput(row, "right", includeContent) : null,
    latest_result_id: row.latest_result_id,
    batch_group_id: row.batch_group_id,
    error_code: row.error_code,
    error_message: row.error_message,
    compared_at: row.compared_at,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function mapInput(row: Row, prefix: "left" | "right", includeContent: boolean): InputContentView {
  const input: InputContentView = {
    id: row[`${prefix}_id`],
    side: prefix,
    source_type: row[`${prefix}_source_type`],
    file_name: row[`${prefix}_file_name`],
    mime_type: row[`${prefix}_mime_type`],
    encoding: row[`${prefix}_encoding`],
    size_bytes: Number(row[`${prefix}_size_bytes`]),
    content_hash: row[`${prefix}_content_hash`]
  };
  if (includeContent) {
    input.content_text = row[`${prefix}_content_text`];
  }
  return input;
}

function mapStatistics(row: Row): DiffStatistics {
  return {
    added_count: Number(row.added_count),
    removed_count: Number(row.removed_count),
    modified_count: Number(row.modified_count),
    unchanged_count: Number(row.unchanged_count),
    has_diff: intToBool(row.has_diff)
  };
}

function mapBlock(row: Row): DiffBlock {
  return {
    id: row.id,
    block_index: Number(row.block_index),
    type: row.type,
    left_start_line: row.left_start_line === null ? null : Number(row.left_start_line),
    left_end_line: row.left_end_line === null ? null : Number(row.left_end_line),
    right_start_line: row.right_start_line === null ? null : Number(row.right_start_line),
    right_end_line: row.right_end_line === null ? null : Number(row.right_end_line),
    left_text: row.left_text,
    right_text: row.right_text,
    display_text: row.display_text,
    table: row.table_json ? JSON.parse(String(row.table_json)) : null,
    archive: row.archive_json ? JSON.parse(String(row.archive_json)) : null
  };
}

function mapUploadedFile(row: Row): UploadedFileView {
  return {
    id: row.id,
    original_name: row.original_name,
    stored_name: row.stored_name,
    mime_type: row.mime_type,
    extension: row.extension,
    file_type: row.file_type,
    size_bytes: Number(row.size_bytes),
    content_hash: row.content_hash,
    storage_path: row.storage_path,
    status: row.status,
    error_message: row.error_message,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function normalizeExtension(fileName: string): string {
  return archiveExtensionOf(fileName) || extname(fileName).toLocaleLowerCase();
}

function isArchiveComparable(left: InputContentView | null | undefined, right: InputContentView | null | undefined): left is InputContentView & { content_text: string } {
  return Boolean(
    left?.content_text &&
    right?.content_text &&
    (isArchiveInput(left) || isArchiveContentText(left.content_text)) &&
    (isArchiveInput(right) || isArchiveContentText(right.content_text))
  );
}

function normalizeOriginalName(fileName: string): string {
  const decoded = Buffer.from(fileName, "latin1").toString("utf8");
  return decoded !== fileName && !decoded.includes("\uFFFD") && looksLikeMojibake(fileName) ? decoded : fileName;
}

function looksLikeMojibake(value: string): boolean {
  return /[ÃÂÅÄåæçèéäö¤¥º­]/.test(value);
}

function normalizeRules(input: Partial<CompareRules> | undefined): CompareRules {
  const merged = { ...DEFAULT_RULES, ...(input ?? {}) };
  for (const [key, value] of Object.entries(merged)) {
    if (typeof value !== "boolean") {
      throw new AppError("RULE_INVALID", `${key} must be boolean.`, 400, { field: key });
    }
  }
  return merged;
}

function parseReportFormat(format: string | undefined): ReportFormat {
  if (format === "txt" || format === "markdown" || format === "html") {
    return format;
  }
  throw new AppError("REPORT_FORMAT_UNSUPPORTED", "Supported report formats are txt, markdown and html.", 400);
}

function renderReport(format: ReportFormat, task: TaskView, blocks: DiffBlock[], selectedBlock: DiffBlock | null): string {
  if (format === "html") {
    return renderHtmlReport(task, blocks, selectedBlock);
  }
  if (format === "txt") {
    return renderTextReport(task, blocks, selectedBlock);
  }
  return renderMarkdownReport(task, blocks, selectedBlock);
}

function renderMarkdownReport(task: TaskView, blocks: DiffBlock[], selectedBlock: DiffBlock | null): string {
  const selected = selectedBlock ? [selectedBlock] : blocks.filter((block) => block.type !== "context");
  if (hasArchiveDiff(selected)) {
    return renderArchiveMarkdownReport(task, selected);
  }
  if (hasTableDiff(selected)) {
    return renderSpreadsheetMarkdownReport(task, selected);
  }
  return [
    "# Diff Report",
    "",
    `- Task: ${task.title}`,
    `- Left: ${task.left?.file_name ?? "左侧文本"}`,
    `- Right: ${task.right?.file_name ?? "右侧文本"}`,
    `- Rules: ${formatRules(task.rules)}`,
    `- Statistics: ${formatStats(task.statistics)}`,
    "",
    "## Details",
    "",
    selected.length === 0 ? "No differences found." : selected.map(formatMarkdownBlock).join("\n\n")
  ].join("\n");
}

function renderTextReport(task: TaskView, blocks: DiffBlock[], selectedBlock: DiffBlock | null): string {
  const selected = selectedBlock ? [selectedBlock] : blocks.filter((block) => block.type !== "context");
  if (hasArchiveDiff(selected)) {
    return renderArchiveTextReport(task, selected);
  }
  if (hasTableDiff(selected)) {
    return renderSpreadsheetTextReport(task, selected);
  }
  return [
    "Diff Report",
    `Task: ${task.title}`,
    `Left: ${task.left?.file_name ?? "左侧文本"}`,
    `Right: ${task.right?.file_name ?? "右侧文本"}`,
    `Rules: ${formatRules(task.rules)}`,
    `Statistics: ${formatStats(task.statistics)}`,
    "",
    "Details:",
    selected.length === 0 ? "No differences found." : selected.map(formatTextBlock).join("\n\n")
  ].join("\n");
}

function renderHtmlReport(task: TaskView, blocks: DiffBlock[], selectedBlock: DiffBlock | null): string {
  const selected = selectedBlock ? [selectedBlock] : blocks.filter((block) => block.type !== "context");
  if (hasArchiveDiff(selected)) {
    return renderArchiveHtmlReport(task, selected);
  }
  if (hasTableDiff(selected)) {
    return renderSpreadsheetHtmlReport(task, selected);
  }
  const details = selected.length === 0
    ? "<p>No differences found.</p>"
    : selected.map((block) => `<section><h2>${escapeHtml(block.type)}</h2><pre>${escapeHtml(block.display_text ?? "")}</pre></section>`).join("");
  return [
    "<!doctype html>",
    '<html lang="zh-CN">',
    "<head>",
    '<meta charset="utf-8" />',
    "<title>Diff Report</title>",
    "<style>body{font-family:system-ui,sans-serif;margin:32px;line-height:1.5}pre{background:#f6f8fa;padding:12px;white-space:pre-wrap;border:1px solid #d0d7de}</style>",
    "</head>",
    "<body>",
    "<h1>Diff Report</h1>",
    `<p><strong>Task:</strong> ${escapeHtml(task.title)}</p>`,
    `<p><strong>Left:</strong> ${escapeHtml(task.left?.file_name ?? "左侧文本")}</p>`,
    `<p><strong>Right:</strong> ${escapeHtml(task.right?.file_name ?? "右侧文本")}</p>`,
    `<p><strong>Rules:</strong> ${escapeHtml(formatRules(task.rules))}</p>`,
    `<p><strong>Statistics:</strong> ${escapeHtml(formatStats(task.statistics))}</p>`,
    details,
    "</body>",
    "</html>"
  ].join("");
}

function formatMarkdownBlock(block: DiffBlock): string {
  return [
    `### ${block.type} #${block.block_index}`,
    "",
    "```diff",
    block.display_text ?? "",
    "```"
  ].join("\n");
}

function formatTextBlock(block: DiffBlock): string {
  return [`[${block.type} #${block.block_index}]`, block.display_text ?? ""].join("\n");
}

type SpreadsheetReportRow = {
  key: string;
  block: DiffBlock;
  type: DiffBlock["type"];
  leftLine: number | null;
  rightLine: number | null;
  changedCells: SpreadsheetReportCell[];
  preview: string;
};

type SpreadsheetReportCell = {
  column: string;
  leftValue: string;
  rightValue: string;
  status: TableDiffCell["status"];
};

function renderSpreadsheetMarkdownReport(task: TaskView, blocks: DiffBlock[]): string {
  const rows = collectSpreadsheetReportRows(blocks);
  const summary = summarizeSpreadsheetRows(rows);
  return [
    "# Spreadsheet Diff Report",
    "",
    `- Task: ${task.title}`,
    `- Left: ${task.left?.file_name ?? "左侧表格"}`,
    `- Right: ${task.right?.file_name ?? "右侧表格"}`,
    `- Rules: ${formatRules(task.rules)}`,
    `- Row statistics: ${formatStats(task.statistics)}`,
    `- Changed rows: ${rows.length}`,
    `- Added rows: ${summary.addedRows}`,
    `- Removed rows: ${summary.removedRows}`,
    `- Modified rows: ${summary.modifiedRows}`,
    `- Changed cells: ${summary.changedCells}`,
    "",
    "## Difference Index",
    "",
    rows.length === 0 ? "No differences found." : renderSpreadsheetMarkdownIndex(rows),
    "",
    "## Cell Changes",
    "",
    rows.length === 0 ? "No cell changes found." : rows.map(renderSpreadsheetMarkdownRowDetail).join("\n\n")
  ].join("\n");
}

function renderSpreadsheetTextReport(task: TaskView, blocks: DiffBlock[]): string {
  const rows = collectSpreadsheetReportRows(blocks);
  const summary = summarizeSpreadsheetRows(rows);
  return [
    "Spreadsheet Diff Report",
    `Task: ${task.title}`,
    `Left: ${task.left?.file_name ?? "左侧表格"}`,
    `Right: ${task.right?.file_name ?? "右侧表格"}`,
    `Rules: ${formatRules(task.rules)}`,
    `Row statistics: ${formatStats(task.statistics)}`,
    `Changed rows: ${rows.length}`,
    `Added rows: ${summary.addedRows}`,
    `Removed rows: ${summary.removedRows}`,
    `Modified rows: ${summary.modifiedRows}`,
    `Changed cells: ${summary.changedCells}`,
    "",
    "Difference Index:",
    rows.length === 0 ? "No differences found." : rows.map(formatSpreadsheetTextIndexRow).join("\n"),
    "",
    "Cell Changes:",
    rows.length === 0 ? "No cell changes found." : rows.map(formatSpreadsheetTextRowDetail).join("\n\n")
  ].join("\n");
}

function renderSpreadsheetHtmlReport(task: TaskView, blocks: DiffBlock[]): string {
  const rows = collectSpreadsheetReportRows(blocks);
  const summary = summarizeSpreadsheetRows(rows);
  const indexRows = rows.map((row) => `
    <tr class="${escapeHtml(row.type)}">
      <td>${escapeHtml(blockLabelText(row.type))}</td>
      <td>${escapeHtml(formatNullableLine(row.leftLine))}</td>
      <td>${escapeHtml(formatNullableLine(row.rightLine))}</td>
      <td>${escapeHtml(formatChangedColumns(row))}</td>
      <td>${escapeHtml(row.preview)}</td>
    </tr>
  `).join("");
  const detailSections = rows.map((row) => `
    <section class="detail ${escapeHtml(row.type)}">
      <h2>${escapeHtml(formatSpreadsheetRowTitle(row))}</h2>
      <table>
        <thead><tr><th>Column</th><th>Left value</th><th>Right value</th><th>Status</th></tr></thead>
        <tbody>${row.changedCells.map((cell) => `
          <tr class="${escapeHtml(cell.status)}">
            <td>${escapeHtml(cell.column)}</td>
            <td>${escapeHtml(cell.leftValue)}</td>
            <td>${escapeHtml(cell.rightValue)}</td>
            <td>${escapeHtml(cell.status)}</td>
          </tr>
        `).join("")}</tbody>
      </table>
    </section>
  `).join("");

  return [
    "<!doctype html>",
    '<html lang="zh-CN">',
    "<head>",
    '<meta charset="utf-8" />',
    "<title>Spreadsheet Diff Report</title>",
    "<style>",
    "body{font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;margin:32px;line-height:1.5;color:#1f252d;background:#f6f8fb}",
    "main{max-width:1180px;margin:0 auto;background:#fff;border:1px solid #d9dee5;border-radius:10px;padding:24px;box-shadow:0 14px 38px rgba(31,48,70,.1)}",
    "h1{margin-top:0} .meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin:16px 0}",
    ".pill{border:1px solid #d9dee5;border-radius:8px;padding:10px;background:#fbfcfd}.pill strong{display:block;font-size:20px;color:#0f5fb8}",
    "table{width:100%;border-collapse:collapse;margin:12px 0 24px;background:#fff}th,td{border:1px solid #d9dee5;padding:8px;text-align:left;vertical-align:top}th{background:#eef5fb}",
    "tr.added,section.added{background:#effaf2}tr.removed,section.removed{background:#fff1f1}tr.modified,section.modified{background:#fff9de}",
    "tr.added td,.added .added{background:#dafbe1}tr.removed td,.removed .removed{background:#ffebe9}tr.modified td,.modified .modified{background:#ffe58f}",
    ".detail{border:1px solid #d9dee5;border-left-width:5px;border-radius:8px;padding:12px;margin:14px 0}.detail h2{margin:0 0 8px;font-size:18px}",
    "</style>",
    "</head>",
    "<body><main>",
    "<h1>Spreadsheet Diff Report</h1>",
    `<p><strong>Task:</strong> ${escapeHtml(task.title)}</p>`,
    `<p><strong>Left:</strong> ${escapeHtml(task.left?.file_name ?? "左侧表格")} · <strong>Right:</strong> ${escapeHtml(task.right?.file_name ?? "右侧表格")}</p>`,
    `<p><strong>Rules:</strong> ${escapeHtml(formatRules(task.rules))}</p>`,
    '<div class="meta">',
    `<div class="pill"><strong>${rows.length}</strong>Changed rows</div>`,
    `<div class="pill"><strong>${summary.modifiedRows}</strong>Modified rows</div>`,
    `<div class="pill"><strong>${summary.addedRows}</strong>Added rows</div>`,
    `<div class="pill"><strong>${summary.removedRows}</strong>Removed rows</div>`,
    `<div class="pill"><strong>${summary.changedCells}</strong>Changed cells</div>`,
    "</div>",
    "<h2>Difference Index</h2>",
    rows.length === 0 ? "<p>No differences found.</p>" : `<table><thead><tr><th>Type</th><th>Left row</th><th>Right row</th><th>Changed columns</th><th>Preview</th></tr></thead><tbody>${indexRows}</tbody></table>`,
    "<h2>Cell Changes</h2>",
    rows.length === 0 ? "<p>No cell changes found.</p>" : detailSections,
    "</main></body>",
    "</html>"
  ].join("");
}

function hasTableDiff(blocks: DiffBlock[]): boolean {
  return blocks.some((block) => Boolean(block.table));
}

function hasArchiveDiff(blocks: DiffBlock[]): boolean {
  return blocks.some((block) => Boolean(block.archive));
}

function renderArchiveMarkdownReport(task: TaskView, blocks: DiffBlock[]): string {
  const archiveBlocks = blocks.filter((block) => block.archive);
  const summary = summarizeArchiveBlocks(archiveBlocks);
  return [
    "# Archive Diff Report",
    "",
    `- Task: ${task.title}`,
    `- Left: ${task.left?.file_name ?? "left archive"}`,
    `- Right: ${task.right?.file_name ?? "right archive"}`,
    `- Rules: ${formatRules(task.rules)}`,
    `- Changed files: ${archiveBlocks.length}`,
    `- Added files: ${summary.added}`,
    `- Removed files: ${summary.removed}`,
    `- Modified files: ${summary.modified}`,
    "",
    "## Directory Diff",
    "",
    renderArchiveMarkdownIndex(archiveBlocks),
    "",
    "## File Content Diffs",
    "",
    archiveBlocks.length === 0 ? "No differences found." : archiveBlocks.map(renderArchiveMarkdownDetail).join("\n\n")
  ].join("\n");
}

function renderArchiveTextReport(task: TaskView, blocks: DiffBlock[]): string {
  const archiveBlocks = blocks.filter((block) => block.archive);
  const summary = summarizeArchiveBlocks(archiveBlocks);
  return [
    "Archive Diff Report",
    `Task: ${task.title}`,
    `Left: ${task.left?.file_name ?? "left archive"}`,
    `Right: ${task.right?.file_name ?? "right archive"}`,
    `Rules: ${formatRules(task.rules)}`,
    `Changed files: ${archiveBlocks.length}`,
    `Added files: ${summary.added}`,
    `Removed files: ${summary.removed}`,
    `Modified files: ${summary.modified}`,
    "",
    "Directory Diff:",
    archiveBlocks.length === 0 ? "No differences found." : archiveBlocks.map(formatArchiveTextIndexRow).join("\n"),
    "",
    "File Content Diffs:",
    archiveBlocks.length === 0 ? "No differences found." : archiveBlocks.map(formatArchiveTextDetail).join("\n\n")
  ].join("\n");
}

function renderArchiveHtmlReport(task: TaskView, blocks: DiffBlock[]): string {
  const archiveBlocks = blocks.filter((block) => block.archive);
  const summary = summarizeArchiveBlocks(archiveBlocks);
  const rows = archiveBlocks.map((block) => `
    <tr class="${escapeHtml(block.type)}">
      <td>${escapeHtml(blockLabelText(block.type))}</td>
      <td>${escapeHtml(block.archive?.path ?? "")}</td>
      <td>${escapeHtml(formatArchiveEntryMeta(block.archive?.left_entry))}</td>
      <td>${escapeHtml(formatArchiveEntryMeta(block.archive?.right_entry))}</td>
    </tr>
  `).join("");
  const details = archiveBlocks.map((block) => `
    <section class="detail ${escapeHtml(block.type)}">
      <h2>${escapeHtml(block.archive?.path ?? "")}</h2>
      <pre>${escapeHtml(block.display_text ?? "Content diff is unavailable.")}</pre>
    </section>
  `).join("");

  return [
    "<!doctype html>",
    '<html lang="zh-CN">',
    "<head>",
    '<meta charset="utf-8" />',
    "<title>Archive Diff Report</title>",
    "<style>",
    "body{font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;margin:32px;line-height:1.5;color:#1f252d;background:#f6f8fb}",
    "main{max-width:1180px;margin:0 auto;background:#fff;border:1px solid #d9dee5;border-radius:10px;padding:24px;box-shadow:0 14px 38px rgba(31,48,70,.1)}",
    "h1{margin-top:0}.meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin:16px 0}",
    ".pill{border:1px solid #d9dee5;border-radius:8px;padding:10px;background:#fbfcfd}.pill strong{display:block;font-size:20px;color:#0f5fb8}",
    "table{width:100%;border-collapse:collapse;margin:12px 0 24px;background:#fff}th,td{border:1px solid #d9dee5;padding:8px;text-align:left;vertical-align:top}th{background:#eef5fb}",
    "tr.added,.detail.added{background:#effaf2}tr.removed,.detail.removed{background:#fff1f1}tr.modified,.detail.modified{background:#fff9de}",
    ".detail{border:1px solid #d9dee5;border-left-width:5px;border-radius:8px;padding:12px;margin:14px 0}.detail h2{margin:0 0 8px;font-size:18px}pre{white-space:pre-wrap;background:#f7f9fc;border:1px solid #d9dee5;padding:10px;overflow:auto}",
    "</style>",
    "</head>",
    "<body><main>",
    "<h1>Archive Diff Report</h1>",
    `<p><strong>Task:</strong> ${escapeHtml(task.title)}</p>`,
    `<p><strong>Left:</strong> ${escapeHtml(task.left?.file_name ?? "left archive")} · <strong>Right:</strong> ${escapeHtml(task.right?.file_name ?? "right archive")}</p>`,
    '<div class="meta">',
    `<div class="pill"><strong>${archiveBlocks.length}</strong>Changed files</div>`,
    `<div class="pill"><strong>${summary.modified}</strong>Modified</div>`,
    `<div class="pill"><strong>${summary.added}</strong>Added</div>`,
    `<div class="pill"><strong>${summary.removed}</strong>Removed</div>`,
    "</div>",
    "<h2>Directory Diff</h2>",
    archiveBlocks.length === 0 ? "<p>No differences found.</p>" : `<table><thead><tr><th>Type</th><th>Path</th><th>Left</th><th>Right</th></tr></thead><tbody>${rows}</tbody></table>`,
    "<h2>File Content Diffs</h2>",
    archiveBlocks.length === 0 ? "<p>No content diffs found.</p>" : details,
    "</main></body>",
    "</html>"
  ].join("");
}

function summarizeArchiveBlocks(blocks: DiffBlock[]) {
  return {
    added: blocks.filter((block) => block.type === "added").length,
    removed: blocks.filter((block) => block.type === "removed").length,
    modified: blocks.filter((block) => block.type === "modified").length
  };
}

function renderArchiveMarkdownIndex(blocks: DiffBlock[]): string {
  if (blocks.length === 0) {
    return "No differences found.";
  }
  return [
    "| Type | Path | Left | Right |",
    "| --- | --- | --- | --- |",
    ...blocks.map((block) => `| ${blockLabelText(block.type)} | ${escapeMarkdownCell(block.archive?.path ?? "")} | ${escapeMarkdownCell(formatArchiveEntryMeta(block.archive?.left_entry))} | ${escapeMarkdownCell(formatArchiveEntryMeta(block.archive?.right_entry))} |`)
  ].join("\n");
}

function renderArchiveMarkdownDetail(block: DiffBlock): string {
  return [
    `### ${blockLabelText(block.type)} ${block.archive?.path ?? ""}`,
    "",
    "```diff",
    block.display_text ?? "Content diff is unavailable.",
    "```"
  ].join("\n");
}

function formatArchiveTextIndexRow(block: DiffBlock): string {
  return `- ${blockLabelText(block.type)} ${block.archive?.path ?? ""} | left: ${formatArchiveEntryMeta(block.archive?.left_entry)} | right: ${formatArchiveEntryMeta(block.archive?.right_entry)}`;
}

function formatArchiveTextDetail(block: DiffBlock): string {
  return [`[${blockLabelText(block.type)} ${block.archive?.path ?? ""}]`, block.display_text ?? "Content diff is unavailable."].join("\n");
}

function formatArchiveEntryMeta(entry: { size_bytes: number; content_hash: string; text_truncated?: boolean } | null | undefined): string {
  if (!entry) {
    return "-";
  }
  return `${entry.size_bytes} bytes / ${entry.content_hash.slice(0, 12)}${entry.text_truncated ? " / truncated" : ""}`;
}

function collectSpreadsheetReportRows(blocks: DiffBlock[]): SpreadsheetReportRow[] {
  const rows: SpreadsheetReportRow[] = [];
  for (const block of blocks) {
    if (!block.table) {
      continue;
    }
    block.table.rows.forEach((row, rowIndex) => {
      if (row.type === "context") {
        return;
      }
      const changedCells = collectChangedCells(row, block.table?.column_count ?? 0);
      rows.push({
        key: `${block.id}-${rowIndex}`,
        block,
        type: row.type,
        leftLine: row.left_line_number,
        rightLine: row.right_line_number,
        changedCells,
        preview: previewSpreadsheetRow(row)
      });
    });
  }
  return rows;
}

function collectChangedCells(row: TableDiffRow, columnCount: number): SpreadsheetReportCell[] {
  const maxColumns = Math.max(columnCount, row.left_cells.length, row.right_cells.length);
  const cells: SpreadsheetReportCell[] = [];
  for (let index = 0; index < maxColumns; index += 1) {
    const left = row.left_cells[index] ?? { value: "", status: "empty" as const };
    const right = row.right_cells[index] ?? { value: "", status: "empty" as const };
    if (!isChangedReportCell(left) && !isChangedReportCell(right)) {
      continue;
    }
    cells.push({
      column: spreadsheetColumnLabel(index + 1),
      leftValue: left.value,
      rightValue: right.value,
      status: right.status !== "empty" && right.status !== "unchanged" ? right.status : left.status
    });
  }
  return cells;
}

function isChangedReportCell(cell: TableDiffCell): boolean {
  return cell.status !== "unchanged" && cell.status !== "empty";
}

function summarizeSpreadsheetRows(rows: SpreadsheetReportRow[]) {
  return {
    addedRows: rows.filter((row) => row.type === "added").length,
    removedRows: rows.filter((row) => row.type === "removed").length,
    modifiedRows: rows.filter((row) => row.type === "modified").length,
    changedCells: rows.reduce((total, row) => total + row.changedCells.length, 0)
  };
}

function renderSpreadsheetMarkdownIndex(rows: SpreadsheetReportRow[]): string {
  return [
    "| Type | Left row | Right row | Changed columns | Preview |",
    "| --- | ---: | ---: | --- | --- |",
    ...rows.map((row) => `| ${escapeMarkdownCell(blockLabelText(row.type))} | ${formatNullableLine(row.leftLine)} | ${formatNullableLine(row.rightLine)} | ${escapeMarkdownCell(formatChangedColumns(row))} | ${escapeMarkdownCell(row.preview)} |`)
  ].join("\n");
}

function renderSpreadsheetMarkdownRowDetail(row: SpreadsheetReportRow): string {
  return [
    `### ${formatSpreadsheetRowTitle(row)}`,
    "",
    "| Column | Left value | Right value | Status |",
    "| --- | --- | --- | --- |",
    ...row.changedCells.map((cell) => `| ${cell.column} | ${escapeMarkdownCell(cell.leftValue)} | ${escapeMarkdownCell(cell.rightValue)} | ${cell.status} |`)
  ].join("\n");
}

function formatSpreadsheetTextIndexRow(row: SpreadsheetReportRow): string {
  return `- ${blockLabelText(row.type)} L${formatNullableLine(row.leftLine)} / R${formatNullableLine(row.rightLine)} columns ${formatChangedColumns(row)} | ${row.preview}`;
}

function formatSpreadsheetTextRowDetail(row: SpreadsheetReportRow): string {
  return [
    `[${formatSpreadsheetRowTitle(row)}]`,
    ...row.changedCells.map((cell) => `- ${cell.column}: ${cell.leftValue || "(empty)"} -> ${cell.rightValue || "(empty)"} (${cell.status})`)
  ].join("\n");
}

function formatSpreadsheetRowTitle(row: SpreadsheetReportRow): string {
  return `${blockLabelText(row.type)} #${row.block.block_index} L${formatNullableLine(row.leftLine)} / R${formatNullableLine(row.rightLine)} (${formatChangedColumns(row)})`;
}

function formatChangedColumns(row: SpreadsheetReportRow): string {
  return row.changedCells.length > 0 ? row.changedCells.map((cell) => cell.column).join(", ") : "-";
}

function previewSpreadsheetRow(row: TableDiffRow): string {
  const source = row.type === "removed" ? row.left_cells : row.right_cells;
  const values = source.map((cell) => cell.value).filter(Boolean).slice(0, 4);
  return values.length > 0 ? values.join(" | ") : "(empty row)";
}

function blockLabelText(type: DiffBlock["type"]): string {
  return {
    added: "Added",
    removed: "Removed",
    modified: "Modified",
    context: "Unchanged"
  }[type];
}

function formatNullableLine(line: number | null): string {
  return line === null ? "-" : String(line);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function spreadsheetColumnLabel(index: number): string {
  let current = index;
  let label = "";
  while (current > 0) {
    current -= 1;
    label = String.fromCharCode(65 + (current % 26)) + label;
    current = Math.floor(current / 26);
  }
  return label;
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\r?\n/g, "<br>");
}

function formatSummary(task: TaskView): string {
  const left = task.left?.file_name ?? "左侧文本";
  const right = task.right?.file_name ?? "右侧文本";
  return `${left} vs ${right}: ${formatStats(task.statistics)}`;
}

function formatStats(stats: DiffStatistics | null): string {
  if (!stats) {
    return "no result";
  }
  return `${stats.added_count} added, ${stats.removed_count} removed, ${stats.modified_count} modified, ${stats.unchanged_count} unchanged`;
}

function formatRules(rules: CompareRules): string {
  return [
    rules.ignore_whitespace ? "ignore whitespace" : "keep whitespace",
    rules.ignore_blank_lines ? "ignore blank lines" : "keep blank lines",
    rules.ignore_case ? "ignore case" : "case sensitive",
    rules.normalize_line_endings ? "normalize line endings" : "keep line endings"
  ].join(", ");
}

function deriveTitle(left: Required<InputPayload>, right: Required<InputPayload>): string {
  const leftName = left.file_name?.trim() || "left text";
  const rightName = right.file_name?.trim() || "right text";
  return `${leftName} vs ${rightName}`;
}

function contentTypeFor(format: ReportFormat): string {
  return format === "html" ? "text/html; charset=utf-8" : format === "markdown" ? "text/markdown; charset=utf-8" : "text/plain; charset=utf-8";
}

function extensionFor(format: ReportFormat): string {
  return format === "markdown" ? "md" : format;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function id(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

function timestamp(): string {
  return new Date().toISOString();
}

function boolToInt(value: boolean): number {
  return value ? 1 : 0;
}

function intToBool(value: unknown): boolean {
  return Number(value) === 1;
}

function get<T>(db: Database, sql: string, params: any[] = []): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}

function all<T>(db: Database, sql: string, params: any[] = []): T[] {
  return db.prepare(sql).all(...params) as T[];
}

function run(db: Database, sql: string, params: any[] = []): void {
  db.prepare(sql).run(...params);
}
