/**
 * What the styling UI is allowed to offer, per control-measure kind.
 *
 * ADR-0006 gates authored colours and fill patterns to **Generic Graphics kinds,
 * in the UI only**: a doctrinal kind carries its colour from its standard
 * identity, and offering a colour picker on a Phase Line invites the user to break
 * the very symbology they picked it for. The model and the resolver stay uniform —
 * `toControlMeasure` resolves `style.color` for every kind alike — so an imported
 * control measure with an authored colour on a doctrinal kind still renders with it.
 * Nothing here may ever be consulted by the store or by `toControlMeasure`.
 *
 * Stroke width follows the library's `paintsStroke`; colour and fill remain restricted by entity
 * and fill capability. Everything is derived from the library's own metadata, so
 * there is no parallel list of kinds or patterns to drift out of step with the
 * registry.
 */
import {
  CONTROL_MEASURE_METADATA,
  getDefaultOptions,
  paintsStroke,
  resolveParameterSemanticRole,
  resolveSizePair,
} from "@orbat-mapper/control-measures";
import type {
  ControlMeasureId,
  ControlMeasureKind,
  ControlMeasureStyle,
  ParamDescriptor,
  ControlMeasureSizePair,
  SizeUnit,
} from "@orbat-mapper/control-measures";
import { PREVIEW_FILL_PATTERNS } from "@orbat-mapper/control-measures/preview";
import type {
  TacticalGraphicLayerItemUpdate,
  TacticalGraphicOptions,
} from "@/types/scenarioLayerItems";
import type { NewControlMeasureDefaults } from "@/modules/scenarioeditor/controlMeasureDrawHelpers";

export type ControlMeasureFillPattern = NonNullable<ControlMeasureStyle["fillPattern"]>;

/**
 * What the styling UI emits: the item's own authoring fields, never anything derived.
 * `style` is the library's `ControlMeasureStyle` verbatim, whole — the writer replaces
 * the field rather than merging into it.
 */
export type ControlMeasureStyleUpdate = Pick<
  TacticalGraphicLayerItemUpdate,
  "style" | "standardIdentity" | "colorMode" | "status" | "options"
>;

/** The registry entity holding the kinds that carry no doctrinal colour of their own. */
export const GENERIC_GRAPHICS_ENTITY = "Generic Graphics";

export const CONTROL_MEASURE_STROKE_WIDTH_DEFAULT = 2;
export const CONTROL_MEASURE_STROKE_WIDTH_PRESETS = [
  { label: "Thin", value: 1 },
  { label: "Medium", value: CONTROL_MEASURE_STROKE_WIDTH_DEFAULT },
  { label: "Heavy", value: 4 },
] as const;

/** The registry entry for a kind, with the single `ControlMeasureId` cast in one place. */
export function metadataFor(kind: ControlMeasureKind | undefined) {
  if (kind === undefined) return undefined;
  return CONTROL_MEASURE_METADATA[kind as ControlMeasureId];
}

/**
 * What the generator actually runs with: the library's defaults for the kind, with the
 * item's authored options on top. Every surface that has to show "what the map is
 * drawing" — visibility predicates, field values, smoothing state — resolves it here.
 */
export function effectiveControlMeasureOptions(
  kind: ControlMeasureKind | undefined,
  options: TacticalGraphicOptions | undefined,
): Record<string, unknown> {
  return {
    ...(kind === undefined
      ? undefined
      : (getDefaultOptions(kind as ControlMeasureId) as Record<string, unknown>)),
    ...(options as Record<string, unknown> | undefined),
  };
}

/**
 * The doctrinal generator parameters a kind offers, already narrowed by the descriptor's
 * own `visibleWhen`. Both the amplifier panel and its empty-state check read this, so the
 * section and its "nothing here" message can never disagree.
 *
 * `includeContent` adds the content parameters that are not free text (such as an air
 * corridor's units and information box switch). The draw-defaults toolbar leaves them
 * out, since `newControlMeasureDefaults` does not carry them to the next graphic.
 */
export function doctrinalControlMeasureParams(
  kind: ControlMeasureKind | undefined,
  options: TacticalGraphicOptions | undefined,
  {
    includeText = false,
    includeContent = false,
  }: { includeText?: boolean; includeContent?: boolean } = {},
): readonly ParamDescriptor[] {
  const effective = effectiveControlMeasureOptions(kind, options);
  const shown = (metadataFor(kind)?.params ?? []).filter((parameter) => {
    const role = resolveParameterSemanticRole(parameter);
    const offered =
      role === "doctrinal"
        ? includeText || parameter.type !== "text"
        : includeContent && role === "content" && parameter.type !== "text";
    return offered && (parameter.visibleWhen?.(effective) ?? true);
  });
  return [
    ...shown.filter(({ key }) => SHOWN_FIRST.has(key)),
    ...shown.filter(({ key }) => !SHOWN_FIRST.has(key)),
  ];
}

/**
 * Parameters listed before the kind's own order: switches that turn a whole part of
 * the graphic on or off, such as an air corridor's information box. A stopgap until
 * the library orders its parameters this way itself.
 */
const SHOWN_FIRST: ReadonlySet<string> = new Set(["showInfoBox"]);

/**
 * Lengths stored in meters but shown in the unit a sibling option picks: an air
 * corridor's width (Field AM) and altitudes (Fields X, X1) are edited in the unit its
 * information box uses.
 */
const LENGTH_UNIT_OPTION: Readonly<Record<string, string>> = {
  width: "widthUnit",
  minAltitude: "altitudeUnit",
  maxAltitude: "altitudeUnit",
};

/** The unit a meter-valued number parameter is edited in, when an option picks one. */
export function parameterLengthUnit(
  parameter: ParamDescriptor,
  effective: Record<string, unknown>,
): "ft" | "m" | undefined {
  if (parameter.type !== "number" || parameter.unit !== "m") return undefined;
  const unit = effective[LENGTH_UNIT_OPTION[parameter.key] ?? ""];
  return unit === "ft" || unit === "m" ? unit : undefined;
}

/**
 * Option keys the Style tab already owns, so the extended-styling tab knows to leave them
 * alone. One list rather than a hard-coded copy on each side.
 */
export const CONTROL_MEASURE_STYLE_OWNED_OPTION_KEYS: readonly string[] = [
  "smooth",
  "smoothResolution",
  "smoothMode",
  "multilineLabel",
  // The Filled switch: the Style tab shows it for every kind with a `filled` param.
  "filled",
];

/** True for exactly the Generic Graphics kinds — the ones the UI lets you colour. */
export function isStyleableControlMeasureKind(
  kind: ControlMeasureKind | undefined,
): boolean {
  return metadataFor(kind)?.entity === GENERIC_GRAPHICS_ENTITY;
}

/**
 * Whether a fill-pattern control is meaningful.
 *
 * `paints.fill` is the library's own answer: `"user"` marks the kinds whose generator
 * leaves the pattern unset so `style.fillPattern` actually reaches the output. On
 * `"none"` and `"fixed"` the control would be inert.
 */
export function canAuthorFillPattern(kind: ControlMeasureKind | undefined): boolean {
  return isStyleableControlMeasureKind(kind) && metadataFor(kind)?.paints.fill === "user";
}

/**
 * Whether the Filled switch is meaningful: the kind declares a `filled` boolean. Every
 * `canAuthorFillPattern` kind does, and so does a kind like the Curly Bracket, whose
 * `filled` picks a tapered shape over a single stroke while its fill stays fixed.
 */
export function canFillControlMeasureKind(kind: ControlMeasureKind | undefined): boolean {
  return (
    metadataFor(kind)?.params?.some(
      (param) => param.key === "filled" && param.type === "boolean",
    ) ?? false
  );
}

/**
 * Whether the fill a fill pattern paints is currently on. A kind with a Filled switch
 * fills when it is on; Range Rings and Range Sector have no switch and fill their
 * bands unless `bands` is `"none"`. Any other kind is taken to fill.
 */
export function isControlMeasureFillOn(
  kind: ControlMeasureKind | undefined,
  options: TacticalGraphicOptions | undefined,
): boolean {
  const effective = effectiveControlMeasureOptions(kind, options);
  if (canFillControlMeasureKind(kind)) return effective.filled === true;
  const declaresBands = metadataFor(kind)?.params?.some((param) => param.key === "bands");
  return declaresBands ? effective.bands !== "none" : true;
}

/**
 * Stroke width is meaningful wherever the output paints a stroke. Some kinds turn the
 * stroke off through an option (a filled Curly Bracket), so the library answers with
 * the effective options; without `options` it answers for a fresh graphic.
 */
export function canAuthorStrokeWidth(
  kind: ControlMeasureKind | undefined,
  options?: TacticalGraphicOptions,
): boolean {
  const metadata = metadataFor(kind);
  if (!metadata) return false;
  return paintsStroke(metadata, effectiveControlMeasureOptions(kind, options));
}

/**
 * Whether a smoothing toggle is meaningful for this kind.
 *
 * Derived from the registry's own `params`, like everything else here: the 50 kinds
 * that accept a `smooth` boolean declare it, and a kind that gains or loses one needs
 * no edit on this side. `graphicKind === undefined` (the authoring defaults) is false —
 * smoothing is a per-kind generator option, not a style, so there is nothing sensible
 * to make sticky across kinds that do not all accept it.
 */
export function canSmoothControlMeasureKind(
  kind: ControlMeasureKind | undefined,
): boolean {
  return (
    metadataFor(kind)?.params?.some(
      (param) => param.key === "smooth" && param.type === "boolean",
    ) ?? false
  );
}

/** Multiline labels are available only where the registry declares the option. */
export function canUseMultilineControlMeasureLabel(
  kind: ControlMeasureKind | undefined,
): boolean {
  return (
    metadataFor(kind)?.params?.some(
      (param) => param.key === "multilineLabel" && param.type === "boolean",
    ) ?? false
  );
}

/** The available smoothing styles, when this kind supports more than one. */
export function getSmoothModeParam(kind: ControlMeasureKind | undefined) {
  return metadataFor(kind)?.params?.find(
    (param): param is Extract<ParamDescriptor, { type: "enum" }> =>
      param.key === "smoothMode" && param.type === "enum",
  );
}

/** The numeric sampling control paired with the kind's smoothing toggle. */
export function getSmoothResolutionParam(
  kind: ControlMeasureKind | undefined,
): Extract<ParamDescriptor, { type: "number" }> | undefined {
  return metadataFor(kind)?.params?.find(
    (param): param is Extract<ParamDescriptor, { type: "number" }> =>
      param.key === "smoothResolution" && param.type === "number",
  );
}

/** The authored sampling resolution, falling back to the registry's minimum. */
export function getControlMeasureSmoothResolution(
  kind: ControlMeasureKind | undefined,
  options: TacticalGraphicOptions | undefined,
): number {
  const authored = (options as Record<string, unknown> | undefined)?.smoothResolution;
  if (typeof authored === "number") return authored;
  return getSmoothResolutionParam(kind)?.min ?? 2;
}

/**
 * The effective smoothing state: the item's own option when it has authored one, and
 * otherwise the library's default for the kind — which is what the map is drawing, so
 * it is what the checkbox must show.
 */
export function isControlMeasureSmoothed(
  kind: ControlMeasureKind | undefined,
  options: TacticalGraphicOptions | undefined,
): boolean {
  return effectiveControlMeasureOptions(kind, options).smooth === true;
}

/**
 * The label-size knob for kinds that declare `capturesLabelSize`. The pair is a
 * screen/ground denomination like the other size pairs: an authored ground `labelSize`
 * (with no pixel override) keeps the metre-denominated descriptor, everything else is
 * sized in screen pixels. Kept here beside the other metadata-derived accessors so the
 * bounds are reachable and testable without mounting a component.
 */
const LABEL_SIZE_PARAMS = {
  ground: {
    key: "labelSize",
    label: "Label size",
    description: "Label text height in meters.",
    type: "number",
    min: 50,
    max: 20_000,
    step: 50,
    unit: "m",
  },
  pixels: {
    key: "labelSizePixels",
    label: "Label size",
    description: "Label text height in screen pixels.",
    type: "number",
    min: 8,
    max: 48,
    step: 1,
    unit: "px",
  },
} as const satisfies Record<string, ParamDescriptor>;

/** True when the kind sizes its label in ground metres rather than screen pixels. */
export function usesGroundLabelSize(
  options: TacticalGraphicOptions | undefined,
): boolean {
  return options?.labelSizePixels === undefined && options?.labelSize !== undefined;
}

export function getLabelSizeParam(
  kind: ControlMeasureKind | undefined,
  options: TacticalGraphicOptions | undefined,
): ParamDescriptor | undefined {
  if (!metadataFor(kind)?.capturesLabelSize) return undefined;
  const pair = metadataFor(kind)?.sizePairs?.find(
    (pair) => pair.captureOnDraw && pair.rendering === "text",
  );
  if (!pair || kind === undefined) return undefined;
  const resolved = resolveSizePair({
    kind: kind as ControlMeasureId,
    options,
    dimension: pair.id,
  });
  return sizePairParameter(
    kind,
    pair,
    resolved.status === "resolved" ? resolved.unit : pair.defaultUnit,
  );
}

/** Keep the application's label slider bounds; other dimensions use registry hints. */
export function sizePairParameter(
  kind: ControlMeasureKind,
  pair: ControlMeasureSizePair,
  unit: SizeUnit,
): ParamDescriptor {
  const key = unit === "px" ? pair.pixels : pair.meters;
  if (pair.captureOnDraw && pair.rendering === "text") {
    return {
      ...LABEL_SIZE_PARAMS[unit === "px" ? "pixels" : "ground"],
      key,
      label: pair.label,
    };
  }
  return (
    metadataFor(kind)?.params?.find((parameter) => parameter.key === key) ?? {
      key,
      label: pair.label,
      type: "number",
      unit,
      min: 1,
      step: 1,
    }
  );
}

/**
 * Restore every ground-anchored dimension to the library's intended on-screen size at
 * the current zoom. Drawing normally performs this conversion at commit; this is the
 * explicit way to re-anchor an existing graphic (or the sticky draw defaults) after
 * the author has moved to a different zoom level.
 */
export function resetControlMeasureSizesForResolution(
  kind: ControlMeasureKind | undefined,
  options: TacticalGraphicOptions | undefined,
  metersPerPixel: number | undefined,
): TacticalGraphicOptions | null {
  const metadata = metadataFor(kind);
  if (
    !metadata ||
    !Number.isFinite(metersPerPixel) ||
    !(metersPerPixel && metersPerPixel > 0)
  )
    return null;

  const defaults = getDefaultOptions(kind as ControlMeasureId) as Record<string, unknown>;
  const next = { ...options } as Record<string, unknown>;
  let reset = false;

  for (const pair of metadata.sizePairs ?? []) {
    // Reset retains the application's draw-sized pixel defaults, even when the
    // pair's un-authored editing default is meters (for example boundary).
    const defaultPixels =
      pair.defaultUnit === "px"
        ? (pair.defaultValue ?? defaults[pair.pixels])
        : defaults[pair.pixels];
    if (
      typeof defaultPixels !== "number" ||
      !Number.isFinite(defaultPixels) ||
      defaultPixels <= 0
    )
      continue;
    delete next[pair.pixels];
    next[pair.meters] = defaultPixels * metersPerPixel;
    reset = true;
  }

  if (!reset) return null;
  delete next.metersPerPixel;
  return next as TacticalGraphicOptions;
}

/** `"solid"` has no preview tile — it is the absence of a pattern, not one of them. */
export const CONTROL_MEASURE_FILL_PATTERNS: ControlMeasureFillPattern[] = [
  "solid",
  ...PREVIEW_FILL_PATTERNS.map((pattern) => pattern.id as ControlMeasureFillPattern),
];

/** `"reverse-hatch"` → `"Reverse hatch"`. Derived so a new library pattern needs no edit. */
export function fillPatternLabel(pattern: ControlMeasureFillPattern): string {
  const words = pattern.replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The session-sticky authoring defaults, narrowed to what `graphicKind` may be born
 * with.
 *
 * The gate lives here — in the authoring path — rather than in
 * `controlMeasureDrawHelpers`, which stays uniform over kinds like the rest of the
 * model. A sticky red kept for polygons must not silently repaint every phase line
 * drawn after it.
 */
export function newControlMeasureDefaults(
  defaults: NewControlMeasureDefaults,
  graphicKind: ControlMeasureKind,
): NewControlMeasureDefaults {
  const { style, options, ...hostOwned } = defaults;
  const narrowed: NewControlMeasureDefaults = { ...hostOwned };

  if (style) {
    const authored: ControlMeasureStyle = {};
    if (canAuthorStrokeWidth(graphicKind) && style.strokeWidth !== undefined) {
      authored.strokeWidth = style.strokeWidth;
    }
    if (isStyleableControlMeasureKind(graphicKind)) {
      if (style.color !== undefined) authored.color = style.color;
      if (style.fillPattern !== undefined && canAuthorFillPattern(graphicKind)) {
        authored.fillPattern = style.fillPattern;
      }
    }
    if (Object.keys(authored).length > 0) narrowed.style = authored;
  }

  if (options) {
    const authored = options as Record<string, unknown>;
    const narrowedOptions: Record<string, unknown> = {};
    if (canFillControlMeasureKind(graphicKind) && typeof authored.filled === "boolean") {
      narrowedOptions.filled = authored.filled;
    }
    if (canSmoothControlMeasureKind(graphicKind)) {
      if (typeof authored.smooth === "boolean") narrowedOptions.smooth = authored.smooth;
      if (
        getSmoothModeParam(graphicKind)?.options.some(
          ({ value }) => value === authored.smoothMode,
        )
      ) {
        narrowedOptions.smoothMode = authored.smoothMode;
      }
      if (
        getSmoothResolutionParam(graphicKind) &&
        typeof authored.smoothResolution === "number"
      ) {
        narrowedOptions.smoothResolution = authored.smoothResolution;
      }
    }

    // Doctrinal generator choices are kind-specific just like smoothing, but unlike
    // free text they belong in the compact draw palette. Derive the allow-list from
    // semantic metadata so future modifiers flow through without a host-side list.
    for (const parameter of metadataFor(graphicKind)?.params ?? []) {
      if (
        parameter.type !== "text" &&
        resolveParameterSemanticRole(parameter) === "doctrinal" &&
        authored[parameter.key] !== undefined
      ) {
        narrowedOptions[parameter.key] = authored[parameter.key];
      }
    }
    if (Object.keys(narrowedOptions).length > 0) {
      narrowed.options = narrowedOptions as TacticalGraphicOptions;
    }
  }

  return narrowed;
}
