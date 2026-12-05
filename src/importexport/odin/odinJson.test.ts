import { describe, expect, it } from "vitest";
import type { Unit } from "@/types/scenarioModels";
import { isOdinExport } from "./detect";
import { buildOdinUnits, type OdinExport, odinPreviewUnits, odinSidc } from "./odinJson";
import fixture from "./fixtures/date-world-export.json";

const data = fixture as unknown as OdinExport;

function findUnit(units: Unit[], path: string[]): Unit {
  let current: Unit | undefined;
  let level = units;
  for (const name of path) {
    current = level.find((u) => u.name === name);
    if (!current) throw new Error(`No unit ${name} in ${path.join(" / ")}`);
    level = current.subUnits ?? [];
  }
  return current!;
}

describe("isOdinExport", () => {
  it("recognises a DATE World export", () => {
    expect(isOdinExport(data)).toBe(true);
  });

  it("rejects other JSON", () => {
    expect(isOdinExport({ type: "ORBAT-mapper", sides: [] })).toBe(false);
    expect(isOdinExport({ name: "x", templates: [] })).toBe(false);
    expect(isOdinExport([])).toBe(false);
    expect(isOdinExport(null)).toBe(false);
  });
});

describe("odinPreviewUnits", () => {
  it("lists the export's own units with their templates", () => {
    const [root] = odinPreviewUnits(data);
    expect(root.name).toBe("28 MECH IFV BDE");
    expect(root.subUnits.map((u) => [u.name, u.templateName])).toEqual([
      ["28 AT BTY", "AT BTY"],
      ["28 MED CO", "MED CO"],
    ]);
    expect(root.subUnits.every((u) => u.subUnits.length === 0)).toBe(true);
  });
});

describe("buildOdinUnits", () => {
  it("expands templates into subordinate units", () => {
    const units = buildOdinUnits(data);
    const battery = findUnit(units, ["28 MECH IFV BDE", "28 AT BTY"]);
    expect(battery.subUnits!.map((u) => u.name)).toEqual([
      "HQ",
      "1 PLT",
      "2 PLT",
      "TRANS SEC",
    ]);
    expect(findUnit(units, ["28 MECH IFV BDE", "28 AT BTY", "HQ"]).subUnits).toHaveLength(
      3,
    );
  });

  it("counts towed equipment and the personnel of each vehicle with its unit", () => {
    const units = buildOdinUnits(data);
    const platoon = findUnit(units, ["28 MECH IFV BDE", "28 AT BTY", "1 PLT"]);
    expect(platoon.equipment).toEqual([
      { name: "TRK UAZ 469B WHL 35MM AGS 17", count: 1 },
      { name: "GENERIC TRL FLATBED .5T", count: 1 },
      { name: "BRDM 2 AT 5", count: 3 },
    ]);
    expect(platoon.personnel).toEqual([
      { name: "GL RFL AK74 5.45MM", count: 11 },
      { name: "GL UBGL GP30 40MM", count: 1 },
      { name: "GL RED ARROW 8 120MM", count: 1 },
      { name: "GL RPG-27 TAVOLGA 105MM", count: 3 },
    ]);
  });

  it("gives template units ids that are unique across the hierarchy", () => {
    const ids: string[] = [];
    const collect = (units: Unit[]) =>
      units.forEach((u) => {
        ids.push(u.id);
        collect(u.subUnits ?? []);
      });
    collect(buildOdinUnits(data));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("takes the symbol from the unit class and the identity from the organization", () => {
    const [root] = buildOdinUnits(data);
    // The unit class is a brigade; the unit's own code says battalion.
    expect(root.sidc).toBe("10041000181211020000");
    expect(root.sidc[3]).toBe("4"); // neutral, from standard_id N
  });

  it("leaves templates out when asked", () => {
    const [root] = buildOdinUnits(data, { expandTemplates: false });
    expect(root.subUnits!.map((u) => u.subUnits)).toEqual([[], []]);
  });

  it("leaves equipment and personnel out when asked", () => {
    const units = buildOdinUnits(data, {
      includeEquipment: false,
      includePersonnel: false,
    });
    const platoon = findUnit(units, ["28 MECH IFV BDE", "28 AT BTY", "1 PLT"]);
    expect(platoon.equipment).toBeUndefined();
    expect(platoon.personnel).toBeUndefined();
  });

  it("keeps template units that have no parent under the template's top unit", () => {
    const organization = { id: 1, name: "ORG", standard_id: "H", country_code: "XC" };
    const unitClass = { id: 1, unit_name: "INF", charlie: "SFGPUCI----E--G" };
    const templateUnit = (id: number, name: string, parent: number | null) => ({
      id,
      name,
      parent,
      template: 10,
      unit_class: unitClass,
      sort_order: id,
    });
    const exported: OdinExport = {
      id: 100,
      organization,
      name: "TOP UNIT",
      parent: null,
      template: 10,
      unit_class: unitClass,
      templates: [
        {
          id: 10,
          name: "SPT BN",
          units: [
            templateUnit(1, "SPT BN", null),
            templateUnit(2, "HQ", 1),
            templateUnit(3, "MNT CO", null),
            templateUnit(4, "1 PLT MNT", 3),
          ],
          equipment: [],
          personnel: [],
        },
      ],
    };
    const [root] = buildOdinUnits(exported);
    expect(root.subUnits!.map((u) => u.name)).toEqual(["HQ", "MNT CO"]);
    expect(findUnit([root], ["TOP UNIT", "MNT CO", "1 PLT MNT"])).toBeDefined();
  });

  it("accepts templates without equipment or personnel", () => {
    const [template] = data.templates;
    const exported: OdinExport = {
      ...data,
      templates: data.templates.map((t) =>
        t === template ? { ...t, equipment: undefined, personnel: undefined } : t,
      ),
    };
    const units = buildOdinUnits(exported);
    const top = findUnit(units, ["28 MECH IFV BDE"]).subUnits!.find(
      (u) => u.id === String(data.units!.find((x) => x.template === template.id)!.id),
    )!;
    expect(top.subUnits!.length).toBeGreaterThan(0);
    expect(top.equipment).toBeUndefined();
    expect(top.personnel).toBeUndefined();
  });
});

describe("an export that lists its units flat", () => {
  // Exports of larger force structures list every unit directly under the top
  // unit and link each one to its superior with `parent` only.
  const organization = { id: 1, name: "ORG", standard_id: "H", country_code: "XC" };
  const unitClass = { id: 1, unit_name: "INF", charlie: "SFGPUCI----E--G" };
  const unit = (id: number, name: string, parent: number, sort_order: number) => ({
    id,
    name,
    parent,
    template: null,
    unit_class: unitClass,
    sort_order,
  });
  const exported: OdinExport = {
    id: 1,
    organization,
    name: "FORCE",
    parent: 99,
    template: null,
    unit_class: unitClass,
    units: [
      unit(2, "ARMY", 1, 1),
      unit(3, "HQ ARMY", 2, 1),
      unit(4, "1 BDE", 2, 2),
      unit(5, "HQ 1 BDE", 4, 1),
      unit(6, "1 BN", 4, 3),
      unit(7, "2 BN", 4, 2),
      unit(8, "NAVY", 1, 2),
    ],
    templates: [],
  };

  const names = (units: Unit[]): unknown =>
    units.map((u) => (u.subUnits?.length ? [u.name, names(u.subUnits)] : u.name));

  it("previews units under their parents", () => {
    expect(names(odinPreviewUnits(exported))).toEqual([
      ["FORCE", [["ARMY", ["HQ ARMY", ["1 BDE", ["HQ 1 BDE", "2 BN", "1 BN"]]]], "NAVY"]],
    ]);
  });

  it("imports units under their parents", () => {
    expect(names(buildOdinUnits(exported))).toEqual([
      ["FORCE", [["ARMY", ["HQ ARMY", ["1 BDE", ["HQ 1 BDE", "2 BN", "1 BN"]]]], "NAVY"]],
    ]);
  });

  it("keeps units whose parent is not in the export under the top unit", () => {
    const orphan: OdinExport = {
      ...exported,
      units: [...exported.units!, unit(9, "LOST", 1234, 3)],
    };
    const [root] = buildOdinUnits(orphan);
    expect(root.subUnits!.map((u) => u.name)).toEqual(["ARMY", "NAVY", "LOST"]);
  });
});

describe("odinSidc", () => {
  it("falls back to the unit's own code without wildcards", () => {
    const sidc = odinSidc(
      { charlie: "S*GPUCII---F**G" },
      { id: 1, name: "X", standard_id: "H" },
    );
    expect(sidc[3]).toBe("6"); // hostile
  });
});
