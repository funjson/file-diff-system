import { diffArrays } from "diff";
import type { CompareRules, DiffBlock, DiffStatistics } from "./types.js";

type LineItem = {
  original: string;
  compare: string;
  lineNumber: number;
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

function range(slice: LineItem[]): { start: number | null; end: number | null } {
  if (slice.length === 0) {
    return { start: null, end: null };
  }
  return {
    start: slice[0].lineNumber,
    end: slice[slice.length - 1].lineNumber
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
