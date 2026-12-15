/**
 * Link-key encryption for scenarios shared through the cloud.
 *
 * Every shared scenario is encrypted in the browser with a fresh random key
 * before upload. The key travels only in the URL fragment (`#id=...&key=...`),
 * which browsers never send to the server, so the server stores ciphertext it
 * cannot read.
 *
 * Blob layout: MAGIC (4 bytes) | IV (12 bytes) | AES-GCM ciphertext + tag.
 * The payload is JSON, compressed with zlib before encryption.
 */

/** "OMS1": ORBAT Mapper Share, format version 1. The server checks this prefix. */
export const SHARE_BLOB_MAGIC = new Uint8Array([0x4f, 0x4d, 0x53, 0x31]);
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const KEY_BITS = 256;
export const SHARE_BLOB_MIN_LENGTH = SHARE_BLOB_MAGIC.length + IV_LENGTH + TAG_LENGTH;

export interface EncryptedShareBlob {
  blob: Uint8Array<ArrayBuffer>;
  /** The AES key, base64url encoded. Goes in the URL fragment only. */
  key: string;
}

export interface ShareLink {
  id: string;
  key: string;
}

export function isShareBlob(bytes: Uint8Array): boolean {
  if (bytes.length < SHARE_BLOB_MIN_LENGTH) return false;
  return SHARE_BLOB_MAGIC.every((b, i) => bytes[i] === b);
}

export async function encryptShareBlob(payload: unknown): Promise<EncryptedShareBlob> {
  const { strToU8, zlibSync } = await import("fflate");
  const plaintext = zlibSync(strToU8(JSON.stringify(payload)), { level: 9 });

  const cryptoKey = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: KEY_BITS },
    true,
    ["encrypt"],
  );
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: SHARE_BLOB_MAGIC },
      cryptoKey,
      plaintext,
    ),
  );

  const blob = new Uint8Array(SHARE_BLOB_MAGIC.length + IV_LENGTH + ciphertext.length);
  blob.set(SHARE_BLOB_MAGIC, 0);
  blob.set(iv, SHARE_BLOB_MAGIC.length);
  blob.set(ciphertext, SHARE_BLOB_MAGIC.length + IV_LENGTH);

  const rawKey = new Uint8Array(await crypto.subtle.exportKey("raw", cryptoKey));
  return { blob, key: bytesToBase64Url(rawKey) };
}

export async function decryptShareBlob(bytes: Uint8Array, key: string): Promise<unknown> {
  if (!isShareBlob(bytes)) {
    throw new Error("The shared data is not in a recognized format.");
  }
  let rawKey: Uint8Array<ArrayBuffer>;
  try {
    rawKey = base64UrlToBytes(key);
  } catch {
    throw new Error("The link's decryption key is invalid.");
  }
  if (rawKey.length !== KEY_BITS / 8) {
    throw new Error("The link's decryption key is invalid.");
  }

  const cryptoKey = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, [
    "decrypt",
  ]);
  const ivEnd = SHARE_BLOB_MAGIC.length + IV_LENGTH;
  const iv = bytes.slice(SHARE_BLOB_MAGIC.length, ivEnd);
  const ciphertext = bytes.slice(ivEnd);

  let compressed: Uint8Array;
  try {
    compressed = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv, additionalData: SHARE_BLOB_MAGIC },
        cryptoKey,
        ciphertext,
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

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
