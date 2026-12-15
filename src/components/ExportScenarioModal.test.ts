// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { defineComponent } from "vue";

import ExportScenarioModal from "@/components/ExportScenarioModal.vue";
import { activeScenarioKey } from "@/components/injects";
import { useNotifications } from "@/composables/notifications";
import type { ExportFile, Exporter } from "@/importexport/export/exporters";
import { saveBlobToLocalFile } from "@/utils/files";

const mocks = vi.hoisted(() => ({
  generate: vi.fn(),
  copy: vi.fn(),
}));

vi.mock("@/utils/files", () => ({ saveBlobToLocalFile: vi.fn() }));

vi.mock("@vueuse/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@vueuse/core")>();
  const { ref } = await import("vue");
  return {
    ...actual,
    useClipboard: () => ({ copy: mocks.copy, copied: ref(false) }),
  };
});

vi.mock("@/importexport/export/exporters", async () => {
  const { defineComponent } = await import("vue");
  const exporter: Exporter<object> = {
    id: "geojson",
    label: "GeoJSON",
    description: "Geographic JSON data",
    settingsComponent: defineComponent({ template: "<div />" }),
    defaultSettings: () => ({}),
    canCopyToClipboard: true,
    generate: (...args) => mocks.generate(...args),
  };
  return { exporters: [exporter], findExporter: () => exporter };
});

const passThrough = (name: string) =>
  defineComponent({ name, template: "<div><slot /></div>" });

const ImportStepLayoutStub = defineComponent({
  name: "ImportStepLayout",
  template: `<div><slot name="actions" /><slot name="sidebar" /><slot /></div>`,
});

const ButtonStub = defineComponent({
  props: ["type", "disabled"],
  emits: ["click"],
  template: `<button :type="type ?? 'button'" :disabled="disabled" @click="$emit('click', $event)"><slot /></button>`,
});

const file: ExportFile = {
  content: '{"type":"FeatureCollection"}',
  fileName: "scenario.json",
  mimeType: "application/json",
  extension: ".json",
};

function mountModal() {
  return mount(ExportScenarioModal, {
    props: { modelValue: true },
    global: {
      provide: { [activeScenarioKey as symbol]: {} },
      stubs: {
        NewSimpleModal: passThrough("NewSimpleModal"),
        ImportStepLayout: ImportStepLayoutStub,
        Button: ButtonStub,
        SimpleSelect: true,
        ToggleField: true,
        DialogTitle: true,
        DialogDescription: true,
      },
    },
  });
}

const button = (wrapper: ReturnType<typeof mountModal>, text: string) =>
  wrapper.findAll("button").find((b) => b.text().includes(text))!;

const notifications = () => useNotifications().notifications.value;

beforeEach(() => {
  setActivePinia(createPinia());
  localStorage.clear();
  useNotifications().clear();
  mocks.generate.mockReset().mockResolvedValue(file);
  mocks.copy.mockReset().mockResolvedValue(undefined);
  vi.mocked(saveBlobToLocalFile).mockReset().mockResolvedValue(true);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ExportScenarioModal", () => {
  it("closes and names the format by its label after a save", async () => {
    const wrapper = mountModal();

    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(wrapper.emitted("update:modelValue")).toEqual([[false]]);
    expect(notifications().map((n) => n.message)).toEqual([
      "Exported scenario as GeoJSON",
    ]);
  });

  it("stays open without a message when the save dialog is cancelled", async () => {
    vi.mocked(saveBlobToLocalFile).mockResolvedValue(false);
    const wrapper = mountModal();

    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
    expect(notifications()).toEqual([]);
  });

  it("shows an error when saving fails", async () => {
    vi.mocked(saveBlobToLocalFile).mockRejectedValue(new Error("disk full"));
    const wrapper = mountModal();

    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
    expect(notifications()).toMatchObject([
      { type: "error", message: "Could not export the scenario as GeoJSON" },
    ]);
  });

  it("disables Export and Copy while a file is being made, and makes it once", async () => {
    let finish!: (f: ExportFile) => void;
    mocks.generate.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const wrapper = mountModal();

    await wrapper.find("form").trigger("submit");
    await wrapper.find("form").trigger("submit");

    expect(button(wrapper, "Export").attributes("disabled")).toBeDefined();
    expect(button(wrapper, "Copy").attributes("disabled")).toBeDefined();
    expect(mocks.generate).toHaveBeenCalledTimes(1);

    finish(file);
    await flushPromises();

    expect(button(wrapper, "Export").attributes("disabled")).toBeUndefined();
    expect(saveBlobToLocalFile).toHaveBeenCalledTimes(1);
  });

  it("copies without a toast, but shows the export's warnings", async () => {
    mocks.generate.mockResolvedValue({ ...file, warnings: ["Used a fallback."] });
    const wrapper = mountModal();

    await button(wrapper, "Copy").trigger("click");
    await flushPromises();

    expect(mocks.copy).toHaveBeenCalledWith(file.content);
    expect(notifications()).toMatchObject([
      { type: "warning", message: "Used a fallback." },
    ]);
  });
});
