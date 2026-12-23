import { describe, expect, it } from "vitest";
import { project } from "@orbat-mapper/control-measures";
import { resolveControlMeasureIconColor } from "@/geo/controlMeasures";
import {
  convertMilX,
  summaryCaveats,
  type MilXGraphicEntry,
  type MilXImportEntry,
  type MilXUnitEntry,
} from "./convert";
import { parseMilX } from "@/lib/milx";
import gallery from "@/lib/milx/__tests__/fixtures/map-army-tactical-graphics.milxly?raw";

function milx(graphics: string, layer = "Layer"): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<MilXDocument_Layer xmlns="http://gs-soft.com/MilX/V3.1">
  <MilXLayer><Name>${layer}</Name><LayerType>Normal</LayerType>
    <GraphicList>${graphics}</GraphicList>
    <CoordSystemType>WGS84</CoordSystemType>
  </MilXLayer>
</MilXDocument_Layer>`;
}

function graphic(symbol: string, points: number[][], name = "", radius?: number) {
  const pointList = points
    .map(([x, y]) => `<Point><X>${x}</X><Y>${y}</Y></Point>`)
    .join("");
  const escaped = symbol
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const locations =
    radius === undefined
      ? ""
      : `<LocationAttributeList><LocationAttribute><AttrType>Radius</AttrType><Value>${radius}</Value></LocationAttribute></LocationAttributeList>`;
  return `<MilXGraphic><MssStringXML>${escaped}</MssStringXML><Name>${name}</Name><PointList>${pointList}</PointList>${locations}</MilXGraphic>`;
}

const entries = (source: string) => convertMilX(parseMilX(source)).entries;
const byName = (list: MilXImportEntry[], prefix: string) =>
  list.find((entry) => entry.name.startsWith(prefix));
const graphicItem = (list: MilXImportEntry[], prefix: string) =>
  (byName(list, prefix) as MilXGraphicEntry).item;

describe("map.army tactical graphics gallery", () => {
  const document = parseMilX(gallery);

  it("imports every graphic with an equivalent and reports the rest", () => {
    const { entries, summary } = convertMilX(document);
    expect(entries.filter((e) => e.type === "graphic")).toHaveLength(88);
    expect(entries.filter((e) => e.type === "unit")).toHaveLength(17);
    expect(summary).toMatchObject({
      unsupported: 16,
      skipped: 0,
      omittedLayers: 0,
    });
    expect(summaryCaveats(summary)[0]).toContain(
      "16 graphics without an ORBAT Mapper equivalent skipped (081 Minefields",
    );
  });

  it("maps symbol codes to control measure kinds and options", () => {
    const list = convertMilX(document).entries;
    expect(graphicItem(list, "001 Block").graphicKind).toBe("block-mission-task");
    expect(graphicItem(list, "040 Boundaries")).toMatchObject({
      graphicKind: "boundary",
      options: expect.objectContaining({ echelon: "region" }),
    });
    expect(graphicItem(list, "052 Boundaries").options).toMatchObject({
      echelon: "team",
    });
    expect(graphicItem(list, "055 Forward Line").graphicKind).toBe("flot");
    expect(graphicItem(list, "112 Bridge").graphicKind).toBe("bridge-or-gap");
    // An MSS corridor's Width (meters) becomes the air corridor's true width.
    expect(graphicItem(list, "105 Air Corridor")).toMatchObject({
      graphicKind: "air-corridor",
      options: expect.objectContaining({ width: 5040.00020027161 }),
    });
    expect(graphicItem(list, "079 Minefields").options).toMatchObject({
      mineType: "antitank",
    });
    expect(byName(list, "081 Minefields")).toBeUndefined();
    expect(byName(list, "120 Polysector")).toBeUndefined();
    expect(byName(list, "030 Check Point")).toMatchObject({
      type: "unit",
      sidc: "10032500001303000000",
    });
  });
});

describe("MilX units and modifiers", () => {
  it("imports a unit with its amplifiers, fill color, direction and reinforcement", () => {
    const [unit] = entries(
      milx(
        graphic(
          '<Symbol ID="SFGPUCI----D---"><Attribute ID="T">1-66</Attribute><Attribute ID="M">3 BDE</Attribute><Attribute ID="F">R</Attribute><Attribute ID="Q">370</Attribute><Attribute ID="XO">$000080FF</Attribute></Symbol>',
          [[10, 60]],
          "1st Platoon",
        ),
      ),
    ) as MilXUnitEntry[];
    expect(unit).toMatchObject({
      type: "unit",
      name: "1-66",
      location: [10, 60],
      fillColor: "#ff8000",
      reinforcedStatus: "Reinforced",
      textAmplifiers: { higherFormation: "3 BDE", direction: 10 },
    });
    expect(unit.sidc.slice(0, 10)).toBe("1003100014");
  });

  it("falls back to the graphic name for a unit without a T amplifier", () => {
    const [unit] = entries(
      milx(graphic('<Symbol ID="SFGPUCI----D---"/>', [[10, 60]], "HQ")),
    );
    expect(unit.name).toBe("HQ");
  });

  it("keeps hostile identity, planned status and text on a control measure", () => {
    const [line] = entries(
      milx(
        graphic(
          '<Symbol ID="GHGAGLP--------"><Attribute ID="T">BLUE</Attribute></Symbol>',
          [
            [10, 60],
            [11, 60],
          ],
        ),
      ),
    ) as MilXGraphicEntry[];
    expect(line.item).toMatchObject({
      kind: "tacticalGraphic",
      graphicKind: "phase-line",
      standardIdentity: "6",
      status: "planned",
      textAmplifiers: { T: "BLUE" },
    });
    expect(line.item.style).toBeUndefined();
  });

  it("sizes control measure details on the ground, capped by each graphic", () => {
    const [boundary, fortified, short] = entries(
      milx(
        graphic('<Symbol ID="GFGPGLB----J---"/>', [
          [11, 60],
          [12, 61],
        ]) +
          graphic('<Symbol ID="GFMPSL---------"/>', [
            [11.2, 60.2],
            [11.8, 60.8],
          ]) +
          graphic('<Symbol ID="GFMPSL---------"/>', [
            [11.9, 60.9],
            [11.901, 60.901],
          ]),
      ),
    ) as MilXGraphicEntry[];
    // The import spans 1° by 1°, framed in a 1024 by 768 px viewport.
    const [west, south] = project(11, 60);
    const [east, north] = project(12, 61);
    const metersPerPixel = Math.max((east - west) / 1024, (north - south) / 768);
    expect(boundary.item.options!.echelonSize).toBeCloseTo(16 * metersPerPixel, 0);
    expect(boundary.item.options).not.toHaveProperty("echelonSizePixels");
    expect(fortified.item.options!.toothSize).toBeCloseTo(10 * metersPerPixel, 0);
    expect(fortified.item.options).not.toHaveProperty("toothSizePixels");
    // A line too short for those teeth caps them at a tenth of its extent.
    const [x0, y0] = project(11.9, 60.9);
    const [x1, y1] = project(11.901, 60.901);
    expect(short.item.options!.toothSize).toBeCloseTo(
      Math.hypot(x1 - x0, y1 - y0) / 10,
      0,
    );
    // Labels stay on screen.
    expect(boundary.item.options).not.toHaveProperty("labelSize");
  });

  it("frames an import across the antimeridian as tightly as anywhere else", () => {
    const toothSize = (west: number, east: number) => {
      const [line] = entries(
        milx(
          graphic('<Symbol ID="GFMPSL---------"/>', [
            [west, 0],
            [east, 0],
          ]),
        ),
      ) as MilXGraphicEntry[];
      return (line.item.options as { toothSize: number }).toothSize;
    };
    expect(toothSize(0, 1)).toBeCloseTo(1087.1, 1);
    expect(toothSize(179.5, -179.5)).toBeCloseTo(1087.1, 1);
  });

  it.each([11, 11.1, -59.0238516414698])(
    "takes the engine's default meters when the import has no extent, at %d°",
    (lon) => {
      const [flot] = entries(
        milx(
          graphic('<Symbol ID="GFGPGLF--------"/>', [
            [lon, 60],
            [lon, 60],
          ]),
        ),
      ) as MilXGraphicEntry[];
      expect(flot.item.options).toMatchObject({ radius: 50 });
      expect(flot.item.options).not.toHaveProperty("radiusPixels");
    },
  );

  it("skips graphics with unusable points and omits non-WGS84 layers", () => {
    const bad = milx(
      graphic('<Symbol ID="GFGPGLP--------"/>', [
        [10, 95],
        [11, 60],
      ]),
    );
    expect(convertMilX(parseMilX(bad))).toMatchObject({
      entries: [],
      summary: { skipped: 1 },
    });
    const utm = milx(
      graphic('<Symbol ID="GFGPGLP--------"/>', [
        [10, 60],
        [11, 60],
      ]),
    ).replace("<CoordSystemType>WGS84", "<CoordSystemType>UTM");
    expect(convertMilX(parseMilX(utm))).toMatchObject({
      entries: [],
      summary: { omittedLayers: 1 },
    });
  });
});

describe("MilX free-format graphics", () => {
  const style = (line: string, fill = "") =>
    `<Attribute ID="XM"><Line Color="${line}"/>${fill}<Text Color="clBlack"/></Attribute>`;
  const measure = (symbol: string, points: number[][], radius?: number) => {
    const [entry] = entries(milx(graphic(symbol, points, "Shape", radius)));
    expect(entry.type).toBe("graphic");
    return (entry as MilXGraphicEntry).item;
  };

  it("imports polylines and polygons with their colors and the T amplifier", () => {
    const line = measure(
      `<Symbol ID="GF9PLP---------">${style("$0000C0FF")}<Attribute ID="T">Route A</Attribute></Symbol>`,
      [
        [10, 60],
        [11, 60],
        [11, 61],
      ],
    );
    expect(line).toMatchObject({
      graphicKind: "line",
      style: { color: "#ffc000" },
      options: { smooth: false },
      textAmplifiers: { T: "Route A" },
    });
    const area = measure(
      `<Symbol ID="GF9PAP---------">${style("clRed", '<Fill Color="clRed" StyleEx="bsSolidGS" Transparency="75"/>')}</Symbol>`,
      [
        [10, 60],
        [11, 60],
        [11, 61],
        [10, 60],
      ],
    );
    // The repeated closing vertex is dropped; 25% opacity is alpha 0x40.
    expect(area.controlPoints).toHaveLength(3);
    expect(area).toMatchObject({
      graphicKind: "polygon",
      style: { color: "#ff0000", fillColor: "#ff000040" },
      options: { filled: true },
    });
    const clear = measure(
      `<Symbol ID="GF9PAP---------">${style("clBlue", '<Fill StyleEx="bsClearGS"/>')}</Symbol>`,
      [
        [10, 60],
        [11, 60],
        [11, 61],
      ],
    );
    expect(clear).toMatchObject({
      style: { color: "#0000ff" },
      options: { filled: false },
    });
  });

  describe("fill styles", () => {
    const area = (fill: string) =>
      measure(`<Symbol ID="GF9PAP---------">${style("clRed", fill)}</Symbol>`, [
        [10, 60],
        [11, 60],
        [11, 61],
      ]);

    it.each([
      ["bsFDiagonalGS", "hatch"],
      ["bsBDiagonalGS", "reverse-hatch"],
      ["bsCrossGS", "cross-hatch"],
      ["bsDiagCrossGS", "cross-hatch"],
      ["bsHorizontalGS", "horizontal"],
      ["bsVerticalGS", "vertical"],
    ])("fills %s with the %s pattern", (styleEx, fillPattern) => {
      expect(
        area(`<Fill Color="$0000FE00" StyleEx="${styleEx}" Transparency="0"/>`),
      ).toMatchObject({
        style: { color: "#ff0000", fillColor: "#00fe00", fillPattern },
        options: { filled: true },
      });
    });

    it("keeps a solid fill solid, and leaves an unknown style unfilled", () => {
      const solid = area('<Fill Color="$0000FE00" StyleEx="bsSolidGS"/>');
      expect(solid.options).toMatchObject({ filled: true });
      expect(solid.style?.fillPattern).toBeUndefined();
      const unknown = area('<Fill Color="clRed" StyleEx="bsFutureGS"/>');
      expect(unknown.options).toMatchObject({ filled: false });
      expect(unknown.style?.fillPattern).toBeUndefined();
    });
  });

  it("keeps a shape without an outline that way, in the color the style panel edits", () => {
    const area = measure(
      `<Symbol ID="GF9PAP---------"><Attribute ID="XM"><Line Color="clRed" Style="psClear"/><Fill Color="$0000FE00" StyleEx="bsSolidGS" Transparency="0"/></Attribute></Symbol>`,
      [
        [10, 60],
        [11, 60],
        [11, 61],
      ],
    );
    expect(area.style).toEqual({ color: "#ff000000", fillColor: "#00fe00" });
    expect(resolveControlMeasureIconColor(area)).toBe("#ff0000");
  });

  it("imports Bézier lines and areas as smoothed generic graphics", () => {
    const points = [
      [10, 60],
      [10.3, 60.5],
      [10.7, 60.5],
      [11, 60],
    ];
    expect(measure(`<Symbol ID="GF9PLB---------"/>`, points)).toMatchObject({
      graphicKind: "line",
      style: { color: "#000000" },
      options: { smooth: true, smoothMode: "bezier" },
    });
    expect(measure(`<Symbol ID="GF9PAB---------"/>`, points).options).toMatchObject({
      smooth: true,
      smoothMode: "bezier",
    });
  });

  it("imports a text label from its RTF with the text color", () => {
    const text = measure(
      `<Symbol ID="GF9PT----------"><Attribute ID="XM"><Line Color="clRed"/><Text Color="$00785800"/></Attribute><Attribute ID="XN">{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0\\fnil Arial;}}\n{\\*\\generator Msftedit 5.41.21.2510;}\\viewkind4\\uc1\\pard\\qr\\f0\\fs20 Objective\\par Gr\\'fcn\\fs16\\par\n}</Attribute></Symbol>`,
      [[10, 60]],
    );
    expect(text).toMatchObject({
      graphicKind: "text",
      style: { color: "#005878" },
      options: { text: "Objective\nGrün", textAlign: "right" },
    });
    expect(text.textAmplifiers).toBeUndefined();
  });

  it("reports free-format graphics without a generic graphic counterpart", () => {
    const plan = convertMilX(
      parseMilX(milx(graphic(`<Symbol ID="GF9PP----------"/>`, [[10, 60]], "Pin"))),
    );
    expect(plan.entries).toEqual([]);
    expect(plan.summary).toMatchObject({ unsupported: 1, skipped: 0 });
  });
});
