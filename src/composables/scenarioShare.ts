import { useLocalStorage } from "@vueuse/core";
import type { TScenario } from "@/scenariostore";
import type { EncryptedScenario, Scenario } from "@/types/scenarioModels";
import { SHARE_HISTORY_LOCALSTORAGE_KEY } from "@/config/constants";
import type { LoadableScenario } from "@/scenariostore/upgrade";
import { encryptScenario } from "@/utils/crypto";
import {
  buildShareFragment,
  decryptShareBlob,
  encryptShareBlob,
} from "@/utils/shareCrypto";

const SHARE_API_URL = "/share";

export interface UploadSharedScenarioOptions {
  /** Adds an inner password layer, so the link alone is not enough. */
  password?: string;
  /** Shown before the password is entered. Readable by anyone with the link. */
  description?: string;
}

/**
 * Encrypts the scenario with a fresh link key, uploads the ciphertext and
 * returns the share URL. The key is only placed in the URL fragment.
 */
export async function uploadSharedScenario(
  scenario: Scenario,
  { password, description = "" }: UploadSharedScenarioOptions = {},
): Promise<{ id: string; url: string }> {
  const { blob, key } = password
    ? await encryptShareBlob(
        await encryptScenario(scenario, password, { header: { description } }),
        { compress: false },
      )
    : await encryptShareBlob(scenario);
  const response = await fetch(SHARE_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/octet-stream",
      "X-ORBAT-SECRET":
        import.meta.env.VITE_ORBAT_SECRET ||
        "I9ZJ4z4FDtLFXpvHKIT2TALl7k9BUDRYr5Jj3IBF7A7Jp8KJDOR",
    },
    body: blob,
  });

  if (!response.ok) {
    if (response.status === 413) throw new Error("Scenario is too large to share.");
    if (response.status === 429)
      throw new Error("You have reached the hourly upload limit.");
    if (response.status === 503)
      throw new Error("Sharing is temporarily unavailable. Try again later.");
    throw new Error("Failed to share scenario.");
  }

  const { id } = (await response.json()) as { id: string };
  const url = new URL("/import", window.location.origin);
  url.hash = buildShareFragment({ id, key });
  return { id, url: url.toString() };
}

/**
 * Downloads a shared scenario. With a link key the blob is decrypted; without
 * one it is read as a legacy plaintext (or password-encrypted) JSON upload.
 */
export async function downloadSharedScenario(
  id: string,
  key?: string,
): Promise<LoadableScenario | EncryptedScenario> {
  const response = await fetch(`${SHARE_API_URL}?id=${encodeURIComponent(id)}`);
  if (!response.ok) {
    if (response.status === 404) throw new Error("Scenario not found.");
    throw new Error("Failed to load scenario.");
  }
  if (!key) return (await response.json()) as LoadableScenario | EncryptedScenario;
  const bytes = new Uint8Array(await response.arrayBuffer());
  return (await decryptShareBlob(bytes, key)) as LoadableScenario | EncryptedScenario;
}

export interface ShareHistoryItem {
  id: string;
  name: string;
  url: string;
  encrypted?: boolean;
  timestamp: number;
}

export function useScenarioShare() {
  async function shareScenario(scenario: TScenario) {
    const { strFromU8, strToU8, zlibSync } = await import("fflate");
    const scenarioData = scenario.io.serializeToObject();
    const jsonString = JSON.stringify(scenarioData);
    const compressed = zlibSync(strToU8(jsonString), { level: 9 });
    const base64 = btoa(strFromU8(compressed, true));
    const url = new URL(window.location.href);
    url.pathname = "/import";
    url.hash = "";
    url.searchParams.set("data", base64);
    const urlStr = url.toString();
    const result = { url: urlStr, warning: "" };
    if (urlStr.length > 2048) {
      result.warning = `The generated URL is very long (${urlStr.length} chars). It might not work in some browsers or chat apps.`;
    }
    return result;
  }

  async function loadScenarioFromUrlParam(param: string): Promise<LoadableScenario> {
    const { strFromU8, strToU8, unzlibSync } = await import("fflate");
    const compressed = strToU8(atob(param), true);
    const decompressed = unzlibSync(compressed);
    const jsonString = strFromU8(decompressed);
    return JSON.parse(jsonString) as LoadableScenario;
  }

  return {
    shareScenario,
    loadScenarioFromUrlParam,
  };
}

export function useShareHistory() {
  const history = useLocalStorage<ShareHistoryItem[]>(SHARE_HISTORY_LOCALSTORAGE_KEY, []);

  function addToHistory(item: Omit<ShareHistoryItem, "timestamp">) {
    const newItem = { ...item, timestamp: Date.now() };
    const index = history.value.findIndex((i) => i.id === item.id);
    if (index !== -1) {
      history.value.splice(index, 1);
    }
    history.value.unshift(newItem);
    if (history.value.length > 10) {
      history.value.pop();
    }
  }

  function clearHistory() {
    history.value = [];
  }

  return {
    history,
    addToHistory,
    clearHistory,
  };
}
