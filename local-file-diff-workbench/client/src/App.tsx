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
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { ApiError, api } from "./api";
import type { CompareRules, DiffBlock, DiffView, ReportFormat, ReportPreview, TaskView, UploadedFileView } from "./types";

const defaultRules: CompareRules = {
  ignore_whitespace: false,
  ignore_blank_lines: false,
  ignore_case: false,
  normalize_line_endings: true
};

type DiffViewMode = "side_by_side" | "unified" | "git_diff";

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
  const [files, setFiles] = useState<UploadedFileView[]>([]);
  const [supportedTypes, setSupportedTypes] = useState<string[]>([]);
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
    setSupportedTypes(response.supported_types);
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
      setSupportedTypes(response.supported_types);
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
      }
      if (rightFile?.id === fileId) {
        setRightFile(null);
        setRightText("");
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
      } else {
        setRightFile(response.file);
        setRightText(response.content_text);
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
            accept=".txt,.md,.markdown,.csv,.xlsx,.json,.log,.yml,.yaml,text/*,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden-file-input"
            onChange={(event) => {
              if (event.target.files) {
                void uploadSelectedFiles(event.target.files);
              }
              event.target.value = "";
            }}
          />
        </div>
        <p className="supported-types">
          支持类型：{supportedTypes.length > 0 ? supportedTypes.join(" / ") : "TXT / Markdown / CSV / Excel / JSON / LOG / YAML"}。
          可点击选择多个文件，也可以把本地文件拖入此区域。
        </p>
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
          onClearFile={() => setLeftFile(null)}
          onDropFile={(fileId) => void placeFile("left", fileId)}
        />
        <TextPane
          label="右侧文本"
          fileName={rightFile}
          value={rightText}
          onTextChange={setRightText}
          onClearFile={() => setRightFile(null)}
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

function TextPane(props: {
  label: string;
  value: string;
  fileName: UploadedFileView | null;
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
      <textarea
        value={props.value}
        onChange={(event) => props.onTextChange(event.target.value)}
        spellCheck={false}
        placeholder={`粘贴${props.label}`}
      />
    </article>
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
          <button className={view === "side_by_side" ? "selected" : ""} onClick={() => setView("side_by_side")}>
            <Columns2 size={16} />
            双栏
          </button>
          <button className={view === "unified" ? "selected" : ""} onClick={() => setView("unified")}>
            <PanelTop size={16} />
            统一视图
          </button>
          <button className={view === "git_diff" ? "selected" : ""} onClick={() => setView("git_diff")}>
            <Columns2 size={16} />
            Diff
          </button>
        </div>
        <label className="toggle">
          <input
            type="checkbox"
            checked={onlyDiffs}
            disabled={view === "git_diff"}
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
          view={view}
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

function SpreadsheetDiffRenderer(props: {
  blocks: DiffBlock[];
  activeBlockId: string | null;
  blockRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  onSelect: (block: DiffBlock) => void;
}) {
  return (
    <section className="spreadsheet-diff-view" aria-label="表格 Diff 视图">
      <div className="spreadsheet-diff-header">
        <span>左侧表格</span>
        <span>右侧表格</span>
      </div>
      <div className="spreadsheet-diff-body">
        {props.blocks.map((block) =>
          block.table ? (
            <div
              key={block.id}
              ref={(element) => {
                props.blockRefs.current[block.id] = element;
              }}
              tabIndex={block.type === "context" ? -1 : 0}
              className={`spreadsheet-block ${block.type} ${props.activeBlockId === block.id ? "active" : ""}`}
              onClick={() => props.onSelect(block)}
            >
              {block.table.rows.map((row, rowIndex) => (
                <div key={`${block.id}-${rowIndex}`} className={`spreadsheet-row ${row.type}`}>
                  <span className="sheet-line-no">{row.left_line_number ?? ""}</span>
                  <div
                    className="sheet-cells"
                    style={{ gridTemplateColumns: `repeat(${block.table?.column_count ?? 1}, minmax(92px, 1fr))` }}
                  >
                    {row.left_cells.map((cell, cellIndex) => (
                      <span key={`l-${cellIndex}`} className={`sheet-cell ${cell.status}`} title={cell.value}>
                        {cell.value}
                      </span>
                    ))}
                  </div>
                  <span className="sheet-line-no">{row.right_line_number ?? ""}</span>
                  <div
                    className="sheet-cells"
                    style={{ gridTemplateColumns: `repeat(${block.table?.column_count ?? 1}, minmax(92px, 1fr))` }}
                  >
                    {row.right_cells.map((cell, cellIndex) => (
                      <span key={`r-${cellIndex}`} className={`sheet-cell ${cell.status}`} title={cell.value}>
                        {cell.value}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div
              key={block.id}
              ref={(element) => {
                props.blockRefs.current[block.id] = element;
              }}
              tabIndex={block.type === "context" ? -1 : 0}
              className={`spreadsheet-block ${block.type} ${props.activeBlockId === block.id ? "active" : ""}`}
              onClick={() => props.onSelect(block)}
            >
              {gitRowsForBlock(block).map((row) => (
                <div key={row.key} className={`spreadsheet-row ${row.tone}`}>
                  <span className="sheet-line-no">{row.leftLineNumber ?? ""}</span>
                  <pre className="sheet-text-fallback">{row.leftText}</pre>
                  <span className="sheet-line-no">{row.rightLineNumber ?? ""}</span>
                  <pre className="sheet-text-fallback">{row.rightText}</pre>
                </div>
              ))}
            </div>
          )
        )}
      </div>
    </section>
  );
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
          <pre>{report.preview}</pre>
        </section>
      ) : null}
    </>
  );
}

function TaskListPage() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<TaskView[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    try {
      await api.deleteTask(taskId);
      await load();
      setNotice("任务已删除。");
    } catch (caught) {
      setError(messageFor(caught));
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
                void remove(task.id);
              }}>
                <X size={18} />
              </IconButton>
            </div>
          </article>
        ))}
      </section>
    </>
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
  return extension || type || mimeType;
}

function displayFileType(file: UploadedFileView): string {
  const extension = file.extension || "无扩展名";
  return `${file.file_type} ${extension}`;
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
