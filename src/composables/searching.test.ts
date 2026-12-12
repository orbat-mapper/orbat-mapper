import { mount } from "@vue/test-utils";
import { defineComponent, ref } from "vue";
import { describe, expect, it } from "vitest";
import { activeScenarioKey } from "@/components/injects";
import type { ControlMeasureSearchResult, UnitSearchResult } from "@/components/types";
import { useActionSearch, useScenarioSearch } from "./searching";

const SearchHarness = defineComponent({
  setup() {
    return useActionSearch();
  },
  template: "<div />",
});

describe("useActionSearch", () => {
  it("filters revert actions to match baseline availability", () => {
    const hasDistinctOpenedBaseline = ref(false);
    const hasSavedBaseline = ref(false);
    const wrapper = mount(SearchHarness, {
      global: {
        provide: {
          [activeScenarioKey as symbol]: {
            io: {
              hasDistinctOpenedBaseline,
              hasSavedBaseline,
            },
          },
        },
      },
    });

    let actions = (wrapper.vm as unknown as { searchActions: (q: string) => any[] })
      .searchActions("revert")
      .map((item) => item.action);
    expect(actions).toEqual([]);

    hasSavedBaseline.value = true;
    actions = (wrapper.vm as unknown as { searchActions: (q: string) => any[] })
      .searchActions("revert")
      .map((item) => item.action);
    expect(actions).toEqual(["revertToSaved"]);

    hasDistinctOpenedBaseline.value = true;
    actions = (wrapper.vm as unknown as { searchActions: (q: string) => any[] })
      .searchActions("revert")
      .map((item) => item.action);
    expect(actions).toEqual(["restoreOriginal", "revertToSaved"]);
  });
});

const SearchUnitsHarness = defineComponent({
  setup() {
    return useScenarioSearch();
  },
  template: "<div />",
});

function searchUnits(unitMap: Record<string, any>, query: string) {
  const wrapper = mount(SearchUnitsHarness, {
    global: {
      provide: {
        [activeScenarioKey as symbol]: {
          unitActions: {
            units: ref(Object.values(unitMap)),
            getCombinedSymbolOptions: () => ({}),
          },
          store: { state: { events: [], eventMap: {} } },
          geo: { itemsInfo: ref([]), mapLayers: ref([]) },
          helpers: { getUnitById: (id: string) => unitMap[id] },
        },
      },
    },
  });
  const { groups } = (
    wrapper.vm as unknown as {
      search: (q: string) => { groups: Map<string, UnitSearchResult[]> };
    }
  ).search(query);
  return groups.get("Units") ?? [];
}

describe("useScenarioSearch", () => {
  it("returns the symbol projected for the current scenario time", () => {
    const [hit] = searchUnits(
      {
        "unit-1": {
          id: "unit-1",
          name: "General Belgrano",
          sidc: "10031000000000000000",
          _pid: "unit-parent",
          _state: { sidc: "10031000001100000000" },
        },
        "unit-parent": {
          id: "unit-parent",
          name: "Task Group",
          sidc: "10031000000000000000",
          _state: { sidc: "10031000001200000000" },
        },
      },
      "Belgrano",
    );

    expect(hit.sidc).toBe("10031000001100000000");
    expect(hit.parent!.sidc).toBe("10031000001200000000");
  });

  it("escapes the unit name when the query only matches the short name", () => {
    const [hit] = searchUnits(
      {
        "unit-1": {
          id: "unit-1",
          name: '<img src=x onerror="alert(1)">',
          shortName: "1BN",
          sidc: "10031000000000000000",
        },
      },
      "1bn",
    );

    expect(hit.highlight).not.toContain("<");
    expect(hit.highlight).toContain("img src=x");
  });
});

describe("ranking scenario items against catalogue items", () => {
  const units = {
    "unit-1": {
      id: "unit-1",
      name: "Phase Line Recon Team",
      sidc: "10031000000000000000",
    },
    "unit-2": {
      id: "unit-2",
      name: "Phalanx Lines Battery",
      sidc: "10031000000000000000",
    },
  };

  // A catalogue entry with a short name scores better than a scenario item matching
  // just as well, because fuzzysort penalizes longer targets.
  function catalogueHit(name: string, score: number): ControlMeasureSearchResult {
    return {
      category: "Control measures",
      id: "phase-line",
      index: 0,
      name,
      entity: "Maneuver Lines",
      qualifier: "",
      highlight: name,
      score,
    };
  }

  function groupOrder(
    unitMap: Record<string, any>,
    query: string,
    catalogue: ControlMeasureSearchResult[],
  ) {
    const Harness = defineComponent({
      setup: () => useScenarioSearch(undefined, () => catalogue),
      template: "<div />",
    });
    const wrapper = mount(Harness, {
      global: {
        provide: {
          [activeScenarioKey as symbol]: {
            unitActions: {
              units: ref(Object.values(unitMap)),
              getCombinedSymbolOptions: () => ({}),
            },
            store: { state: { events: [], eventMap: {} } },
            geo: { itemsInfo: ref([]), mapLayers: ref([]) },
            helpers: { getUnitById: (id: string) => unitMap[id] },
          },
        },
      },
    });
    const { groups } = (
      wrapper.vm as unknown as {
        search: (q: string) => { groups: Map<string, unknown[]> };
      }
    ).search(query);
    return [...groups.keys()];
  }

  it("puts a well-matching scenario item before a better-scoring catalogue item", () => {
    expect(groupOrder(units, "phase line", [catalogueHit("Phase line", 0)])).toEqual([
      "Units",
      "Control measures",
    ]);
  });

  it("lets a good catalogue match beat scenario items that barely match", () => {
    const weakOnly = { "unit-2": units["unit-2"] };
    expect(groupOrder(weakOnly, "phase", [catalogueHit("Phase line", -5)])).toEqual([
      "Control measures",
      "Units",
    ]);
  });
});
