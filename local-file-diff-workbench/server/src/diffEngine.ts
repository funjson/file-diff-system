import { diffArrays } from "diff";
import type { CompareRules, DiffBlock, DiffStatistics, TableDiffCell, TableDiffPayload } from "./types.js";

type LineItem = {
  original: string;
  compare: string;
  lineNumber: number;
};

type TableRowItem = {
  original: string[];
  compare: string;
  rowNumber: number;
};

export type DiffComputation = {
  statistics: DiffStatistics;
  blocks: Omit<DiffBlock, "id">[];
};

export function computeLineDiff(leftText: string, rightText: string, rules: CompareRules): DiffComputation {
  const leftLines = toComparableLines(leftText, rules);
  const rightLines = toComparableLines(rightText, rules);
  const parts = diffArrays(
    leftLines.map((line) => line.compare),
    rightLines.map((line) => line.compare)
  );

  const blocks: Omit<DiffBlock, "id">[] = [];
  const statistics: DiffStatistics = {
    added_count: 0,
    removed_count: 0,
    modified_count: 0,
    unchanged_count: 0,
    has_diff: false
  };

  let leftCursor = 0;
  let rightCursor = 0;
  let blockIndex = 1;

  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    const count = part.value.length;

    if (!part.added && !part.removed) {
      const leftSlice = leftLines.slice(leftCursor, leftCursor + count);
      const rightSlice = rightLines.slice(rightCursor, rightCursor + count);
      leftCursor += count;
      rightCursor += count;
      statistics.unchanged_count += count;
      if (count > 0) {
        blocks.push(makeBlock(blockIndex++, "context", leftSlice, rightSlice));
      }
      continue;
    }

    if (part.removed) {
      const leftSlice = leftLines.slice(leftCursor, leftCursor + count);
      leftCursor += count;
      const next = parts[index + 1];

      if (next?.added) {
        const rightCount = next.value.length;
        const rightSlice = rightLines.slice(rightCursor, rightCursor + rightCount);
        rightCursor += rightCount;
        index += 1;
        statistics.modified_count += 1;
        blocks.push(makeBlock(blockIndex++, "modified", leftSlice, rightSlice));
      } else {
        statistics.removed_count += 1;
        blocks.push(makeBlock(blockIndex++, "removed", leftSlice, []));
      }
      continue;
    }

    if (part.added) {
      const rightSlice = rightLines.slice(rightCursor, rightCursor + count);
      rightCursor += count;
      statistics.added_count += 1;
      blocks.push(makeBlock(blockIndex++, "added", [], rightSlice));
    }
  }

  statistics.has_diff =
    statistics.added_count > 0 || statistics.removed_count > 0 || statistics.modified_count > 0;

  return { statistics, blocks };
}

export function computeTableDiff(leftRows: string[][], rightRows: string[][], rules: CompareRules): DiffComputation {
  const leftItems = toComparableRows(leftRows, rules);
  const rightItems = toComparableRows(rightRows, rules);
  const parts = diffArrays(
    leftItems.map((row) => row.compare),
    rightItems.map((row) => row.compare)
  );

  const blocks: Omit<DiffBlock, "id">[] = [];
  const statistics: DiffStatistics = {
    added_count: 0,
    removed_count: 0,
    modified_count: 0,
    unchanged_count: 0,
    has_diff: false
  };

  let leftCursor = 0;
  let rightCursor = 0;
  let blockIndex = 1;

  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    const count = part.value.length;

    if (!part.added && !part.removed) {
      const leftSlice = leftItems.slice(leftCursor, leftCursor + count);
      const rightSlice = rightItems.slice(rightCursor, rightCursor + count);
      leftCursor += count;
      rightCursor += count;
      statistics.unchanged_count += count;
      if (count > 0) {
        blocks.push(makeTableBlock(blockIndex++, "context", leftSlice, rightSlice, rules));
      }
      continue;
    }

    if (part.removed) {
      const leftSlice = leftItems.slice(leftCursor, leftCursor + count);
      leftCursor += count;
      const next = parts[index + 1];

      if (next?.added) {
        const rightCount = next.value.length;
        const rightSlice = rightItems.slice(rightCursor, rightCursor + rightCount);
        rightCursor += rightCount;
        index += 1;
        statistics.modified_count += Math.max(leftSlice.length, rightSlice.length);
        blocks.push(makeTableBlock(blockIndex++, "modified", leftSlice, rightSlice, rules));
      } else {
        statistics.removed_count += leftSlice.length;
        blocks.push(makeTableBlock(blockIndex++, "removed", leftSlice, [], rules));
      }
      continue;
    }

    if (part.added) {
      const rightSlice = rightItems.slice(rightCursor, rightCursor + count);
      rightCursor += count;
      statistics.added_count += rightSlice.length;
      blocks.push(makeTableBlock(blockIndex++, "added", [], rightSlice, rules));
    }
  }

  statistics.has_diff =
    statistics.added_count > 0 || statistics.removed_count > 0 || statistics.modified_count > 0;

  return { statistics, blocks };
}

function splitLines(text: string, normalizeLineEndings: boolean): string[] {
  const normalized = normalizeLineEndings ? text.replace(/\r\n/g, "\n").replace(/\r/g, "\n") : text;
  const lines = normalized.split("\n");
  if (lines.length > 1 && lines.at(-1) === "") {
    lines.pop();
  }
  return lines;
}

function toComparableLines(text: string, rules: CompareRules): LineItem[] {
  return splitLines(text, rules.normalize_line_endings)
    .map((line, index) => ({ line, lineNumber: index + 1 }))
    .filter(({ line }) => !rules.ignore_blank_lines || line.trim() !== "")
    .map(({ line, lineNumber }) => {
      let compare = line;
      if (rules.ignore_case) {
        compare = compare.toLocaleLowerCase();
      }
      if (rules.ignore_whitespace) {
        compare = compare.replace(/\s+/g, "");
      }
      return { original: line, compare, lineNumber };
    });
}

function toComparableRows(rows: string[][], rules: CompareRules): TableRowItem[] {
  return rows
    .map((row, index) => ({ row, rowNumber: index + 1 }))
    .filter(({ row }) => !rules.ignore_blank_lines || row.some((cell) => cell.trim() !== ""))
    .map(({ row, rowNumber }) => ({
      original: row,
      compare: row.map((cell) => normalizeComparableText(cell, rules)).join("\u001f"),
      rowNumber
    }));
}

function normalizeComparableText(value: string, rules: CompareRules): string {
  let compare = value;
  if (rules.ignore_case) {
    compare = compare.toLocaleLowerCase();
  }
  if (rules.ignore_whitespace) {
    compare = compare.replace(/\s+/g, "");
  }
  return compare;
}

function makeBlock(
  blockIndex: number,
  type: DiffBlock["type"],
  leftSlice: LineItem[],
  rightSlice: LineItem[]
): Omit<DiffBlock, "id"> {
  const leftRange = range(leftSlice);
  const rightRange = range(rightSlice);
  const leftText = leftSlice.map((line) => line.original).join("\n");
  const rightText = rightSlice.map((line) => line.original).join("\n");

  return {
    block_index: blockIndex,
    type,
    left_start_line: leftRange.start,
    left_end_line: leftRange.end,
    right_start_line: rightRange.start,
    right_end_line: rightRange.end,
    left_text: leftText || null,
    right_text: rightText || null,
    display_text: formatUnified(type, leftSlice, rightSlice)
  };
}

function makeTableBlock(
  blockIndex: number,
  type: DiffBlock["type"],
  leftSlice: TableRowItem[],
  rightSlice: TableRowItem[],
  rules: CompareRules
): Omit<DiffBlock, "id"> {
  const leftRange = tableRange(leftSlice);
  const rightRange = tableRange(rightSlice);
  const columnCount = Math.max(1, maxColumnCount(leftSlice), maxColumnCount(rightSlice));
  const table: TableDiffPayload = {
    column_count: columnCount,
    rows: makeTableRows(type, leftSlice, rightSlice, columnCount, rules)
  };

  return {
    block_index: blockIndex,
    type,
    left_start_line: leftRange.start,
    left_end_line: leftRange.end,
    right_start_line: rightRange.start,
    right_end_line: rightRange.end,
    left_text: leftSlice.map((row) => formatTableTextRow(row.original)).join("\n") || null,
    right_text: rightSlice.map((row) => formatTableTextRow(row.original)).join("\n") || null,
    display_text: formatUnifiedTable(type, leftSlice, rightSlice),
    table
  };
}

function range(slice: LineItem[]): { start: number | null; end: number | null } {
  if (slice.length === 0) {
    return { start: null, end: null };
  }
  return {
    start: slice[0].lineNumber,
    end: slice[slice.length - 1].lineNumber
  };
}

function tableRange(slice: TableRowItem[]): { start: number | null; end: number | null } {
  if (slice.length === 0) {
    return { start: null, end: null };
  }
  return {
    start: slice[0].rowNumber,
    end: slice[slice.length - 1].rowNumber
  };
}

function formatUnified(type: DiffBlock["type"], leftSlice: LineItem[], rightSlice: LineItem[]): string {
  if (type === "context") {
    return leftSlice.map((line) => `  ${line.original}`).join("\n");
  }
  if (type === "added") {
    return rightSlice.map((line) => `+ ${line.original}`).join("\n");
  }
  if (type === "removed") {
    return leftSlice.map((line) => `- ${line.original}`).join("\n");
  }
  return [
    ...leftSlice.map((line) => `- ${line.original}`),
    ...rightSlice.map((line) => `+ ${line.original}`)
  ].join("\n");
}

function formatUnifiedTable(type: DiffBlock["type"], leftSlice: TableRowItem[], rightSlice: TableRowItem[]): string {
  if (type === "context") {
    return leftSlice.map((row) => `  ${formatTableTextRow(row.original)}`).join("\n");
  }
  if (type === "added") {
    return rightSlice.map((row) => `+ ${formatTableTextRow(row.original)}`).join("\n");
  }
  if (type === "removed") {
    return leftSlice.map((row) => `- ${formatTableTextRow(row.original)}`).join("\n");
  }
  return [
    ...leftSlice.map((row) => `- ${formatTableTextRow(row.original)}`),
    ...rightSlice.map((row) => `+ ${formatTableTextRow(row.original)}`)
  ].join("\n");
}

function makeTableRows(
  blockType: DiffBlock["type"],
  leftSlice: TableRowItem[],
  rightSlice: TableRowItem[],
  columnCount: number,
  rules: CompareRules
): TableDiffPayload["rows"] {
  const rowCount = Math.max(leftSlice.length, rightSlice.length, 1);
  return Array.from({ length: rowCount }, (_, index) => {
    const left = leftSlice[index];
    const right = rightSlice[index];

    if (blockType === "added" || (!left && right)) {
      return {
        left_line_number: null,
        right_line_number: right?.rowNumber ?? null,
        type: "added",
        left_cells: makeEmptyCells(columnCount),
        right_cells: makeUniformCells(right?.original ?? [], columnCount, "added")
      };
    }

    if (blockType === "removed" || (left && !right)) {
      return {
        left_line_number: left?.rowNumber ?? null,
        right_line_number: null,
        type: "removed",
        left_cells: makeUniformCells(left?.original ?? [], columnCount, "removed"),
        right_cells: makeEmptyCells(columnCount)
      };
    }

    const leftCells = left?.original ?? [];
    const rightCells = right?.original ?? [];
    return {
      left_line_number: left?.rowNumber ?? null,
      right_line_number: right?.rowNumber ?? null,
      type: blockType,
      left_cells: makeComparedCells(leftCells, rightCells, columnCount, "left", rules),
      right_cells: makeComparedCells(leftCells, rightCells, columnCount, "right", rules)
    };
  });
}

function makeComparedCells(
  leftCells: string[],
  rightCells: string[],
  columnCount: number,
  side: "left" | "right",
  rules: CompareRules
): TableDiffCell[] {
  return Array.from({ length: columnCount }, (_, index) => {
    const leftValue = leftCells[index] ?? "";
    const rightValue = rightCells[index] ?? "";
    const value = side === "left" ? leftValue : rightValue;
    const hasLeft = index < leftCells.length && leftValue !== "";
    const hasRight = index < rightCells.length && rightValue !== "";

    if (normalizeComparableText(leftValue, rules) === normalizeComparableText(rightValue, rules)) {
      return { value, status: "unchanged" };
    }
    if (!hasLeft && hasRight) {
      return side === "left" ? { value: "", status: "empty" } : { value, status: "added" };
    }
    if (hasLeft && !hasRight) {
      return side === "left" ? { value, status: "removed" } : { value: "", status: "empty" };
    }
    return { value, status: "modified" };
  });
}

function makeUniformCells(cells: string[], columnCount: number, status: TableDiffCell["status"]): TableDiffCell[] {
  return Array.from({ length: columnCount }, (_, index) => ({
    value: cells[index] ?? "",
    status: index < cells.length ? status : "empty"
  }));
}

function makeEmptyCells(columnCount: number): TableDiffCell[] {
  return Array.from({ length: columnCount }, () => ({ value: "", status: "empty" }));
}

function maxColumnCount(rows: TableRowItem[]): number {
  return rows.reduce((max, row) => Math.max(max, row.original.length), 0);
}

function formatTableTextRow(row: string[]): string {
  return row.join("\t");
}
