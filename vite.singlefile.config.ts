import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig, normalizePath, type Plugin } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import baseConfig from "./vite.config.ts";
import { inlineMaplibreWorkerInBundle } from "./scripts/inlineMaplibreWorker.ts";

// Absolute path of a repo file, with the forward slashes that Vite uses in module ids. On Windows
// `fileURLToPath` returns backslashes, thus its result alone never equals a resolved id.
const repoPath = (path: string) =>
  normalizePath(fileURLToPath(new URL(path, import.meta.url)));

// A component that renders nothing. It accepts any props and any slots, thus it can stand in for
// any component in the table below.
const NOTHING = `import { defineComponent } from "vue";
export default defineComponent({ name: "OmittedInStandalone", render: () => null });`;

/**
 * What the standalone build puts in place of a module of the app.
 *
 * This is the whole of the Level 3 adaptation. The app itself has no knowledge of which build it
 * is in and does not test `location.protocol` anywhere: each difference is one module here, whose
 * doc comment in `src/` says what the standalone build does instead.
 *
 * A module named here that no longer exists, or that the build does not replace, fails the build,
 * thus a rename or a path mismatch cannot quietly bring the original back.
 */
const STANDALONE_MODULES: Record<string, string> = {
  // The demo scenarios are JSON files and photographs on the server. Neither the cards nor the
  // text above them can work without it.
  "src/views/DemoScenarioCards.vue": NOTHING,
  "src/views/DemoScenarioNotice.vue": NOTHING,
  // The section holds one illustration from `public/images/`, which a file:// page cannot read.
  "src/views/LandingPageLinks.vue": NOTHING,
  // No server resolves /scenario/<id>, thus navigation lives in the hash.
  "src/router/history.ts": `import { createWebHashHistory } from "vue-router";
export function createAppHistory() {
  return createWebHashHistory();
}`,
  // No place search and no online elevation data (both are services on the internet), and no
  // persisted file handles (an opaque origin has no IndexedDB and no working file picker).
  "src/utils/runtimeEnvironment.ts": `export const isGeoSearchAvailable = false;
export const canPersistFileHandles = false;
export const canReadHostedConfig = false;
export const isOnlineElevationAvailable = false;`,
};

function replaceStandaloneModules(): Plugin {
  const virtualPrefix = "\0standalone:";
  const byAbsolutePath = new Map(
    Object.entries(STANDALONE_MODULES).map(([path, code]) => [
      repoPath(`./${path}`),
      code,
    ]),
  );
  const replaced = new Set<string>();

  return {
    name: "singlefile-standalone-modules",
    enforce: "pre",
    buildStart() {
      replaced.clear();
      for (const path of Object.keys(STANDALONE_MODULES)) {
        if (existsSync(repoPath(`./${path}`))) continue;
        this.error(
          `${path} is listed in STANDALONE_MODULES but does not exist.\n` +
            "Update vite.singlefile.config.ts — a module the standalone build replaces was moved or removed.",
        );
      }
    },
    async resolveId(source, importer, options) {
      if (source.startsWith(virtualPrefix)) return source;
      const resolved = await this.resolve(source, importer, {
        ...options,
        skipSelf: true,
      });
      const resolvedId = resolved ? normalizePath(resolved.id) : null;
      if (!resolvedId || !byAbsolutePath.has(resolvedId)) return null;
      // Keep the extension: `.vue` files are resolved as components by the rest of the pipeline.
      return `${virtualPrefix}${resolvedId}`;
    },
    load(id) {
      if (!id.startsWith(virtualPrefix)) return null;
      const path = id.slice(virtualPrefix.length);
      const code = byAbsolutePath.get(path);
      if (code === undefined) return null;
      replaced.add(path);
      return code;
    },
    buildEnd(error) {
      if (error) return;
      const missed = Object.keys(STANDALONE_MODULES).filter(
        (path) => !replaced.has(repoPath(`./${path}`)),
      );
      if (missed.length === 0) return;
      this.error(
        `The standalone build did not replace: ${missed.join(", ")}.\n` +
          "Either nothing imports the module any more, or its resolved id does not match its path " +
          "in STANDALONE_MODULES (vite.singlefile.config.ts).",
      );
    },
  };
}

const MIME_TYPES: Record<string, string> = {
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

/**
 * Puts every file of `public/` that `index.html` refers to into the HTML as a data URL.
 *
 * The hosted build keeps such files at the site root, where they are cacheable. A file:// page has
 * no site root, thus the standalone build carries them. Today this is the favicon alone, but the
 * rule holds for whatever `index.html` adds later.
 */
function inlinePublicAssets(): Plugin {
  const ROOT_URL = /(\s(?:src|href))="(\/[^"]*)"/g;

  return {
    name: "singlefile-inline-public-assets",
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        return html.replace(ROOT_URL, (match, attribute: string, url: string) => {
          const path = repoPath(`./public${url}`);
          const mimeType = MIME_TYPES[extname(url).toLowerCase()];
          if (!existsSync(path) || !mimeType) return match;
          const base64 = readFileSync(path).toString("base64");
          return `${attribute}="data:${mimeType};base64,${base64}"`;
        });
      },
    },
  };
}

/**
 * Replaces Vite's emitted MapLibre worker URL with a Blob URL backed by the
 * bundled worker source. `?worker&inline&url` cannot be used here: Vite exports
 * a worker constructor for that query, while MapLibre's setWorkerUrl requires
 * an actual string URL.
 */
function inlineMaplibreWorker(): Plugin {
  return {
    name: "singlefile-inline-maplibre-worker",
    generateBundle(_options, bundle) {
      inlineMaplibreWorkerInBundle(bundle);
    },
  };
}

/**
 * Fails the build unless the output is one file that needs nothing else.
 *
 * This is the promise of Level 3, stated once and checked against the artifact, rather than
 * inferred from the plugins that are meant to produce it. Anything the bundler emits beside the
 * HTML, and any address in the HTML that is not data:, a fragment or a remote page, breaks it.
 */
function assertSelfContained(): Plugin {
  const SUBRESOURCE = /\s(?:src|href)="([^"]*)"/g;
  const ALLOWED = /^(data:|#|https?:\/\/|mailto:)/;

  return {
    name: "singlefile-assert-self-contained",
    enforce: "post",
    // vite-plugin-singlefile inlines in a post-ordered generateBundle. Being post-ordered too and
    // listed after it, this check runs once the inlining is done.
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        const emitted = Object.keys(bundle);
        if (emitted.length !== 1 || emitted[0] !== "index.html") {
          this.error(
            `The standalone build emitted ${emitted.length} files: ${emitted.join(", ")}.\n` +
              "The deliverable is index.html alone.",
          );
        }
        const html = bundle["index.html"];
        if (html?.type !== "asset") return;
        const source = String(html.source);
        const external = [...source.matchAll(SUBRESOURCE)]
          .map((match) => match[1])
          .filter((url) => !ALLOWED.test(url))
          // Attributes written by the app at runtime hold a template, not an address.
          .filter((url) => !url.includes("${") && !url.includes("`"));
        if (external.length > 0) {
          this.error(
            `The standalone build refers to files it does not contain: ${[...new Set(external)].join(", ")}.\n` +
              "A file:// page cannot read them.",
          );
        }
      },
    },
  };
}

// Level 3 (standalone file) packaging: the normal build, inlined into one HTML file that runs from
// file://. It bundles no tiles, fonts or scenarios. The MapLibre worker is emitted by Vite and
// folded back into the HTML as a classic-worker Blob URL.
export default mergeConfig(
  baseConfig,
  defineConfig({
    base: "./",
    plugins: [
      replaceStandaloneModules(),
      inlinePublicAssets(),
      inlineMaplibreWorker(),
      viteSingleFile(),
      assertSelfContained(),
    ],
    build: {
      outDir: "dist-singlefile",
      // The deliverable is the HTML file alone. Nothing in public/ can be read from a file://
      // origin anyway, thus copying it only makes a directory to carry.
      copyPublicDir: false,
    },
  }),
);
