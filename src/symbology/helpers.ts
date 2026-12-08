import { echelonValues, type SidValue, standardIdentityValues } from "@/symbology/values";
import type { SymbolItem } from "@/types/constants";
import { CUSTOM_SYMBOL_PREFIX } from "@/config/constants.ts";
import {
  CUSTOM_SYMBOL_SID_INDEX,
  SID_INDEX,
  Sidc,
  STATUS_INDEX,
} from "@/symbology/sidc.ts";
import { setCharAt } from "@/components/helpers.ts";

export const sidItems = standardIdentityValues.map(({ code, text }): SymbolItem => {
  return {
    code,
    text,
    sidc: "100" + code + 10 + "00" + "00" + "0000000000",
  };
});

export function getNextEchelonBelow(echelon: string): string {
  // brigade -> battalion (skip regiment)
  if (echelon === "18") return "16";
  const idx = echelonValues.findIndex((e) => e.code === echelon);
  if (idx > 0) return echelonValues[idx - 1].code;

  return echelon;
}

export function echelonItems(sid: SidValue) {
  return echelonValues.map(({ code, text }): SymbolItem => {
    return {
      code,
      text,
      sidc: "100" + sid + "10" + "00" + code + "0000000000",
    };
  });
}

export function getFullUnitSidc(sidc: string): string {
  return parseCustomSymbolCode(sidc)?.sidc ?? sidc;
}

/**
 * Splits a custom symbol code, `custom1:<sidc>:<symbolId>`, into its SIDC and symbol ID.
 * The SIDC can be 20 (2525D) or 30 (2525E) characters, so split at the last colon.
 * Symbol IDs are nanoids and never contain a colon.
 */
function parseCustomSymbolCode(
  code: string | null | undefined,
): { sidc: string; symbolId: string } | undefined {
  if (!code?.startsWith(CUSTOM_SYMBOL_PREFIX)) return;
  const separatorIndex = code.lastIndexOf(":");
  if (separatorIndex < CUSTOM_SYMBOL_PREFIX.length) return;
  return {
    sidc: code.slice(CUSTOM_SYMBOL_PREFIX.length, separatorIndex),
    symbolId: code.slice(separatorIndex + 1),
  };
}

export function getCustomSymbolId(sidc: string | null | undefined): string | undefined {
  return parseCustomSymbolCode(sidc)?.symbolId;
}

/**
 * Applies `update` to the SIDC of a plain or custom symbol code and returns the new code.
 * For a custom symbol code, the embedded SIDC is updated and the symbol ID is kept.
 */
export function updateSidc(code: string, update: (sidc: Sidc) => void): string {
  const custom = parseCustomSymbolCode(code);
  const sidc = new Sidc(custom?.sidc ?? code);
  update(sidc);
  return custom
    ? `${CUSTOM_SYMBOL_PREFIX}${sidc.toString()}:${custom.symbolId}`
    : sidc.toString();
}

export function setSid(sidc: string, sidValue: string): string {
  if (sidc.startsWith(CUSTOM_SYMBOL_PREFIX)) {
    if (sidc[CUSTOM_SYMBOL_SID_INDEX] !== sidValue) {
      return setCharAt(sidc, CUSTOM_SYMBOL_SID_INDEX, sidValue);
    }
  } else {
    if (sidc[SID_INDEX] !== sidValue) {
      return setCharAt(sidc, SID_INDEX, sidValue);
    }
  }
  return sidc;
}

/** Sets the status digit, such as "4" for destroyed, of a plain or custom symbol code. */
export function setStatus(sidc: string, status: string): string {
  const offset = sidc.startsWith(CUSTOM_SYMBOL_PREFIX) ? CUSTOM_SYMBOL_PREFIX.length : 0;
  const index = offset + STATUS_INDEX;
  return sidc[index] === status ? sidc : setCharAt(sidc, index, status);
}

/**
 * The box a custom symbol image of `size` CSS px is drawn in, with `padding` on every
 * side: centered on the image's `anchor` (fractions of the image), as MapLibre centers
 * an icon on its point. Gives the box's size and where the image's top left goes.
 */
export function customSymbolBox(
  size: number,
  anchor: readonly [number, number] = [0.5, 0.5],
  padding = 0,
) {
  const anchorX = anchor[0] * size;
  const anchorY = anchor[1] * size;
  const halfW = Math.max(anchorX, size - anchorX) + padding;
  const halfH = Math.max(anchorY, size - anchorY) + padding;
  return { width: 2 * halfW, height: 2 * halfH, x: halfW - anchorX, y: halfH - anchorY };
}
