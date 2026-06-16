import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, extname, join, relative } from "node:path";
import { execFile, type ExecFileOptions } from "node:child_process";
import { promisify } from "node:util";
import { TextDecoder } from "node:util";
import { path7za } from "7zip-bin";
import iconv from "iconv-lite";
import type { ArchiveEntry, ArchivePreviewKind, ArchiveSnapshot } from "./types.js";

const execFileAsync = promisify(execFile);
const EXTRACT_MAX_BUFFER = 8 * 1024 * 1024;

export type ArchiveReadOptions = {
  previewEnabled: boolean;
  maxPreviewBytes: number;
  maxEntries: number;
};

export const ARCHIVE_EXTENSIONS = new Map<string, string>([
  [".zip", "ZIP"],
  [".jar", "JAR"],
  [".war", "WAR"],
  [".ear", "EAR"],
  [".7z", "7Z"],
  [".rar", "RAR"],
  [".tar", "TAR"],
  [".tgz", "TAR.GZ"],
  [".tar.gz", "TAR.GZ"],
  [".gz", "GZIP"],
  [".gzip", "GZIP"],
  [".bz2", "BZIP2"],
  [".bzip2", "BZIP2"],
  [".xz", "XZ"],
  [".txz", "TAR.XZ"],
  [".tar.xz", "TAR.XZ"]
]);

const ARCHIVE_EXTENSION_ORDER = Array.from(ARCHIVE_EXTENSIONS.keys()).sort((left, right) => right.length - left.length);

const CODE_LANGUAGES = new Map<string, string>([
  [".java", "java"],
  [".py", "python"],
  [".js", "javascript"],
  [".jsx", "javascript"],
  [".ts", "typescript"],
  [".tsx", "typescript"],
  [".css", "css"],
  [".scss", "scss"],
  [".html", "xml"],
  [".htm", "xml"],
  [".xml", "xml"],
  [".sql", "sql"],
  [".sh", "bash"],
  [".bat", "dos"],
  [".ps1", "powershell"],
  [".kt", "kotlin"],
  [".kts", "kotlin"],
  [".go", "go"],
  [".rs", "rust"],
  [".c", "c"],
  [".h", "c"],
  [".cpp", "cpp"],
  [".hpp", "cpp"],
  [".cs", "csharp"],
  [".php", "php"],
  [".rb", "ruby"],
  [".swift", "swift"],
  [".scala", "scala"],
  [".gradle", "gradle"],
  [".properties", "properties"]
]);

const TEXT_EXTENSIONS = new Set([
  ".txt",
  ".log",
  ".json",
  ".yml",
  ".yaml",
  ".csv",
  ".tsv",
  ".md",
  ".markdown",
  ".ini",
  ".conf",
  ".config",
  ".mf",
  ".properties",
  ".xml",
  ".pom"
]);

export function archiveExtensionOf(fileName: string): string {
  const lower = fileName.toLocaleLowerCase();
  return ARCHIVE_EXTENSION_ORDER.find((extension) => lower.endsWith(extension)) ?? extname(lower);
}

export function isArchiveExtension(extension: string): boolean {
  return ARCHIVE_EXTENSIONS.has(extension.toLocaleLowerCase());
}

export function archiveFileTypeLabel(extension: string): string {
  const label = ARCHIVE_EXTENSIONS.get(extension.toLocaleLowerCase());
  return label ? `${label} 压缩包` : "压缩包";
}

export function isArchiveInput(input: { file_name?: string | null; mime_type?: string | null } | null | undefined): boolean {
  const extension = archiveExtensionOf(input?.file_name ?? "");
  const mimeType = input?.mime_type?.toLocaleLowerCase() ?? "";
  return (
    isArchiveExtension(extension) ||
    mimeType.includes("zip") ||
    mimeType.includes("compressed") ||
    mimeType.includes("x-7z") ||
    mimeType.includes("x-rar") ||
    mimeType.includes("x-tar") ||
    mimeType.includes("java-archive")
  );
}

export function serializeArchiveSnapshot(snapshot: ArchiveSnapshot): string {
  return JSON.stringify(snapshot);
}

export function parseArchiveSnapshot(text: string): ArchiveSnapshot {
  const parsed = JSON.parse(text) as Partial<ArchiveSnapshot>;
  if (parsed.kind !== "archive" || !Array.isArray(parsed.entries)) {
    throw new Error("Invalid archive snapshot.");
  }
  return parsed as ArchiveSnapshot;
}

export function renderArchiveTree(snapshot: ArchiveSnapshot): string {
  const lines: string[] = [`${snapshot.archive_type} archive`, `${snapshot.total_entries} files`, ""];
  const entries = [...snapshot.entries].sort((left, right) => left.path.localeCompare(right.path));
  for (const entry of entries) {
    const depth = Math.max(0, entry.path.split("/").length - 1);
    const prefix = "  ".repeat(depth);
    const suffix = entry.preview_kind === "binary" ? "binary" : entry.text_truncated ? "truncated" : entry.preview_kind;
    lines.push(`${prefix}- ${entry.file_name} (${formatBytes(entry.size_bytes)}, ${suffix})`);
  }
  return lines.join("\n");
}

export async function readArchiveSnapshotFromBuffer(buffer: Buffer, fileName: string, options: ArchiveReadOptions): Promise<ArchiveSnapshot> {
  const extension = archiveExtensionOf(fileName) || ".archive";
  const tempDir = mkdtempSync(join(tmpdir(), "file-diff-archive-buffer-"));
  const archivePath = join(tempDir, `input${extension}`);
  try {
    writeFileSync(archivePath, buffer);
    return await readArchiveSnapshotFromFile(archivePath, fileName, options);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

export async function readArchiveSnapshotFromFile(filePath: string, fileName: string, options: ArchiveReadOptions): Promise<ArchiveSnapshot> {
  const outputDir = mkdtempSync(join(tmpdir(), "file-diff-archive-"));
  try {
    await extractArchive(filePath, outputDir);
    const files = collectExtractedFiles(outputDir);
    if (files.length > options.maxEntries) {
      throw new Error(`Archive contains ${files.length} files, exceeding the configured limit ${options.maxEntries}.`);
    }

    const entries: ArchiveEntry[] = [];
    for (const extractedPath of files) {
      const relativePath = normalizeArchivePath(relative(outputDir, extractedPath));
      const stats = statSync(extractedPath);
      entries.push(await createEntry(extractedPath, relativePath, stats.size, options));
    }

    entries.sort((left, right) => left.path.localeCompare(right.path));
    return {
      kind: "archive",
      archive_type: archiveFileTypeLabel(archiveExtensionOf(fileName)),
      entries,
      total_entries: entries.length,
      preview_enabled: options.previewEnabled,
      max_preview_bytes: options.maxPreviewBytes
    };
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
}

async function extractArchive(filePath: string, outputDir: string): Promise<void> {
  const errors: string[] = [];

  for (const extractor of archiveExtractors(outputDir)) {
    try {
      await resetDirectory(outputDir);
      await execFileAsync(extractor.command, extractor.args(filePath), extractor.options);
      return;
    } catch (error) {
      errors.push(`${extractor.name}: ${formatExtractionError(error)}`);
    }
  }

  throw new Error(`Archive extraction failed. ${errors.join(" ")}`);
}

type ArchiveExtractor = {
  name: string;
  command: string;
  args: (filePath: string) => string[];
  options: ExecFileOptions;
};

function archiveExtractors(outputDir: string): ArchiveExtractor[] {
  const options: ExecFileOptions = {
    windowsHide: true,
    maxBuffer: EXTRACT_MAX_BUFFER
  };
  const sevenZipArgs = (filePath: string) => ["x", "-y", "-bd", "-bb0", filePath, `-o${outputDir}`];
  const tarArgs = (filePath: string) => ["-xf", filePath, "-C", outputDir];
  const configured = process.env.ARCHIVE_EXTRACTOR_PATH?.trim();
  const candidates: ArchiveExtractor[] = [];

  if (configured) {
    candidates.push({ name: "configured extractor", command: configured, args: sevenZipArgs, options });
  }

  candidates.push(
    { name: "system 7z", command: "7z", args: sevenZipArgs, options },
    { name: "system 7za", command: "7za", args: sevenZipArgs, options },
    { name: "bundled 7za", command: path7za, args: sevenZipArgs, options },
    { name: "bsdtar", command: "bsdtar", args: tarArgs, options },
    { name: "tar", command: "tar", args: tarArgs, options }
  );

  return dedupeExtractors(candidates);
}

function dedupeExtractors(extractors: ArchiveExtractor[]): ArchiveExtractor[] {
  const seen = new Set<string>();
  return extractors.filter((extractor) => {
    const key = extractor.command.toLocaleLowerCase();
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

async function resetDirectory(path: string): Promise<void> {
  rmSync(path, { recursive: true, force: true });
  mkdirSync(path, { recursive: true });
}

function collectExtractedFiles(root: string): string[] {
  if (!existsSync(root)) {
    return [];
  }
  const files: string[] = [];
  const stack = [root];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    for (const dirent of readdirSync(current, { withFileTypes: true })) {
      const child = join(current, dirent.name);
      if (dirent.isSymbolicLink()) {
        continue;
      }
      if (dirent.isDirectory()) {
        stack.push(child);
      } else if (dirent.isFile()) {
        files.push(child);
      }
    }
  }
  return files;
}

async function createEntry(filePath: string, relativePath: string, sizeBytes: number, options: ArchiveReadOptions): Promise<ArchiveEntry> {
  const extension = extname(relativePath).toLocaleLowerCase();
  const contentHash = await hashFile(filePath);
  const classification = classifyEntry(relativePath);
  const canReadPreview = options.previewEnabled && sizeBytes <= options.maxPreviewBytes;
  const decoded = canReadPreview ? decodeTextPreview(filePath, classification.previewKind) : null;
  const hasText = decoded !== null;

  return {
    path: relativePath,
    file_name: basename(relativePath),
    extension,
    size_bytes: sizeBytes,
    content_hash: contentHash,
    preview_kind: hasText ? classification.previewKind : "binary",
    language: hasText ? classification.language : null,
    text: decoded,
    text_truncated: options.previewEnabled && sizeBytes > options.maxPreviewBytes
  };
}

function classifyEntry(path: string): { previewKind: ArchivePreviewKind; language: string | null } {
  const extension = extname(path).toLocaleLowerCase();
  if (isArchiveExtension(archiveExtensionOf(path))) {
    return { previewKind: "binary", language: null };
  }
  if (extension === ".md" || extension === ".markdown") {
    return { previewKind: "markdown", language: "markdown" };
  }
  if (extension === ".html" || extension === ".htm") {
    return { previewKind: "html", language: "xml" };
  }
  const language = CODE_LANGUAGES.get(extension);
  if (language) {
    return { previewKind: "code", language };
  }
  if (TEXT_EXTENSIONS.has(extension)) {
    return { previewKind: "text", language: null };
  }
  return { previewKind: "text", language: null };
}

function decodeTextPreview(filePath: string, previewKind: ArchivePreviewKind): string | null {
  if (previewKind === "binary") {
    return null;
  }
  const buffer = readFileSync(filePath);
  if (buffer.includes(0)) {
    return null;
  }
  try {
    return stripBom(new TextDecoder("utf-8", { fatal: true }).decode(buffer));
  } catch {
    const decoded = stripBom(iconv.decode(buffer, "gb18030"));
    return decoded.includes("\uFFFD") ? null : decoded;
  }
}

function hashFile(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const stream = createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

function normalizeArchivePath(value: string): string {
  return value.replace(/\\/g, "/").replace(/^\/+/, "");
}

function stripBom(text: string): string {
  return text.startsWith("\uFEFF") ? text.slice(1) : text;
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

function formatExtractionError(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }
  const stderr = "stderr" in error ? String((error as { stderr?: unknown }).stderr ?? "").trim() : "";
  return [error.message, stderr].filter(Boolean).join(" ").slice(0, 600);
}
