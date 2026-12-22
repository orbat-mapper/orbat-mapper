// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { ref } from "vue";
import { createPinia } from "pinia";
import { describe, expect, it, vi } from "vitest";

import DrawSessionActionBar from "@/modules/scenarioeditor/DrawSessionActionBar.vue";
import { scenarioDrawKey } from "@/components/injects";
import type { DrawSessionProgress } from "@/modules/scenarioeditor/useScenarioDraw";
import { useMainToolbarStore } from "@/stores/mainToolbarStore";

function mountBar(progress: DrawSessionProgress) {
  const drawSessionProgress = ref<DrawSessionProgress | null>(progress);
  const finishDrawSession = vi.fn();
  const cancel = vi.fn();
  const snap = ref(true);
  const pinia = createPinia();
  const wrapper = mount(DrawSessionActionBar, {
    global: {
      plugins: [pinia],
      provide: {
        [scenarioDrawKey as symbol]: {
          drawSessionProgress,
          finishDrawSession,
          cancel,
          snap,
        },
      },
    },
  });
  return { wrapper, drawSessionProgress, finishDrawSession, cancel, snap };
}

describe("DrawSessionActionBar", () => {
  it("shows an unlock button only while lock mode is on", async () => {
    const { wrapper } = mountBar({
      family: "plain",
      drawType: "Point",
      pointCount: 0,
      minPoints: 1,
      canCommit: false,
    });
    expect(wrapper.find("[aria-label='Unlock tool']").exists()).toBe(false);

    const store = useMainToolbarStore();
    store.addMultiple = true;
    await wrapper.vm.$nextTick();
    await wrapper.get("[aria-label='Unlock tool']").trigger("click");
    expect(store.addMultiple).toBe(false);
  });

  it("shows accessible progress and disables Done for an incomplete draft", async () => {
    const { wrapper, finishDrawSession, cancel } = mountBar({
      family: "plain",
      drawType: "Polygon",
      pointCount: 1,
      minPoints: 3,
      canCommit: false,
    });

    const status = wrapper.get("[aria-live='polite']");
    expect(status.text()).toContain("Polygon · 1 point — add 2 more");

    const done = wrapper.get("[aria-label='Done drawing']");
    expect(done.attributes("disabled")).toBeDefined();
    await done.trigger("click");
    expect(finishDrawSession).not.toHaveBeenCalled();

    await wrapper.get("[aria-label='Cancel drawing']").trigger("click");
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("allows an empty session to be ended explicitly", async () => {
    const { wrapper, finishDrawSession } = mountBar({
      family: "plain",
      drawType: "LineString",
      pointCount: 0,
      minPoints: 2,
      canCommit: false,
    });

    expect(wrapper.text()).toContain("Line · Tap to start");
    const done = wrapper.get("[aria-label='Done drawing']");
    expect(done.attributes("disabled")).toBeUndefined();
    await done.trigger("click");
    expect(finishDrawSession).toHaveBeenCalledOnce();
  });

  it("asks for the size of a graphic whose points are all placed", () => {
    const { wrapper } = mountBar({
      family: "controlMeasure",
      graphicKind: "ellipse",
      pointCount: 1,
      minPoints: 1,
      maxPoints: 1,
      canCommit: false,
    });
    expect(wrapper.text()).toContain("Ellipse · Tap to set the size");
    expect(
      wrapper.get("[aria-label='Done drawing']").attributes("disabled"),
    ).toBeDefined();
  });

  it("keeps the replacement row at the existing toolbar footprint", () => {
    const { wrapper } = mountBar({
      family: "plain",
      drawType: "LineString",
      pointCount: 0,
      minPoints: 2,
      canCommit: false,
    });

    // Existing toolbar rows are 36px buttons plus 4px padding on each edge. This row
    // uses 44px touch targets with no vertical padding: both footprints are 44px.
    expect(wrapper.get("[aria-label='Drawing actions']").classes()).toContain("p-0");
    expect(wrapper.get("[aria-label='Cancel drawing']").classes()).toContain("size-11");
    expect(wrapper.get("[aria-label='Done drawing']").classes()).toContain("size-11");
  });

  it("keeps the sticky Snap setting available while drawing", async () => {
    const { wrapper, snap } = mountBar({
      family: "plain",
      drawType: "LineString",
      pointCount: 0,
      minPoints: 2,
      canCommit: false,
    });

    const snapButton = wrapper.get("[aria-label='Snap to grid']");
    expect(snapButton.classes()).toContain("bg-army2");
    await snapButton.trigger("click");
    expect(snap.value).toBe(false);
    expect(snapButton.classes()).not.toContain("bg-army2");
  });
});
