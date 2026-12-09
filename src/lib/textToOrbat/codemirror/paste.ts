/**
 * Paste and drop from word processors and web pages with the hierarchy kept.
 * Word, Google Docs, LibreOffice and browsers put indentation and list levels
 * only in the clipboard's HTML; the plain text they also offer has lost them.
 * This reads the HTML and turns it into lines indented by level.
 */

import { EditorSelection, type EditorState, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";

/** Points per level, Word's default indent step: the guess for lists and blockquotes, which carry no measured indent. */
const LEVEL_STEP = 36;
/** Left positions closer than this many points count as one level. */
const SAME_LEVEL_TOLERANCE = 4;

const BLOCK_SELECTOR =
  "p, li, h1, h2, h3, h4, h5, h6, div, dt, dd, td, th, pre, blockquote";
const LIST_TAGS = new Set(["UL", "OL", "LI"]);

const POINTS_PER_UNIT: Record<string, number> = {
  "": 1,
  pt: 1,
  px: 0.75,
  in: 72,
  cm: 72 / 2.54,
  mm: 72 / 25.4,
  pc: 12,
  em: 12,
  rem: 12,
};

function toPoints(value: string): number {
  const match = value.match(/^(-?\d*\.?\d+)([a-z]*)/);
  return match ? Number(match[1]) * (POINTS_PER_UNIT[match[2]] ?? 0) : 0;
}

/** A Word `mso-*` property, which the browser's style parser drops. */
function msoProperty(element: Element, name: string): string | undefined {
  const style = element.getAttribute("style")?.toLowerCase();
  if (!style?.includes(name)) return undefined;
  return style.match(new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]*)`))?.[1].trim();
}

function cssPoints(element: Element, ...properties: string[]): number {
  const { style } = element as HTMLElement;
  for (const property of properties) {
    const value = style?.getPropertyValue(property);
    if (value) return toPoints(value);
  }
  return 0;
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
  const msoLevel = msoProperty(block, "mso-list")?.match(/level(\d+)/);
  if (msoLevel) return Number(msoLevel[1]);

  // Google Docs wraps the text of an item in <p>
  const item = block.closest("li");
  if (!item) return ariaLevel(block);
  // Word online and Google Docs: one flat list per item, level in an attribute
  const level = ariaLevel(item);
  if (level) return level;
  let depth = 0;
  for (let element: Element | null = item; element; element = element.parentElement) {
    if (element.tagName === "UL" || element.tagName === "OL") depth += 1;
  }
  return depth;
}

/**
 * How far right the block's text starts, in points: its own indent (list
 * level, or margin, first-line indent and leading tabs), plus the margins
 * and blockquotes of the containers around it.
 */
function leftPosition(block: Element, leadingTabs: number): number {
  const level = listLevel(block);
  let position: number;
  let container: Element | null;
  if (level > 0) {
    // List text sits one step in from the paragraphs around it, as Word and
    // browsers show it. Margins inside the list only draw the levels.
    position = level * LEVEL_STEP;
    let list = block;
    while (list.parentElement && LIST_TAGS.has(list.parentElement.tagName)) {
      list = list.parentElement;
    }
    container = list.parentElement;
  } else {
    position = Math.max(0, cssPoints(block, "text-indent")) + leadingTabs * LEVEL_STEP;
    container = block;
  }

  for (; container; container = container.parentElement) {
    const margin = cssPoints(
      container,
      "margin-left",
      "margin-inline-start",
      "padding-left",
      "padding-inline-start",
    );
    position += margin === 0 && container.tagName === "BLOCKQUOTE" ? LEVEL_STEP : margin;
  }
  return position;
}

/**
 * Whether the browser keeps the whitespace of text in `element`, as in the
 * tab spans of Google Docs and Safari, so a tab in it is a typed tab and not
 * source formatting.
 */
function keepsWhitespace(element: Element | null, block: Element): boolean {
  for (; element; element = element.parentElement) {
    if (element.tagName === "PRE" || element.classList.contains("Apple-tab-span")) {
      return true;
    }
    const whiteSpace = (element as HTMLElement).style?.getPropertyValue("white-space");
    if (whiteSpace) return whiteSpace.startsWith("pre") || whiteSpace === "break-spaces";
    if (element === block) break;
  }
  return false;
}

/** Text and leading typed tabs of each block, in document order. */
function collectBlocks(body: HTMLElement) {
  const blocks = new Map<Element, { text: string; tabs: number }>();
  const walker = body.ownerDocument.createTreeWalker(
    body,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    {
      acceptNode: (node) =>
        node instanceof Element &&
        (node.tagName === "STYLE" ||
          node.tagName === "SCRIPT" ||
          // Word desktop writes bullets and numbers as text in <span style="mso-list:Ignore">
          msoProperty(node, "mso-list") === "ignore")
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT,
    },
  );

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const isBreak = node instanceof Element && node.tagName === "BR";
    if (node instanceof Element && !isBreak) continue;
    const parent = node.parentElement!;
    const container = parent.closest(BLOCK_SELECTOR) ?? body;
    let block = blocks.get(container);
    if (!block) blocks.set(container, (block = { text: "", tabs: 0 }));

    if (isBreak) {
      block.text += "\n";
      continue;
    }
    // Word desktop: tabs typed before the text, as <span style="mso-tab-count:2">
    const tabCount = Number(msoProperty(parent, "mso-tab-count") ?? 0);
    if (tabCount > 0 && !block.text.trim()) {
      block.tabs += tabCount;
      continue;
    }
    const text = node.textContent ?? "";
    // Google Docs: tabs typed before the text, as tab characters in kept whitespace
    if (!block.text.trim() && keepsWhitespace(parent, container)) {
      block.tabs += (text.match(/^\s*/)![0].match(/\t/g) ?? []).length;
    }
    // Source line breaks are whitespace; only <br> starts a new line
    block.text += text.replace(/\s+/g, " ");
  }
  return blocks;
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
  for (const [element, block] of collectBlocks(document.body)) {
    const position = leftPosition(element, block.tabs);
    for (const line of block.text.split("\n")) {
      const text = line.trim();
      if (text) lines.push({ text, position });
    }
  }

  // One level per group of near-equal positions, from the left
  const levelOf = new Map<number, number>();
  let level = -1;
  let groupStart = -Infinity;
  for (const position of new Set(
    lines.map((line) => line.position).sort((a, b) => a - b),
  )) {
    if (position - groupStart > SAME_LEVEL_TOLERANCE) {
      level += 1;
      groupStart = position;
    }
    levelOf.set(position, level);
  }
  if (level < 1) return null;

  return lines
    .map(({ text, position }) => " ".repeat(indentSize * levelOf.get(position)!) + text)
    .join("\n");
}

/**
 * The text to insert at `pos`: through the host's clipboard input filters, and
 * lined up under `pos` when only indentation comes before it on its line.
 */
function textAt(state: EditorState, pos: number, text: string) {
  for (const filter of state.facet(EditorView.clipboardInputFilter)) {
    text = filter(text, state);
  }
  const line = state.doc.lineAt(pos);
  const before = line.text.slice(0, pos - line.from);
  return /^[\t ]*$/.test(before) ? text.replaceAll("\n", `\n${before}`) : text;
}

function indentedTextFrom(
  view: EditorView,
  data: DataTransfer | null,
  indentSize: number,
) {
  if (view.state.readOnly) return null;
  const html = data?.getData("text/html");
  return html ? htmlToIndentedText(html, indentSize) : null;
}

/**
 * Paste and drop HTML with its indentation kept (see
 * {@link htmlToIndentedText}). Other content is left to CodeMirror.
 */
export function pasteWithIndentation(indentSize: number): Extension {
  return EditorView.domEventHandlers({
    paste(event, view) {
      const text = indentedTextFrom(view, event.clipboardData, indentSize);
      if (text === null) return false;
      event.preventDefault();
      const { state } = view;
      view.dispatch(
        state.changeByRange((range) => {
          const insert = textAt(state, range.from, text);
          return {
            changes: { from: range.from, to: range.to, insert },
            range: EditorSelection.cursor(range.from + insert.length),
          };
        }),
        { userEvent: "input.paste", scrollIntoView: true },
      );
      return true;
    },
    drop(event, view) {
      const text = indentedTextFrom(view, event.dataTransfer, indentSize);
      const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
      if (text === null || pos === null) return false;
      event.preventDefault();
      const insert = textAt(view.state, pos, text);
      view.focus();
      view.dispatch({
        changes: { from: pos, insert },
        selection: { anchor: pos, head: pos + insert.length },
        userEvent: "input.drop",
      });
      return true;
    },
  });
}
