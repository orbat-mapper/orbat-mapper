import {
  type BasicUnitNode,
  type ChartUnit,
  type ConnectorOptions,
  type FontOptions,
  type GElementSelection,
  type LevelLayout,
  LevelLayouts,
  type OrbChartOptions,
  type PartialOrbChartOptions,
  type RenderedLevel,
  type RenderedUnitNode,
  type SpecificOptions,
  type SVGElementSelection,
  type UnitNodeInfo,
} from "./types";
import ms from "milsymbol";
import { sortBy } from "@/utils";
import { walkTree } from "@/modules/charteditor/orbatchart/utils";
import { resolveToeFonts } from "./toeFonts";
import { createCustomChartSymbol, findCustomSymbolId } from "./customSymbol";

// Font sizes are in pt; SVG user units are px
const PT_TO_PX = 4 / 3;

const HIGHLIGT_STYLE = `
  .o-unit:hover {
    fill: #770303;
    cursor: pointer;
    font-weight: bold;
  }

  .highlight {
    stroke: none;
    stroke-dasharray: 5, 5;
    fill: white;
    fill-opacity: 0;
  }

  .highlight:hover {
    stroke: gray;
    stroke-width: 2pt;
    fill: #ccc;
    fill-opacity: 0.1;
  }
`;

export function createChartStyle(options: OrbChartOptions) {
  return `
.o-line {
stroke-linecap: round

}

.o-label {
  text-anchor: middle;
  dominant-baseline: hanging;
}

.o-label-right {
  text-anchor: start;
  dominant-baseline: middle;
}

${HIGHLIGT_STYLE}
`;
}

function convertBasicUnitNode2UnitNodeInfo(
  basicUnitNode: BasicUnitNode,
  options: Partial<OrbChartOptions>,
): UnitNodeInfo {
  const symbolOptions = {
    size: options.symbolSize,
    outlineWidth: options.symbolOutlineWidth,
    outlineColor: options.symbolOutlineColor,
    ...basicUnitNode.unit.symbolOptions,
  };
  const { sidc } = basicUnitNode.unit;
  const customSymbolId = findCustomSymbolId(sidc, options.customSymbols);
  const symb = customSymbolId
    ? createCustomChartSymbol(customSymbolId, symbolOptions.size)
    : options.symbolGenerator
      ? options.symbolGenerator(sidc, symbolOptions)
      : new ms.Symbol(sidc, symbolOptions);

  const unitNodeInfo = basicUnitNode as UnitNodeInfo;
  unitNodeInfo.symbolBoxSize = symb.getSize();
  unitNodeInfo.anchor = symb.getAnchor();
  unitNodeInfo.octagonAnchor = symb.getOctagonAnchor();
  unitNodeInfo.symb = symb;
  unitNodeInfo.x = 0;
  unitNodeInfo.y = 0;
  unitNodeInfo.lx = 0;
  unitNodeInfo.rx = 0;
  unitNodeInfo.ly = 0;

  return unitNodeInfo;
}

export function createInitialNodeStructure(
  parentElement: SVGElementSelection | GElementSelection,
  groupedLevels: BasicUnitNode[][][],
  options: OrbChartOptions,
  specificOptions: SpecificOptions,
): RenderedLevel[] {
  const renderedLevels: RenderedLevel[] = [];
  for (const [levelNumber, currentLevel] of groupedLevels.entries()) {
    if (options.maxLevels && levelNumber >= options.maxLevels) break;
    const levelSpecificOptions = specificOptions.level?.[levelNumber] || {};
    const levelGElement = createGroupElement(
      parentElement,
      "o-level",
      `o-level-${levelNumber}`,
    );
    addFontAttributes(levelGElement, levelSpecificOptions);

    const renderedLevel: RenderedLevel = {
      groupElement: levelGElement,
      branches: [],
      options: levelSpecificOptions,
    };

    renderedLevels.push(renderedLevel);
    const levelOptions = { ...options, ...levelSpecificOptions };

    currentLevel.forEach((branch, groupIdx) => {
      const parent = branch[0].parent;
      let branchSpecificOptions = {};
      if (parent) {
        branchSpecificOptions = specificOptions.branch?.[parent.unit.id] || {};
      }
      const branchOptions = { ...levelOptions, ...branchSpecificOptions };
      const branchId = `o-branch-${parent ? parent.unit.id : 0}`;
      const branchGElement = createGroupElement(levelGElement, "o-branch", branchId);
      addFontAttributes(branchGElement, branchSpecificOptions);

      const units = branch.map((unitNode) => {
        const unitSpecificOptions = specificOptions.unit?.[unitNode.unit.id] || {};

        const unitOptions = { ...branchOptions, ...unitSpecificOptions };
        const renderedUnitNode = createUnitGroup(
          branchGElement,
          convertBasicUnitNode2UnitNodeInfo(unitNode, unitOptions),
          unitOptions,
          unitSpecificOptions,
          levelNumber,
        );
        renderedUnitNode.options = unitSpecificOptions;
        return renderedUnitNode;
      });

      renderedLevel.branches.push({
        groupElement: branchGElement,
        units,
        options: branchSpecificOptions,
        level: levelNumber,
      });
    });
  }
  return renderedLevels;
}

export function putGroupAt(
  g: GElementSelection,
  node: UnitNodeInfo,
  x: number,
  y: number,
  debug = false,
) {
  const dx = x - node.octagonAnchor.x;
  const dy = y - node.octagonAnchor.y;
  return g.attr("transform", `translate(${dx}, ${dy})`);
}

export function createGroupElement(
  parentElement: any,
  className: string,
  id = "",
): GElementSelection {
  const el = parentElement.append("g").attr("class", className);
  if (id) {
    el.attr("id", id);
  }
  return el;
}

export function drawDebugRect(groupElement: GElementSelection, fill = "#ccc") {
  if (groupElement) {
    const bbox = groupElement.node()!.getBBox();
    groupElement
      .append("rect")
      .lower()
      .classed("dbg-rect", true)
      .attr("x", bbox.x)
      .attr("y", bbox.y)
      .attr("width", bbox.width)
      .attr("height", bbox.height)
      .style("fill", fill)
      .style("fill-opacity", ".4")
      .style("stroke", "#666")
      .style("stroke-width", "1.5px");
  }
}

function drawDebugPoint(parentElement: any, x: number, y: number, fillColor = "red") {
  parentElement
    .append("circle")
    .attr("class", "dbg-point")
    .attr("cx", x)
    .attr("cy", y)
    .attr("r", 4)
    .attr("fill", fillColor);
}

export function createUnitGroup(
  parentElement: GElementSelection,
  unitNode: UnitNodeInfo,
  options: OrbChartOptions,
  specificOptions: PartialOrbChartOptions,
  level: number,
): RenderedUnitNode {
  const g = createGroupElement(parentElement, "o-unit");
  // A unit's own font options go on its group, so the personnel and equipment lines
  // inherit them like the label does.
  addFontAttributes(g, specificOptions);
  const unitLabel = options.useShortName
    ? unitNode.unit.shortName || unitNode.unit.name
    : unitNode.unit.name;
  const isLastLevel = level === options.maxLevels - 1;

  g.append("g").html(unitNode.symb.asSVG());
  let x = unitNode.octagonAnchor.x;
  let y = unitNode.symbolBoxSize.height;
  let dy = `${options.labelOffset}pt`;
  let dx = "0";
  let classes = "o-label";
  // Reads x, y offsets and classes at call time, after label placement is applied
  const addText = (textY: number, content: string) =>
    g
      .append("text")
      .attr("x", x)
      .attr("dx", dx)
      .attr("dy", dy)
      .attr("y", textY)
      .attr("class", classes)
      .text(content);
  if (!options.hideLabel) {
    if (options.labelPlacement === "right") {
      y = unitNode.octagonAnchor.y;
      x = x + unitNode.symbolBoxSize.width / 2;
      dx = `${options.labelOffset}pt`;
      dy = "0";
      classes = "o-label-right";
    }
    addText(y, unitLabel);
  }

  if (options.showPersonnel || options.showEquipment) {
    const { aggregatedPersonnel, aggregatedEquipment } = aggregateData(unitNode.unit);
    const toeFonts = resolveToeFonts(options);
    const labelLineHeight = options.fontSize * PT_TO_PX * 1.5;
    const personnelLineHeight = toeFonts.personnel.fontSize * PT_TO_PX * 1.5;
    const equipmentLineHeight = toeFonts.equipment.fontSize * PT_TO_PX * 1.4;

    let nextLineOffset = labelLineHeight;
    if (options.showPersonnel && aggregatedPersonnel.length) {
      const sum = aggregatedPersonnel.reduce((acc, p) => acc + p.count, 0);
      const label = aggregatedPersonnel.map((p) => `${p.count}`).join("/");
      y += nextLineOffset;
      nextLineOffset = personnelLineHeight;
      addFontAttributes(addText(y, `${label}  (${sum})`), toeFonts.personnel);
    }

    if (options.showEquipment && (isLastLevel || !unitNode.unit.subUnits?.length)) {
      y += nextLineOffset;
      aggregatedEquipment.forEach((e, idx) => {
        addFontAttributes(
          addText(y + idx * equipmentLineHeight, `${e.count} x ${e.name}`),
          toeFonts.equipment,
        );
      });
    }
  }

  if (options.onClick) {
    g.on("click", (e) => {
      // @ts-ignore
      options.onClick(unitNode);
    });
  }

  if (options.debug) {
    drawDebugRect(g);
  }

  const renderedUnitNode = unitNode as RenderedUnitNode;
  renderedUnitNode.groupElement = g;
  renderedUnitNode.boundingBox = g.node()!.getBBox();
  renderedUnitNode.level = level;

  return renderedUnitNode;
}

function aggregateData(unit: ChartUnit) {
  const aggEquipment: Record<string, number> = {};
  const aggPersonnel: Record<string, number> = {};
  walkTree(unit, (unit) => {
    unit.equipment?.forEach((e) => {
      aggEquipment[e.name] = (aggEquipment[e.name] ?? 0) + e.count;
    });
    unit.personnel?.forEach((p) => {
      aggPersonnel[p.name] = (aggPersonnel[p.name] ?? 0) + p.count;
    });
  });
  const aggregatedEquipment = sortBy(
    Object.entries(aggEquipment).map(([name, count]) => ({
      name,
      count,
    })),
    "name",
  );
  const aggregatedPersonnel = sortBy(
    Object.entries(aggPersonnel).map(([name, count]) => ({
      name,
      count,
    })),
    "name",
  );

  return { aggregatedEquipment, aggregatedPersonnel };
}

/**
 * Top left corner of the unit's bounding box (including label) in chart coordinates.
 * The bounding box is relative to the symbol's octagon anchor, which sits at (x, y).
 */
export function getUnitBoxOrigin(unitNode: RenderedUnitNode) {
  return {
    x: unitNode.x - unitNode.octagonAnchor.x + unitNode.boundingBox.x,
    y: unitNode.y - unitNode.octagonAnchor.y + unitNode.boundingBox.y,
  };
}

export function calculateAnchorPoints(unitNode: RenderedUnitNode) {
  const { x, y } = unitNode;
  const { x: boxLeft, y: boxTop } = getUnitBoxOrigin(unitNode);
  unitNode.ly = boxTop + unitNode.boundingBox.height;
  unitNode.lx = boxLeft;
  unitNode.rx = boxLeft + unitNode.boundingBox.width;
  // Todo: should use octagon width instead
  unitNode.lsx = x - unitNode.symbolBoxSize.width / 2;
  unitNode.rsx = x + unitNode.symbolBoxSize.width / 2;
}

export function drawDebugAnchors(
  svg: SVGElementSelection | GElementSelection,
  unitNode: RenderedUnitNode,
) {
  drawDebugPoint(svg, unitNode.x, unitNode.y);
  drawDebugPoint(svg, unitNode.x, unitNode.ly);
  drawDebugPoint(svg, unitNode.lx, unitNode.y);
  drawDebugPoint(svg, unitNode.rx, unitNode.y);
  drawDebugPoint(svg, unitNode.rsx, unitNode.y);
  drawDebugPoint(svg, unitNode.lsx, unitNode.y);
}

export function drawUnitBranchConnectorPath(
  g: GElementSelection,
  unit: UnitNodeInfo,
  options: any,
) {
  const { x, y } = unit;
  if (unit.parent) {
    const dy = y - (y - unit.parent.y) / 2;
    const d = `M ${x}, ${y - unit.octagonAnchor.y - options.connectorOffset} V ${dy}`;
    g.append("path").attr("d", d).classed("o-line", true);
  }
}

export function drawUnitLevelConnectorPath(
  g: GElementSelection,
  unitBranch: RenderedUnitNode[],
  options: OrbChartOptions,
) {
  const firstUnitInGroup = unitBranch[0];
  const parentUnit = firstUnitInGroup.parent;
  if (!parentUnit) return;
  const lastUnitInGroup = unitBranch[unitBranch.length - 1];

  const dy = firstUnitInGroup.y - (firstUnitInGroup.y - parentUnit.y) / 2;
  const d1 = `M ${parentUnit.x}, ${parentUnit.ly + options.connectorOffset} V ${dy}`;
  g.append("path").attr("d", d1).classed("o-line", true);
  const d = `M ${firstUnitInGroup.x}, ${dy}
  H ${Math.max(lastUnitInGroup.x, parentUnit.x)}`;
  g.append("path").attr("d", d).classed("o-line", true);
}

/** Whether a tree unit sits to the right of its parent's connector trunk. */
export function isPlacedRight(layout: LevelLayout, index: number) {
  return (
    layout === LevelLayouts.TreeRight || (layout === LevelLayouts.Tree && index % 2 > 0)
  );
}

export function drawUnitBranchTreeLeftRightConnectorPath(
  g: GElementSelection,
  unitBranch: RenderedUnitNode[],
  levelLayout: LevelLayout,
  options: OrbChartOptions,
) {
  const lastUnitInGroup = unitBranch[unitBranch.length - 1];
  const parentUnit = lastUnitInGroup.parent as RenderedUnitNode;
  if (!parentUnit) return;

  const d1 = `M ${parentUnit.x}, ${parentUnit.ly + options.connectorOffset} V ${
    lastUnitInGroup.y
  }`;
  g.append("path").attr("d", d1).classed("o-line", true);

  for (const [yIdx, unit] of unitBranch.entries()) {
    const startX = isPlacedRight(levelLayout, yIdx)
      ? unit.lsx - options.connectorOffset
      : unit.rsx + options.connectorOffset;
    g.append("path")
      .attr("d", `M ${startX}, ${unit.y}  H ${parentUnit.x}`)
      .classed("o-line", true);
  }
}

export function addFontAttributes<
  T extends { attr(name: string, value: string | number): unknown },
>(element: T, options: Partial<FontOptions>): T {
  const { fontSize, fontWeight, fontStyle, fontColor } = options;
  if (fontSize) element.attr("font-size", `${fontSize}pt`);
  if (fontWeight) element.attr("font-weight", fontWeight);
  if (fontStyle) element.attr("font-style", fontStyle);
  if (fontColor) element.attr("fill", fontColor);
  return element;
}

export function addConnectorAttributes(
  group: GElementSelection,
  options: Partial<ConnectorOptions>,
) {
  const { lineColor, lineWidth } = options;
  lineColor && group.attr("stroke", lineColor);
  lineWidth && group.attr("stroke-width", `${lineWidth}pt`);
}
