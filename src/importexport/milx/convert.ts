import type { Position } from "geojson";
import {
  canonicalTextAmplifierKey,
  getControlMeasureMetadata,
  project,
  type ControlMeasureStyle,
  type TextAmplifiers as ControlMeasureTextAmplifiers,
} from "@orbat-mapper/control-measures";
import { controlMeasureExtentFeature } from "@/geo/controlMeasures";
import { normalizeRotation } from "@/geo/rotation";
import {
  groundSizedOptions,
  interpretMilX,
  type MilXControlMeasure,
  type MilXDocument,
  type MilXSymbol,
} from "@/lib/milx";
import { type TextAmpKey, textAmpMap } from "@/symbology/milsymbwrapper";
import type { SidValue } from "@/symbology/values";
import type { ReinforcedStatus, TextAmplifiers } from "@/types/scenarioModels";
import type { TacticalGraphicLayerItem } from "@/types/scenarioLayerItems";
import { nanoid } from "@/utils";

interface MilXImportEntryBase {
  /** Index into `MilXDocument.layers`. */
  layerIndex: number;
  layerName: string;
  name: string;
  /** The letter SIDC as written in the MilX file. */
  originalSidc: string;
}

export interface MilXUnitEntry extends MilXImportEntryBase {
  type: "unit";
  /** The 20-digit numeric SIDC. */
  sidc: string;
  location: Position;
  textAmplifiers: TextAmplifiers;
  reinforcedStatus?: ReinforcedStatus;
  fillColor?: string;
}

export interface MilXGraphicEntry extends MilXImportEntryBase {
  type: "graphic";
  item: TacticalGraphicLayerItem;
}

export type MilXImportEntry = MilXUnitEntry | MilXGraphicEntry;

export interface MilXImportSummary {
  /** Graphics with no ORBAT Mapper equivalent, e.g. airspace volumes. */
  unsupported: number;
  /** A few of their names, so the author can find them in the source. */
  unsupportedNames: string[];
  /** Graphics whose points or symbol code could not be used. */
  skipped: number;
  omittedLayers: number;
}

export interface MilXImportPlan {
  entries: MilXImportEntry[];
  summary: MilXImportSummary;
}

/** The reader's text for the MSS `F` modifier. */
const REINFORCED_STATUS: Record<string, ReinforcedStatus> = {
  "(+)": "Reinforced",
  "(-)": "Reduced",
  "(±)": "ReinforcedReduced",
};

function unitEntry(
  symbol: MilXSymbol,
  base: Omit<MilXImportEntryBase, "name">,
): MilXUnitEntry {
  const { T, F, ...rest } = symbol.textAmplifiers;
  const textAmplifiers: TextAmplifiers = {};
  for (const [key, value] of Object.entries(rest)) {
    const field = textAmpMap[key as TextAmpKey];
    const trimmed = value.trim();
    if (!field || field === "direction" || field === "reinforcedReduced" || !trimmed)
      continue;
    (textAmplifiers as Record<string, string>)[field] = trimmed;
  }
  if (symbol.direction !== undefined)
    textAmplifiers.direction = normalizeRotation(symbol.direction);
  const reinforcedStatus = F ? REINFORCED_STATUS[F.trim()] : undefined;
  return {
    ...base,
    type: "unit",
    name: T?.trim() || symbol.name,
    sidc: symbol.sidc,
    location: symbol.position,
    textAmplifiers,
    ...(reinforcedStatus ? { reinforcedStatus } : {}),
    ...(symbol.fillColor ? { fillColor: symbol.fillColor } : {}),
  };
}

function controlMeasureAmplifiers(
  source: Record<string, string>,
): ControlMeasureTextAmplifiers | undefined {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    const canonical = canonicalTextAmplifierKey(key);
    const trimmed = value.trim();
    if (canonical && trimmed) result[canonical] = trimmed;
  }
  return Object.keys(result).length ? result : undefined;
}

/** The authored style with the stroke color as `color`, the one color the style
 *  panel edits. A fill color is stored only where it differs and can show. */
function controlMeasureStyle({
  kind,
  style,
}: MilXControlMeasure): ControlMeasureStyle | undefined {
  if (!style) return;
  const { strokeColor: color, fillColor, fillPattern } = style;
  const fills = getControlMeasureMetadata(kind).paints.fill !== "none";
  return {
    color,
    ...(fills && fillColor !== color ? { fillColor } : {}),
    ...(fillPattern ? { fillPattern } : {}),
  };
}

function controlMeasureItem(measure: MilXControlMeasure): TacticalGraphicLayerItem {
  const textAmplifiers = controlMeasureAmplifiers(measure.textAmplifiers);
  const style = controlMeasureStyle(measure);
  const { standardIdentity, status } = measure;
  return {
    kind: "tacticalGraphic",
    id: nanoid(),
    graphicKind: measure.kind,
    controlPoints: measure.controlPoints,
    options: measure.options as TacticalGraphicLayerItem["options"],
    ...(measure.name ? { name: measure.name } : {}),
    ...(textAmplifiers ? { textAmplifiers } : {}),
    ...(style ? { style } : {}),
    ...(standardIdentity ? { standardIdentity: standardIdentity as SidValue } : {}),
    ...(status ? { status } : {}),
  };
}

/** The viewport, in CSS px, the import is assumed to be framed in. */
const FRAME_WIDTH_PX = 1024;
const FRAME_HEIGHT_PX = 768;

/** The width in degrees of the smallest longitude interval that holds every
 *  longitude, which may cross the antimeridian: the circle less its widest gap. */
function longitudeSpan(longitudes: number[]): number {
  const sorted = longitudes.map((lon) => (lon + 360) % 360).sort((a, b) => a - b);
  const gaps = sorted.map((lon, i) => (sorted[i + 1] ?? sorted[0] + 360) - lon);
  // Without a crossing the plain difference is exact, so no extent stays zero.
  const plain = Math.max(...longitudes) - Math.min(...longitudes);
  return Math.min(plain, 360 - Math.max(...gaps));
}

/** Web Mercator meters per CSS px when `points` fill the assumed viewport, or
 *  undefined when they have no extent. */
function framedMetersPerPixel(points: Position[]): number | undefined {
  if (!points.length) return;
  const [metersPerDegree] = project(1, 0);
  const width = longitudeSpan(points.map(([lon]) => lon)) * metersPerDegree;
  const ys = points.map(([lon, lat]) => project(lon, lat)[1]);
  const height = Math.max(...ys) - Math.min(...ys);
  const metersPerPixel = Math.max(width / FRAME_WIDTH_PX, height / FRAME_HEIGHT_PX);
  return metersPerPixel > 0 ? metersPerPixel : undefined;
}

/** Convert every WGS84 layer of a MilX document into import entries. */
export function convertMilX(document: MilXDocument): MilXImportPlan {
  const { layers, unsupported, skipped, omittedLayers } = interpretMilX(document);
  const entries = layers.flatMap(({ index: layerIndex, name, items }) => {
    const layerName = name || `Layer ${layerIndex + 1}`;
    return items.map((source): MilXImportEntry => {
      const base = { layerIndex, layerName, originalSidc: source.letterSidc };
      return source.type === "symbol"
        ? unitEntry(source, base)
        : {
            ...base,
            type: "graphic",
            name: source.name,
            item: controlMeasureItem(source),
          };
    });
  });
  // Measures share the scale the whole import is framed at, so their
  // decorations match.
  const metersPerPixel = framedMetersPerPixel(
    entries.flatMap((entry) =>
      entry.type === "unit"
        ? [entry.location]
        : (controlMeasureExtentFeature(entry.item)?.geometry.coordinates ?? []),
    ),
  );
  for (const entry of entries) {
    if (entry.type !== "graphic") continue;
    const { graphicKind: kind, controlPoints, options } = entry.item;
    entry.item.options = groundSizedOptions(
      { kind, controlPoints, options },
      metersPerPixel,
    ) as TacticalGraphicLayerItem["options"];
  }
  return {
    entries,
    summary: {
      unsupported: unsupported.length,
      unsupportedNames: unsupported
        .map((graphic) => graphic.name || graphic.sidc)
        .filter(Boolean)
        .slice(0, 3),
      skipped: skipped.length,
      omittedLayers: omittedLayers.length,
    },
  };
}

const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

/** One line per kind of dropped content; empty when nothing was. */
export function summaryCaveats(summary: MilXImportSummary): string[] {
  const examples = summary.unsupportedNames.length
    ? ` (${summary.unsupportedNames.join(", ")}${summary.unsupported > summary.unsupportedNames.length ? ", …" : ""})`
    : "";
  return [
    summary.unsupported &&
      `${plural(summary.unsupported, "graphic")} without an ORBAT Mapper equivalent skipped${examples}.`,
    summary.skipped &&
      `${plural(summary.skipped, "unreadable or unpositioned item")} skipped.`,
    summary.omittedLayers &&
      `${plural(summary.omittedLayers, "layer")} in a non-WGS84 coordinate system omitted.`,
  ].filter((line): line is string => !!line);
}
