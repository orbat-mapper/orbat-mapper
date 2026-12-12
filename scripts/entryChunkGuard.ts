import { dirname, relative } from "node:path";
import type { Plugin } from "vite";

type ModuleInfoLookup = (
  id: string,
) => { importers: readonly string[]; isEntry: boolean } | null;

/**
 * Fails the build when a package that only the scenario editor needs ends up in the code the
 * browser loads up front: the entry chunk and every chunk it imports statically. Those load on the
 * landing page, before a scenario is opened.
 *
 * A build with no dynamically imported chunks (the standalone single-file build) puts everything in
 * one chunk by design, thus the guard has nothing to check there.
 */
export function entryChunkGuard(packageNames: string[]): Plugin {
  const packageRoots = new Map<string, string>();

  return {
    name: "entry-chunk-guard",
    apply: "build",

    async buildStart() {
      packageRoots.clear();
      for (const name of packageNames) {
        const resolved = await this.resolve(`${name}/package.json`);
        if (!resolved) this.error(`entry-chunk-guard: cannot resolve ${name}.`);
        packageRoots.set(name, dirname(resolved.id) + "/");
      }
    },

    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).filter((output) => output.type === "chunk");
      if (!chunks.some((chunk) => chunk.isDynamicEntry)) return;

      const byFileName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
      const eager = new Set<string>();
      const pending = chunks
        .filter((chunk) => chunk.isEntry)
        .map((chunk) => chunk.fileName);
      while (pending.length) {
        const fileName = pending.pop()!;
        if (eager.has(fileName)) continue;
        eager.add(fileName);
        pending.push(...(byFileName.get(fileName)?.imports ?? []));
      }

      const problems: string[] = [];
      for (const [name, root] of packageRoots) {
        for (const fileName of eager) {
          const moduleId = byFileName
            .get(fileName)!
            .moduleIds.find((id) => id.startsWith(root));
          if (!moduleId) continue;
          const chain = staticImportChain(moduleId, (id) => this.getModuleInfo(id));
          problems.push(
            `${name} is in ${fileName}, which loads before a scenario is opened.\n` +
              `  Static import chain:\n    ${chain.join("\n    -> ")}`,
          );
          break;
        }
      }
      if (problems.length) {
        this.error(
          `${problems.join("\n\n")}\n\n` +
            "Import the module that needs it with `await import(...)` so it goes in a lazy chunk.",
        );
      }
    },
  };
}

/**
 * The shortest chain of static imports from the entry module to `target`, as project paths. Just
 * `target` when there is none: then the bundler moved it into an eager chunk to share it between
 * lazy chunks.
 */
function staticImportChain(target: string, getModuleInfo: ModuleInfoLookup): string[] {
  const next = new Map<string, string>([[target, ""]]);
  const queue = [target];
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    const info = getModuleInfo(id);
    if (info?.isEntry) {
      const chain: string[] = [];
      for (let step = id; step; step = next.get(step)!) chain.push(step);
      return chain.map((step) => relative(process.cwd(), step));
    }
    for (const importer of info?.importers ?? []) {
      if (next.has(importer)) continue;
      next.set(importer, id);
      queue.push(importer);
    }
  }
  return [relative(process.cwd(), target)];
}
