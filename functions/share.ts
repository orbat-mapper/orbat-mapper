import { KVNamespace, R2Bucket, PagesFunction } from "@cloudflare/workers-types";

interface Env {
  ORBAT_SCENARIO_BUCKET: R2Bucket;
  LIMITER_KV: KVNamespace;
  UPLOAD_SECRET: string;
}

/**
 * Shared scenarios are encrypted in the browser (see src/utils/shareCrypto.ts).
 * Blob layout: "OMS1" magic (4) | IV (12) | AES-GCM ciphertext + tag (>= 16).
 * The server cannot verify encryption, but it refuses anything that does not
 * carry the prefix, which rules out plaintext JSON uploads.
 */
const SHARE_BLOB_MAGIC = [0x4f, 0x4d, 0x53, 0x31];
const SHARE_BLOB_MIN_LENGTH = 4 + 12 + 16;

function isShareBlob(bytes: Uint8Array): boolean {
  if (bytes.length < SHARE_BLOB_MIN_LENGTH) return false;
  return SHARE_BLOB_MAGIC.every((b, i) => bytes[i] === b);
}

const ID_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
const ID_LENGTH = 21;

/**
 * Creates a URL-safe random ID (21 chars, 126 bits). The alphabet has 64
 * symbols, so masking each random byte to 6 bits keeps the output uniform.
 */
export function createShareId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(ID_LENGTH));
  let id = "";
  for (const b of bytes) id += ID_ALPHABET[b & 63];
  return id;
}

/**
 * Checks if the given origin is allowed for CORS and uploads.
 * Allowed origins:
 * - https://orbat-mapper.app (production)
 * - https://*.orbat-mapper.pages.dev (Cloudflare Pages previews)
 */
function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  if (origin === "https://orbat-mapper.app") return true;
  // Match *.orbat-mapper.pages.dev subdomains
  const pagesDevPattern = /^https:\/\/[a-z0-9-]+\.orbat-mapper\.pages\.dev$/;
  return pagesDevPattern.test(origin);
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const origin = request.headers.get("Origin");

  // Determine allowed origin for CORS headers
  const allowedOrigin = isAllowedOrigin(origin) ? origin : "https://orbat-mapper.app";

  const corsHeaders = {
    "Access-Control-Allow-Origin": allowedOrigin!,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-ORBAT-SECRET",
  };

  // 1. Handle CORS Preflight
  if (request.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // 2. GET: Load Scenario
  if (request.method === "GET" && id) {
    const object = await env.ORBAT_SCENARIO_BUCKET.get(id);

    if (!object) {
      return new Response(JSON.stringify({ error: "Map Not Found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const headers = new Headers(corsHeaders);
    object.writeHttpMetadata(headers);
    headers.set("Last-Modified", object.uploaded.toUTCString());
    headers.set("Cache-Control", "public, max-age=604800"); // 7-day TTL for Cache Rules

    return new Response(object.body, { headers });
  }

  // 3. POST: Secure Upload & Rate Limiting
  if (request.method === "POST") {
    const secret = request.headers.get("X-ORBAT-SECRET");

    // Security Verification: Origin & Shared Secret
    if (!isAllowedOrigin(origin)) {
      return new Response("Forbidden: Invalid Origin", { status: 403 });
    }
    if (secret !== env.UPLOAD_SECRET) {
      return new Response("Unauthorized", { status: 401 });
    }

    // Rate Limiting: 20 uploads per hour per IP
    const ratelimitKey = `limit:${ip}`;
    const usageStr = await env.LIMITER_KV.get(ratelimitKey);
    const usage = parseInt(usageStr || "0");

    if (usage >= 20) {
      return new Response(JSON.stringify({ error: "Hourly upload limit reached." }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const contentType = request.headers.get("content-type") || "";
    if (!contentType.startsWith("application/octet-stream")) {
      return new Response("Only encrypted scenarios can be shared.", {
        status: 415,
        headers: corsHeaders,
      });
    }

    try {
      // Size Validation: Check header first, then actual body
      const contentLength = parseInt(request.headers.get("content-length") || "0");
      const MAX_SIZE = 10 * 1024 * 1024; // 10MB

      if (contentLength > MAX_SIZE) {
        return new Response("Payload too large", { status: 413 });
      }

      // Read body as ArrayBuffer to verify actual size
      const bodyBuffer = await request.arrayBuffer();
      if (bodyBuffer.byteLength > MAX_SIZE) {
        return new Response("Payload too large", { status: 413 });
      }

      if (!isShareBlob(new Uint8Array(bodyBuffer))) {
        return new Response("Only encrypted scenarios can be shared.", {
          status: 415,
          headers: corsHeaders,
        });
      }

      const uniqueId = createShareId();

      // Store the ciphertext in R2 as-is
      await env.ORBAT_SCENARIO_BUCKET.put(uniqueId, bodyBuffer, {
        httpMetadata: { contentType: "application/octet-stream" },
      });

      // Update Rate Limiter (Expiring in 1 hour)
      await env.LIMITER_KV.put(ratelimitKey, (usage + 1).toString(), {
        expirationTtl: 3600,
      });

      return new Response(JSON.stringify({ id: uniqueId }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } catch (err) {
      return new Response("Invalid request", { status: 400 });
    }
  }

  return new Response("Method not allowed", { status: 405 });
};
