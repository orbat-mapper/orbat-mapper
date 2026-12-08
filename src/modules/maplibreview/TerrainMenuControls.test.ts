// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { nextTick } from "vue";
import HillshadeSettingsControl from "./HillshadeSettingsControl.vue";
import TerrainExaggerationControl from "./TerrainExaggerationControl.vue";
import { useTerrainStore } from "@/stores/terrainStore";

describe("terrain menu controls", () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows the exaggeration slider only with terrain on and keeps its keys from the menu", async () => {
    const wrapper = mount(TerrainExaggerationControl);
    const settings = useTerrainStore();
    expect(wrapper.find('[role="slider"]').exists()).toBe(false);
    settings.terrainEnabled = true;
    await nextTick();
    const slider = wrapper.get('[role="slider"]');
    expect(slider.attributes("aria-labelledby")).toBeTruthy();
    const menuKeydown = vi.fn();
    wrapper.element.parentElement?.addEventListener("keydown", menuKeydown);
    await slider.trigger("keydown", { key: "ArrowRight" });
    expect(settings.exaggeration).toBe(1.25);
    expect(menuKeydown).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("edits hillshade settings and follows the basemap again", async () => {
    const wrapper = mount(HillshadeSettingsControl);
    const settings = useTerrainStore();
    await wrapper.findAll('[role="slider"]')[0].trigger("keydown", { key: "ArrowRight" });
    expect(settings.hillshadeSettings.strength).toBeCloseTo(0.55);
    await wrapper.find('input[type="color"]').setValue("#123456");
    expect(settings.hillshadeSettings.shadowColor).toBe("#123456");
    await wrapper
      .findAll("button")
      .find((button) => button.text() === "Viewport")!
      .trigger("click");
    expect(settings.hillshadeSettings.anchor).toBe("viewport");
    // Strength, direction, then an opacity after each colour: shadow opacity is the third.
    await wrapper.findAll('[role="slider"]')[2].trigger("keydown", { key: "ArrowLeft" });
    expect(settings.hillshadeSettings.shadowOpacity).toBeCloseTo(0.99);
    expect(settings.hillshadeLook).not.toBe("basemap");
    await wrapper
      .findAll("button")
      .find((button) => button.text() === "Use basemap look")!
      .trigger("click");
    expect(settings.hillshadeLook).toBe("basemap");
    expect(settings.hillshadeSettings).toEqual({
      strength: 0.5,
      direction: 315,
      anchor: "map",
      shadowColor: "#000000",
      shadowOpacity: 1,
      highlightColor: "#ffffff",
      highlightOpacity: 1,
      accentColor: "#000000",
      accentOpacity: 1,
    });
    wrapper.unmount();
  });
});
