import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { Database } from "../src/db.js";

let currentDb: Database | null = null;

function testServer() {
  const context = createApp({
    dbPath: ":memory:",
    clientDist: null,
    maxFileBytes: 1024 * 1024,
    maxBatchTasks: 5
  });
  currentDb = context.db;
  return request(context.app);
}

afterEach(() => {
  currentDb?.close();
  currentDb = null;
});

describe("local file diff API", () => {
  it("returns offline health", async () => {
    const api = testServer();
    const response = await api.get("/api/health").expect(200);

    expect(response.body).toMatchObject({
      status: "ok",
      offline_mode: true,
      storage: "sqlite",
      version: "0.1.0"
    });
  });

  it("rejects incomplete input", async () => {
    const api = testServer();
    const response = await api
      .post("/api/tasks")
      .send({
        left: { source_type: "pasted", content_text: "hello" },
        right: { source_type: "pasted", content_text: "" }
      })
      .expect(400);

    expect(response.body.error.code).toBe("INPUT_INCOMPLETE");
  });

  it("creates a task, compares text and returns diff blocks", async () => {
    const api = testServer();
    const created = await api
      .post("/api/tasks")
      .send({
        title: "contract-v1-v2",
        left: { source_type: "pasted", file_name: "old.txt", content_text: "alpha\nbeta\ngamma" },
        right: { source_type: "pasted", file_name: "new.txt", content_text: "alpha\nbeta changed\ngamma\ndelta" },
        rules: {
          ignore_whitespace: false,
          ignore_blank_lines: false,
          ignore_case: false,
          normalize_line_endings: true
        },
        auto_compare: true
      })
      .expect(201);

    expect(created.body.task.status).toBe("compared_has_diff");
    expect(created.body.task.statistics.has_diff).toBe(true);

    const taskId = created.body.task.id;
    const diff = await api.get(`/api/tasks/${taskId}/diff?view=side_by_side&only_diffs=true`).expect(200);

    expect(diff.body.blocks.map((block: { type: string }) => block.type)).toContain("modified");
    expect(diff.body.blocks.map((block: { type: string }) => block.type)).toContain("added");
  });

  it("recomputes after ignore-whitespace rule changes", async () => {
    const api = testServer();
    const created = await api
      .post("/api/tasks")
      .send({
        left: { source_type: "pasted", content_text: "a b" },
        right: { source_type: "pasted", content_text: "ab" },
        rules: {
          ignore_whitespace: false,
          ignore_blank_lines: false,
          ignore_case: false,
          normalize_line_endings: true
        },
        auto_compare: true
      })
      .expect(201);

    expect(created.body.task.statistics.has_diff).toBe(true);
    const taskId = created.body.task.id;
    const patched = await api
      .patch(`/api/tasks/${taskId}/rules`)
      .send({
        rules: {
          ignore_whitespace: true,
          ignore_blank_lines: false,
          ignore_case: false,
          normalize_line_endings: true
        },
        recompute: true
      })
      .expect(200);

    expect(patched.body.statistics.has_diff).toBe(false);
  });

  it("updates a task title and persists it in the task list", async () => {
    const api = testServer();
    const created = await api
      .post("/api/tasks")
      .send({
        left: { source_type: "pasted", content_text: "old" },
        right: { source_type: "pasted", content_text: "new" },
        auto_compare: true
      })
      .expect(201);

    const taskId = created.body.task.id;
    const renamed = await api
      .patch(`/api/tasks/${taskId}/title`)
      .send({ title: "合同版本差异" })
      .expect(200);

    expect(renamed.body.task.title).toBe("合同版本差异");

    const list = await api.get("/api/tasks").expect(200);
    expect(list.body.items[0].title).toBe("合同版本差异");
  });

  it("generates escaped HTML reports", async () => {
    const api = testServer();
    const created = await api
      .post("/api/tasks")
      .send({
        left: { source_type: "pasted", file_name: "old.txt", content_text: "safe" },
        right: { source_type: "pasted", file_name: "new.txt", content_text: "<script>alert(1)</script>" },
        auto_compare: true
      })
      .expect(201);

    const report = await api
      .post("/api/reports")
      .send({ task_id: created.body.task.id, format: "html" })
      .expect(201);

    expect(report.body.preview).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(report.body.preview).not.toContain("<script>alert(1)</script>");
  });

  it("creates mixed batch summaries without blocking successful tasks", async () => {
    const api = testServer();
    const created = await api
      .post("/api/batch-groups")
      .send({
        name: "mixed",
        auto_compare: true,
        tasks: [
          {
            title: "valid",
            left: { source_type: "pasted", content_text: "old" },
            right: { source_type: "pasted", content_text: "new" }
          },
          {
            title: "invalid",
            left: { source_type: "pasted", content_text: "old" },
            right: { source_type: "pasted", content_text: "" }
          }
        ]
      })
      .expect(201);

    expect(created.body.status).toBe("completed_with_failures");

    const group = await api.get(`/api/batch-groups/${created.body.batch_group_id}`).expect(200);
    expect(group.body.summary.total_count).toBe(2);
    expect(group.body.summary.has_diff_count).toBe(1);
    expect(group.body.summary.failed_count).toBe(1);
  });
});
