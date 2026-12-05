/**
 * Import force structures exported as JSON from DATE World
 * (https://odin.tradoc.army.mil/DATEWORLD).
 *
 * An export holds one top unit with its subordinate units nested in `units`.
 * A unit that refers to a template gets its own subordinates, equipment and
 * personnel from that template, which the export lists in `templates`.
 */

import { convertLetterSidc2NumberSidc } from "@orbat-mapper/convert-symbology";
import type { Unit } from "@/types/scenarioModels";
import { groupBy } from "@/utils";
import type { BuildOdinUnitsOptions, OdinPreviewUnit } from "@/importexport/odin/types";

export interface OdinOrganization {
  id: number;
  name: string;
  country_code?: string;
  standard_id?: string;
}

export interface OdinUnitClass {
  id: number;
  unit_name: string;
  charlie: string;
}

export interface OdinEchelon {
  id: number;
  name: string;
}

interface OdinBaseUnit {
  id: number;
  organization?: OdinOrganization;
  name: string;
  parent: number | null;
  template: number | null;
  uic?: string;
  echelon?: OdinEchelon;
  unit_class?: OdinUnitClass;
  charlie?: string;
  sort_order?: number;
}

export interface OdinUnit extends OdinBaseUnit {
  template_name?: string;
  units?: OdinUnit[];
}

export interface OdinEquipment {
  id: number;
  unit: number;
  /** The equipment that tows or carries this item, if any. */
  parent: number | null;
  /** E: equipment, W: towed, M: mounted */
  type: string;
  sort_order?: number;
  dis_name: string;
}

export interface OdinPersonnel {
  id: number;
  unit: number;
  equipment: number | null;
  /** C: crew, P: passenger */
  type: string;
  sort_order?: number;
  billet?: { id: number; name: string } | null;
  dis_name: string;
}

export interface OdinTemplate {
  id: number;
  name: string;
  units: OdinBaseUnit[];
  /** Missing in some templates, such as naval squadrons without personnel. */
  equipment?: OdinEquipment[];
  personnel?: OdinPersonnel[];
}

export interface OdinExport extends OdinUnit {
  templates: OdinTemplate[];
}

/**
 * The subordinates of each of the export's own units.
 *
 * Exports of larger force structures list every unit directly in the top
 * unit's `units` and link each one to its superior with `parent` only, so the
 * hierarchy comes from the parent links rather than from the nesting. A unit
 * whose parent is not in the export goes under the top unit.
 */
function ownSubordinates(data: OdinExport): (unit: OdinUnit) => OdinUnit[] {
  const all: OdinUnit[] = [];
  const collect = (units: OdinUnit[] = []) =>
    units.forEach((u) => {
      all.push(u);
      collect(u.units);
    });
  collect(data.units);
  const ids = new Set([data.id, ...all.map((u) => u.id)]);
  const childMap = new Map<number, OdinUnit[]>();
  for (const unit of bySortOrder(all)) {
    const parent =
      unit.parent !== null && unit.parent !== unit.id && ids.has(unit.parent)
        ? unit.parent
        : data.id;
    const siblings = childMap.get(parent);
    if (siblings) siblings.push(unit);
    else childMap.set(parent, [unit]);
  }
  return (unit) => childMap.get(unit.id) ?? [];
}

/** The export's own unit structure, without expanding templates. */
export function odinPreviewUnits(data: OdinExport): OdinPreviewUnit[] {
  const templates = new Map(data.templates.map((t) => [t.id, t]));
  const subordinates = ownSubordinates(data);
  function convert(unit: OdinUnit): OdinPreviewUnit {
    return {
      id: String(unit.id),
      name: unitName(unit),
      sidc: odinSidc(unit, data.organization),
      templateName:
        (unit.template !== null ? templates.get(unit.template)?.name : undefined) ??
        unit.template_name,
      subUnits: subordinates(unit).map(convert),
    };
  }
  return [convert(data)];
}

/** Convert an export into a unit hierarchy ready to add to a scenario. */
export function buildOdinUnits(
  data: OdinExport,
  options: BuildOdinUnitsOptions = {},
): Unit[] {
  const expandTemplates = options.expandTemplates ?? true;
  const subordinates = ownSubordinates(data);
  const templates = new Map(
    data.templates.map((t) => [
      t.id,
      new TemplateIndex(t, {
        includeEquipment: options.includeEquipment ?? true,
        includePersonnel: options.includePersonnel ?? true,
      }),
    ]),
  );

  function fromTemplateUnit(
    template: TemplateIndex,
    unit: OdinBaseUnit,
    idPrefix: string,
  ): Unit {
    return {
      id: `${idPrefix}-${unit.id}`,
      name: unitName(unit),
      sidc: odinSidc(unit, data.organization),
      ...template.resources(unit.id),
      subUnits: template
        .children(unit.id)
        .map((child) => fromTemplateUnit(template, child, idPrefix)),
    };
  }

  function convert(unit: OdinUnit): Unit {
    const id = String(unit.id);
    const result: Unit = {
      id,
      name: unitName(unit),
      sidc: odinSidc(unit, data.organization),
      subUnits: subordinates(unit).map(convert),
    };
    const template =
      expandTemplates && unit.template !== null
        ? templates.get(unit.template)
        : undefined;
    if (!template?.top || result.subUnits!.length) return result;
    // The template's top unit stands for the unit itself.
    const { equipment, personnel, subUnits } = fromTemplateUnit(
      template,
      template.top,
      id,
    );
    return { ...result, equipment, personnel, subUnits };
  }

  return [convert(data)];
}

type UnitResources = Pick<Unit, "equipment" | "personnel">;

class TemplateIndex {
  /** The template's top unit, which stands for the unit that uses the template. */
  readonly top: OdinBaseUnit | undefined;
  private childMap: Map<number, OdinBaseUnit[]>;
  private equipmentByUnit: Map<number, OdinEquipment[]>;
  private personnelByUnit: Map<number, OdinPersonnel[]>;

  constructor(
    template: OdinTemplate,
    private options: { includeEquipment: boolean; includePersonnel: boolean },
  ) {
    const unitIds = new Set(template.units.map((u) => u.id));
    const units = bySortOrder(template.units);
    this.top = units.find((u) => u.parent === null || !unitIds.has(u.parent));
    // Some templates have more than one unit without a parent, such as a
    // maintenance company in a support battalion. They all go under the top
    // unit so that no units are lost.
    this.childMap = new Map();
    for (const unit of units) {
      if (!this.top || unit === this.top) continue;
      const parent =
        unit.parent !== null && unitIds.has(unit.parent) ? unit.parent : this.top.id;
      const siblings = this.childMap.get(parent);
      if (siblings) siblings.push(unit);
      else this.childMap.set(parent, [unit]);
    }
    this.equipmentByUnit = groupBy(bySortOrder(template.equipment ?? []), "unit");
    this.personnelByUnit = groupBy(bySortOrder(template.personnel ?? []), "unit");
  }

  children(unitId: number): OdinBaseUnit[] {
    return this.childMap.get(unitId) ?? [];
  }

  resources(unitId: number): UnitResources {
    const result: UnitResources = {};
    if (this.options.includeEquipment) {
      result.equipment = countByName(this.equipmentByUnit.get(unitId));
    }
    if (this.options.includePersonnel) {
      result.personnel = countByName(this.personnelByUnit.get(unitId));
    }
    return result;
  }
}

/**
 * The unit's letter SIDC as a number SIDC.
 *
 * The unit class holds the symbol code. The unit's own `charlie` has wildcards
 * and sometimes a different echelon, so it is only a fallback. The organization
 * supplies the standard identity and the country.
 */
export function odinSidc(
  unit: Pick<OdinBaseUnit, "unit_class" | "charlie" | "organization">,
  fallbackOrganization?: OdinOrganization,
): string {
  const organization = unit.organization ?? fallbackOrganization;
  const source = (unit.unit_class?.charlie || unit.charlie || "SUGPU----------").replace(
    /\*/g,
    "-",
  );
  const chars = source.padEnd(15, "-").slice(0, 15).split("");
  const standardIdentity = organization?.standard_id;
  if (standardIdentity && standardIdentity.length === 1) chars[1] = standardIdentity;
  const country = organization?.country_code;
  if (country && country.length === 2) {
    chars[12] = country[0];
    chars[13] = country[1];
  }
  return convertLetterSidc2NumberSidc(chars.join("")).sidc;
}

function unitName(unit: { name?: string | null }): string {
  return unit.name?.trim() || "No name";
}

function countByName(
  items: { dis_name: string }[] = [],
): { name: string; count: number }[] | undefined {
  if (!items.length) return undefined;
  const counts = new Map<string, number>();
  for (const item of items) {
    const name = item.dis_name?.trim() || "Unknown";
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, count]) => ({ name, count }));
}

function bySortOrder<T extends { sort_order?: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
}
