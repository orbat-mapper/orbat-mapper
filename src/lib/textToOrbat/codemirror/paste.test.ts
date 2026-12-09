import { describe, expect, it } from "vitest";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { htmlToIndentedText, pasteWithIndentation } from "./paste";

const ORBAT = [
  "1st Armoured Division",
  "  7th Armoured Brigade",
  "    1st Battalion",
  "    2nd Battalion",
  "  12th Brigade",
  "    3rd Battalion",
].join("\n");

/** Word desktop's clipboard HTML around the copied paragraphs. */
function wordDocument(body: string) {
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office"><body lang=EN-US>
<!--StartFragment-->${body}<!--EndFragment--></body></html>`;
}

function wordBullet(level: number, text: string, cls = "MsoListParagraphCxSpMiddle") {
  const margin = level > 1 ? `margin-left:${36 * level}.0pt;mso-add-space:auto;` : "";
  return `<p class=${cls} style='${margin}text-indent:-18.0pt;mso-list:l0 level${level} lfo1'><![if !supportLists]><span
style='font-family:Symbol'><span style='mso-list:Ignore'>·<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
</span></span></span><![endif]>${text}<o:p></o:p></p>`;
}

describe("htmlToIndentedText", () => {
  it("keeps Word paragraph indents", () => {
    const html = wordDocument(`
<p class=MsoNormal>1st Armoured Division<o:p></o:p></p>
<p class=MsoNormal style='margin-left:36.0pt'>7th Armoured Brigade<o:p></o:p></p>
<p class=MsoNormal style='margin-left:72.0pt'>1st Battalion<o:p></o:p></p>
<p class=MsoNormal style='margin-left:72.0pt'>2nd Battalion<o:p></o:p></p>
<p class=MsoNormal style='margin-left:36.0pt'>12th Brigade<o:p></o:p></p>
<p class=MsoNormal style='margin-left:72.0pt'>3rd Battalion<o:p></o:p></p>`);
    expect(htmlToIndentedText(html, 2)).toBe(ORBAT);
  });

  it("keeps Word list levels and drops the bullets", () => {
    const html = wordDocument(`
<p class=MsoNormal>1st Armoured Division<o:p></o:p></p>
${wordBullet(1, "7th Armoured Brigade", "MsoListParagraphCxSpFirst")}
${wordBullet(2, "1st Battalion")}
${wordBullet(2, "2nd Battalion")}
${wordBullet(1, "12th Brigade")}
${wordBullet(2, "3rd Battalion", "MsoListParagraphCxSpLast")}`);
    expect(htmlToIndentedText(html, 2)).toBe(ORBAT);
  });

  it("reads Word first-line indents and tabs typed before the text", () => {
    const html = wordDocument(`
<p class=MsoNormal>1st Armoured Division<o:p></o:p></p>
<p class=MsoNormal style='text-indent:36.0pt'>7th Armoured Brigade<o:p></o:p></p>
<p class=MsoNormal><span style='mso-tab-count:2'>&nbsp; </span>1st Battalion<o:p></o:p></p>`);
    expect(htmlToIndentedText(html, 2)).toBe(
      "1st Armoured Division\n  7th Armoured Brigade\n    1st Battalion",
    );
  });

  it("reads list levels from Word online's one-item lists", () => {
    const item = (level: number, text: string) =>
      `<div class="ListContainerWrapper"><ul class="BulletListStyle1" role="list"><li data-aria-level="${level}" role="listitem" class="OutlineElement Ltr"><p class="Paragraph"><span class="TextRun"><span class="NormalTextRun">${text}</span></span><span class="EOP">&nbsp;</span></p></li></ul></div>`;
    const html = `<div class="OutlineElement Ltr"><p class="Paragraph"><span class="TextRun">1st Armoured Division</span></p></div>
${item(1, "7th Armoured Brigade")}${item(2, "1st Battalion")}${item(2, "2nd Battalion")}${item(1, "12th Brigade")}${item(2, "3rd Battalion")}`;
    expect(htmlToIndentedText(html, 2)).toBe(ORBAT);
  });

  it("reads Google Docs' flat lists with aria-level", () => {
    const item = (level: number, text: string) =>
      `<li dir="ltr" style="list-style-type:disc;margin-left:${level * 12}pt;" aria-level="${level}"><p dir="ltr" style="line-height:1.38;margin-top:0pt;" role="presentation"><span style="font-size:11pt;">${text}</span></p></li>`;
    const html = `<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr" style="line-height:1.38;"><span>1st Armoured Division</span></p><ul style="margin-top:0;margin-bottom:0;padding-inline-start:48px;">${item(1, "7th Armoured Brigade")}${item(2, "1st Battalion")}${item(2, "2nd Battalion")}${item(1, "12th Brigade")}${item(2, "3rd Battalion")}</ul></b>`;
    expect(htmlToIndentedText(html, 2)).toBe(ORBAT);
  });

  it("reads tabs typed before the text in Google Docs", () => {
    const tab = `<span><span class="Apple-tab-span" style="white-space:pre;">\t</span></span>`;
    const p = (tabs: number, text: string) =>
      `<p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;">${tab.repeat(tabs)}<span style="font-size:11pt;white-space:pre;white-space:pre-wrap;">${text}</span></p>`;
    const html = `<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1">${p(0, "1st Armoured Division")}${p(1, "7th Armoured Brigade")}${p(2, "1st Battalion")}${p(2, "2nd Battalion")}${p(1, "12th Brigade")}${p(2, "3rd Battalion")}</b><br class="Apple-interchange-newline">`;
    expect(htmlToIndentedText(html, 2)).toBe(ORBAT);
  });

  it("ignores tabs that only format the HTML source", () => {
    const html = `<p>Div</p>\n\t<p>\n\t\tBde</p>`;
    expect(htmlToIndentedText(html, 2)).toBeNull();
  });

  it("reads nested HTML lists", () => {
    const html = `<ul><li>1st Armoured Division<ul>
<li>7th Armoured Brigade<ul><li>1st Battalion</li><li>2nd Battalion</li></ul></li>
<li>12th Brigade<ol><li>3rd Battalion</li></ol></li>
</ul></li></ul>`;
    expect(htmlToIndentedText(html, 2)).toBe(ORBAT);
  });

  it("compares indents in any CSS unit and treats near-equal ones as one level", () => {
    const html = `<p>Div</p><p style="margin-left: 0.5in">Bde</p><p style="margin-left:48px">Bde 2</p><p style="margin-left:2.54cm">Bn</p>`;
    expect(htmlToIndentedText(html, 2)).toBe("Div\n  Bde\n  Bde 2\n    Bn");
  });

  it("reads shorthand margins", () => {
    const html = `<p>Div</p><p style="margin: 0 0 0 36pt">Bde</p><p style="padding: 0 0 0 6em">Bn</p>`;
    expect(htmlToIndentedText(html, 2)).toBe("Div\n  Bde\n    Bn");
  });

  it("places a list inside an indented container past the container's indent", () => {
    const html = `<p>Div</p><p style="margin-left:36pt">Bde</p><div style="margin-left:36pt"><ul><li>Bn</li></ul></div>`;
    expect(htmlToIndentedText(html, 2)).toBe("Div\n  Bde\n    Bn");
  });

  it("indents nested blockquotes", () => {
    const html = `<div>Div</div><blockquote><div>Bde</div><blockquote><div>Bn</div></blockquote></blockquote>`;
    expect(htmlToIndentedText(html, 2)).toBe("Div\n  Bde\n    Bn");
  });

  it("gives each line of a paragraph with line breaks the paragraph's level", () => {
    const html = `<p>Div</p><p style="margin-left:36pt">1 Bn<br>2 Bn</p>`;
    expect(htmlToIndentedText(html, 2)).toBe("Div\n  1 Bn\n  2 Bn");
  });

  it("returns null when the HTML has no indentation, so plain text is pasted", () => {
    expect(htmlToIndentedText("<p>Div</p><p>Bde</p>", 2)).toBeNull();
    expect(htmlToIndentedText(wordDocument("<p class=MsoNormal>Div</p>"), 2)).toBeNull();
    expect(
      htmlToIndentedText("<table><tr><td>Div</td><td>Bde</td></tr></table>", 2),
    ).toBeNull();
  });

  it("keeps a name whole when the HTML source wraps inside it", () => {
    const html = `<p class=MsoNormal>1st Armoured<o:p></o:p></p>
<p class=MsoNormal style='margin-left:36.0pt'>7th Armoured
Brigade<o:p></o:p></p>`;
    expect(htmlToIndentedText(html, 2)).toBe("1st Armoured\n  7th Armoured Brigade");
  });
});

describe("pasteWithIndentation", () => {
  function paste(
    doc: string,
    cursor: number,
    data: Record<string, string>,
    extensions: Extension = [],
  ) {
    const view = new EditorView({
      state: EditorState.create({
        doc,
        selection: { anchor: cursor },
        extensions: [pasteWithIndentation(2), extensions],
      }),
      parent: document.body,
    });
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", {
      value: { getData: (type: string) => data[type] ?? "" },
    });
    view.contentDOM.dispatchEvent(event);
    const text = view.state.doc.toString();
    view.destroy();
    return text;
  }

  const html = `<p>Bde</p><p style="margin-left:36pt">1 Bn</p><p style="margin-left:36pt">2 Bn</p>`;

  it("pastes the HTML's levels under an indented cursor", () => {
    expect(paste("Div\n  ", 6, { "text/html": html })).toBe(
      "Div\n  Bde\n    1 Bn\n    2 Bn",
    );
  });

  it("runs the text through the host's clipboard input filters", () => {
    const upper = EditorView.clipboardInputFilter.of((text) => text.toUpperCase());
    expect(paste("", 0, { "text/html": html }, upper)).toBe("BDE\n  1 BN\n  2 BN");
  });

  it("leaves HTML without indentation to the plain-text paste", () => {
    const plain = "Bde\n\tBn";
    expect(
      paste("", 0, { "text/html": "<p>Bde</p><p>Bn</p>", "text/plain": plain }),
    ).toBe(plain);
    expect(paste("", 0, { "text/plain": plain })).toBe(plain);
  });
});
