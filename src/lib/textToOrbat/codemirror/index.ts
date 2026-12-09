/**
 * CodeMirror 6 support for the text format: indentation keys that act on
 * every selection range, metadata and comment highlighting, and autocompletion
 * of icon and echelon words with symbol previews. Text pasted from Word and
 * web pages keeps its indentation and list levels. Multiple selections are the
 * host's choice; {@link selectNextOccurrence} is there to bind if wanted.
 *
 * ```ts
 * new EditorView({
 *   extensions: [history(), textToOrbatEditing(engine, { renderSymbol }), ...],
 * });
 * ```
 *
 * Styling is left to the app: target {@link TEXT_TO_ORBAT_CLASSES}.
 */

import { autocompletion, startCompletion } from "@codemirror/autocomplete";
import { Prec, type EditorState, type Extension } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  keymap,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import type { TextToOrbat } from "../engine";
import { analyzeLine } from "../lineSyntax";
import { INDENT_SIZE } from "../parser";
import { indentLines, insertIndentedNewline, outdentLines } from "./commands";
import { completeUnitTypes, type TextToOrbatCompletion } from "./completion";
import { pasteWithIndentation } from "./paste";

export { selectNextOccurrence } from "./commands";
export { htmlToIndentedText } from "./paste";

export const TEXT_TO_ORBAT_CLASSES = {
  /** Mark on `[...]`, `// ...` and `|...|` metadata. */
  metadata: "cm-text-to-orbat-metadata",
  /** Mark on `# ...` comments. */
  comment: "cm-text-to-orbat-comment",
  /** Wrapper around a completion's symbol preview. */
  completionPreview: "text-to-orbat-completion-preview",
} as const;

export interface TextToOrbatEditingOptions {
  /** Offer icon and echelon words while typing. Default true. */
  autocomplete?: boolean;
  /** Match completions to the typed casing ("Air" → "Air Assault"). Default true. */
  matchInputCase?: boolean;
  /** Draw the symbol shown next to a completion. Without it, none is shown. */
  renderSymbol?: (sidc: string) => Node | null;
  /**
   * Keep the indentation and list levels of text pasted from Word, Google
   * Docs and web pages. Default true.
   */
  pasteWithIndentation?: boolean;
  /** Extra CodeMirror autocompletion config, merged over the defaults. */
  autocompleteConfig?: Parameters<typeof autocompletion>[0];
}

const metadataMark = Decoration.mark({ class: TEXT_TO_ORBAT_CLASSES.metadata });
const commentMark = Decoration.mark({ class: TEXT_TO_ORBAT_CLASSES.comment });

function buildDecorations(state: EditorState) {
  const ranges = [];
  for (let lineNumber = 1; lineNumber <= state.doc.lines; lineNumber += 1) {
    const line = state.doc.line(lineNumber);
    for (const range of analyzeLine(line.text)) {
      const mark = range.kind === "comment" ? commentMark : metadataMark;
      ranges.push(mark.range(line.from + range.from, line.from + range.to));
    }
  }
  return Decoration.set(ranges, true);
}

const highlighting = ViewPlugin.fromClass(
  class {
    decorations;

    constructor(view: EditorView) {
      this.decorations = buildDecorations(view.state);
    }

    update(update: ViewUpdate) {
      if (update.docChanged) {
        this.decorations = buildDecorations(update.state);
      }
    }
  },
  { decorations: (value) => value.decorations },
);

const indentKeymap = keymap.of([
  { key: "Tab", run: indentLines(INDENT_SIZE) },
  { key: "Shift-Tab", run: outdentLines(INDENT_SIZE) },
  { key: "Enter", run: insertIndentedNewline },
  { key: "Ctrl-Space", run: startCompletion },
]);

function completionExtension(
  engine: TextToOrbat,
  options: TextToOrbatEditingOptions,
): Extension {
  const { renderSymbol, matchInputCase = true } = options;
  return autocompletion({
    override: [(context) => completeUnitTypes(context, engine, matchInputCase)],
    activateOnTyping: true,
    defaultKeymap: true,
    ...(renderSymbol && {
      addToOptions: [
        {
          position: 15,
          render: (completion) => {
            const sidc = (completion as TextToOrbatCompletion).previewSidc;
            const symbol = sidc ? renderSymbol(sidc) : null;
            if (!symbol) return null;
            const wrapper = document.createElement("span");
            wrapper.className = TEXT_TO_ORBAT_CLASSES.completionPreview;
            wrapper.setAttribute("aria-hidden", "true");
            wrapper.appendChild(symbol);
            return wrapper;
          },
        },
      ],
    }),
    ...options.autocompleteConfig,
  });
}

/**
 * Everything the text format needs in a CodeMirror editor. Completions follow
 * changes to `engine.mappings` without reconfiguring; reconfigure (for
 * instance in a `Compartment`) to change these options.
 */
export function textToOrbatEditing(
  engine: TextToOrbat,
  options: TextToOrbatEditingOptions = {},
): Extension {
  return [
    highlighting,
    Prec.high(indentKeymap),
    options.pasteWithIndentation === false ? [] : pasteWithIndentation(INDENT_SIZE),
    options.autocomplete === false ? [] : completionExtension(engine, options),
  ];
}
