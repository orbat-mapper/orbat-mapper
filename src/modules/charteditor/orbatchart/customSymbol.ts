import { escape } from "es-toolkit";
import { DEFAULT_CUSTOM_ICON_SCALE } from "@/config/constants";
import { getCustomSymbolId } from "@/symbology/helpers";
import type { ChartCustomSymbol, ChartSymbol } from "./types";

const SVG_NS = "http://www.w3.org/2000/svg";
// milsymbol's default size
const DEFAULT_SYMBOL_SIZE = 100;

/** The ID of the custom symbol a unit's symbol code names, if the chart knows it. */
export function findCustomSymbolId(
  sidc: string,
  customSymbols: Record<string, ChartCustomSymbol> | undefined,
): string | undefined {
  const symbolId = getCustomSymbolId(sidc);
  return symbolId && customSymbols?.[symbolId] ? symbolId : undefined;
}

function customSymbolDefId(symbolId: string) {
  return `o-custom-symbol-${symbolId}`;
}

/**
 * A `<symbol>` for each custom symbol in `symbolIds`, for the chart's `<defs>`. Units
 * draw it with `<use>`, so an image's source, often a large data URI, is in the chart
 * once however many units show it. Each is a unit square, scaled by its `<use>`.
 */
export function createCustomSymbolDefs(
  symbolIds: Iterable<string>,
  customSymbols: Record<string, ChartCustomSymbol>,
): string {
  return Array.from(symbolIds, (symbolId) => {
    const { src, name } = customSymbols[symbolId];
    const title = name ? `<title>${escape(name)}</title>` : "";
    return (
      `<symbol id="${customSymbolDefId(symbolId)}" viewBox="0 0 1 1">${title}` +
      `<image href="${escape(src)}" width="1" height="1" ` +
      `preserveAspectRatio="xMidYMid meet"/></symbol>`
    );
  }).join("");
}

/**
 * A chart symbol that draws a custom symbol's image from the chart's `<defs>`, square
 * and the map's default custom icon scale times the symbol `size`. Like a milsymbol
 * symbol it is an SVG, anchored at its center. The image's own anchor places it on a
 * map point; a chart has none, and padding the box to center it would push the label
 * and connectors away from the image.
 */
export function createCustomChartSymbol(
  symbolId: string,
  size = DEFAULT_SYMBOL_SIZE,
): ChartSymbol {
  const width = size * DEFAULT_CUSTOM_ICON_SCALE;
  const center = { x: width / 2, y: width / 2 };
  const svg =
    `<svg xmlns="${SVG_NS}" width="${width}" height="${width}">` +
    `<use href="#${customSymbolDefId(symbolId)}" width="${width}" height="${width}"/></svg>`;
  return {
    getSize: () => ({ width, height: width }),
    getAnchor: () => center,
    getOctagonAnchor: () => center,
    asSVG: () => svg,
  };
}
