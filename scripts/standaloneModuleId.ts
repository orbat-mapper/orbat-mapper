import { fileURLToPath } from "node:url";
import { normalizePath } from "vite";

/**
 * Absolute id of a repo file, in the form Vite's resolver returns.
 *
 * `fileURLToPath` keeps Windows backslashes. Vite's `resolveId` result uses forward slashes, so a
 * Map keyed by the filesystem path never hits and every standalone replacement is skipped. A
 * `file://` page then keeps HTML5 history, matches no route, and renders nothing.
 */
export function standaloneModuleId(pathFromRepoRoot: string, from: string): string {
  const relative = pathFromRepoRoot.startsWith("./")
    ? pathFromRepoRoot
    : `./${pathFromRepoRoot}`;
  return normalizePath(fileURLToPath(new URL(relative, from)));
}