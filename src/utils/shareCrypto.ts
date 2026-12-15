/**
 * Link-key encryption for scenarios shared through the cloud.
 *
 * Every shared scenario is encrypted in the browser with a fresh random key
 * before upload. The key travels only in the URL fragment (`#id=...&key=...`),
 * which browsers never send to the server, so the server stores ciphertext it
 * cannot read. The blob layout is defined in ./shareFormat.ts. The payload is
 * JSON, compressed with zlib before encryption.
 */
import { base64ToUint8Array, bufferToBase64 } from "@/utils/crypto";
import { isShareBlob, SHARE_BLOB_IV_LENGTH, SHARE_BLOB_MAGIC } from "@/utils/shareFormat";

const KEY_BITS = 256;

interface ShareLink {
  id: string;
  key: string;
}

export interface EncryptShareBlobOptions {
  /** Skip compression for payloads that are already encrypted and won't shrink. */
  compress?: boolean;
}

export async function encryptShareBlob(
  payload: unknown,
  { compress = true }: EncryptShareBlobOptions = {},
): Promise<{ blob: Uint8Array<ArrayBuffer>; key: string }> {
  const { strToU8, zlibSync } = await import("fflate");
  const plaintext = zlibSync(strToU8(JSON.stringify(payload)), {
    level: compress ? 6 : 0,
  });

  const cryptoKey = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: KEY_BITS },
    true,
    ["encrypt"],
  );
  const iv = crypto.getRandomValues(new Uint8Array(SHARE_BLOB_IV_LENGTH));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: SHARE_BLOB_MAGIC },
      cryptoKey,
      plaintext,
    ),
  );

  const blob = new Uint8Array(SHARE_BLOB_MAGIC.length + iv.length + ciphertext.length);
  blob.set(SHARE_BLOB_MAGIC, 0);
  blob.set(iv, SHARE_BLOB_MAGIC.length);
  blob.set(ciphertext, SHARE_BLOB_MAGIC.length + iv.length);

  const rawKey = await crypto.subtle.exportKey("raw", cryptoKey);
  return { blob, key: toBase64Url(bufferToBase64(rawKey)) };
}

export async function decryptShareBlob(
  bytes: Uint8Array<ArrayBuffer>,
  key: string,
): Promise<unknown> {
  if (!isShareBlob(bytes)) {
    throw new Error("The shared data is not in a recognized format.");
  }
  let rawKey: Uint8Array<ArrayBuffer>;
  try {
    rawKey = base64ToUint8Array(fromBase64Url(key));
  } catch {
    throw new Error("The link's decryption key is invalid.");
  }
  if (rawKey.length !== KEY_BITS / 8) {
    throw new Error("The link's decryption key is invalid.");
  }

  const cryptoKey = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, [
    "decrypt",
  ]);
  const ivEnd = SHARE_BLOB_MAGIC.length + SHARE_BLOB_IV_LENGTH;

  let compressed: Uint8Array;
  try {
    compressed = new Uint8Array(
      await crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: bytes.subarray(SHARE_BLOB_MAGIC.length, ivEnd),
          additionalData: SHARE_BLOB_MAGIC,
        },
        cryptoKey,
        bytes.subarray(ivEnd),
      ),
    );
  } catch {
    throw new Error(
      "Could not decrypt the shared scenario. The link may be incomplete or corrupted.",
    );
  }

  const { strFromU8, unzlibSync } = await import("fflate");
  return JSON.parse(strFromU8(unzlibSync(compressed)));
}

/** Builds the fragment part of a share link, without the leading `#`. */
export function buildShareFragment({ id, key }: ShareLink): string {
  return new URLSearchParams({ id, key }).toString();
}

/** Reads `id` and `key` from a URL fragment (with or without the leading `#`). */
export function parseShareFragment(hash: string): ShareLink | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const id = params.get("id");
  const key = params.get("key");
  if (!id || !key) return null;
  return { id, key };
}

function toBase64Url(base64: string): string {
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): string {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  return base64 + "=".repeat((4 - (base64.length % 4)) % 4);
}
