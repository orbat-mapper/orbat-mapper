import { describe, expect, it } from "vitest";
import {
  createCustomChartSymbol,
  createCustomSymbolDefs,
  findCustomSymbolId,
} from "./customSymbol";

const sidc = "10031000151211004600";

describe("findCustomSymbolId", () => {
  const customSymbols = { abc: { src: "a.png" } };

  it("finds the custom symbol a symbol code names", () => {
    expect(findCustomSymbolId(`custom1:${sidc}:abc`, customSymbols)).toBe("abc");
  });

  it("finds nothing for a plain or unknown symbol code", () => {
    expect(findCustomSymbolId(sidc, customSymbols)).toBeUndefined();
    expect(findCustomSymbolId(`custom1:${sidc}:xyz`, customSymbols)).toBeUndefined();
    expect(findCustomSymbolId(`custom1:${sidc}:abc`, undefined)).toBeUndefined();
  });
});

describe("createCustomChartSymbol", () => {
  it("draws the image 1.7 times the symbol size, anchored at its center", () => {
    const symbol = createCustomChartSymbol("abc", 50);

    expect(symbol.getSize()).toEqual({ width: 85, height: 85 });
    expect(symbol.getAnchor()).toEqual({ x: 42.5, y: 42.5 });
    expect(symbol.getOctagonAnchor()).toEqual({ x: 42.5, y: 42.5 });
  });
});

describe("createCustomSymbolDefs", () => {
  it("defines each image once, for units to draw by reference", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.innerHTML =
      `<defs>${createCustomSymbolDefs(["abc"], { abc: { src: "a.png" } })}</defs>` +
      createCustomChartSymbol("abc", 50).asSVG();

    const use = svg.querySelector("use")!;
    const image = svg.querySelector(use.getAttribute("href")!)!.querySelector("image")!;
    expect(image.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(image.getAttribute("href")).toBe("a.png");
  });

  it("escapes the image source and name", () => {
    const defs = createCustomSymbolDefs(["abc"], {
      abc: { src: 'https://example.com/a.png?x="1"&y=2', name: "<Tank>" },
    });

    expect(defs).toContain('href="https://example.com/a.png?x=&quot;1&quot;&amp;y=2"');
    expect(defs).toContain("<title>&lt;Tank&gt;</title>");
  });
});
