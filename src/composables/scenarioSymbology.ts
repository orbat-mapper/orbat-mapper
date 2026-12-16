import { watch, type Ref } from "vue";
import { DEFAULT_SYMBOLOGY_STANDARD } from "@/config/constants";
import type { NewScenarioStore } from "@/scenariostore/newScenarioStore";
import { useSymbolSettingsStore } from "@/stores/settingsStore";

/**
 * Keep the symbol settings' symbology standard in step with the open scenario,
 * through loads, info edits and undo. Synchronous, so symbols drawn right after
 * a load already use the scenario's standard.
 */
export function useScenarioSymbologySync(scenario: Ref<{ store: NewScenarioStore }>) {
  const symbolSettings = useSymbolSettingsStore();

  watch(
    () => scenario.value.store.state?.info.symbologyStandard,
    (standard) => {
      symbolSettings.symbologyStandard = standard || DEFAULT_SYMBOLOGY_STANDARD;
    },
    { immediate: true, flush: "sync" },
  );
}
