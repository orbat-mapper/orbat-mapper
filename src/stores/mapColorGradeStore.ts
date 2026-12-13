import { defineStore } from "pinia";
import { computed, shallowRef } from "vue";
import { useLocalStorage } from "@vueuse/core";
import {
  NEUTRAL_COLOR_GRADE,
  isNeutralColorGrade,
  readColorGrade,
  type ColorGrade,
} from "@/lib/colorGrade/grade";

/** What the color grade covers: the basemap only, or everything the map draws. */
export type MapColorGradeScope = "basemap" | "map";

/**
 * The Labs map color: a color grade drawn over the MapLibre map, remembered on the device. The
 * original colors are the default, so they are forgotten rather than stored.
 */
export const useMapColorGradeStore = defineStore("mapColorGrade", () => {
  const grade = useLocalStorage<ColorGrade>("mapColorGrade", NEUTRAL_COLOR_GRADE, {
    serializer: {
      read: (raw) => {
        try {
          return readColorGrade(JSON.parse(raw)) ?? NEUTRAL_COLOR_GRADE;
        } catch {
          return NEUTRAL_COLOR_GRADE;
        }
      },
      write: (value) => JSON.stringify(value),
    },
  });
  const scope = useLocalStorage<MapColorGradeScope>("mapColorGradeScope", "basemap", {
    serializer: {
      read: (raw) => (raw === "map" ? "map" : "basemap"),
      write: (value) => value,
    },
  });
  /** Held while the user compares with the original colors; never saved. */
  const comparing = shallowRef(false);

  const active = computed(() => !isNeutralColorGrade(grade.value));

  function reset() {
    grade.value = NEUTRAL_COLOR_GRADE;
  }

  return { grade, scope, comparing, active, reset };
});
