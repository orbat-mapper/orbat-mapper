/**
 * Paste from word processors and web pages with the hierarchy kept. Word,
 * Google Docs, LibreOffice and browsers put indentation and list levels only
 * in the clipboard's HTML; the plain text they also offer has lost them. This
 * reads the HTML and turns it into lines indented by level.
 */

import { EditorSelection, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";

/** Points per level, Word's default indent step; other units convert to points. */
const LEVEL_STEP = 36;
/** Left positions closer than this many points count as one level. */
const SAME_LEVEL_TOLERANCE = 4;

const BLOCK_SELECTOR =
  "p, li, h1, h2, h3, h4, h5, h6, div, dt, dd, td, th, pre, blockquote";
const SKIPPED_SELECTOR = "style, script, head, title, template";

const POINTS_PER_UNIT: Record<string, number> = {
  pt: 1,
  px: 0.75,
  in: 72,
  cm: 72 / 2.54,
  mm: 72 / 25.4,
  pc: 12,
  em: 12,
  rem: 12,
};

/** Inline style as lowercase property → value. Reads `mso-*` properties too, which the DOM drops. */
function readStyle(element: Element): Map<string, string> {
  const style = new Map<string, string>();
  for (const declaration of (element.getAttribute("style") ?? "").split(";")) {
    const colon = declaration.indexOf(":");
    if (colon === -1) continue;
    style.set(
      declaration.slice(0, colon).trim().toLowerCase(),
      declaration
        .slice(colon + 1)
        .trim()
        .toLowerCase(),
    );
  }
  return style;
}

function toPoints(value: string | undefined): number {
  const match = value?.match(/^(-?\d*\.?\d+)([a-z]*)/);
  if (!match) return 0;
  return Number(match[1]) * (POINTS_PER_UNIT[match[2]] ?? (match[2] ? 0 : 1));
}

function leftMargin(element: Element): number {
  const style = readStyle(element);
  return toPoints(
    style.get("margin-left") ??
      style.get("margin-inline-start") ??
      style.get("padding-left") ??
      style.get("padding-inline-start"),
  );
}

function ariaLevel(element: Element): number {
  const level = Number(
    element.getAttribute("aria-level") ?? element.getAttribute("data-aria-level"),
  );
  return level > 0 ? level : 0;
}

/** List level from 1, or 0 when the block is not in a list. */
function listLevel(block: Element): number {
  // Word desktop: <p style="mso-list:l0 level2 lfo1">
  const msoList = readStyle(block)
    .get("mso-list")
    ?.match(/level(\d+)/);
  if (msoList) return Number(msoList[1]);

  // Google Docs wraps the text of an item in <p>
  const item = block.closest("li");
  if (!item) return ariaLevel(block);
  // Word online and Google Docs: one flat list per item, level in an attribute
  if (ariaLevel(item)) return ariaLevel(item);
  let depth = 0;
  for (let element: Element | null = item; element; element = element.parentElement) {
    if (element.tagName === "UL" || element.tagName === "OL") depth += 1;
  }
  return depth;
}

/** How far right the block's text starts, in points. */
function leftPosition(block: Element, leadingTabs: number): number {
  const level = listLevel(block);
  // List text sits one step in from the paragraphs around it, as Word and browsers show it
  if (level > 0) return level * LEVEL_STEP;

  const firstLineIndent = Math.max(0, toPoints(readStyle(block).get("text-indent")));
  let position = firstLineIndent + leadingTabs * LEVEL_STEP;
  for (let element: Element | null = block; element; element = element.parentElement) {
    const margin = leftMargin(element);
    position += margin === 0 && element.tagName === "BLOCKQUOTE" ? LEVEL_STEP : margin;
  }
  return position;
}

interface Block {
  element: Element;
  text: string;
  leadingTabs: number;
}

function isListMarker(element: Element | null): boolean {
  // Word desktop writes bullets and numbers as text in <span style="mso-list:Ignore">
  for (; element; element = element.parentElement) {
    if (readStyle(element).get("mso-list") === "ignore") return true;
  }
  return false;
}

function collectBlocks(body: HTMLElement): Block[] {
  const blocks = new Map<Element, Block>();
  const walker = body.ownerDocument.createTreeWalker(body, NodeFilter.SHOW_ALL);

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || parent.closest(SKIPPED_SELECTOR) || isListMarker(parent)) continue;
    const element = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : null;
    if (node.nodeType !== Node.TEXT_NODE && element?.tagName !== "BR") continue;

    const container = parent.closest(BLOCK_SELECTOR) ?? body;
    let block = blocks.get(container);
    if (!block) {
      block = { element: container, text: "", leadingTabs: 0 };
      blocks.set(container, block);
    }

    if (element) {
      block.text += "\n";
      continue;
    }
    // Word desktop: tabs typed before the text, as <span style="mso-tab-count:2">
    const tabCount = Number(readStyle(parent).get("mso-tab-count") ?? 0);
    if (tabCount > 0 && !block.text.trim()) {
      block.leadingTabs += tabCount;
      continue;
    }
    // Source line breaks are whitespace; only <br> starts a new line
    block.text += (node.textContent ?? "").replace(/\s+/g, " ");
  }

  return [...blocks.values()];
}

/** One level per distinct left position, from the left; near-equal positions share a level. */
function levelsByPosition(positions: number[]): (position: number) => number {
  const levelStarts: number[] = [];
  for (const position of [...new Set(positions)].sort((a, b) => a - b)) {
    const last = levelStarts[levelStarts.length - 1];
    if (last === undefined || position - last > SAME_LEVEL_TOLERANCE) {
      levelStarts.push(position);
    }
  }
  return (position) => {
    let level = 0;
    while (
      level + 1 < levelStarts.length &&
      position >= levelStarts[level + 1] - SAME_LEVEL_TOLERANCE
    ) {
      level += 1;
    }
    return level;
  };
}

/**
 * Turn clipboard HTML into one line per paragraph or list item, indented
 * `indentSize` spaces per level. Levels come from list nesting and list levels
 * (Word, Word online, Google Docs, web pages) or from paragraph left indents.
 *
 * Returns `null` when the HTML holds no indentation, so the plain text can be
 * pasted as usual.
 */
export function htmlToIndentedText(html: string, indentSize: number): string | null {
  const document = new DOMParser().parseFromString(html, "text/html");
  const lines: { text: string; position: number }[] = [];

  for (const block of collectBlocks(document.body)) {
    const position = leftPosition(block.element, block.leadingTabs);
    for (const line of block.text.split("\n")) {
      const text = line.trim();
      if (text) lines.push({ text, position });
    }
  }

  if (new Set(lines.map((line) => line.position)).size < 2) return null;

  const levelOf = levelsByPosition(lines.map((line) => line.position));
  return lines
    .map(({ text, position }) => " ".repeat(indentSize * levelOf(position)) + text)
    .join("\n");
}

/**
 * Paste HTML with its indentation kept (see {@link htmlToIndentedText}). The
 * pasted lines line up under the cursor when only indentation comes before
 * it on its line.
 */
export function pasteWithIndentation(indentSize: number): Extension {
  return EditorView.domEventHandlers({
    paste(event, view) {
      const html = event.clipboardData?.getData("text/html");
      const text = html ? htmlToIndentedText(html, indentSize) : null;
      if (text === null || view.state.readOnly) return false;

      event.preventDefault();
      const { state } = view;
      view.dispatch(
        state.changeByRange((range) => {
          const line = state.doc.lineAt(range.from);
          const before = line.text.slice(0, range.from - line.from);
          const base = /^[\t ]*$/.test(before) ? before : "";
          const insert = text.replaceAll("\n", `\n${base}`);
          return {
            changes: { from: range.from, to: range.to, insert },
            range: EditorSelection.cursor(range.from + insert.length),
          };
        }),
        { userEvent: "input.paste", scrollIntoView: true },
      );
      return true;
    },
  });
}
