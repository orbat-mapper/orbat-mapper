import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { detectSpreadsheetDialect } from "./utils";

function workbook(sheets: Record<string, unknown[][]>) {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  }
  return wb;
}

describe("detectSpreadsheetDialect", () => {
  it("detects the DRAGON export with unit ids", () => {
    const wb = workbook({
      "UNIT INFO": [
        ["TYPE", "NAME", "UID", "PARENT NAME", "PARENT UID", "UIC", "ECHELON"],
        ["U", "1 BDE", 1, "", 0, "X", "Brigade"],
      ],
    });
    expect(detectSpreadsheetDialect(wb)).toBe("ODIN_DRAGON");
  });

  it("detects the DRAGON export that links units by name", () => {
    const wb = workbook({
      "UNIT INFO": [
        ["TYPE", "NAME", "PARENT", "UIC", "ECHELON", "UNIT CLASS", "TEMPLATE", "2525C"],
        ["U", "1 BDE", "TOP", "X", "Brigade", "INF BDE", "BDE", "SNGPUCI----HXCG"],
      ],
      "MECH BN": [["U", "MECH BN", "TOP", "", "Battalion", "INF BN", "SNGPUCI----FXCG"]],
    });
    expect(detectSpreadsheetDialect(wb)).toBe("ODIN_DRAGON_NAMES");
  });

  it("treats other workbooks as generic", () => {
    const wb = workbook({ Units: [["Name", "SIDC"]] });
    expect(detectSpreadsheetDialect(wb)).toBe("generic");
  });
});
