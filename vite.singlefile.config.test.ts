import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { inlineMaplibreWorkerInBundle } from "./scripts/inlineMaplibreWorker.ts";
import { standaloneModuleId } from "./scripts/standaloneModuleId.ts";

describe("inlineMaplibreWorkerInBundle", () => {
  it("replaces the emitted worker path with a classic-worker data URL", () => {
    const bundle = {
      "index.js": {
        type: "chunk" as const,
        code: "const workerUrl=`./maplibre-gl-worker-abc.js`;setWorkerUrl(workerUrl);",
      },
      "maplibre-gl-worker-abc.js": {
        type: "asset" as const,
        source: 'self.postMessage("ready");',
      },
    };

    inlineMaplibreWorkerInBundle(bundle);

    expect(bundle["index.js"].code).toContain(
      '"data:text/javascript;charset=utf-8,"+encodeURIComponent("self.postMessage(\\"ready\\");")+"%0A//.cjs"',
    );
    expect(bundle).not.toHaveProperty("maplibre-gl-worker-abc.js");
  });

  it("inserts worker code that contains replacement patterns verbatim", () => {
    // MapLibre 6.19+ ships a worker whose minified code contains "$`". As a replacement string,
    // "$`" means "the text before the match", which would splice the chunk into itself.
    const workerCode = "a=$`x`;b=$'y';c=$&;";
    const bundle = {
      "index.js": {
        type: "chunk" as const,
        code: "before;const workerUrl=`./maplibre-gl-worker-abc.js`;after",
      },
      "maplibre-gl-worker-abc.js": {
        type: "asset" as const,
        source: workerCode,
      },
    };

    inlineMaplibreWorkerInBundle(bundle);

    expect(bundle["index.js"].code).toBe(
      `before;const workerUrl="data:text/javascript;charset=utf-8,"+encodeURIComponent(${JSON.stringify(workerCode)})+"%0A//.cjs";after`,
    );
  });
});

describe("standaloneModuleId", () => {
  it("matches a Vite resolved id on Windows and on POSIX", () => {
    const filesystemPath = resolve("src/router/history.ts");
    const repoRoot = pathToFileURL(resolve("package.json")).href;
    expect(standaloneModuleId("src/router/history.ts", repoRoot)).toBe(
      filesystemPath.replaceAll("\\", "/"),
    );
  });
});