import { createHash } from "node:crypto";
import { TextDecoder } from "node:util";
import { parse as parseCsv } from "csv-parse/sync";
import iconv from "iconv-lite";
import readXlsxFile from "read-excel-file/node";
import {
  ARCHIVE_EXTENSIONS,
  archiveFileTypeLabel,
  isArchiveExtension,
  parseArchiveSnapshot,
  readArchiveSnapshotFromBuffer,
  renderArchiveTree,
  serializeArchiveSnapshot,
  type ArchiveReadOptions
} from "./archiveContent.js";
import type { ArchiveSnapshot } from "./types.js";
import type { UploadedFileStatus } from "./types.js";

const UTF8_BOM = "\uFEFF";
const DEFAULT_ARCHIVE_READ_OPTIONS: ArchiveReadOptions = {
  previewEnabled: true,
  maxPreviewBytes: 1024 * 1024,
  maxEntries: 5000
};

export const SUPPORTED_FILE_TYPES = new Map<string, string>([
  [".txt", "TXT"],
  [".md", "Markdown"],
  [".markdown", "Markdown"],
  [".csv", "CSV"],
  [".xlsx", "Excel"],
  [".json", "JSON"],
  [".log", "LOG"],
  [".yml", "YAML"],
  [".yaml", "YAML"]
]);

const TEXT_EXTENSIONS = [".txt", ".md", ".markdown", ".json", ".log", ".yml", ".yaml"];
const TABLE_EXTENSIONS = [".csv", ".xlsx"];

export type SupportedFileTypeGroup = {
  category: string;
  labels: string[];
  extensions: string[];
};

export type ValidationResult = {
  status: UploadedFileStatus;
  errorMessage: string | null;
};

export type UploadedContent = {
  contentText: string;
  encoding: string;
  contentKind: "text" | "table" | "archive";
  rows?: string[][];
  archive?: ArchiveSnapshot;
  archiveTree?: string;
};

type UploadFormat = "text" | "csv" | "xlsx" | "legacy_xls" | "archive";

export function supportedFileTypeLabels(): string[] {
  return supportedFileTypeGroups().flatMap((group) => group.labels);
}

export function supportedFileTypeGroups(): SupportedFileTypeGroup[] {
  const textLabels = labelsForExtensions(TEXT_EXTENSIONS);
  const tableLabels = labelsForExtensions(TABLE_EXTENSIONS);
  const archiveExtensions = Array.from(ARCHIVE_EXTENSIONS.keys());
  return [
    { category: "文本类型", labels: textLabels, extensions: TEXT_EXTENSIONS },
    { category: "表格类型", labels: tableLabels, extensions: TABLE_EXTENSIONS },
    {
      category: "压缩包类型",
      labels: uniqueStrings(archiveExtensions.map(archiveFileTypeLabel)),
      extensions: archiveExtensions
    }
  ];
}

export function detectedFileTypeLabel(buffer: Buffer, extension: string): string {
  const format = detectUploadFormat(buffer, extension);
  if (format === "xlsx") {
    return "Excel";
  }
  if (format === "legacy_xls") {
    return "旧版 Excel";
  }
  if (format === "archive") {
    return archiveFileTypeLabel(extension);
  }
  return SUPPORTED_FILE_TYPES.get(extension) ?? "不支持";
}

export async function validateUploadedBuffer(buffer: Buffer, extension: string, archiveOptions: ArchiveReadOptions = DEFAULT_ARCHIVE_READ_OPTIONS): Promise<ValidationResult> {
  const format = detectUploadFormat(buffer, extension);
  if (format === "legacy_xls") {
    return {
      status: "unsupported",
      errorMessage: "检测到旧版 .xls 二进制文件，暂不支持；请另存为 .xlsx 或 CSV 后上传。"
    };
  }

  if (!isSupportedUploadExtension(extension) && format !== "xlsx") {
    return { status: "unsupported", errorMessage: `暂不支持 ${extension || "未知"} 文件类型。` };
  }

  try {
    if (format === "xlsx") {
      await parseXlsxRows(buffer);
      return { status: "ready", errorMessage: null };
    }
    if (format === "archive") {
      await readArchiveSnapshotFromBuffer(buffer, `input${extension || ".archive"}`, archiveOptions);
      return { status: "ready", errorMessage: null };
    }

    const decoded = decodeTextBuffer(buffer);
    if (decoded.text.includes("\u0000")) {
      return { status: "unreadable", errorMessage: "文件内容包含二进制数据，无法作为文本比对。" };
    }

    if (format === "csv") {
      parseTableText(decoded.text);
    }
    return { status: "ready", errorMessage: null };
  } catch (error) {
    if (format === "archive") {
      console.warn(`Archive validation failed for ${extension || "unknown extension"}: ${formatValidationError(error)}`);
    }
    return {
      status: "unreadable",
      errorMessage:
        format === "xlsx"
          ? "Excel 文件解析失败，可能已损坏或格式不受支持。"
          : format === "archive"
            ? "压缩包解析失败，可能已损坏、加密或格式不受支持。"
            : "文件读取失败，可能已损坏或编码不受支持。"
    };
  }
}

export async function readUploadedContent(buffer: Buffer, extension: string, archiveOptions: ArchiveReadOptions = DEFAULT_ARCHIVE_READ_OPTIONS): Promise<UploadedContent> {
  const format = detectUploadFormat(buffer, extension);
  if (format === "legacy_xls") {
    throw new Error("检测到旧版 .xls 二进制文件，暂不支持；请另存为 .xlsx 或 CSV 后上传。");
  }

  if (format === "xlsx") {
    const rows = await parseXlsxRows(buffer);
    return {
      contentText: serializeRowsAsCsv(rows),
      encoding: "xlsx",
      contentKind: "table",
      rows
    };
  }

  if (format === "archive") {
    const archive = await readArchiveSnapshotFromBuffer(buffer, `input${extension || ".archive"}`, archiveOptions);
    return {
      contentText: serializeArchiveSnapshot(archive),
      encoding: "archive-json",
      contentKind: "archive",
      archive,
      archiveTree: renderArchiveTree(archive)
    };
  }

  const decoded = decodeTextBuffer(buffer);
  if (decoded.text.includes("\u0000")) {
    throw new Error("文件内容包含二进制数据，无法作为文本比对。");
  }

  if (format === "csv") {
    const rows = parseTableText(decoded.text);
    return {
      contentText: serializeRowsAsCsv(rows),
      encoding: decoded.encoding,
      contentKind: "table",
      rows
    };
  }

  return {
    contentText: decoded.text,
    encoding: decoded.encoding,
    contentKind: "text"
  };
}

export function parseTableText(text: string): string[][] {
  const parsed = parseCsv(text, {
    bom: true,
    relax_column_count: true,
    skip_empty_lines: false
  }) as unknown[][];
  return normalizeRows(parsed);
}

export function isSpreadsheetInput(input: { file_name?: string | null; mime_type?: string | null } | null | undefined): boolean {
  const extension = extensionOf(input?.file_name ?? "");
  const mimeType = input?.mime_type?.toLocaleLowerCase() ?? "";
  return (
    extension === ".csv" ||
    extension === ".xlsx" ||
    mimeType.includes("csv") ||
    mimeType.includes("spreadsheet") ||
    mimeType.includes("excel")
  );
}

export function isArchiveContentText(text: string | undefined | null): boolean {
  if (!text) {
    return false;
  }
  try {
    parseArchiveSnapshot(text);
    return true;
  } catch {
    return false;
  }
}

export function serializeRowsAsCsv(rows: string[][], options: { includeBom?: boolean } = {}): string {
  const csv = rows.map((row) => row.map(escapeCsvCell).join(",")).join("\n");
  if (csv.length === 0 || options.includeBom === false || csv.startsWith(UTF8_BOM)) {
    return csv;
  }
  return `${UTF8_BOM}${csv}`;
}

export function sha256Buffer(value: Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

function detectUploadFormat(buffer: Buffer, extension: string): UploadFormat {
  if (hasLegacyXlsSignature(buffer)) {
    return "legacy_xls";
  }
  if (isArchiveExtension(extension)) {
    return "archive";
  }
  if (hasXlsxSignature(buffer)) {
    return "xlsx";
  }
  if (extension === ".xlsx") {
    return "xlsx";
  }
  if (extension === ".csv") {
    return "csv";
  }
  return "text";
}

function isSupportedUploadExtension(extension: string): boolean {
  return SUPPORTED_FILE_TYPES.has(extension) || isArchiveExtension(extension);
}

function labelsForExtensions(extensions: string[]): string[] {
  return Array.from(new Set(extensions.map((extension) => SUPPORTED_FILE_TYPES.get(extension)).filter((label): label is string => Boolean(label))));
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean)));
}

function formatValidationError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function decodeTextBuffer(buffer: Buffer): { text: string; encoding: string } {
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    return { text: iconv.decode(buffer.subarray(3), "utf8"), encoding: "utf-8-bom" };
  }
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return { text: stripBom(iconv.decode(buffer.subarray(2), "utf16-le")), encoding: "utf-16le" };
  }
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    return { text: stripBom(iconv.decode(buffer.subarray(2), "utf16-be")), encoding: "utf-16be" };
  }
  if (looksLikeUtf16Le(buffer)) {
    return { text: stripBom(iconv.decode(buffer, "utf16-le")), encoding: "utf-16le" };
  }
  if (looksLikeUtf16Be(buffer)) {
    return { text: stripBom(iconv.decode(buffer, "utf16-be")), encoding: "utf-16be" };
  }

  try {
    return { text: stripBom(new TextDecoder("utf-8", { fatal: true }).decode(buffer)), encoding: "utf-8" };
  } catch {
    return { text: stripBom(iconv.decode(buffer, "gb18030")), encoding: "gb18030" };
  }
}

async function parseXlsxRows(buffer: Buffer): Promise<string[][]> {
  const sheets = await readXlsxFile(buffer);
  const firstSheet = sheets[0];
  return normalizeRows(firstSheet?.data ?? []);
}

function normalizeRows(rows: unknown[][]): string[][] {
  const normalized = rows.map((row) => trimTrailingEmptyCells(row.map(cellValueToString)));
  while (normalized.length > 0 && normalized[normalized.length - 1].every((cell) => cell === "")) {
    normalized.pop();
  }
  return normalized;
}

function trimTrailingEmptyCells(row: string[]): string[] {
  let end = row.length;
  while (end > 0 && row[end - 1] === "") {
    end -= 1;
  }
  return row.slice(0, end);
}

function cellValueToString(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (value instanceof Date) {
    const iso = value.toISOString();
    return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso;
  }
  return String(value);
}

function escapeCsvCell(value: string): string {
  if (!/[",\r\n]/.test(value)) {
    return value;
  }
  return `"${value.replace(/"/g, "\"\"")}"`;
}

function extensionOf(fileName: string): string {
  const index = fileName.lastIndexOf(".");
  return index >= 0 ? fileName.slice(index).toLocaleLowerCase() : "";
}

function stripBom(text: string): string {
  return text.startsWith("\uFEFF") ? text.slice(1) : text;
}

function hasXlsxSignature(buffer: Buffer): boolean {
  return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && [0x03, 0x05, 0x07].includes(buffer[2]) && [0x04, 0x06, 0x08].includes(buffer[3]);
}

function hasLegacyXlsSignature(buffer: Buffer): boolean {
  return (
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0 &&
    buffer[4] === 0xa1 &&
    buffer[5] === 0xb1 &&
    buffer[6] === 0x1a &&
    buffer[7] === 0xe1
  );
}

function looksLikeUtf16Le(buffer: Buffer): boolean {
  return hasAlternatingNullPattern(buffer, 1);
}

function looksLikeUtf16Be(buffer: Buffer): boolean {
  return hasAlternatingNullPattern(buffer, 0);
}

function hasAlternatingNullPattern(buffer: Buffer, nullParity: 0 | 1): boolean {
  const sample = buffer.subarray(0, Math.min(buffer.length, 2000));
  if (sample.length < 8) {
    return false;
  }

  let nullsOnExpectedParity = 0;
  let nullsOnOtherParity = 0;
  for (let index = 0; index < sample.length; index += 1) {
    if (sample[index] !== 0) {
      continue;
    }
    if (index % 2 === nullParity) {
      nullsOnExpectedParity += 1;
    } else {
      nullsOnOtherParity += 1;
    }
  }

  return nullsOnExpectedParity > sample.length / 4 && nullsOnOtherParity < sample.length / 20;
}
