import { describe, expect, it } from "vitest";

// The scenario store has to run outside the app (scripts, tests, the scenario
// API library from ADR 0012), so it must not reach into Pinia stores.
const sources = import.meta.glob<string>(["./*.ts", "!./*.test.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
});

describe("scenario store", () => {
  it("imports no Pinia stores", () => {
    expect(Object.keys(sources)).toContain("./io.ts");
    const offending = Object.entries(sources).flatMap(([file, source]) =>
      [...source.matchAll(/^\s*(?:import|export)[^"']*?from\s+["']([^"']+)["']/gm)]
        .map((match) => match[1])
        .filter((specifier) => specifier === "pinia" || specifier.startsWith("@/stores/"))
        .map((specifier) => `${file}: ${specifier}`),
    );

    expect(offending).toEqual([]);
  });
});
