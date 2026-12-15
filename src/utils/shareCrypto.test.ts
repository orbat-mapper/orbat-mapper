import { describe, expect, it } from "vitest";
import {
  buildShareFragment,
  decryptShareBlob,
  encryptShareBlob,
  parseShareFragment,
} from "./shareCrypto";
import { isShareBlob } from "./shareFormat";
import { decryptScenario, encryptScenario } from "./crypto";
import type { Scenario } from "@/types/scenarioModels";

const scenario: Scenario = {
  type: "ORBAT-mapper",
  id: "test-id",
  name: "Test Scenario æøå 🚀",
  version: "2.1.0",
  sides: [],
  events: [],
  layerStack: [],
  layers: [],
  mapLayers: [],
};

describe("shareCrypto", () => {
  it("round-trips a scenario through the link key", async () => {
    const { blob, key } = await encryptShareBlob(scenario);
    expect(isShareBlob(blob)).toBe(true);
    expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/);
    await expect(decryptShareBlob(blob, key)).resolves.toEqual(scenario);
  });

  it("does not contain the plaintext", async () => {
    const { blob } = await encryptShareBlob(scenario);
    const text = new TextDecoder().decode(blob);
    expect(text).not.toContain("Test Scenario");
    expect(text).not.toContain("ORBAT-mapper");
  });

  it("uses a fresh key and IV for every share", async () => {
    const a = await encryptShareBlob(scenario);
    const b = await encryptShareBlob(scenario);
    expect(a.key).not.toBe(b.key);
    expect(a.blob).not.toEqual(b.blob);
  });

  it("rejects a wrong key", async () => {
    const { blob } = await encryptShareBlob(scenario);
    const other = await encryptShareBlob(scenario);
    await expect(decryptShareBlob(blob, other.key)).rejects.toThrow(/decrypt/);
  });

  it("rejects a malformed key", async () => {
    const { blob } = await encryptShareBlob(scenario);
    await expect(decryptShareBlob(blob, "short")).rejects.toThrow(/key is invalid/);
  });

  it("rejects tampered data", async () => {
    const { blob, key } = await encryptShareBlob(scenario);
    blob[blob.length - 1] ^= 0xff;
    await expect(decryptShareBlob(blob, key)).rejects.toThrow(/decrypt/);
  });

  it("rejects data without the magic prefix", async () => {
    const json = new TextEncoder().encode(JSON.stringify(scenario));
    expect(isShareBlob(json)).toBe(false);
    await expect(decryptShareBlob(json, "x")).rejects.toThrow(/recognized format/);
  });

  it("wraps a password-encrypted scenario as the inner layer", async () => {
    const inner = await encryptScenario(scenario, "pw");
    const { blob, key } = await encryptShareBlob(inner, { compress: false });
    const outer = await decryptShareBlob(blob, key);
    expect(outer).toEqual(inner);
    await expect(decryptScenario(inner, "pw")).resolves.toEqual(scenario);
  });

  it("builds and parses the share fragment", () => {
    const link = { id: "1b4e28ba-2fa1-11d2-883f-0016d3cca427", key: "abc_-123" };
    const fragment = buildShareFragment(link);
    expect(parseShareFragment(fragment)).toEqual(link);
    expect(parseShareFragment(`#${fragment}`)).toEqual(link);
    expect(parseShareFragment("#id=only")).toBeNull();
    expect(parseShareFragment("")).toBeNull();
  });
});
