import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Columns2,
  Copy,
  Download,
  FileJson,
  FileText,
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
import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { ApiError, api } from "./api";
import type { BatchTaskInput, CompareRules, DiffBlock, DiffView, ReportFormat, ReportPreview, TaskView } from "./types";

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
  const [leftText, setLeftText] = useState("alpha\nbeta\ngamma");
  const [rightText, setRightText] = useState("alpha\nbeta changed\ngamma\ndelta");
  const [leftFile, setLeftFile] = useState<string | null>("old.txt");
  const [rightFile, setRightFile] = useState<string | null>("new.txt");
  const [rules, setRules] = useState<CompareRules>(defaultRules);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const canStart = leftText.trim().length > 0 && rightText.trim().length > 0 && !busy;

  async function startCompare() {
    if (!canStart) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { task } = await api.createTask({
        title: `${leftFile ?? "left text"} vs ${rightFile ?? "right text"}`,
        left: { source_type: leftFile ? "upload" : "pasted", file_name: leftFile, content_text: leftText },
        right: { source_type: rightFile ? "upload" : "pasted", file_name: rightFile, content_text: rightText },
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

      <section className="workbench-grid" aria-label="对比工作台">
        <TextPane
          label="左侧文本"
          fileName={leftFile}
          value={leftText}
          onTextChange={setLeftText}
          onFileNameChange={setLeftFile}
          onError={setError}
        />
        <TextPane
          label="右侧文本"
          fileName={rightFile}
          value={rightText}
          onTextChange={setRightText}
          onFileNameChange={setRightFile}
          onError={setError}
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
    </>
  );
}

function TextPane(props: {
  label: string;
  value: string;
  fileName: string | null;
  onTextChange: (value: string) => void;
  onFileNameChange: (value: string | null) => void;
  onError: (value: string | null) => void;
}) {
  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    try {
      const text = await file.text();
      if (text.includes("\u0000")) {
        props.onError("文件包含二进制内容，当前版本只支持文本。");
        return;
      }
      props.onTextChange(text);
      props.onFileNameChange(file.name);
      props.onError(null);
    } catch {
      props.onError("文件不可读，请换用文本文件。");
    } finally {
      event.target.value = "";
    }
  }

  return (
    <article className="text-pane">
      <header className="pane-header">
        <div>
          <h2>{props.label}</h2>
          <p>{props.fileName ?? "未选择文件"}</p>
        </div>
        <label className="icon-button file-button" title={`上传${props.label}文件`}>
          <Upload size={18} />
          <input type="file" accept=".txt,.md,.csv,.json,.log,text/*" onChange={handleFile} />
        </label>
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

  async function renameCurrentTask(nextTitle: string) {
    if (!task) {
      return;
    }
    const response = await api.updateTaskTitle(task.id, nextTitle);
    setTask(response.task);
    setNotice("任务名称已更新。");
  }

  return (
    <>
      <PageToolbar
        title={
          <EditableTitle
            value={task?.title ?? "差异查看页"}
            disabled={!task}
            onSave={renameCurrentTask}
          />
        }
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

  async function handleBatchFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { tasks?: BatchTaskInput[] } | BatchTaskInput[];
      const batchTasks = Array.isArray(parsed) ? parsed : parsed.tasks;
      if (!Array.isArray(batchTasks) || batchTasks.length === 0) {
        throw new Error("批量文件需要包含 tasks 数组。");
      }
      await api.createBatchGroup(file.name, batchTasks);
      setNotice("批量任务已创建。");
      await load();
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      event.target.value = "";
    }
  }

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
          <>
            <IconLink to="/" title="添加任务">
              <Plus size={18} />
            </IconLink>
            <IconButton title="刷新" onClick={() => void load()}>
              <RefreshCcw size={18} />
            </IconButton>
          </>
        }
      />

      <section className="control-band" aria-label="批量入口">
        <button className="primary-action" onClick={() => navigate("/")}>
          <Plus size={18} />
          添加任务
        </button>
        <label className="secondary-action file-button">
          <FileJson size={18} />
          批量上传
          <input type="file" accept=".json,application/json" onChange={handleBatchFile} />
        </label>
      </section>

      <section className="summary-band" aria-label="汇总统计">
        <StatPill label="总数" value={summary.total} />
        <StatPill label="有差异" value={summary.hasDiff} tone="added" />
        <StatPill label="无差异" value={summary.noDiff} tone="context" />
        <StatPill label="失败" value={summary.failed} tone="removed" />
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

function messageFor(caught: unknown): string {
  if (caught instanceof ApiError) {
    return `${caught.code}: ${caught.message}`;
  }
  if (caught instanceof Error) {
    return caught.message;
  }
  return "发生未知错误。";
}
