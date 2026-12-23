// @vitest-environment jsdom
import { File as NodeFile } from "node:buffer";
import { readFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { parseMilX, readMilXFile } from "../index";
import { milx } from "./milxXml";

// Older jsdom versions have no `File.text()`, so the fixtures are Node files.
const fixture = (extension: "milxly" | "milxlyz") =>
  new NodeFile(
    [readFileSync(`${import.meta.dirname}/fixtures/map-army-tactical-graphics.${extension}`)],
    `gallery.${extension}`,
  ) as unknown as File;

describe("reading MilX files", () => {
  it("reads every layer and graphic in file order, zipped and plain alike", async () => {
    const plain = await readMilXFile(fixture("milxly"));
    expect(await readMilXFile(fixture("milxlyz"))).toEqual(plain);
    expect(plain.name).toBe("gallery");
    expect(plain.layers).toHaveLength(12);
    expect(plain.layers[0]!.name).toBe("01 Tasks");
    const graphics = plain.layers.flatMap((layer) => layer.graphics);
    expect(graphics).toHaveLength(121);
    expect(graphics.find((graphic) => graphic.name.startsWith("097"))).toMatchObject({
      sidc: "GFFPACAC-------",
      locationAttributes: { Radius: 2520.00010013581 },
    });
  });

  it("skips the metadata files macOS adds to an archive", async () => {
    const archive = zipSync({
      "friend.milxly": strToU8(milx("", "Friend")),
      "__MACOSX/._friend.milxly": strToU8("metadata"),
      "hostile.milxly": strToU8(milx("", "Hostile")),
    });
    const file = new NodeFile([archive], "layers.milxlyz") as unknown as File;
    const { layers } = await readMilXFile(file);
    expect(layers.map((layer) => layer.name)).toEqual(["Friend", "Hostile"]);
  });

  it("rejects documents that are not MilX", () => {
    expect(() => parseMilX("<kml/>")).toThrow("not a MilX layer file");
    expect(() => parseMilX("{}")).toThrow("not a MilX layer file");
  });
});
