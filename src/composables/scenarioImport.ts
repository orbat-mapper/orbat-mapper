import type { TScenario } from "@/scenariostore";
import type { FeatureCollection } from "geojson";
import type { MilXImportPlan } from "@/importexport/milx/convert";

export interface UseScenarioExportOptions {
  activeScenario: TScenario;
}

export function useScenarioImport() {
  /** Read one or more MilX layer files as a single import. */
  async function importMilxStrings(sources: string[]): Promise<MilXImportPlan> {
    const { parseMilX, convertMilX } = await import("@/importexport/milx");
    const layers = sources.flatMap((source) => parseMilX(source).layers);
    return convertMilX({ name: "MilX layers", layers });
  }

  function importGeojsonString(source: string): FeatureCollection {
    return JSON.parse(source);
  }

  function importJsonString<T>(source: string) {
    return JSON.parse(source) as T;
  }

  return { importMilxStrings, importGeojsonString, importJsonString };
}
