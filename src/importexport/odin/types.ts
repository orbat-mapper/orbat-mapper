import type { Unit } from "@/types/scenarioModels";

export interface BuildOdinUnitsOptions {
  /** Give units that use a template the template's subordinates. Default true. */
  expandTemplates?: boolean;
  includeEquipment?: boolean;
  includePersonnel?: boolean;
}

/** A unit of an export's own structure, for previewing the import. */
export interface OdinPreviewUnit extends Unit {
  templateName?: string;
  subUnits: OdinPreviewUnit[];
}
