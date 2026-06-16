import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Columns2,
  Copy,
  Download,
  FileText,
  FolderOpen,
  Home,
  ListChecks,
  Paintbrush,
  PanelTop,
  Play,
  Plus,
  RefreshCcw,
  RotateCcw,
  Trash2,
  Upload,
  X
} from "lucide-react";
import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import csharp from "highlight.js/lib/languages/csharp";
import css from "highlight.js/lib/languages/css";
import go from "highlight.js/lib/languages/go";
import gradle from "highlight.js/lib/languages/gradle";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import kotlin from "highlight.js/lib/languages/kotlin";
import markdown from "highlight.js/lib/languages/markdown";
import php from "highlight.js/lib/languages/php";
import properties from "highlight.js/lib/languages/properties";
import python from "highlight.js/lib/languages/python";
import ruby from "highlight.js/lib/languages/ruby";
import rust from "highlight.js/lib/languages/rust";
import scala from "highlight.js/lib/languages/scala";
import sql from "highlight.js/lib/languages/sql";
import swift from "highlight.js/lib/languages/swift";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import "highlight.js/styles/github.css";
import type { LanguageFn } from "highlight.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { ApiError, api } from "./api";
import type {
  ArchiveDiffPayload,
  ArchiveEntrySummary,
  ArchiveSnapshot,
  CompareRules,
  DiffBlock,
  DiffView,
  ReportFormat,
  ReportPreview,
  SupportedFileTypeGroup,
  TableDiffCell,
  TaskView,
  UploadedFileView
} from "./types";

const defaultRules: CompareRules = {
  ignore_whitespace: false,
  ignore_blank_lines: false,
  ignore_case: false,
  normalize_line_endings: true
};

const highlightLanguages: Array<[string, LanguageFn]> = [
  ["bash", bash],
  ["c", c],
  ["cpp", cpp],
  ["csharp", csharp],
  ["css", css],
  ["go", go],
  ["gradle", gradle],
  ["java", java],
  ["javascript", javascript],
  ["json", json],
  ["kotlin", kotlin],
  ["markdown", markdown],
  ["php", php],
  ["properties", properties],
  ["python", python],
  ["ruby", ruby],
  ["rust", rust],
  ["scala", scala],
  ["sql", sql],
  ["swift", swift],
  ["typescript", typescript],
  ["xml", xml],
  ["yaml", yaml]
];

highlightLanguages.forEach(([name, language]) => hljs.registerLanguage(name, language));

type DiffViewMode = "side_by_side" | "unified" | "git_diff";

const fallbackSupportedTypeGroups: SupportedFileTypeGroup[] = [
  { category: "文本类型", labels: ["TXT", "Markdown", "JSON", "LOG", "YAML"], extensions: [".txt", ".md", ".markdown", ".json", ".log", ".yml", ".yaml"] },
  { category: "表格类型", labels: ["CSV", "Excel"], extensions: [".csv", ".xlsx"] },
  {
    category: "压缩包类型",
    labels: ["ZIP 压缩包", "JAR 压缩包", "WAR 压缩包", "EAR 压缩包", "7Z 压缩包", "RAR 压缩包", "TAR 压缩包", "TAR.GZ 压缩包", "GZIP 压缩包", "BZIP2 压缩包", "XZ 压缩包", "TAR.XZ 压缩包"],
    extensions: [".zip", ".jar", ".war", ".ear", ".7z", ".rar", ".tar", ".tgz", ".tar.gz", ".gz", ".gzip", ".bz2", ".bzip2", ".xz", ".txz", ".tar.xz"]
  }
];

const fileAcceptList = [
  ".txt",
  ".md",
  ".markdown",
  ".csv",
  ".xlsx",
  ".json",
  ".log",
  ".yml",
  ".yaml",
  ".zip",
  ".jar",
  ".war",
  ".ear",
  ".7z",
  ".rar",
  ".tar",
  ".tgz",
  ".tar.gz",
  ".gz",
  ".gzip",
  ".bz2",
  ".bzip2",
  ".xz",
  ".txz",
  ".tar.xz",
  "text/*",
  "application/json",
  "application/zip",
  "application/java-archive",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
].join(",");

const archiveExtensions = new Set(fallbackSupportedTypeGroups.find((group) => group.category === "压缩包类型")?.extensions ?? []);

export default function App() {
  return (
    <main className="app-shell">
      <Routes>
        <Route path="/" element={<WorkbenchPage />} />
        <Route path="/tasks" element={<TaskListPage />} />
        <Route path="/tasks/:taskId/diff" element={<DiffViewerPage />} />
        <Route path="/tasks/:taskId/report" element={<ReportPanelPage />} />
      </Routes>
    </main>
  );
}

function WorkbenchPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [leftText, setLeftText] = useState("");
  const [rightText, setRightText] = useState("");
  const [leftFile, setLeftFile] = useState<UploadedFileView | null>(null);
  const [rightFile, setRightFile] = useState<UploadedFileView | null>(null);
  const [leftArchive, setLeftArchive] = useState<ArchiveSnapshot | null>(null);
  const [rightArchive, setRightArchive] = useState<ArchiveSnapshot | null>(null);
  const [files, setFiles] = useState<UploadedFileView[]>([]);
  const [supportedTypeGroups, setSupportedTypeGroups] = useState<SupportedFileTypeGroup[]>(fallbackSupportedTypeGroups);
  const [filePanelOpen, setFilePanelOpen] = useState(true);
  const [rules, setRules] = useState<CompareRules>(defaultRules);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);

  const canStart = leftText.trim().length > 0 && rightText.trim().length > 0 && !busy;

  const loadFiles = useCallback(async () => {
    const response = await api.listFiles();
    setFiles(response.items);
    setSupportedTypeGroups(normalizeSupportedTypeGroups(response.supported_type_groups, response.supported_types));
  }, []);

  useEffect(() => {
    loadFiles().catch((caught) => setError(messageFor(caught)));
  }, [loadFiles]);

  async function startCompare() {
    if (!canStart) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { task } = await api.createTask({
        title: `${leftFile?.original_name ?? "left text"} vs ${rightFile?.original_name ?? "right text"}`,
        left: {
          source_type: leftFile ? "upload" : "pasted",
          file_name: leftFile?.original_name,
          mime_type: leftFile?.mime_type,
          content_text: leftText
        },
        right: {
          source_type: rightFile ? "upload" : "pasted",
          file_name: rightFile?.original_name,
          mime_type: rightFile?.mime_type,
          content_text: rightText
        },
        rules,
        auto_compare: true
      });
      navigate(`/tasks/${task.id}/diff`);
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setBusy(false);
    }
  }

  function clearInputs() {
    setLeftText("");
    setRightText("");
    setLeftFile(null);
    setRightFile(null);
    setLeftArchive(null);
    setRightArchive(null);
    setRules(defaultRules);
    setError(null);
  }

  async function uploadSelectedFiles(fileList: FileList | File[]) {
    const selected = Array.from(fileList);
    if (selected.length === 0) {
      return;
    }
    setUploadBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await api.uploadFiles(selected);
      const duplicateCount = response.items.filter((item) => item.duplicate).length;
      await loadFiles();
      setFilePanelOpen(true);
      setNotice(duplicateCount > 0 ? `已跳过 ${duplicateCount} 个重复文件，其余文件已加入选区。` : "文件已加入选区。");
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setUploadBusy(false);
    }
  }

  async function refreshFiles() {
    setError(null);
    try {
      const response = await api.refreshFiles();
      setFiles(response.items);
      setSupportedTypeGroups(normalizeSupportedTypeGroups(response.supported_type_groups, response.supported_types));
      setNotice("文件选区状态已刷新。");
    } catch (caught) {
      setError(messageFor(caught));
    }
  }

  async function deleteFile(fileId: string) {
    setError(null);
    try {
      await api.deleteFile(fileId);
      await loadFiles();
      if (leftFile?.id === fileId) {
        setLeftFile(null);
        setLeftText("");
        setLeftArchive(null);
      }
      if (rightFile?.id === fileId) {
        setRightFile(null);
        setRightText("");
        setRightArchive(null);
      }
      setNotice("文件已从选区删除。");
    } catch (caught) {
      setError(messageFor(caught));
    }
  }

  async function placeFile(side: "left" | "right", fileId: string) {
    const file = files.find((item) => item.id === fileId);
    if (!file) {
      setError("文件不在当前选区中，请刷新后重试。");
      return;
    }
    if (file.status !== "ready") {
      setError(file.error_message ?? "文件当前不可用于比对，请刷新或删除。");
      return;
    }
    const peer = side === "left" ? rightFile : leftFile;
    if (peer && !areComparableFiles(peer, file)) {
      setError(`左右文件类型必须相同：当前是 ${displayFileType(peer)}，拖入的是 ${displayFileType(file)}。`);
      return;
    }

    setError(null);
    try {
      const response = await api.getFileContent(file.id);
      if (side === "left") {
        setLeftFile(response.file);
        setLeftText(response.content_text);
        setLeftArchive(response.content_kind === "archive" ? response.archive ?? null : null);
      } else {
        setRightFile(response.file);
        setRightText(response.content_text);
        setRightArchive(response.content_kind === "archive" ? response.archive ?? null : null);
      }
      setFiles((current) => current.map((item) => (item.id === response.file.id ? response.file : item)));
      setNotice(`${response.file.original_name} 已放入${side === "left" ? "左侧" : "右侧"}文本框。`);
    } catch (caught) {
      await refreshFiles().catch(() => undefined);
      setError(messageFor(caught));
    }
  }

  return (
    <>
      <PageToolbar
        title="本地文件差异工作台"
        actions={
          <>
            <IconLink to="/tasks" title="任务列表">
              <ListChecks size={18} />
            </IconLink>
            <IconButton title="清空" onClick={clearInputs}>
              <Trash2 size={18} />
            </IconButton>
          </>
        }
      />

      <section
        className="file-library"
        aria-label="文件选区"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          if (event.dataTransfer.files.length > 0) {
            void uploadSelectedFiles(event.dataTransfer.files);
          }
        }}
      >
        <div className="file-library-header">
          <button className="secondary-action" onClick={() => setFilePanelOpen((open) => !open)}>
            {filePanelOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
            文件选区
          </button>
          <div className="file-library-actions">
            <button className="primary-action" disabled={uploadBusy} onClick={() => fileInputRef.current?.click()}>
              <Upload size={18} />
              {uploadBusy ? "上传中" : "选择文件"}
            </button>
            <IconButton title="刷新文件状态" onClick={() => void refreshFiles()}>
              <RefreshCcw size={18} />
            </IconButton>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={fileAcceptList}
            className="hidden-file-input"
            onChange={(event) => {
              if (event.target.files) {
                void uploadSelectedFiles(event.target.files);
              }
              event.target.value = "";
            }}
          />
        </div>
        <SupportedTypesPanel groups={supportedTypeGroups} />
        {filePanelOpen ? (
          files.length === 0 ? (
            <div className="file-library-empty">
              <FolderOpen size={22} />
              暂无文件，先选择文件加入选区。
            </div>
          ) : (
            <div className="file-grid">
              {files.map((file) => (
                <FileChip key={file.id} file={file} onDelete={deleteFile} />
              ))}
            </div>
          )
        ) : null}
      </section>

      <section className="workbench-grid" aria-label="对比工作台">
        <TextPane
          label="左侧文本"
          fileName={leftFile}
          value={leftText}
          onTextChange={setLeftText}
          archive={leftArchive}
          onClearFile={() => {
            setLeftFile(null);
            setLeftText("");
            setLeftArchive(null);
          }}
          onDropFile={(fileId) => void placeFile("left", fileId)}
        />
        <TextPane
          label="右侧文本"
          fileName={rightFile}
          value={rightText}
          onTextChange={setRightText}
          archive={rightArchive}
          onClearFile={() => {
            setRightFile(null);
            setRightText("");
            setRightArchive(null);
          }}
          onDropFile={(fileId) => void placeFile("right", fileId)}
        />
      </section>

      <section className="control-band" aria-label="对比规则">
        <RuleSwitches rules={rules} onChange={setRules} />
        <button className="primary-action" disabled={!canStart} onClick={startCompare}>
          <Play size={18} />
          {busy ? "生成差异中" : "开始对比"}
        </button>
      </section>

      {!canStart && !busy ? <InlineNote>左右内容完整后可开始对比。</InlineNote> : null}
      {error ? <ErrorBanner message={error} /> : null}
      {notice ? <SuccessBanner message={notice} /> : null}
    </>
  );
}

function SupportedTypesPanel({ groups }: { groups: SupportedFileTypeGroup[] }) {
  const visibleGroups = groups.length > 0 ? groups : fallbackSupportedTypeGroups;
  return (
    <div className="supported-types" aria-label="支持类型">
      {visibleGroups.map((group) => (
        <div className="supported-type-row" key={group.category}>
          <strong>{group.category}</strong>
          <div className="supported-type-chips">
            {uniqueStrings(group.labels).map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function TextPane(props: {
  label: string;
  value: string;
  fileName: UploadedFileView | null;
  archive?: ArchiveSnapshot | null;
  onTextChange: (value: string) => void;
  onClearFile: () => void;
  onDropFile: (fileId: string) => void;
}) {
  return (
    <article
      className="text-pane"
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      }}
      onDrop={(event) => {
        event.preventDefault();
        const fileId = event.dataTransfer.getData("application/x-file-id") || event.dataTransfer.getData("text/plain");
        if (fileId) {
          props.onDropFile(fileId);
        }
      }}
    >
      <header className="pane-header">
        <div>
          <h2>{props.label}</h2>
          <p>{props.fileName ? `${props.fileName.original_name} · ${formatBytes(props.fileName.size_bytes)}` : "从文件选区拖入文件，或手动粘贴文本"}</p>
        </div>
        {props.fileName ? (
          <IconButton title="清除已选文件" onClick={props.onClearFile}>
            <X size={18} />
          </IconButton>
        ) : null}
      </header>
      {props.archive ? (
        <ArchiveTreePreview archive={props.archive} />
      ) : (
        <textarea
          value={props.value}
          onChange={(event) => props.onTextChange(event.target.value)}
          spellCheck={false}
          placeholder={`粘贴${props.label}`}
        />
      )}
    </article>
  );
}

function ArchiveTreePreview({ archive }: { archive: ArchiveSnapshot }) {
  const [selectedPath, setSelectedPath] = useState<string | null>(archive.entries[0]?.path ?? null);
  const tree = useMemo(() => buildArchiveTree(archive.entries.map((entry) => ({
    path: entry.path,
    type: "context" as const,
    exists: true
  }))), [archive]);
  const selected = archive.entries.find((entry) => entry.path === selectedPath) ?? null;

  return (
    <div className="archive-tree-preview">
      <div className="archive-tree-summary">
        <strong>{archive.archive_type}</strong>
        <span>{archive.total_entries} 个文件</span>
      </div>
      <div className="archive-tree-scroll" role="tree" aria-label="压缩包目录树">
        {tree.map((node) => (
          <ArchiveTreeNodeView
            key={node.path}
            node={node}
            selectedPath={selectedPath}
            onSelect={setSelectedPath}
          />
        ))}
      </div>
      <div className="archive-tree-selected">
        {selected ? (
          <>
            <strong>{selected.path}</strong>
            <span>{formatBytes(selected.size_bytes)} · {selected.preview_kind}{selected.text_truncated ? " · 已截断" : ""}</span>
          </>
        ) : (
          <span>点击目录树中的文件查看文件名</span>
        )}
      </div>
    </div>
  );
}

function FileChip(props: { file: UploadedFileView; onDelete: (fileId: string) => Promise<void> | void }) {
  const isReady = props.file.status === "ready";
  return (
    <article
      className={`file-chip ${props.file.status}`}
      data-file-id={props.file.id}
      data-file-status={props.file.status}
      draggable={isReady}
      onDragStart={(event) => {
        if (!isReady) {
          event.preventDefault();
          return;
        }
        event.dataTransfer.setData("application/x-file-id", props.file.id);
        event.dataTransfer.setData("text/plain", props.file.id);
        event.dataTransfer.effectAllowed = "copy";
      }}
      title={props.file.storage_path}
    >
      <div className="file-chip-icon">
        {isReady ? <FileText size={18} /> : <AlertTriangle size={18} />}
      </div>
      <div className="file-chip-main">
        <strong>{props.file.original_name}</strong>
        <span>{props.file.file_type} · {formatBytes(props.file.size_bytes)} · {props.file.extension || "无扩展名"}</span>
        <small>{props.file.error_message ?? props.file.storage_path}</small>
      </div>
      <IconButton title="删除文件" onClick={() => void props.onDelete(props.file.id)}>
        <Trash2 size={16} />
      </IconButton>
    </article>
  );
}

function DiffViewerPage() {
  const { taskId = "" } = useParams();
  const navigate = useNavigate();
  const [task, setTask] = useState<TaskView | null>(null);
  const [diff, setDiff] = useState<DiffView | null>(null);
  const [view, setView] = useState<DiffViewMode>("side_by_side");
  const [onlyDiffs, setOnlyDiffs] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const blockRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const apiView = view === "unified" ? "unified" : "side_by_side";
      const apiOnlyDiffs = view === "git_diff" ? false : onlyDiffs;
      const [taskResponse, diffResponse] = await Promise.all([
        api.getTask(taskId),
        api.getDiff(taskId, apiView, apiOnlyDiffs)
      ]);
      setTask(taskResponse.task);
      setDiff(diffResponse);
      setActiveIndex(0);
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setBusy(false);
    }
  }, [onlyDiffs, taskId, view]);

  useEffect(() => {
    void load();
  }, [load]);

  const diffBlocks = useMemo(() => diff?.blocks.filter((block) => block.type !== "context") ?? [], [diff]);
  const activeBlock = diffBlocks[activeIndex] ?? null;
  const isArchiveDiff = useMemo(() => diff?.blocks.some((block) => block.archive) ?? false, [diff]);
  const effectiveView = isArchiveDiff ? "git_diff" : view;

  function jump(direction: 1 | -1) {
    if (diffBlocks.length === 0) {
      return;
    }
    const nextIndex = (activeIndex + direction + diffBlocks.length) % diffBlocks.length;
    setActiveIndex(nextIndex);
    const nextBlock = diffBlocks[nextIndex];
    requestAnimationFrame(() => {
      blockRefs.current[nextBlock.id]?.scrollIntoView({ behavior: "smooth", block: "center" });
      blockRefs.current[nextBlock.id]?.focus();
    });
  }

  async function copyBlock(block: DiffBlock | null) {
    if (!block) {
      setNotice("当前没有可复制的差异块。");
      return;
    }
    await navigator.clipboard.writeText(block.display_text ?? "");
    setNotice("已复制当前差异。");
  }

  async function toggleRule(key: keyof CompareRules) {
    if (!task) {
      return;
    }
    const nextRules = { ...task.rules, [key]: !task.rules[key] };
    setBusy(true);
    setNotice(null);
    try {
      await api.updateRules(task.id, nextRules);
      await load();
      setNotice("规则已应用并重新计算。");
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageToolbar
        title={task?.title ?? "差异查看页"}
        actions={
          <>
            <IconLink to="/" title="对比工作台">
              <Home size={18} />
            </IconLink>
            <IconLink to="/tasks" title="任务列表">
              <ListChecks size={18} />
            </IconLink>
            <IconButton title="刷新" onClick={() => void load()}>
              <RefreshCcw size={18} />
            </IconButton>
          </>
        }
      />

      {task ? (
        <section className="summary-band" aria-label="差异摘要">
          <StatsBar stats={task.statistics} />
          <div className="rule-row compact">
            {(Object.keys(task.rules) as (keyof CompareRules)[]).map((key) => (
              <label key={key} className="toggle">
                <input type="checkbox" checked={task.rules[key]} onChange={() => void toggleRule(key)} />
                <span>{ruleLabel(key)}</span>
              </label>
            ))}
          </div>
        </section>
      ) : null}

      <section className="control-band sticky-controls" aria-label="差异导航">
        <div className="segmented" role="group" aria-label="视图切换">
          <button disabled={isArchiveDiff} className={!isArchiveDiff && view === "side_by_side" ? "selected" : ""} onClick={() => setView("side_by_side")}>
            <Columns2 size={16} />
            双栏
          </button>
          <button disabled={isArchiveDiff} className={!isArchiveDiff && view === "unified" ? "selected" : ""} onClick={() => setView("unified")}>
            <PanelTop size={16} />
            统一视图
          </button>
          <button className={effectiveView === "git_diff" ? "selected" : ""} onClick={() => setView("git_diff")}>
            <Columns2 size={16} />
            Diff
          </button>
        </div>
        <label className="toggle">
          <input
            type="checkbox"
            checked={onlyDiffs}
            disabled={view === "git_diff" || isArchiveDiff}
            onChange={(event) => setOnlyDiffs(event.target.checked)}
          />
          <span>只看差异</span>
        </label>
        <div className="nav-buttons">
          <IconButton title="上一个差异" onClick={() => jump(-1)}>
            <ArrowUp size={18} />
          </IconButton>
          <IconButton title="下一个差异" onClick={() => jump(1)}>
            <ArrowDown size={18} />
          </IconButton>
          <IconButton title="复制当前差异" onClick={() => void copyBlock(activeBlock)}>
            <Copy size={18} />
          </IconButton>
          <button className="secondary-action" onClick={() => navigate(`/tasks/${taskId}/report`)}>
            <FileText size={18} />
            报告
          </button>
        </div>
      </section>

      {busy ? <LoadingState label="加载差异中" /> : null}
      {error ? <ErrorBanner message={error} /> : null}
      {notice ? <SuccessBanner message={notice} /> : null}
      {!busy && diff && diff.blocks.length === 0 ? <EmptyState title="未发现差异" /> : null}
      {!busy && diff ? (
        <DiffRenderer
          blocks={diff.blocks}
          view={effectiveView}
          activeBlockId={activeBlock?.id ?? null}
          blockRefs={blockRefs}
          onSelect={(block) => setActiveIndex(Math.max(0, diffBlocks.findIndex((item) => item.id === block.id)))}
        />
      ) : null}
    </>
  );
}

function DiffRenderer(props: {
  blocks: DiffBlock[];
  view: DiffViewMode;
  activeBlockId: string | null;
  blockRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  onSelect: (block: DiffBlock) => void;
}) {
  if (props.blocks.some((block) => block.archive)) {
    return <ArchiveDiffRenderer blocks={props.blocks} />;
  }

  if (props.view === "git_diff") {
    if (props.blocks.some((block) => block.table)) {
      return <SpreadsheetDiffRenderer {...props} />;
    }
    return <GitStyleDiffRenderer {...props} />;
  }

  return (
    <section className="diff-list" aria-label="主差异视图">
      {props.blocks.map((block) => (
        <div
          key={block.id}
          ref={(element) => {
            props.blockRefs.current[block.id] = element;
          }}
          tabIndex={0}
          className={`diff-block ${block.type} ${props.activeBlockId === block.id ? "active" : ""}`}
          onClick={() => props.onSelect(block)}
        >
          <header>
            <span>{blockLabel(block.type)}</span>
            <small>
              L{lineRange(block.left_start_line, block.left_end_line)} / R{lineRange(block.right_start_line, block.right_end_line)}
            </small>
          </header>
          {props.view === "unified" ? (
            <pre className="unified">{block.display_text}</pre>
          ) : (
            <div className="side-by-side">
              <pre>{block.left_text}</pre>
              <pre>{block.right_text}</pre>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

type ArchiveTreeItem = {
  path: string;
  type: DiffBlock["type"];
  exists: boolean;
};

type ArchiveTreeNode = {
  name: string;
  path: string;
  kind: "directory" | "file";
  type: DiffBlock["type"];
  exists: boolean;
  children: ArchiveTreeNode[];
};

function ArchiveDiffRenderer({ blocks }: { blocks: DiffBlock[] }) {
  const archiveBlocks = useMemo(() => blocks.filter((block) => block.archive) as Array<DiffBlock & { archive: ArchiveDiffPayload }>, [blocks]);
  const firstChanged = archiveBlocks.find((block) => block.type !== "context") ?? archiveBlocks[0] ?? null;
  const [selectedPath, setSelectedPath] = useState<string | null>(firstChanged?.archive.path ?? null);

  useEffect(() => {
    if (!selectedPath && firstChanged) {
      setSelectedPath(firstChanged.archive.path);
    }
  }, [firstChanged, selectedPath]);

  const selectedBlock = archiveBlocks.find((block) => block.archive.path === selectedPath) ?? firstChanged;
  const leftTree = useMemo(
    () => buildArchiveTree(archiveTreeItemsForSide(archiveBlocks, "left")),
    [archiveBlocks]
  );
  const rightTree = useMemo(
    () => buildArchiveTree(archiveTreeItemsForSide(archiveBlocks, "right")),
    [archiveBlocks]
  );

  return (
    <section className="archive-diff-view" aria-label="压缩包 Diff 视图">
      <div className="archive-tree-panes">
        <ArchiveTreePanel title="左侧压缩包" nodes={leftTree} selectedPath={selectedBlock?.archive.path ?? null} onSelect={setSelectedPath} />
        <ArchiveTreePanel title="右侧压缩包" nodes={rightTree} selectedPath={selectedBlock?.archive.path ?? null} onSelect={setSelectedPath} />
      </div>
      {selectedBlock ? (
        <ArchiveFileDetail block={selectedBlock} />
      ) : (
        <EmptyState title="压缩包中没有可展示文件" />
      )}
    </section>
  );
}

function archiveTreeItemsForSide(
  blocks: Array<DiffBlock & { archive: ArchiveDiffPayload }>,
  side: "left" | "right"
): ArchiveTreeItem[] {
  return blocks
    .filter((block) => (side === "left" ? block.archive.left_entry : block.archive.right_entry))
    .map((block) => ({
      path: block.archive.path,
      type: block.type,
      exists: true
    }));
}

function ArchiveFileDetail({ block }: { block: DiffBlock & { archive: ArchiveDiffPayload } }) {
  const diffRows = useMemo(() => archiveContentDiffRows(block), [block]);
  return (
    <article className={`archive-file-detail ${block.type}`}>
      <header>
        <div>
          <strong>{block.archive.path}</strong>
          <span>{blockLabel(block.type)} · {block.archive.preview_kind}</span>
        </div>
      </header>
      <div className="archive-file-content-grid">
        <ArchiveFileContent
          side="左侧"
          entry={block.archive.left_entry}
          text={block.left_text ?? null}
          previewKind={block.archive.preview_kind}
          language={block.archive.language ?? null}
          diffRows={diffRows}
        />
        <ArchiveFileContent
          side="右侧"
          entry={block.archive.right_entry}
          text={block.right_text ?? null}
          previewKind={block.archive.preview_kind}
          language={block.archive.language ?? null}
          diffRows={diffRows}
        />
      </div>
      {block.display_text ? (
        <section className="archive-unified-diff">
          <h3>文件内容 Diff</h3>
          <pre>{block.display_text}</pre>
        </section>
      ) : null}
    </article>
  );
}

type ArchiveContentDiffRow = {
  key: string;
  tone: DiffBlock["type"];
  leftLineNumber: number | null;
  rightLineNumber: number | null;
  leftText: string;
  rightText: string;
};

function ArchiveTreePanel(props: {
  title: string;
  nodes: ArchiveTreeNode[];
  selectedPath: string | null;
  onSelect: (path: string) => void;
}) {
  return (
    <article className="archive-tree-panel">
      <header>{props.title}</header>
      <div className="archive-tree-scroll" role="tree">
        {props.nodes.map((node) => (
          <ArchiveTreeNodeView key={node.path} node={node} selectedPath={props.selectedPath} onSelect={props.onSelect} />
        ))}
      </div>
    </article>
  );
}

function ArchiveTreeNodeView(props: {
  node: ArchiveTreeNode;
  selectedPath: string | null;
  onSelect: (path: string) => void;
}) {
  const [open, setOpen] = useState(true);
  const isFile = props.node.kind === "file";
  const hasChildren = props.node.children.length > 0;
  return (
    <div className="archive-tree-node">
      <button
        type="button"
        className={`archive-tree-row ${props.node.kind} ${props.node.type} ${props.node.exists ? "" : "missing"} ${props.selectedPath === props.node.path ? "selected" : ""}`}
        aria-expanded={isFile ? undefined : open}
        onClick={() => {
          if (isFile) {
            props.onSelect(props.node.path);
          } else {
            setOpen((current) => !current);
          }
        }}
      >
        <span>{isFile ? <FileText size={14} /> : open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</span>
        <strong>{props.node.name}</strong>
      </button>
      {hasChildren && open ? (
        <div className="archive-tree-children">
          {props.node.children.map((child) => (
            <ArchiveTreeNodeView key={child.path} node={child} selectedPath={props.selectedPath} onSelect={props.onSelect} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ArchiveFileContent(props: {
  side: string;
  entry?: ArchiveEntrySummary | null;
  text: string | null;
  previewKind: ArchiveDiffPayload["preview_kind"];
  language: string | null;
  diffRows?: ArchiveContentDiffRow[] | null;
}) {
  if (!props.entry) {
    return (
      <section className="archive-file-content missing">
        <h3>{props.side}</h3>
        <p>此侧不存在该文件。</p>
      </section>
    );
  }

  return (
    <section className="archive-file-content">
      <h3>{props.side}</h3>
      <p>{formatBytes(props.entry.size_bytes)} · {props.entry.content_hash.slice(0, 12)}{props.entry.text_truncated ? " · 超过预览限制" : ""}</p>
      {props.diffRows ? (
        <ArchiveLineDiffPreview rows={props.diffRows} side={props.side === "左侧" ? "left" : "right"} />
      ) : props.text !== null ? (
        <FilePreview text={props.text} previewKind={props.previewKind} language={props.language} />
      ) : (
        <div className="archive-file-placeholder">二进制、不可解码或超过预览限制，当前仅展示大小和 hash。</div>
      )}
    </section>
  );
}

function ArchiveLineDiffPreview({ rows, side }: { rows: ArchiveContentDiffRow[]; side: "left" | "right" }) {
  return (
    <div className="archive-line-diff" role="table" aria-label={`${side === "left" ? "左侧" : "右侧"}文件内容差异`}>
      {rows.map((row) => {
        const lineNumber = side === "left" ? row.leftLineNumber : row.rightLineNumber;
        const text = side === "left" ? row.leftText : row.rightText;
        const tone = archiveLineTone(row, side);
        return (
          <div key={`${side}-${row.key}`} className={`archive-line-row ${tone}`}>
            <span className="line-no">{lineNumber ?? ""}</span>
            <pre className="line-text">{text}</pre>
          </div>
        );
      })}
    </div>
  );
}

function FilePreview(props: {
  text: string;
  previewKind: ArchiveDiffPayload["preview_kind"];
  language: string | null;
}) {
  if (props.previewKind === "html") {
    return <iframe className="archive-html-frame" title="HTML 文件预览" sandbox="" srcDoc={props.text} />;
  }
  if (props.previewKind === "markdown") {
    return <div className="archive-markdown-preview" dangerouslySetInnerHTML={{ __html: renderMarkdownPreview(props.text) }} />;
  }
  return <HighlightedCode text={props.text} language={props.language} />;
}

function HighlightedCode({ text, language }: { text: string; language: string | null }) {
  const highlighted = useMemo(() => {
    try {
      if (language && hljs.getLanguage(language)) {
        return hljs.highlight(text, { language }).value;
      }
      return hljs.highlightAuto(text).value;
    } catch {
      return escapePreviewHtml(text);
    }
  }, [language, text]);

  return (
    <pre className="code-preview">
      <code dangerouslySetInnerHTML={{ __html: highlighted }} />
    </pre>
  );
}

function buildArchiveTree(items: ArchiveTreeItem[]): ArchiveTreeNode[] {
  const root: ArchiveTreeNode[] = [];
  for (const item of items) {
    const parts = item.path.split("/").filter(Boolean);
    let current = root;
    let currentPath = "";
    parts.forEach((part, index) => {
      currentPath = currentPath ? `${currentPath}/${part}` : part;
      const isFile = index === parts.length - 1;
      let node = current.find((child) => child.name === part);
      if (!node) {
        node = {
          name: part,
          path: currentPath,
          kind: isFile ? "file" : "directory",
          type: item.type,
          exists: isFile ? item.exists : false,
          children: []
        };
        current.push(node);
      }
      node.type = strongestArchiveTone(node.type, item.type);
      node.exists = node.exists || item.exists;
      if (!isFile) {
        current = node.children;
      }
    });
  }
  return sortArchiveNodes(root);
}

function sortArchiveNodes(nodes: ArchiveTreeNode[]): ArchiveTreeNode[] {
  return nodes
    .sort((left, right) => {
      if (left.kind !== right.kind) {
        return left.kind === "directory" ? -1 : 1;
      }
      return left.name.localeCompare(right.name);
    })
    .map((node) => ({ ...node, children: sortArchiveNodes(node.children) }));
}

function strongestArchiveTone(current: DiffBlock["type"], next: DiffBlock["type"]): DiffBlock["type"] {
  const score: Record<DiffBlock["type"], number> = { context: 0, added: 1, removed: 1, modified: 2 };
  return score[next] > score[current] ? next : current;
}

function SpreadsheetDiffRenderer(props: {
  blocks: DiffBlock[];
  activeBlockId: string | null;
  blockRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  onSelect: (block: DiffBlock) => void;
}) {
  const leftScrollRef = useRef<HTMLDivElement | null>(null);
  const rightScrollRef = useRef<HTMLDivElement | null>(null);
  const syncingScrollRef = useRef(false);
  const rows = props.blocks.flatMap((block) => spreadsheetRowsForBlock(block));
  const columnCount = Math.max(1, ...rows.map((row) => Math.max(row.leftCells.length, row.rightCells.length)));
  const columnStyle = { "--sheet-column-count": columnCount } as React.CSSProperties;

  function syncTableScroll(source: "left" | "right", event: React.UIEvent<HTMLDivElement>) {
    if (syncingScrollRef.current) {
      return;
    }
    const target = source === "left" ? rightScrollRef.current : leftScrollRef.current;
    if (!target) {
      return;
    }
    syncingScrollRef.current = true;
    target.scrollTop = event.currentTarget.scrollTop;
    target.scrollLeft = event.currentTarget.scrollLeft;
    requestAnimationFrame(() => {
      syncingScrollRef.current = false;
    });
  }

  return (
    <section className="spreadsheet-diff-view" aria-label="表格 Diff 视图">
      <SpreadsheetPane
        side="left"
        title="左侧表格"
        rows={rows}
        columnCount={columnCount}
        columnStyle={columnStyle}
        activeBlockId={props.activeBlockId}
        blockRefs={props.blockRefs}
        scrollRef={leftScrollRef}
        onScroll={(event) => syncTableScroll("left", event)}
        onSelect={props.onSelect}
      />
      <SpreadsheetPane
        side="right"
        title="右侧表格"
        rows={rows}
        columnCount={columnCount}
        columnStyle={columnStyle}
        activeBlockId={props.activeBlockId}
        scrollRef={rightScrollRef}
        onScroll={(event) => syncTableScroll("right", event)}
        onSelect={props.onSelect}
      />
    </section>
  );
}

function SpreadsheetPane(props: {
  side: "left" | "right";
  title: string;
  rows: SpreadsheetRenderRow[];
  columnCount: number;
  columnStyle: React.CSSProperties;
  activeBlockId: string | null;
  blockRefs?: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  scrollRef: React.MutableRefObject<HTMLDivElement | null>;
  onScroll: (event: React.UIEvent<HTMLDivElement>) => void;
  onSelect: (block: DiffBlock) => void;
}) {
  return (
    <article className={`spreadsheet-pane ${props.side}`}>
      <header className="spreadsheet-pane-header">
        <span>{props.title}</span>
        <small>横向滚动查看列</small>
      </header>
      <div ref={props.scrollRef} className="spreadsheet-pane-scroller" onScroll={props.onScroll}>
        <div className="spreadsheet-table" style={props.columnStyle}>
          <div className="sheet-header-row">
            <span className="sheet-corner">#</span>
            {Array.from({ length: props.columnCount }, (_, index) => (
              <span key={index} className="sheet-column-label">
                {columnLabel(index + 1)}
              </span>
            ))}
          </div>
          {props.rows.map((row) => {
            const cells = props.side === "left" ? row.leftCells : row.rightCells;
            const lineNumber = props.side === "left" ? row.leftLineNumber : row.rightLineNumber;
            return (
              <div
                key={`${props.side}-${row.key}`}
                ref={(element) => {
                  if (props.side === "left" && row.firstInBlock && props.blockRefs) {
                    props.blockRefs.current[row.block.id] = element;
                  }
                }}
                tabIndex={row.block.type === "context" ? -1 : 0}
                className={`sheet-data-row ${row.type} ${props.activeBlockId === row.block.id ? "active" : ""}`}
                onClick={() => props.onSelect(row.block)}
              >
                <span className="sheet-line-no">{lineNumber ?? ""}</span>
                {cellsForDisplay(cells, props.columnCount).map((cell, cellIndex) => (
                  <span key={cellIndex} className={`sheet-cell ${cell.status}`} title={cell.value}>
                    {cell.value}
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </article>
  );
}

type SpreadsheetRenderRow = {
  key: string;
  block: DiffBlock;
  firstInBlock: boolean;
  type: DiffBlock["type"];
  leftLineNumber: number | null;
  rightLineNumber: number | null;
  leftCells: TableDiffCell[];
  rightCells: TableDiffCell[];
};

function spreadsheetRowsForBlock(block: DiffBlock): SpreadsheetRenderRow[] {
  if (block.table) {
    return block.table.rows.map((row, index) => ({
      key: `${block.id}-${index}`,
      block,
      firstInBlock: index === 0,
      type: row.type,
      leftLineNumber: row.left_line_number,
      rightLineNumber: row.right_line_number,
      leftCells: row.left_cells,
      rightCells: row.right_cells
    }));
  }

  return gitRowsForBlock(block).map((row, index) => ({
    key: row.key,
    block,
    firstInBlock: index === 0,
    type: row.tone,
    leftLineNumber: row.leftLineNumber,
    rightLineNumber: row.rightLineNumber,
    leftCells: [{ value: row.leftText, status: row.leftText ? cellStatusForTone(row.tone, "left") : "empty" }],
    rightCells: [{ value: row.rightText, status: row.rightText ? cellStatusForTone(row.tone, "right") : "empty" }]
  }));
}

function cellsForDisplay(cells: TableDiffCell[], columnCount: number): TableDiffCell[] {
  return Array.from({ length: columnCount }, (_, index) => cells[index] ?? { value: "", status: "empty" });
}

function cellStatusForTone(tone: DiffBlock["type"], side: "left" | "right"): TableDiffCell["status"] {
  if (tone === "added") {
    return side === "right" ? "added" : "empty";
  }
  if (tone === "removed") {
    return side === "left" ? "removed" : "empty";
  }
  if (tone === "modified") {
    return "modified";
  }
  return "unchanged";
}

function columnLabel(index: number): string {
  let current = index;
  let label = "";
  while (current > 0) {
    current -= 1;
    label = String.fromCharCode(65 + (current % 26)) + label;
    current = Math.floor(current / 26);
  }
  return label;
}

function GitStyleDiffRenderer(props: {
  blocks: DiffBlock[];
  activeBlockId: string | null;
  blockRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  onSelect: (block: DiffBlock) => void;
}) {
  const rows = props.blocks.flatMap((block) => gitRowsForBlock(block));

  return (
    <section className="git-diff-view" aria-label="Diff 视图">
      <div className="git-diff-header">
        <span>左侧文件</span>
        <span>右侧文件</span>
      </div>
      <div className="git-diff-body">
        {rows.map((row) => (
          <div
            key={row.key}
            ref={(element) => {
              if (row.firstInBlock) {
                props.blockRefs.current[row.block.id] = element;
              }
            }}
            tabIndex={row.block.type === "context" ? -1 : 0}
            className={`git-diff-row ${row.tone} ${props.activeBlockId === row.block.id ? "active" : ""}`}
            onClick={() => props.onSelect(row.block)}
          >
            <span className="line-no">{row.leftLineNumber ?? ""}</span>
            <pre className="line-text">{row.leftText}</pre>
            <span className="line-no">{row.rightLineNumber ?? ""}</span>
            <pre className="line-text">{row.rightText}</pre>
          </div>
        ))}
      </div>
    </section>
  );
}

function gitRowsForBlock(block: DiffBlock) {
  const leftLines = splitBlockText(block.left_text);
  const rightLines = splitBlockText(block.right_text);
  const rowCount = Math.max(leftLines.length, rightLines.length, 1);

  return Array.from({ length: rowCount }, (_, index) => {
    const hasLeft = index < leftLines.length;
    const hasRight = index < rightLines.length;
    const leftLineNumber = hasLeft && block.left_start_line ? block.left_start_line + index : null;
    const rightLineNumber = hasRight && block.right_start_line ? block.right_start_line + index : null;

    return {
      key: `${block.id}-${index}`,
      block,
      firstInBlock: index === 0,
      tone: block.type,
      leftLineNumber,
      rightLineNumber,
      leftText: hasLeft ? leftLines[index] : "",
      rightText: hasRight ? rightLines[index] : ""
    };
  });
}

function archiveContentDiffRows(block: DiffBlock & { archive: ArchiveDiffPayload }): ArchiveContentDiffRow[] | null {
  if (block.type === "context" || (block.left_text === null && block.right_text === null)) {
    return null;
  }
  const parsedRows = parseArchiveDisplayDiff(block.display_text);
  if (parsedRows.length > 0) {
    return parsedRows;
  }
  return fallbackArchiveContentDiffRows(block);
}

function parseArchiveDisplayDiff(displayText?: string | null): ArchiveContentDiffRow[] {
  if (!displayText) {
    return [];
  }
  const lines = displayText.split("\n");
  const body = lines[0]?.startsWith("[") ? lines.slice(1) : lines;
  const rows: ArchiveContentDiffRow[] = [];
  const pendingRemoved: Array<{ lineNumber: number; text: string }> = [];
  let leftLineNumber = 1;
  let rightLineNumber = 1;

  const flushRemoved = () => {
    while (pendingRemoved.length > 0) {
      const removed = pendingRemoved.shift() as { lineNumber: number; text: string };
      rows.push({
        key: `archive-row-${rows.length}`,
        tone: "removed",
        leftLineNumber: removed.lineNumber,
        rightLineNumber: null,
        leftText: removed.text,
        rightText: ""
      });
    }
  };

  for (const line of body) {
    if (line.startsWith("- ")) {
      pendingRemoved.push({ lineNumber: leftLineNumber, text: line.slice(2) });
      leftLineNumber += 1;
      continue;
    }

    if (line.startsWith("+ ")) {
      const rightText = line.slice(2);
      if (pendingRemoved.length > 0) {
        const removed = pendingRemoved.shift() as { lineNumber: number; text: string };
        rows.push({
          key: `archive-row-${rows.length}`,
          tone: "modified",
          leftLineNumber: removed.lineNumber,
          rightLineNumber,
          leftText: removed.text,
          rightText
        });
      } else {
        rows.push({
          key: `archive-row-${rows.length}`,
          tone: "added",
          leftLineNumber: null,
          rightLineNumber,
          leftText: "",
          rightText
        });
      }
      rightLineNumber += 1;
      continue;
    }

    flushRemoved();
    const text = line.startsWith("  ") ? line.slice(2) : line.startsWith(" ") ? line.slice(1) : line;
    if (text === "No text-level differences after current rules.") {
      continue;
    }
    rows.push({
      key: `archive-row-${rows.length}`,
      tone: "context",
      leftLineNumber,
      rightLineNumber,
      leftText: text,
      rightText: text
    });
    leftLineNumber += 1;
    rightLineNumber += 1;
  }

  flushRemoved();
  return rows;
}

function fallbackArchiveContentDiffRows(block: DiffBlock): ArchiveContentDiffRow[] {
  const leftLines = splitBlockText(block.left_text);
  const rightLines = splitBlockText(block.right_text);
  const rowCount = Math.max(leftLines.length, rightLines.length, 1);

  return Array.from({ length: rowCount }, (_, index) => {
    const hasLeft = index < leftLines.length;
    const hasRight = index < rightLines.length;
    return {
      key: `archive-fallback-${index}`,
      tone: block.type,
      leftLineNumber: hasLeft ? index + 1 : null,
      rightLineNumber: hasRight ? index + 1 : null,
      leftText: hasLeft ? leftLines[index] : "",
      rightText: hasRight ? rightLines[index] : ""
    };
  });
}

function archiveLineTone(row: ArchiveContentDiffRow, side: "left" | "right"): DiffBlock["type"] | "empty" {
  if (row.tone === "added") {
    return side === "right" ? "added" : "empty";
  }
  if (row.tone === "removed") {
    return side === "left" ? "removed" : "empty";
  }
  if (row.tone === "modified") {
    return row.leftText || row.rightText ? "modified" : "empty";
  }
  return "context";
}

function splitBlockText(value?: string | null): string[] {
  if (!value) {
    return [];
  }
  return value.split("\n");
}

function ReportPanelPage() {
  const { taskId = "" } = useParams();
  const [format, setFormat] = useState<ReportFormat>("markdown");
  const [report, setReport] = useState<ReportPreview | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setBusy(true);
    setError(null);
    api.createReport(taskId, format)
      .then(setReport)
      .catch((caught) => setError(messageFor(caught)))
      .finally(() => setBusy(false));
  }, [format, taskId]);

  async function copyText(value: string, message: string) {
    await navigator.clipboard.writeText(value);
    setNotice(message);
  }

  return (
    <>
      <PageToolbar
        title="报告面板"
        actions={
          <>
            <IconLink to={`/tasks/${taskId}/diff`} title="返回差异">
              <ArrowLeft size={18} />
            </IconLink>
            <IconLink to="/tasks" title="任务列表">
              <ListChecks size={18} />
            </IconLink>
          </>
        }
      />

      <section className="summary-band" aria-label="报告摘要">
        <div>
          <h2>{report?.summary ?? "报告预览"}</h2>
          <p>{report?.report_id ?? "等待生成"}</p>
        </div>
        <div className="segmented" role="group" aria-label="格式选择">
          {(["txt", "markdown", "html"] as ReportFormat[]).map((item) => (
            <button key={item} className={format === item ? "selected" : ""} onClick={() => setFormat(item)}>
              {item === "txt" ? "TXT" : item === "markdown" ? "Markdown" : "HTML"}
            </button>
          ))}
        </div>
      </section>

      <section className="control-band" aria-label="报告操作">
        <button className="secondary-action" disabled={!report} onClick={() => report && void copyText(report.preview, "已复制当前报告。")}>
          <Copy size={18} />
          复制当前差异
        </button>
        <button className="secondary-action" disabled={!report} onClick={() => report && void copyText(report.summary, "已复制全部摘要。")}>
          <Copy size={18} />
          复制全部摘要
        </button>
        <button className="primary-action" disabled={!report} onClick={() => report && (window.location.href = report.download_url)}>
          <Download size={18} />
          导出报告
        </button>
      </section>

      {busy ? <LoadingState label="生成报告中" /> : null}
      {error ? <ErrorBanner message={error} /> : null}
      {notice ? <SuccessBanner message={notice} /> : null}
      {!busy && !report ? <EmptyState title="没有当前任务" /> : null}
      {report ? (
        <section className="report-preview" aria-label="报告预览">
          <ReportPreviewContent report={report} />
        </section>
      ) : null}
    </>
  );
}

function ReportPreviewContent({ report }: { report: ReportPreview }) {
  if (report.format === "html") {
    return <iframe className="rendered-html-frame" title="HTML 报告预览" sandbox="" srcDoc={report.preview} />;
  }

  if (report.format === "markdown") {
    return <div className="rendered-report rendered-markdown" dangerouslySetInnerHTML={{ __html: renderMarkdownPreview(report.preview) }} />;
  }

  return <pre>{report.preview}</pre>;
}

function renderMarkdownPreview(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const html: string[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (line.trim() === "") {
      index += 1;
      continue;
    }

    if (line.startsWith("```")) {
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].startsWith("```")) {
        codeLines.push(lines[index]);
        index += 1;
      }
      index += index < lines.length ? 1 : 0;
      html.push(`<pre class="markdown-code"><code>${escapePreviewHtml(codeLines.join("\n"))}</code></pre>`);
      continue;
    }

    const heading = /^(#{1,4})\s+(.+)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      html.push(`<h${level}>${renderMarkdownInline(heading[2])}</h${level}>`);
      index += 1;
      continue;
    }

    if (isMarkdownTableStart(lines, index)) {
      const header = splitMarkdownTableRow(lines[index]);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length && isMarkdownTableRow(lines[index])) {
        rows.push(splitMarkdownTableRow(lines[index]));
        index += 1;
      }
      html.push(renderMarkdownTable(header, rows));
      continue;
    }

    if (/^\s*-\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*-\s+/.test(lines[index])) {
        items.push(`<li>${renderMarkdownInline(lines[index].replace(/^\s*-\s+/, ""))}</li>`);
        index += 1;
      }
      html.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    const paragraphLines: string[] = [];
    while (index < lines.length && lines[index].trim() !== "" && !isMarkdownBlockStart(lines, index)) {
      paragraphLines.push(lines[index]);
      index += 1;
    }
    html.push(`<p>${renderMarkdownInline(paragraphLines.join(" "))}</p>`);
  }

  return html.join("");
}

function isMarkdownBlockStart(lines: string[], index: number): boolean {
  const line = lines[index] ?? "";
  return line.startsWith("```") || /^(#{1,4})\s+/.test(line) || /^\s*-\s+/.test(line) || isMarkdownTableStart(lines, index);
}

function isMarkdownTableStart(lines: string[], index: number): boolean {
  return isMarkdownTableRow(lines[index] ?? "") && isMarkdownTableSeparator(lines[index + 1] ?? "");
}

function isMarkdownTableRow(line: string): boolean {
  return /^\s*\|.*\|\s*$/.test(line);
}

function isMarkdownTableSeparator(line: string): boolean {
  const cells = splitMarkdownTableRow(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell.trim()));
}

function splitMarkdownTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let current = "";
  for (let index = 0; index < trimmed.length; index += 1) {
    const char = trimmed[index];
    if (char === "|" && trimmed[index - 1] !== "\\") {
      cells.push(current.trim().replace(/\\\|/g, "|"));
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current.trim().replace(/\\\|/g, "|"));
  return cells;
}

function renderMarkdownTable(header: string[], rows: string[][]): string {
  const head = header.map((cell) => `<th>${renderMarkdownInline(cell)}</th>`).join("");
  const body = rows
    .map((row) => `<tr>${header.map((_, index) => `<td>${renderMarkdownInline(row[index] ?? "")}</td>`).join("")}</tr>`)
    .join("");
  return `<div class="markdown-table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function renderMarkdownInline(value: string): string {
  return escapePreviewHtml(value)
    .replace(/&lt;br&gt;/g, "<br />")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

function escapePreviewHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function TaskListPage() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<TaskView[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TaskView | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await api.listTasks();
      setTasks(response.items);
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const summary = useMemo(() => ({
    total: tasks.length,
    hasDiff: tasks.filter((task) => task.status === "compared_has_diff").length,
    noDiff: tasks.filter((task) => task.status === "compared_no_diff").length,
    failed: tasks.filter((task) => task.status === "failed").length
  }), [tasks]);

  async function retry(taskId: string) {
    try {
      await api.retryTask(taskId);
      await load();
      setNotice("任务已重试。");
    } catch (caught) {
      setError(messageFor(caught));
    }
  }

  async function remove(taskId: string) {
    setDeleteBusy(true);
    setError(null);
    try {
      await api.deleteTask(taskId);
      await load();
      setNotice("任务已删除。");
      setDeleteTarget(null);
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setDeleteBusy(false);
    }
  }

  async function renameTaskTitle(taskId: string, nextTitle: string) {
    const response = await api.updateTaskTitle(taskId, nextTitle);
    setTasks((current) => current.map((task) => (task.id === taskId ? response.task : task)));
    setNotice("任务名称已更新。");
  }

  return (
    <>
      <PageToolbar
        title="任务列表与批量汇总"
        actions={
          <IconButton title="刷新" onClick={() => void load()}>
            <RefreshCcw size={18} />
          </IconButton>
        }
      />

      <section className="summary-band" aria-label="汇总统计">
        <div className="stats">
          <StatPill label="总数" value={summary.total} />
          <StatPill label="有差异" value={summary.hasDiff} tone="added" />
          <StatPill label="无差异" value={summary.noDiff} tone="context" />
          <StatPill label="失败" value={summary.failed} tone="removed" />
        </div>
        <div className="task-list-toolbar">
          <IconLink to="/" title="返回首页">
            <Home size={18} />
          </IconLink>
          <button className="primary-action" onClick={() => navigate("/")}>
            <Plus size={18} />
            添加任务
          </button>
        </div>
      </section>

      {busy ? <LoadingState label="加载任务中" /> : null}
      {error ? <ErrorBanner message={error} /> : null}
      {notice ? <SuccessBanner message={notice} /> : null}
      {!busy && tasks.length === 0 ? <EmptyState title="还没有任务" /> : null}

      <section className="task-list" aria-label="任务列表">
        {tasks.map((task) => (
          <article
            className={`task-card ${task.status}`}
            key={task.id}
            onClick={() => task.latest_result_id && navigate(`/tasks/${task.id}/diff`)}
          >
            <div>
              <h2>
                <EditableTitle
                  value={task.title}
                  compact
                  onSave={(nextTitle) => renameTaskTitle(task.id, nextTitle)}
                />
              </h2>
              <p>{statusLabel(task.status)} · {new Date(task.updated_at).toLocaleString("zh-CN")}</p>
              {task.error_message ? <p className="error-text">{task.error_message}</p> : null}
            </div>
            <StatsBar stats={task.statistics} compact />
            <div className="task-actions">
              {task.status === "failed" ? (
                <IconButton title="重试" onClick={(event) => {
                  event.stopPropagation();
                  void retry(task.id);
                }}>
                  <RotateCcw size={18} />
                </IconButton>
              ) : null}
              <IconButton title="删除" onClick={(event) => {
                event.stopPropagation();
                setDeleteTarget(task);
              }}>
                <X size={18} />
              </IconButton>
            </div>
          </article>
        ))}
      </section>
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="删除任务"
        message={deleteTarget ? `确认删除「${deleteTarget.title}」吗？删除后任务会从列表中移除。` : ""}
        confirmLabel={deleteBusy ? "删除中" : "确认删除"}
        busy={deleteBusy}
        onCancel={() => {
          if (!deleteBusy) {
            setDeleteTarget(null);
          }
        }}
        onConfirm={() => deleteTarget && void remove(deleteTarget.id)}
      />
    </>
  );
}

function ConfirmDialog(props: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!props.open) {
    return null;
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={props.onCancel}>
      <section
        className="confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="confirm-dialog-icon">
          <AlertTriangle size={22} />
        </div>
        <div className="confirm-dialog-copy">
          <h2 id="confirm-dialog-title">{props.title}</h2>
          <p>{props.message}</p>
        </div>
        <div className="confirm-dialog-actions">
          <button className="secondary-action" disabled={props.busy} onClick={props.onCancel}>
            取消
          </button>
          <button className="danger-action" disabled={props.busy} onClick={props.onConfirm}>
            <Trash2 size={18} />
            {props.confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}

function EditableTitle(props: {
  value: string;
  onSave: (value: string) => Promise<void> | void;
  compact?: boolean;
  disabled?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(props.value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) {
      setDraft(props.value);
    }
  }, [editing, props.value]);

  async function save() {
    const nextTitle = draft.trim();
    if (nextTitle.length === 0) {
      setError("名称不能为空。");
      return;
    }
    if (nextTitle === props.value) {
      setEditing(false);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await props.onSave(nextTitle);
      setEditing(false);
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    setDraft(props.value);
    setError(null);
    setEditing(false);
  }

  return (
    <span
      className={props.compact ? "editable-title compact" : "editable-title"}
      onClick={(event) => event.stopPropagation()}
    >
      {editing ? (
        <>
          <input
            value={draft}
            maxLength={160}
            autoFocus
            disabled={saving}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                void save();
              }
              if (event.key === "Escape") {
                cancel();
              }
            }}
            aria-label="任务名称"
          />
          <IconButton title="保存名称" onClick={() => void save()}>
            <Check size={16} />
          </IconButton>
          <IconButton title="取消编辑" onClick={cancel}>
            <X size={16} />
          </IconButton>
          {error ? <small>{error}</small> : null}
        </>
      ) : (
        <>
          <span className="editable-title-text">{props.value}</span>
          <IconButton title="编辑任务名称" onClick={() => !props.disabled && setEditing(true)}>
            <Paintbrush size={16} />
          </IconButton>
        </>
      )}
    </span>
  );
}

function PageToolbar(props: { title: React.ReactNode; actions: React.ReactNode }) {
  return (
    <header className="page-toolbar">
      <div>
        <h1>{props.title}</h1>
        <p>离线 · 单人 · 本地数据</p>
      </div>
      <nav>{props.actions}</nav>
    </header>
  );
}

function RuleSwitches(props: { rules: CompareRules; onChange: (rules: CompareRules) => void }) {
  return (
    <div className="rule-row">
      {(Object.keys(props.rules) as (keyof CompareRules)[]).map((key) => (
        <label key={key} className="toggle">
          <input
            type="checkbox"
            checked={props.rules[key]}
            onChange={(event) => props.onChange({ ...props.rules, [key]: event.target.checked })}
          />
          <span>{ruleLabel(key)}</span>
        </label>
      ))}
    </div>
  );
}

function StatsBar(props: { stats: TaskView["statistics"]; compact?: boolean }) {
  if (!props.stats) {
    return <div className={props.compact ? "stats compact" : "stats"}><StatPill label="状态" value="未对比" /></div>;
  }
  return (
    <div className={props.compact ? "stats compact" : "stats"}>
      <StatPill label="新增" value={props.stats.added_count} tone="added" />
      <StatPill label="删除" value={props.stats.removed_count} tone="removed" />
      <StatPill label="修改" value={props.stats.modified_count} tone="modified" />
      <StatPill label="相同" value={props.stats.unchanged_count} tone="context" />
    </div>
  );
}

function StatPill(props: { label: string; value: number | string; tone?: "added" | "removed" | "modified" | "context" }) {
  return (
    <span className={`stat-pill ${props.tone ?? ""}`}>
      <strong>{props.value}</strong>
      {props.label}
    </span>
  );
}

function IconButton(props: {
  title: string;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  children: React.ReactNode;
}) {
  return (
    <button className="icon-button" title={props.title} aria-label={props.title} onClick={props.onClick}>
      {props.children}
    </button>
  );
}

function IconLink(props: { to: string; title: string; children: React.ReactNode }) {
  return (
    <Link className="icon-button" title={props.title} aria-label={props.title} to={props.to}>
      {props.children}
    </Link>
  );
}

function LoadingState(props: { label: string }) {
  return <div className="state-line"><RefreshCcw size={16} />{props.label}</div>;
}

function EmptyState(props: { title: string }) {
  return <div className="empty-state"><Check size={20} />{props.title}</div>;
}

function InlineNote(props: { children: React.ReactNode }) {
  return <p className="inline-note">{props.children}</p>;
}

function ErrorBanner(props: { message: string }) {
  return <div className="banner error">{props.message}</div>;
}

function SuccessBanner(props: { message: string }) {
  return <div className="banner success">{props.message}</div>;
}

function ruleLabel(key: keyof CompareRules): string {
  return {
    ignore_whitespace: "忽略空格",
    ignore_blank_lines: "忽略空行",
    ignore_case: "忽略大小写",
    normalize_line_endings: "统一换行"
  }[key];
}

function blockLabel(type: DiffBlock["type"]): string {
  return {
    added: "新增",
    removed: "删除",
    modified: "修改",
    context: "相同"
  }[type];
}

function statusLabel(status: TaskView["status"]): string {
  return {
    draft_input: "草稿",
    ready: "待对比",
    comparing: "对比中",
    compared_no_diff: "无差异",
    compared_has_diff: "有差异",
    failed: "失败",
    deleted: "已删除"
  }[status];
}

function lineRange(start?: number | null, end?: number | null): string {
  if (!start || !end) {
    return "-";
  }
  return start === end ? String(start) : `${start}-${end}`;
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

function areComparableFiles(left: UploadedFileView, right: UploadedFileView): boolean {
  return fileCompareGroup(left) === fileCompareGroup(right);
}

function fileCompareGroup(file: UploadedFileView): string {
  const extension = file.extension.toLocaleLowerCase();
  const type = file.file_type.toLocaleLowerCase();
  const mimeType = file.mime_type.toLocaleLowerCase();
  if (extension === ".csv" || extension === ".xlsx" || type.includes("csv") || type.includes("excel") || mimeType.includes("spreadsheet")) {
    return "table";
  }
  if (isArchiveFile(file)) {
    return "archive";
  }
  return extension || type || mimeType;
}

function isArchiveFile(file: UploadedFileView): boolean {
  const extension = file.extension.toLocaleLowerCase();
  const type = file.file_type.toLocaleLowerCase();
  const mimeType = file.mime_type.toLocaleLowerCase();
  return (
    archiveExtensions.has(extension) ||
    type.includes("压缩包") ||
    mimeType.includes("zip") ||
    mimeType.includes("compressed") ||
    mimeType.includes("x-7z") ||
    mimeType.includes("x-rar") ||
    mimeType.includes("x-tar") ||
    mimeType.includes("java-archive")
  );
}

function displayFileType(file: UploadedFileView): string {
  const extension = file.extension || "无扩展名";
  return `${file.file_type} ${extension}`;
}

function normalizeSupportedTypeGroups(groups?: SupportedFileTypeGroup[], flatLabels: string[] = []): SupportedFileTypeGroup[] {
  if (groups?.length) {
    return groups.map((group) => ({
      ...group,
      labels: uniqueStrings(group.labels),
      extensions: uniqueStrings(group.extensions)
    }));
  }
  if (flatLabels.length > 0) {
    return [{ category: "支持类型", labels: uniqueStrings(flatLabels), extensions: [] }];
  }
  return fallbackSupportedTypeGroups;
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean)));
}

function messageFor(caught: unknown): string {
  if (caught instanceof ApiError) {
    return `${caught.code}: ${caught.message}`;
  }
  if (caught instanceof Error) {
    return caught.message;
  }
  return "发生未知错误。";
}
