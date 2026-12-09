/**
 * Editing commands for the text format. Each acts on every selection range, so
 * when the host allows multiple selections, lines picked with Ctrl/Cmd-click,
 * Alt-drag or {@link selectNextOccurrence} are indented, outdented or split
 * together in one undoable step.
 */

import {
  EditorSelection,
  type ChangeSpec,
  type EditorState,
  type Line,
  type Transaction,
} from "@codemirror/state";
import type { Command } from "@codemirror/view";

/**
 * Change each line the selection touches, once per line. A non-empty range
 * that ends at the start of a line leaves that line out, as after selecting
 * whole lines by dragging. Cursors at a line start move past inserted text.
 */
function changeBySelectedLine(
  state: EditorState,
  dispatch: (transaction: Transaction) => void,
  userEvent: string,
  change: (line: Line) => ChangeSpec | null,
) {
  const changes: ChangeSpec[] = [];
  let atLine = -1;
  for (const range of state.selection.ranges) {
    for (let pos = range.from; pos <= range.to;) {
      const line = state.doc.lineAt(pos);
      if (line.number > atLine && (range.empty || range.to > line.from)) {
        const spec = change(line);
        if (spec) changes.push(spec);
        atLine = line.number;
      }
      pos = line.to + 1;
    }
  }
  if (changes.length === 0) return;
  const changeSet = state.changes(changes);
  dispatch(
    state.update({
      changes: changeSet,
      selection: state.selection.map(changeSet, 1),
      scrollIntoView: true,
      userEvent,
    }),
  );
}

/** Indent every selected line by `indentSize` spaces. */
export function indentLines(indentSize: number): Command {
  const insert = " ".repeat(indentSize);
  return ({ state, dispatch }) => {
    if (state.readOnly) return false;
    changeBySelectedLine(state, dispatch, "input.indent", (line) => ({
      from: line.from,
      insert,
    }));
    return true;
  };
}

/**
 * Outdent every selected line: one leading tab, or up to `indentSize` leading
 * spaces.
 */
export function outdentLines(indentSize: number): Command {
  return ({ state, dispatch }) => {
    if (state.readOnly) return false;
    changeBySelectedLine(state, dispatch, "delete.dedent", (line) => {
      const remove = line.text.startsWith("\t")
        ? 1
        : Math.min(/^ */.exec(line.text)![0].length, indentSize);
      return remove > 0 ? { from: line.from, to: line.from + remove } : null;
    });
    return true;
  };
}

/** Start a new line at each range, keeping the indentation before it. */
export const insertIndentedNewline: Command = ({ state, dispatch }) => {
  if (state.readOnly) return false;
  dispatch(
    state.update(
      state.changeByRange((range) => {
        const line = state.doc.lineAt(range.from);
        const indent = /^[\t ]*/.exec(line.text.slice(0, range.from - line.from))![0];
        const insert = `\n${indent}`;
        return {
          changes: { from: range.from, to: range.to, insert },
          range: EditorSelection.cursor(range.from + insert.length),
        };
      }),
      { scrollIntoView: true, userEvent: "input" },
    ),
  );
  return true;
};

/**
 * Select the word at each cursor; when text is selected, add the next
 * occurrence of the main selection's text, wrapping at the end. After a word
 * was selected this way, only whole words match. Repeat it to pick every
 * "Battalion" line, then indent them all at once.
 */
export const selectNextOccurrence: Command = ({ state, dispatch }) => {
  const { ranges, main } = state.selection;

  if (ranges.every((range) => range.empty)) {
    const words = ranges.map((range) => state.wordAt(range.head) ?? range);
    if (words.every((range) => range.empty)) return false;
    dispatch(
      state.update({
        selection: EditorSelection.create(words, state.selection.mainIndex),
      }),
    );
    return true;
  }

  const query = state.sliceDoc(main.from, main.to);
  if (!query) return false;
  const isWord = (from: number, to: number) => {
    const word = state.wordAt(from);
    return word !== null && word.from === from && word.to === to;
  };
  const wholeWords = ranges.every((range) => isWord(range.from, range.to));
  const isCandidate = (from: number) =>
    !ranges.some((range) => range.from === from && range.to === from + query.length) &&
    (!wholeWords || isWord(from, from + query.length));

  const text = state.doc.toString();
  const findFrom = (start: number) => {
    let from = text.indexOf(query, start);
    while (from !== -1 && !isCandidate(from)) from = text.indexOf(query, from + 1);
    return from;
  };
  let from = findFrom(ranges[ranges.length - 1].to);
  if (from === -1) from = findFrom(0);
  if (from === -1) return false;

  dispatch(
    state.update({
      selection: state.selection.addRange(
        EditorSelection.range(from, from + query.length),
      ),
      scrollIntoView: true,
      userEvent: "select.search",
    }),
  );
  return true;
};
