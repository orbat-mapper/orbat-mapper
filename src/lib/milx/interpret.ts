import type { Position } from "geojson";
import {
  getControlMeasureMetadata,
  getControlMeasureMetadataByValue,
  getDefaultOptions,
  renderControlMeasure,
  type ControlMeasure,
  type ControlMeasureKind,
} from "@orbat-mapper/control-measures";
import { convertLetterSidc2NumberSidc } from "@orbat-mapper/convert-symbology";
import { adaptAnchors, ellipseAxes } from "./anchors";
import {
  GENERIC_KINDS,
  genericAppearance,
  mssColor,
  type HexColor,
  type MilXGraphicStyle,
} from "./genericGraphics";
import type { MilXDocument, MilXGraphic, MilXLayer } from "./read";

interface MilXItemBase {
  name: string;
  /** The letter SIDC as written in the MilX file. */
  letterSidc: string;
  /** Text by MSS modifier code, such as `T`, as written: codes an app does not
   *  know and blank values are left in. `F` is `(+)`, `(-)` or `(±)`. */
  textAmplifiers: Record<string, string>;
}

/** A point symbol: a unit, equipment, or a point graphic the control measures
 *  package has no kind for, such as a check point. */
export interface MilXSymbol extends MilXItemBase {
  type: "symbol";
  /** The 20-digit numeric SIDC. */
  sidc: string;
  position: Position;
  fillColor?: HexColor;
  /** Direction of movement in degrees, as written: it may be outside 0–360. */
  direction?: number;
}

/** A tactical or free-format graphic the control measures package can render. */
export interface MilXControlMeasure extends MilXItemBase {
  type: "control-measure";
  kind: ControlMeasureKind;
  /** MIL-STD-2525E anchors, as the package takes them. */
  controlPoints: Position[];
  /** Complete options: the kind's defaults with the file's values on top. */
  options: Record<string, unknown>;
  /** The SIDC standard identity digit. Absent on a free-format graphic. */
  standardIdentity?: string;
  /** Absent on a free-format graphic. */
  status?: "present" | "planned";
  /** The authored style of a free-format graphic. Absent on a doctrinal one,
   *  which takes its colors from its identity. */
  style?: MilXGraphicStyle;
}

export type MilXItem = MilXSymbol | MilXControlMeasure;

export interface MilXInterpretedLayer {
  /** Index into the document's `layers`. */
  index: number;
  name: string;
  items: MilXItem[];
}

/** What a document holds, and the sources of whatever could not be used, so
 *  each app reports them in its own words. */
export interface MilXInterpretation {
  layers: MilXInterpretedLayer[];
  /** Graphics with no equivalent, such as airspace volumes. */
  unsupported: MilXGraphic[];
  /** Graphics whose points or content could not be used. */
  skipped: MilXGraphic[];
  /** Layers in another coordinate system than WGS84. */
  omittedLayers: MilXLayer[];
}

/** How a MilX symbol code is drawn. */
type Resolution =
  | {
      type: "control-measure";
      kind: ControlMeasureKind;
      options?: object;
      /** The converted 20-digit SIDC; a free-format graphic has none. */
      sidc?: string;
    }
  | { type: "symbol"; sidc: string };

/** The letter code without its affiliation, status and trailing modifiers, e.g.
 *  `G*G*GLF` for any FLOT. */
const functionKey = (sidc: string) =>
  `${sidc[0]}*${sidc[2]}*${sidc.slice(4, 10).replace(/-+$/, "")}`;

/**
 * Where convert-symbology's numeric code does not reach the right control
 * measure kind or loses a variant. Everything else resolves through it.
 */
const KIND_OVERRIDES: Record<string, { kind: ControlMeasureKind; options?: object } | null> = {
  // convert-symbology's entity differs from the package's for these two.
  "G*G*GLF": { kind: "flot" },
  "G*M*BCB": { kind: "bridge-or-gap" },
  // The static minefield variants all convert to the generic minefield.
  "G*M*OFS": { kind: "minefield", options: { mineType: "unspecified" } },
  "G*M*OFST": { kind: "minefield", options: { mineType: "antitank" } },
  "G*M*OFSD": { kind: "minefield", options: { mineType: "antitank-antihandling" } },
  "G*M*OFSP": { kind: "minefield", options: { mineType: "antipersonnel" } },
  "G*M*OFSW": { kind: "minefield", options: { mineType: "wide-area-antitank" } },
  // No directional antitank mine type; antipersonnel-directional is another mine.
  "G*M*OFSE": null,
};

/** SIDC echelon codes as the package's `echelon` option takes them. */
const ECHELONS: Record<string, string> = {
  "11": "team",
  "12": "squad",
  "13": "section",
  "14": "platoon",
  "15": "company",
  "16": "battalion",
  "17": "regiment",
  "18": "brigade",
  "21": "division",
  "22": "corps",
  "23": "army",
  "24": "army-group",
  "25": "region",
  "26": "command",
};

/** Null when the code has no equivalent. */
function resolveSymbol({ sidc: letterSidc, points }: MilXGraphic): Resolution | null {
  const key = functionKey(letterSidc);
  const generic = GENERIC_KINDS[key];
  if (generic) return { type: "control-measure", ...generic };
  const { sidc } = convertLetterSidc2NumberSidc(letterSidc);
  if (!/^\d{20}$/.test(sidc)) return null;
  const override = KIND_OVERRIDES[key];
  if (override === null) return null;
  const kind =
    override?.kind ??
    (sidc.slice(4, 6) === "25" &&
      (getControlMeasureMetadataByValue(sidc.slice(10, 16))?.id as ControlMeasureKind | undefined));
  if (kind) {
    const echelon = kind === "boundary" ? ECHELONS[sidc.slice(8, 10)] : undefined;
    const options = { ...override?.options, ...(echelon ? { echelon } : {}) };
    return { type: "control-measure", kind, options, sidc };
  }
  // Point graphics without a kind, such as check points, are drawn as symbols.
  return points.length === 1 ? { type: "symbol", sidc } : null;
}

const isPosition = (point: Position) =>
  Number.isFinite(point[0]) &&
  Number.isFinite(point[1]) &&
  Math.abs(point[0]!) <= 180 &&
  Math.abs(point[1]!) <= 90;

const REINFORCED: Record<string, string> = { R: "(+)", D: "(-)", RD: "(±)" };

function itemBase({ name, sidc, attributes }: MilXGraphic): MilXItemBase {
  const { F: reinforced } = attributes;
  return {
    name,
    letterSidc: sidc,
    textAmplifiers: {
      ...attributes,
      ...(reinforced ? { F: REINFORCED[reinforced.trim()] ?? reinforced } : {}),
    },
  };
}

function interpretSymbol(graphic: MilXGraphic, sidc: string): MilXSymbol {
  const { textAmplifiers, ...base } = itemBase(graphic);
  const { XO, Q, ...text } = textAmplifiers;
  const fillColor = mssColor(XO);
  const direction = Number.parseFloat(Q ?? "");
  return {
    ...base,
    type: "symbol",
    sidc,
    position: graphic.points[0]!,
    textAmplifiers: text,
    ...(fillColor ? { fillColor } : {}),
    ...(Number.isFinite(direction) ? { direction } : {}),
  };
}

/** An MSS corridor's `Width` (meters) as an air corridor's true width. */
function corridorWidth(kind: ControlMeasureKind, { Width: width }: Record<string, number>) {
  const corridor = getControlMeasureMetadata(kind).drawRule === "Corridor1";
  return corridor && width && width > 0 ? { width } : {};
}

/** Null when the graphic's points or content do not fit its kind. */
function interpretControlMeasure(
  graphic: MilXGraphic,
  { kind, options: variant, sidc }: Extract<Resolution, { type: "control-measure" }>,
): MilXControlMeasure | null {
  const controlPoints = adaptAnchors(kind, graphic.points, graphic.locationAttributes);
  const appearance = sidc ? undefined : genericAppearance(graphic, kind);
  if (!controlPoints || appearance === null) return null;
  const options = {
    ...(getDefaultOptions(kind) as object),
    ...variant,
    ...corridorWidth(kind, graphic.locationAttributes),
    ...(kind === "ellipse" ? ellipseAxes(graphic.points) : {}),
    ...appearance?.options,
  };
  try {
    // The renderer checks the kind's contract.
    renderControlMeasure({ id: "milx", kind, controlPoints, options } as ControlMeasure);
  } catch {
    return null;
  }
  return {
    ...itemBase(graphic),
    type: "control-measure",
    kind,
    controlPoints,
    options,
    ...(sidc
      ? { standardIdentity: sidc[3]!, status: sidc[6] === "1" ? "planned" : "present" }
      : {}),
    ...(appearance ? { style: appearance.style } : {}),
  };
}

/** Interpret every WGS84 layer of a MilX document. */
export function interpretMilX(document: MilXDocument): MilXInterpretation {
  const result: MilXInterpretation = {
    layers: [],
    unsupported: [],
    skipped: [],
    omittedLayers: [],
  };

  function interpretGraphic(graphic: MilXGraphic): MilXItem[] {
    if (!graphic.points.length || !graphic.points.every(isPosition)) {
      result.skipped.push(graphic);
      return [];
    }
    const resolution = resolveSymbol(graphic);
    // A radius or width makes a single point a shape, such as a circular ACA.
    const shaped = graphic.corridor || Object.keys(graphic.locationAttributes).length > 0;
    if (!resolution || (resolution.type === "symbol" && shaped)) {
      result.unsupported.push(graphic);
      return [];
    }
    if (resolution.type === "symbol") return [interpretSymbol(graphic, resolution.sidc)];
    const measure = interpretControlMeasure(graphic, resolution);
    if (measure) return [measure];
    result.skipped.push(graphic);
    return [];
  }

  document.layers.forEach((layer, index) => {
    // Only geographic coordinates can be placed; other systems need a projection.
    if (layer.coordinateSystem.toUpperCase() !== "WGS84") result.omittedLayers.push(layer);
    else
      result.layers.push({
        index,
        name: layer.name,
        items: layer.graphics.flatMap(interpretGraphic),
      });
  });
  return result;
}
