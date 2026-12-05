import type { OdinExport } from "@/importexport/odin/odinJson";

/** Whether parsed JSON is a force structure exported from DATE World. */
export function isOdinExport(json: unknown): json is OdinExport {
  if (typeof json !== "object" || json === null) return false;
  const o = json as Record<string, unknown>;
  return (
    Array.isArray(o.templates) &&
    typeof o.name === "string" &&
    typeof o.organization === "object" &&
    o.organization !== null &&
    ("unit_class" in o || "charlie" in o)
  );
}
