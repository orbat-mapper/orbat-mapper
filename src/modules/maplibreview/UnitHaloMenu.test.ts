// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { nextTick, watch } from "vue";
import UnitHaloMenu from "./UnitHaloMenu.vue";
import { useMapSettingsStore } from "@/stores/mapSettingsStore";
import { HARD_HALO_DEFAULTS } from "@/symbology/unitHalo";

const Passthrough = { template: "<div><slot /></div>" };

function mountMenu() {
  return mount(UnitHaloMenu, {
    props: { kind: "context" },
    global: {
      stubs: {
        ContextMenuSub: Passthrough,
        ContextMenuSubTrigger: Passthrough,
        ContextMenuSubContent: Passthrough,
        ContextMenuRadioGroup: Passthrough,
        ContextMenuRadioItem: Passthrough,
        ContextMenuSeparator: true,
        ContextMenuLabel: Passthrough,
      },
    },
  });
}

describe("unit halo menu", () => {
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

  it("sets the hard outline's width, color and opacity, and resets them", async () => {
    const wrapper = mountMenu();
    const settings = useMapSettingsStore();
    expect(settings.mapUnitHaloStyle).toBe("hard");
    expect(wrapper.text()).toContain("Outline settings");
    expect(wrapper.findAll('[role="slider"]')).toHaveLength(2);
    // The map rebuilds the unit images when the settings object changes, so every
    // commit must give new settings rather than change the old ones.
    const saved: unknown[] = [];
    watch(
      () => settings.mapHardHalo,
      (value) => saved.push(value),
      { flush: "sync" },
    );

    await wrapper.get('input[type="color"]').setValue("#123456");
    await wrapper.get('input[type="color"]').trigger("change");
    expect(settings.mapHardHalo.color).toBe("#123456");

    const [width, opacity] = wrapper.findAll('[role="slider"]');
    await width.trigger("keydown", { key: "ArrowRight" });
    expect(settings.mapHardHalo.width).toBe(HARD_HALO_DEFAULTS.width + 0.5);
    await opacity.trigger("keydown", { key: "ArrowLeft" });
    expect(settings.mapHardHalo.opacity).toBeCloseTo(0.95);

    await wrapper
      .findAll("button")
      .find((button) => button.text() === "Reset to defaults")!
      .trigger("click");
    expect(settings.mapHardHalo).toEqual(HARD_HALO_DEFAULTS);
    expect(saved).toHaveLength(4);
    wrapper.unmount();
  });

  it("shows the glow settings for the soft glow and none for no halo", async () => {
    const wrapper = mountMenu();
    const settings = useMapSettingsStore();
    settings.mapUnitHaloStyle = "soft";
    await nextTick();
    expect(wrapper.text()).toContain("Glow settings");
    expect(wrapper.findAll('[role="slider"]')).toHaveLength(6);
    expect(wrapper.get<HTMLInputElement>('input[type="color"]').element.value).toBe(
      settings.mapSoftHalo.color,
    );
    const before = settings.mapSoftHalo;
    await wrapper.findAll('[role="slider"]')[0].trigger("keydown", { key: "ArrowRight" });
    expect(settings.mapSoftHalo).not.toBe(before);
    expect(settings.mapSoftHalo.blur).toBe(before.blur + 1);

    settings.mapUnitHaloStyle = "none";
    await nextTick();
    expect(wrapper.find('[role="slider"]').exists()).toBe(false);
    wrapper.unmount();
  });
});
