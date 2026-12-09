import { describe, expect, it } from "vitest";
import { EditorSelection, EditorState, Text, type Transaction } from "@codemirror/state";
import type { Command } from "@codemirror/view";
import {
  indentLines,
  insertIndentedNewline,
  outdentLines,
  selectNextOccurrence,
} from "./commands";

function createState(doc: string, ranges: [number, number?][], mainIndex = 0) {
  return EditorState.create({
    doc,
    selection: EditorSelection.create(
      ranges.map(([anchor, head]) => EditorSelection.range(anchor, head ?? anchor)),
      mainIndex,
    ),
    extensions: EditorState.allowMultipleSelections.of(true),
  });
}

function run(command: Command, state: EditorState) {
  let next = state;
  const handled = command({
    state,
    dispatch: (transaction: Transaction) => {
      next = transaction.state;
    },
  } as Parameters<Command>[0]);
  return { handled, state: next };
}

function selectedTexts(state: EditorState) {
  return state.selection.ranges.map((range) => state.sliceDoc(range.from, range.to));
}

const doc = "Div\nBde A\nBn 1\nBn 2\nBde B\nBn 3";
const lineStart = (n: number) => Text.of(doc.split("\n")).line(n).from;

describe("indentLines", () => {
  it("indents the line of a cursor, wherever the cursor is", () => {
    const { state } = run(indentLines(2), createState("Alpha", [[3]]));
    expect(state.doc.toString()).toBe("  Alpha");
    expect(state.selection.main.head).toBe(5);
  });

  it("moves a cursor at the line start past the indent", () => {
    const { state } = run(indentLines(2), createState("Alpha", [[0]]));
    expect(state.selection.main.head).toBe(2);
  });

  it("indents the lines of separate cursors in one step", () => {
    const { state } = run(
      indentLines(2),
      createState(doc, [[lineStart(3)], [lineStart(4) + 1], [lineStart(6) + 2]]),
    );
    expect(state.doc.toString()).toBe("Div\nBde A\n  Bn 1\n  Bn 2\nBde B\n  Bn 3");
  });

  it("indents each line once when ranges share it", () => {
    const { state } = run(
      indentLines(2),
      createState(doc, [[lineStart(3)], [lineStart(3) + 2]]),
    );
    expect(state.doc.toString()).toBe("Div\nBde A\n  Bn 1\nBn 2\nBde B\nBn 3");
  });

  it("leaves out the line where a selection of whole lines ends", () => {
    const { state } = run(
      indentLines(2),
      createState(doc, [[lineStart(3), lineStart(5)]]),
    );
    expect(state.doc.toString()).toBe("Div\nBde A\n  Bn 1\n  Bn 2\nBde B\nBn 3");
    expect(selectedTexts(state)).toEqual(["Bn 1\n  Bn 2\n"]);
  });
});

describe("outdentLines", () => {
  it("removes one level from the lines of separate cursors", () => {
    const { state } = run(
      outdentLines(2),
      createState("A\n    B\n  C\n\tD\nE", [[3], [11], [13], [15]]),
    );
    expect(state.doc.toString()).toBe("A\n  B\nC\nD\nE");
  });

  it("removes fewer spaces than an indent when that is all there is", () => {
    const { state } = run(outdentLines(2), createState(" A\n  B", [[0, 6]]));
    expect(state.doc.toString()).toBe("A\nB");
  });
});

describe("insertIndentedNewline", () => {
  it("keeps each cursor's indentation", () => {
    const { state } = run(insertIndentedNewline, createState("  A\n    B", [[3], [9]]));
    expect(state.doc.toString()).toBe("  A\n  \n    B\n    ");
    expect(state.selection.ranges.map((range) => range.head)).toEqual([6, 17]);
  });
});

describe("selectNextOccurrence", () => {
  it("selects the word at the cursor first", () => {
    const { state } = run(selectNextOccurrence, createState(doc, [[lineStart(3)]]));
    expect(selectedTexts(state)).toEqual(["Bn"]);
  });

  it("adds the next occurrence and wraps at the end", () => {
    let state = createState(doc, [[lineStart(4), lineStart(4) + 2]]);
    state = run(selectNextOccurrence, state).state;
    state = run(selectNextOccurrence, state).state;
    expect(
      state.selection.ranges.map((range) => state.doc.lineAt(range.from).number),
    ).toEqual([3, 4, 6]);
    expect(run(selectNextOccurrence, state).handled).toBe(false);
  });

  it("matches only whole words after selecting a word", () => {
    let state = createState("A Coy\nAlpha\nA Plt", [[0]]);
    state = run(selectNextOccurrence, state).state;
    state = run(selectNextOccurrence, state).state;
    expect(state.selection.ranges.map((range) => range.from)).toEqual([0, 12]);
  });

  it("matches inside words when the selection is not a whole word", () => {
    const state = run(selectNextOccurrence, createState("Bde\nBdeX", [[0, 2]])).state;
    expect(state.selection.ranges.map((range) => range.from)).toEqual([0, 4]);
  });

  it("lets every matching line be indented together", () => {
    let state = createState(doc, [[lineStart(3)]]);
    for (let i = 0; i < 3; i += 1) state = run(selectNextOccurrence, state).state;
    state = run(indentLines(2), state).state;
    expect(state.doc.toString()).toBe("Div\nBde A\n  Bn 1\n  Bn 2\nBde B\n  Bn 3");
  });
});
