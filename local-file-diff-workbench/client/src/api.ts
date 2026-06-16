import type { ArchiveSnapshot, BatchTaskInput, CompareRules, DiffView, ReportFormat, ReportPreview, SupportedFileTypeGroup, TaskView, UploadedFileView } from "./types";

type ApiErrorBody = {
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, unknown>;
  };
};

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details: Record<string, unknown> = {}
  ) {
    super(message);
  }
}

const diffPageLimit = 500;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {})
    }
  });
  if (!response.ok) {
    let body: ApiErrorBody = {};
    try {
      body = await response.json();
    } catch {
      // Keep the contract-shaped fallback below.
    }
    throw new ApiError(
      body.error?.code ?? "API_ERROR",
      body.error?.message ?? "本地 API 请求失败",
      body.error?.details ?? {}
    );
  }
  return response.json() as Promise<T>;
}

function diffSearchParams(view: "side_by_side" | "unified", onlyDiffs: boolean, cursor?: number | null) {
  const search = new URLSearchParams({
    view,
    only_diffs: String(onlyDiffs),
    limit: String(diffPageLimit)
  });
  if (cursor !== undefined && cursor !== null) {
    search.set("cursor", String(cursor));
  }
  return search;
}

async function requestDiffPage(taskId: string, view: "side_by_side" | "unified", onlyDiffs: boolean, cursor?: number | null) {
  const search = diffSearchParams(view, onlyDiffs, cursor);
  return request<DiffView>(`/api/tasks/${taskId}/diff?${search.toString()}`);
}

function hasArchiveBlocks(diff: DiffView) {
  return diff.blocks.some((block) => Boolean(block.archive));
}

export const api = {
  async listFiles() {
    return request<{ items: UploadedFileView[]; supported_types: string[]; supported_type_groups?: SupportedFileTypeGroup[] }>("/api/files");
  },

  async uploadFiles(files: File[]) {
    const formData = new FormData();
    files.forEach((file) => formData.append("files", file));
    const response = await fetch("/api/files", {
      method: "POST",
      body: formData
    });
    if (!response.ok) {
      let body: ApiErrorBody = {};
      try {
        body = await response.json();
      } catch {
        // Keep the contract-shaped fallback below.
      }
      throw new ApiError(
        body.error?.code ?? "API_ERROR",
        body.error?.message ?? "文件上传失败",
        body.error?.details ?? {}
      );
    }
    return response.json() as Promise<{ items: UploadedFileView[] }>;
  },

  async refreshFiles() {
    return request<{ items: UploadedFileView[]; supported_types: string[]; supported_type_groups?: SupportedFileTypeGroup[] }>("/api/files/refresh", {
      method: "POST"
    });
  },

  async getFileContent(fileId: string) {
    return request<{
      file: UploadedFileView;
      content_text: string;
      encoding?: string;
      content_kind?: "text" | "table" | "archive";
      archive?: ArchiveSnapshot;
      archive_tree?: string;
    }>(
      `/api/files/${fileId}/content`
    );
  },

  async deleteFile(fileId: string) {
    return request<{ deleted: boolean; file_id: string }>(`/api/files/${fileId}`, { method: "DELETE" });
  },

  async createTask(payload: {
    title?: string;
    left: { source_type: "pasted" | "upload"; file_name?: string | null; mime_type?: string | null; content_text: string };
    right: { source_type: "pasted" | "upload"; file_name?: string | null; mime_type?: string | null; content_text: string };
    rules: CompareRules;
    auto_compare: boolean;
  }) {
    return request<{ task: TaskView }>("/api/tasks", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  async getTask(taskId: string) {
    return request<{ task: TaskView }>(`/api/tasks/${taskId}`);
  },

  async updateTaskTitle(taskId: string, title: string) {
    return request<{ task: TaskView }>(`/api/tasks/${taskId}/title`, {
      method: "PATCH",
      body: JSON.stringify({ title })
    });
  },

  async listTasks() {
    return request<{ page: number; page_size: number; total: number; items: TaskView[] }>("/api/tasks?page_size=100");
  },

  async updateRules(taskId: string, rules: CompareRules) {
    return request<{ task_id: string; status: string; result_stale: boolean; statistics: TaskView["statistics"] }>(
      `/api/tasks/${taskId}/rules`,
      {
        method: "PATCH",
        body: JSON.stringify({ rules, recompute: true })
      }
    );
  },

  async getDiff(taskId: string, view: "side_by_side" | "unified", onlyDiffs: boolean) {
    const firstPage = await requestDiffPage(taskId, view, onlyDiffs);
    if (!firstPage.next_cursor || !hasArchiveBlocks(firstPage)) {
      return firstPage;
    }

    const blocks = [...firstPage.blocks];
    const seenCursors = new Set<number>();
    let nextCursor: number | null = firstPage.next_cursor;
    while (nextCursor !== null && !seenCursors.has(nextCursor)) {
      seenCursors.add(nextCursor);
      const page = await requestDiffPage(taskId, view, onlyDiffs, nextCursor);
      blocks.push(...page.blocks);
      nextCursor = page.next_cursor;
    }

    return {
      ...firstPage,
      blocks,
      next_cursor: nextCursor
    };
  },

  async createReport(taskId: string, format: ReportFormat, selectedBlockId?: string | null) {
    return request<ReportPreview>("/api/reports", {
      method: "POST",
      body: JSON.stringify({ task_id: taskId, format, selected_block_id: selectedBlockId ?? null })
    });
  },

  async createBatchGroup(name: string, tasks: BatchTaskInput[]) {
    return request<{ batch_group_id: string; status: string; task_ids: string[] }>("/api/batch-groups", {
      method: "POST",
      body: JSON.stringify({ name, tasks, auto_compare: true })
    });
  },

  async retryTask(taskId: string) {
    return request<{ task_id: string; status: string }>(`/api/tasks/${taskId}/retry`, { method: "POST" });
  },

  async deleteTask(taskId: string) {
    return request<{ deleted: boolean; task_id: string }>(`/api/tasks/${taskId}`, { method: "DELETE" });
  }
};
