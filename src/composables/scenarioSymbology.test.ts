import { createPinia, setActivePinia } from "pinia";
import { reactive, shallowRef } from "vue";
import { beforeEach, describe, expect, it } from "vitest";
import type { NewScenarioStore } from "@/scenariostore/newScenarioStore";
import type { SymbologyStandard } from "@/types/scenarioModels";
import { useSymbolSettingsStore } from "@/stores/settingsStore";
import { useScenarioSymbologySync } from "./scenarioSymbology";

function storeWith(symbologyStandard?: SymbologyStandard) {
  return {
    state: reactive({ info: { symbologyStandard } }),
  } as unknown as NewScenarioStore;
}

describe("useScenarioSymbologySync", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("uses the default standard before a scenario is loaded", () => {
    const settings = useSymbolSettingsStore();
    settings.symbologyStandard = "app6d";
    useScenarioSymbologySync(shallowRef({ store: {} as NewScenarioStore }));
    expect(settings.symbologyStandard).toBe("2525d");
  });

  it("follows loads and edits of the open scenario synchronously", () => {
    const settings = useSymbolSettingsStore();
    const scenario = shallowRef({ store: {} as NewScenarioStore });
    useScenarioSymbologySync(scenario);

    scenario.value = { store: storeWith("app6d") };
    expect(settings.symbologyStandard).toBe("app6d");

    scenario.value.store.state.info.symbologyStandard = "2525e";
    expect(settings.symbologyStandard).toBe("2525e");
  });

  it("falls back to 2525D when the scenario has no standard", () => {
    const settings = useSymbolSettingsStore();
    const scenario = shallowRef({ store: storeWith("app6d") });
    useScenarioSymbologySync(scenario);

    scenario.value = { store: storeWith(undefined) };
    expect(settings.symbologyStandard).toBe("2525d");
  });
});
