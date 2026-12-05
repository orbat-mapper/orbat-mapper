import type { WorkBook, WorkSheet } from "xlsx";
import { xlsxUtils } from "@/extlib/xlsx-lazy";

/**
 * ODIN_DRAGON: the DATE World DRAGON export used until late 2026, which has unit ids.
 * ODIN_DRAGON_NAMES: the later DRAGON export, which links units by name only.
 * We import that data from DATE World's JSON export instead.
 */
export type SpreadsheetDialect = "ODIN_DRAGON" | "ODIN_DRAGON_NAMES" | "generic";

export function detectSpreadsheetDialect(wb: WorkBook): SpreadsheetDialect {
  const sheetNames = wb.SheetNames;
  if (sheetNames[0] === "UNIT INFO") {
    const header = headerRow(wb.Sheets["UNIT INFO"]);
    return header.includes("UID") ? "ODIN_DRAGON" : "ODIN_DRAGON_NAMES";
  }

  return "generic";
}

function headerRow(sheet: WorkSheet): string[] {
  const range = xlsxUtils.decode_range(sheet["!ref"] ?? "A1");
  range.e.r = range.s.r;
  const [header = []] = xlsxUtils.sheet_to_json<unknown[]>(sheet, { header: 1, range });
  return header.map((cell) => String(cell ?? "").trim());
}
