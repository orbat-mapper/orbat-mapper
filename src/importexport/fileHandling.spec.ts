import { strToU8, zipSync } from "fflate";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useScenarioImport } from "@/composables/scenarioImport";
import {
  clearCache,
  guessImportFormat,
  guessTextImportFormat,
  imageCache,
  releaseImageCache,
  retainImageCache,
} from "./fileHandling";
import odinExport from "./odin/fixtures/date-world-export.json";

function createMockFile(content: string, name: string, options?: FilePropertyBag) {
  const file = new File([content], name, options);
  // Mock text() method which might be missing in jsdom/node environment
  Object.defineProperty(file, "text", {
    value: () => Promise.resolve(content),
    writable: true,
  });
  return file;
}

describe("guessImportFormat", () => {
  it("detects TSV files by extension", async () => {
    const file = createMockFile("Type\tName\nUnit\tAlpha", "test.tsv", {
      type: "text/plain",
    });
    const result = await guessImportFormat(file);
    expect(result.format).toBe("tsv");
    expect(result.dataAsString).toBe("Type\tName\nUnit\tAlpha");
  });

  it("detects TSV files by mime type", async () => {
    const file = createMockFile("Type\tName\nUnit\tAlpha", "test.txt", {
      type: "text/tab-separated-values",
    });
    const result = await guessImportFormat(file);
    expect(result.format).toBe("tsv");
  });

  it("detects TSV content in .txt files", async () => {
    const file = createMockFile("Type\tName\nUnit\tAlpha", "test.txt", {
      type: "text/plain",
    });
    const result = await guessImportFormat(file);
    expect(result.format).toBe("tsv");
  });

  it("detects CSV content in .txt files", async () => {
    const file = createMockFile("Type,Name\nUnit,Alpha", "test.txt", {
      type: "text/plain",
    });
    const result = await guessImportFormat(file);
    expect(result.format).toBe("csv");
  });

  it("detects CSV files", async () => {
    const file = createMockFile("Type,Name\nUnit,Alpha", "test.csv", {
      type: "text/csv",
    });
    const result = await guessImportFormat(file);
    expect(result.format).toBe("csv");
    expect(result.dataAsString).toBe("Type,Name\nUnit,Alpha");
  });

  it("prioritizes JSON over CSV/TSV", async () => {
    const jsonContent = '{"name": "test", "value": 123}';
    const file = createMockFile(jsonContent, "test.json", {
      type: "application/json",
    });
    const result = await guessImportFormat(file);
    expect(result.isJson).toBe(true);
    expect(result.format).not.toBe("csv");
    expect(result.format).not.toBe("tsv");
  });

  it("detects GPX files by extension", async () => {
    const gpxContent = '<gpx version="1.1"><wpt lat="59.91" lon="10.75" /></gpx>';
    const file = createMockFile(gpxContent, "track.gpx", {
      type: "application/octet-stream",
    });

    const result = await guessImportFormat(file);

    expect(result.format).toBe("gpx");
    expect(result.dataAsString).toBe(gpxContent);
  });

  it("detects tab-indented MilX layer files by extension", async () => {
    const milxContent =
      "<MilXDocument_Layer>\n\t<MilXLayer>\t<Name>A</Name>\t</MilXLayer>\n</MilXDocument_Layer>";
    const file = createMockFile(milxContent, "layers.milxly");

    const result = await guessImportFormat(file);

    expect(result.format).toBe("milx");
    expect(result.dataAsString).toBe(milxContent);
  });

  it("reads every layer file of a zipped MilX archive", async () => {
    const layerFile = (name: string) =>
      strToU8(
        `<MilXDocument_Layer><MilXLayer><Name>${name}</Name><GraphicList><MilXGraphic>
        <MssStringXML>&lt;Symbol ID="SFGPUCI----D---"/&gt;</MssStringXML>
        <PointList><Point><X>10</X><Y>60</Y></Point></PointList>
        </MilXGraphic></GraphicList></MilXLayer></MilXDocument_Layer>`,
      );
    const archive = zipSync({
      "friend.milxly": layerFile("Friend"),
      "__MACOSX/._friend.milxly": strToU8("metadata"),
      "hostile.MILXLY": layerFile("Hostile"),
    });
    const file = createMockFile("", "layers.milxlyz");
    Object.defineProperty(file, "arrayBuffer", {
      value: () => Promise.resolve(archive.buffer),
    });

    const result = await guessImportFormat(file);

    expect(result.format).toBe("milx");
    const { entries } = await useScenarioImport().importMilxStrings(result.milxSources!);
    expect(entries.map((entry) => [entry.layerIndex, entry.layerName])).toEqual([
      [0, "Friend"],
      [1, "Hostile"],
    ]);
  });

  it("detects GPX files by common MIME type", async () => {
    const gpxContent = '<gpx version="1.1"><wpt lat="59.91" lon="10.75" /></gpx>';
    const file = createMockFile(gpxContent, "track", {
      type: "application/gpx+xml",
    });

    const result = await guessImportFormat(file);

    expect(result.format).toBe("gpx");
  });

  it("detects a DATE World JSON export", async () => {
    const content = JSON.stringify(odinExport);
    const file = createMockFile(content, "FS_28_MECH_IFV_BDE_20261205-060747Z.json", {
      type: "application/json",
    });

    const result = await guessImportFormat(file);

    expect(result.format).toBe("odin");
    expect(result.isJson).toBe(true);
  });

  it("leaves non-GPX XML as unknown", async () => {
    const file = createMockFile("<root><name>Not GPX</name></root>", "data.xml", {
      type: "text/xml",
    });

    const result = await guessImportFormat(file);

    expect(result.format).toBe("unknown");
  });
});

describe("guessTextImportFormat", () => {
  it("detects a pasted ORBAT Mapper scenario", () => {
    const text = JSON.stringify({ type: "ORBAT-mapper", version: "2.7.0", sides: [] });

    expect(guessTextImportFormat(text).format).toBe("orbatmapper");
  });

  it("detects pasted tab-indented MilX by its root element", () => {
    const text =
      '<?xml version="1.0" encoding="UTF-8"?>\n<MilXDocument_Layer>\n\t<MilXLayer>\t<Name>A</Name>\t</MilXLayer>\n</MilXDocument_Layer>';

    expect(guessTextImportFormat(text).format).toBe("milx");
  });

  it("detects pasted KML by its root element", () => {
    const text =
      '<kml xmlns="http://www.opengis.net/kml/2.2">\n<Placemark><Point><coordinates>10,20,0</coordinates></Point></Placemark>\n</kml>';

    expect(guessTextImportFormat(text).format).toBe("kml");
  });

  it("detects pasted GPX by its root element", () => {
    const text = '<gpx version="1.1"><wpt lat="59.91" lon="10.75" /></gpx>';

    expect(guessTextImportFormat(text).format).toBe("gpx");
  });

  it("does not read other pasted XML as delimited text", () => {
    const text = "<root>\n\t<a>1,2</a>\n\t<b>3,4</b>\n</root>";

    expect(guessTextImportFormat(text).format).toBe("unknown");
  });
});

describe("KMZ image cache cleanup", () => {
  afterEach(() => {
    clearCache();
    vi.restoreAllMocks();
  });

  it("ignores releases that do not have a matching retain", () => {
    const revokeObjectURL = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => undefined);

    imageCache.set("icon.png", "blob:icon");

    releaseImageCache();

    expect(imageCache.size).toBe(1);
    expect(revokeObjectURL).not.toHaveBeenCalled();
  });

  it("clears cached image URLs after the last active layer finishes using them", () => {
    const revokeObjectURL = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => undefined);

    imageCache.set("icon-1.png", "blob:icon-1");
    imageCache.set("icon-2.png", "blob:icon-2");

    retainImageCache();
    retainImageCache();

    releaseImageCache();
    expect(imageCache.size).toBe(2);
    expect(revokeObjectURL).not.toHaveBeenCalled();

    releaseImageCache();
    expect(imageCache.size).toBe(0);
    expect(revokeObjectURL).toHaveBeenCalledTimes(2);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:icon-1");
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:icon-2");
  });
});
