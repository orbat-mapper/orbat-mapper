import type { HillshadeLayerSpecification } from "maplibre-gl";
import { toRgbaColor } from "@/utils/cssColor";

export interface HillshadeSettings {
  strength: number;
  direction: number;
  anchor: "map" | "viewport";
  shadowColor: string;
  /** 0–1, drawn with `shadowColor`. */
  shadowOpacity: number;
  highlightColor: string;
  /** 0–1, drawn with `highlightColor`. */
  highlightOpacity: number;
  accentColor: string;
  /** 0–1, drawn with `accentColor`. */
  accentOpacity: number;
}

/** Each hillshade colour with the opacity it is drawn at, the paint property the pair feeds and
 *  its name in the UI. */
export const HILLSHADE_COLORS = [
  {
    colorKey: "shadowColor",
    opacityKey: "shadowOpacity",
    paintProperty: "hillshade-shadow-color",
    label: "Shadow",
  },
  {
    colorKey: "highlightColor",
    opacityKey: "highlightOpacity",
    paintProperty: "hillshade-highlight-color",
    label: "Highlight",
  },
  {
    colorKey: "accentColor",
    opacityKey: "accentOpacity",
    paintProperty: "hillshade-accent-color",
    label: "Accent",
  },
] as const satisfies readonly {
  colorKey: keyof HillshadeSettings;
  opacityKey: keyof HillshadeSettings;
  paintProperty: keyof NonNullable<HillshadeLayerSpecification["paint"]>;
  label: string;
}[];

type HillshadeColorPaint = Record<
  (typeof HILLSHADE_COLORS)[number]["paintProperty"],
  string
>;

export const DEFAULT_HILLSHADE_SETTINGS: Readonly<HillshadeSettings> = {
  strength: 0.5,
  direction: 315,
  anchor: "map",
  shadowColor: "#000000",
  shadowOpacity: 1,
  highlightColor: "#ffffff",
  highlightOpacity: 1,
  accentColor: "#000000",
  accentOpacity: 1,
};

export function hillshadePaint(settings: HillshadeSettings) {
  const colors = Object.fromEntries(
    HILLSHADE_COLORS.map(({ colorKey, opacityKey, paintProperty }) => [
      paintProperty,
      toRgbaColor(
        settings[colorKey],
        settings[opacityKey],
        DEFAULT_HILLSHADE_SETTINGS[colorKey],
      ),
    ]),
  ) as HillshadeColorPaint;
  return {
    "hillshade-exaggeration": settings.strength,
    "hillshade-illumination-direction": settings.direction,
    "hillshade-illumination-anchor": settings.anchor,
    ...colors,
  } satisfies HillshadeLayerSpecification["paint"];
}
