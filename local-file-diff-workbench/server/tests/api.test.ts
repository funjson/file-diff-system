import request from "supertest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { execFileSync } from "node:child_process";
import { path7za } from "7zip-bin";
import iconv from "iconv-lite";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { CreateAppOptions } from "../src/app.js";
import type { Database } from "../src/db.js";

let currentDb: Database | null = null;
let currentUploadDir: string | null = null;

function testServer(overrides: CreateAppOptions = {}) {
  currentUploadDir = mkdtempSync(join(tmpdir(), "file-diff-upload-"));
  const context = createApp({
    dbPath: ":memory:",
    uploadDir: currentUploadDir,
    clientDist: null,
    maxFileBytes: 1024 * 1024,
    maxBatchTasks: 5,
    ...overrides
  });
  currentDb = context.db;
  return request(context.app);
}

afterEach(() => {
  currentDb?.close();
  currentDb = null;
  if (currentUploadDir) {
    rmSync(currentUploadDir, { recursive: true, force: true });
    currentUploadDir = null;
  }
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

    const metadataOnly = await api.get(`/api/tasks/${taskId}`).expect(200);
    expect(metadataOnly.body.task.left.content_text).toBeUndefined();
    expect(metadataOnly.body.task.right.content_text).toBeUndefined();

    const withContent = await api.get(`/api/tasks/${taskId}?include_content=true`).expect(200);
    expect(withContent.body.task.left.content_text).toContain("alpha");
    expect(withContent.body.task.right.content_text).toContain("beta changed");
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

  it("uploads files, detects duplicates, reads content and deletes file records", async () => {
    const api = testServer();
    const uploaded = await api
      .post("/api/files")
      .attach("files", Buffer.from("alpha\nbeta"), { filename: "a.txt", contentType: "text/plain" })
      .expect(201);

    expect(uploaded.body.items[0]).toMatchObject({
      original_name: "a.txt",
      extension: ".txt",
      file_type: "TXT",
      status: "ready"
    });
    expect(uploaded.body.items[0].storage_path).toContain("file_");

    const duplicate = await api
      .post("/api/files")
      .attach("files", Buffer.from("alpha\nbeta"), { filename: "a.txt", contentType: "text/plain" })
      .expect(201);

    expect(duplicate.body.items[0].duplicate).toBe(true);

    const fileId = uploaded.body.items[0].id;
    const content = await api.get(`/api/files/${fileId}/content`).expect(200);
    expect(content.body.content_text).toBe("alpha\nbeta");

    await api.delete(`/api/files/${fileId}`).expect(200);
    const listed = await api.get("/api/files").expect(200);
    expect(listed.body.items.find((item: { id: string }) => item.id === fileId)).toBeUndefined();
  });

  it("decodes Chinese CSV files saved with GB18030 encoding", async () => {
    const api = testServer();
    const csv = iconv.encode("名称,数量\n苹果,2\n香蕉,3", "gb18030");
    const uploaded = await api
      .post("/api/files")
      .attach("files", csv, { filename: "库存.csv", contentType: "text/csv" })
      .expect(201);

    expect(uploaded.body.items[0]).toMatchObject({
      original_name: "库存.csv",
      file_type: "CSV",
      status: "ready"
    });

    const content = await api.get(`/api/files/${uploaded.body.items[0].id}/content`).expect(200);
    expect(content.body.encoding).toBe("gb18030");
    expect(content.body.content_kind).toBe("table");
    expect(content.body.content_text.charCodeAt(0)).toBe(0xfeff);
    expect(content.body.content_text).toContain("苹果");
    expect(content.body.content_text).not.toContain(`苹${String.fromCharCode(0xfffd)}`);
  });

  it("parses XLSX content renamed as CSV and returns cell-level table diff", async () => {
    const api = testServer();
    const oldWorkbook = createMinimalXlsx([
      ["名称", "数量"],
      ["苹果", "2"],
      ["香蕉", "3"]
    ]);
    const newWorkbook = createMinimalXlsx([
      ["名称", "数量"],
      ["苹果", "5"],
      ["香蕉", "3"],
      ["梨", "1"]
    ]);

    const uploaded = await api
      .post("/api/files")
      .attach("files", oldWorkbook, { filename: "old.csv", contentType: "text/csv" })
      .attach("files", newWorkbook, { filename: "new.csv", contentType: "text/csv" })
      .expect(201);

    const leftFile = uploaded.body.items.find((item: { original_name: string }) => item.original_name === "old.csv");
    const rightFile = uploaded.body.items.find((item: { original_name: string }) => item.original_name === "new.csv");
    expect(leftFile.file_type).toBe("Excel");
    expect(rightFile.status).toBe("ready");

    const leftContent = await api.get(`/api/files/${leftFile.id}/content`).expect(200);
    const rightContent = await api.get(`/api/files/${rightFile.id}/content`).expect(200);
    expect(leftContent.body.content_kind).toBe("table");
    expect(leftContent.body.content_text.charCodeAt(0)).toBe(0xfeff);
    expect(leftContent.body.content_text).toContain("苹果");

    const created = await api
      .post("/api/tasks")
      .send({
        left: {
          source_type: "upload",
          file_name: leftFile.original_name,
          mime_type: leftFile.mime_type,
          content_text: leftContent.body.content_text
        },
        right: {
          source_type: "upload",
          file_name: rightFile.original_name,
          mime_type: rightFile.mime_type,
          content_text: rightContent.body.content_text
        },
        auto_compare: true
      })
      .expect(201);

    const diff = await api.get(`/api/tasks/${created.body.task.id}/diff?view=side_by_side&only_diffs=true`).expect(200);
    const modified = diff.body.blocks.find((block: { type: string }) => block.type === "modified");
    const added = diff.body.blocks.find((block: { type: string }) => block.type === "added");

    expect(modified.table.rows[0].left_cells[1]).toMatchObject({ value: "2", status: "modified" });
    expect(modified.table.rows[0].right_cells[1]).toMatchObject({ value: "5", status: "modified" });
    expect(added.table.rows[0].right_cells[0]).toMatchObject({ value: "梨", status: "added" });

    const markdownReport = await api
      .post("/api/reports")
      .send({ task_id: created.body.task.id, format: "markdown" })
      .expect(201);
    expect(markdownReport.body.preview).toContain("Spreadsheet Diff Report");
    expect(markdownReport.body.preview).toContain("Changed rows: 2");
    expect(markdownReport.body.preview).toContain("Changed cells: 3");
    expect(markdownReport.body.preview).toContain("| Modified | 2 | 2 | B |");
    expect(markdownReport.body.preview).toContain("| B | 2 | 5 | modified |");
    expect(markdownReport.body.preview).toContain("| A |  | 梨 | added |");

    const downloadedReport = await api.get(markdownReport.body.download_url).expect(200);
    expect(downloadedReport.headers["content-type"]).toContain("charset=utf-8");
    expect(downloadedReport.text.charCodeAt(0)).toBe(0xfeff);
    expect(downloadedReport.text).toContain("苹果");

    const htmlReport = await api
      .post("/api/reports")
      .send({ task_id: created.body.task.id, format: "html" })
      .expect(201);
    expect(htmlReport.body.preview).toContain("Spreadsheet Diff Report");
    expect(htmlReport.body.preview).toContain("Changed cells");
    expect(htmlReport.body.preview).toContain("<td>B</td>");
    expect(htmlReport.body.preview).toContain("<td>5</td>");
  });

  it("uploads archives, compares file trees and reports changed file content", async () => {
    const api = testServer();
    const leftArchive = createZipArchive({
      "README.md": "# 文档\n保持一致",
      "src/App.java": "class App { int value = 1; }\n",
      "lib/nested.jar": "nested archive bytes"
    });
    const rightArchive = createZipArchive({
      "README.md": "# 文档\n保持一致",
      "src/App.java": "class App { int value = 2; }\n",
      "docs/new.txt": "新增文件\n"
    });

    const uploaded = await api
      .post("/api/files")
      .attach("files", leftArchive, { filename: "old.jar", contentType: "application/java-archive" })
      .attach("files", rightArchive, { filename: "new.war", contentType: "application/java-archive" })
      .expect(201);

    const leftFile = uploaded.body.items.find((item: { original_name: string }) => item.original_name === "old.jar");
    const rightFile = uploaded.body.items.find((item: { original_name: string }) => item.original_name === "new.war");
    expect(leftFile.file_type).toContain("JAR");
    expect(rightFile.file_type).toContain("WAR");

    const leftContent = await api.get(`/api/files/${leftFile.id}/content`).expect(200);
    const rightContent = await api.get(`/api/files/${rightFile.id}/content`).expect(200);
    expect(leftContent.body.content_kind).toBe("archive");
    expect(leftContent.body.archive.entries.map((entry: { path: string }) => entry.path)).toContain("src/App.java");
    expect(leftContent.body.archive_tree).toContain("App.java");

    const created = await api
      .post("/api/tasks")
      .send({
        left: {
          source_type: "upload",
          file_name: leftFile.original_name,
          mime_type: leftFile.mime_type,
          content_text: leftContent.body.content_text
        },
        right: {
          source_type: "upload",
          file_name: rightFile.original_name,
          mime_type: rightFile.mime_type,
          content_text: rightContent.body.content_text
        },
        auto_compare: true
      })
      .expect(201);

    const diff = await api.get(`/api/tasks/${created.body.task.id}/diff?view=side_by_side&only_diffs=false`).expect(200);
    const archiveBlocks = diff.body.blocks.filter((block: { archive?: unknown }) => block.archive);
    expect(archiveBlocks.find((block: { archive: { path: string }; type: string }) => block.archive.path === "src/App.java")).toMatchObject({ type: "modified" });
    expect(archiveBlocks.find((block: { archive: { path: string }; type: string }) => block.archive.path === "docs/new.txt")).toMatchObject({ type: "added" });
    expect(archiveBlocks.find((block: { archive: { path: string }; type: string }) => block.archive.path === "lib/nested.jar")).toMatchObject({ type: "removed" });
    const readmeBlock = archiveBlocks.find((block: { archive: { path: string }; type: string }) => block.archive.path === "README.md");
    expect(readmeBlock).toMatchObject({
      type: "context",
      archive: {
        left_text_available: true,
        right_text_available: true
      }
    });
    expect(readmeBlock.left_text).toContain("文档");
    expect(readmeBlock.right_text).toContain("文档");

    const report = await api
      .post("/api/reports")
      .send({ task_id: created.body.task.id, format: "markdown" })
      .expect(201);
    expect(report.body.preview).toContain("Archive Diff Report");
    expect(report.body.preview).toContain("Directory Diff");
    expect(report.body.preview).toContain("src/App.java");
    expect(report.body.preview).toContain("value = 2");
  });

  it("allows archive uploads above the regular text file size limit", async () => {
    const api = testServer({ maxFileBytes: 128, maxArchiveBytes: 1024 * 1024 });
    const archive = createZipArchive({
      "src/LargeEnough.java": "class LargeEnough { String text = \"archive upload can exceed text limit\"; }\n"
    });
    expect(archive.length).toBeGreaterThan(128);

    const uploaded = await api
      .post("/api/files")
      .attach("files", archive, { filename: "limit-test.jar", contentType: "application/java-archive" })
      .expect(201);

    expect(uploaded.body.items[0]).toMatchObject({
      file_type: "JAR 压缩包",
      status: "ready"
    });
  });

  it("keeps archive support groups aligned with multipart archive upload validation", async () => {
    const api = testServer();
    const listed = await api.get("/api/files").expect(200);
    const archiveGroup = listed.body.supported_type_groups.find((group: { category: string }) => group.category === "压缩包类型");
    expect(archiveGroup.extensions).toEqual(expect.arrayContaining([".tar.gz", ".tar.xz", ".gzip", ".bzip2", ".txz"]));
    expect(archiveGroup.labels).toContain("TAR.GZ 压缩包");

    const archive = createZipArchive({
      "config/app.yml": "name: demo\n"
    });
    const uploaded = await api
      .post("/api/files")
      .attach("files", archive, { filename: "bundle.tar.gz", contentType: "application/gzip" })
      .expect(201);

    expect(uploaded.body.items[0]).toMatchObject({
      extension: ".tar.gz",
      file_type: "TAR.GZ 压缩包",
      status: "ready"
    });
  });

  it("falls back to another archive extractor when a configured extractor is unavailable", async () => {
    const previousExtractor = process.env.ARCHIVE_EXTRACTOR_PATH;
    process.env.ARCHIVE_EXTRACTOR_PATH = "missing-file-diff-extractor";
    try {
      const api = testServer();
      const archive = createZipArchive({
        "src/Fallback.java": "class Fallback {}\n"
      });

      const uploaded = await api
        .post("/api/files")
        .attach("files", archive, { filename: "fallback.jar", contentType: "application/java-archive" })
        .expect(201);

      expect(uploaded.body.items[0]).toMatchObject({
        file_type: "JAR 压缩包",
        status: "ready"
      });
    } finally {
      if (previousExtractor === undefined) {
        delete process.env.ARCHIVE_EXTRACTOR_PATH;
      } else {
        process.env.ARCHIVE_EXTRACTOR_PATH = previousExtractor;
      }
    }
  });

  it("keeps unsupported files in the library with an error state", async () => {
    const api = testServer();
    const uploaded = await api
      .post("/api/files")
      .attach("files", Buffer.from([1, 2, 3]), { filename: "image.png", contentType: "image/png" })
      .expect(201);

    expect(uploaded.body.items[0].status).toBe("unsupported");
    expect(uploaded.body.items[0].error_message).toContain("暂不支持");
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

function createMinimalXlsx(rows: string[][]): Buffer {
  const sheetXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    `<dimension ref="A1:${columnName(Math.max(...rows.map((row) => row.length), 1))}${rows.length || 1}"/>`,
    "<sheetData>",
    rows
      .map((row, rowIndex) => {
        const cells = row
          .map((cell, columnIndex) => {
            const ref = `${columnName(columnIndex + 1)}${rowIndex + 1}`;
            return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(cell)}</t></is></c>`;
          })
          .join("");
        return `<row r="${rowIndex + 1}">${cells}</row>`;
      })
      .join(""),
    "</sheetData>",
    "</worksheet>"
  ].join("");

  return zipStore({
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
    "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets>
</workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`,
    "xl/worksheets/sheet1.xml": sheetXml
  });
}

function createZipArchive(files: Record<string, string>): Buffer {
  const root = mkdtempSync(join(tmpdir(), "file-diff-zip-"));
  const contentDir = join(root, "content");
  const archivePath = join(root, "archive.zip");
  try {
    mkdirSync(contentDir, { recursive: true });
    for (const [relativePath, content] of Object.entries(files)) {
      const path = join(contentDir, ...relativePath.split("/"));
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content, "utf8");
    }
    execFileSync(path7za, ["a", "-tzip", archivePath, "."], { cwd: contentDir, stdio: "ignore" });
    return readFileSync(archivePath);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function zipStore(files: Record<string, string>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const [name, content] of Object.entries(files)) {
    const nameBuffer = Buffer.from(name, "utf8");
    const contentBuffer = Buffer.from(content, "utf8");
    const crc = crc32(contentBuffer);
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(contentBuffer.length, 18);
    localHeader.writeUInt32LE(contentBuffer.length, 22);
    localHeader.writeUInt16LE(nameBuffer.length, 26);
    localHeader.writeUInt16LE(0, 28);
    localParts.push(localHeader, nameBuffer, contentBuffer);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(contentBuffer.length, 20);
    centralHeader.writeUInt32LE(contentBuffer.length, 24);
    centralHeader.writeUInt16LE(nameBuffer.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    centralParts.push(centralHeader, nameBuffer);

    offset += localHeader.length + nameBuffer.length + contentBuffer.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirectory, end]);
}

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let index = 0; index < 8; index += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function columnName(index: number): string {
  let value = "";
  let current = index;
  while (current > 0) {
    current -= 1;
    value = String.fromCharCode(65 + (current % 26)) + value;
    current = Math.floor(current / 26);
  }
  return value;
}

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
