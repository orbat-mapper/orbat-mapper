/**
 * Control-measure kinds as command palette hits. The palette loads this module with a
 * dynamic `import()`, so the registry stays out of the palette's chunk.
 */
import fuzzysort from "fuzzysort";
import { htmlTagEscape } from "@/utils";
import {
  controlMeasureSearchMatcher,
  listControlMeasureKindOptions,
} from "@/modules/scenarioeditor/controlMeasurePicker";
import type { ControlMeasureSearchResult } from "@/components/types";

const MAX_HITS = 10;

export function searchControlMeasures(query: string): ControlMeasureSearchResult[] {
  const q = query.trim();
  const matches = controlMeasureSearchMatcher(q);
  if (!matches) return [];
  // The picker's matcher decides what is found, so the palette finds the same kinds as
  // the toolbar picker and the Control measures tab. fuzzysort only ranks the matches,
  // so the group's score compares with the palette's other groups.
  const candidates = listControlMeasureKindOptions().filter((option) =>
    matches(option.searchText),
  );
  const hits = fuzzysort.go(q, candidates, {
    keys: ["name", "searchText"],
    limit: MAX_HITS,
  });
  return hits.map((hit, index) => {
    const { obj: option, 0: nameHit } = hit;
    return {
      category: "Control measures",
      id: option.id,
      index,
      name: option.name,
      entity: option.entity,
      qualifier: option.qualifier,
      // Rendered with v-html. A match outside the name has no name highlight, so fall
      // back to the escaped name.
      highlight:
        (nameHit &&
          fuzzysort.highlight({ ...nameHit, target: htmlTagEscape(nameHit.target) })) ||
        htmlTagEscape(option.name),
      score: hit.score,
    };
  });
}
