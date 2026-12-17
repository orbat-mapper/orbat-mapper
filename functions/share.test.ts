// @vitest-environment node
import { describe, expect, it } from "vitest";
import { onRequest } from "./share";
import { encryptShareBlob, decryptShareBlob } from "../src/utils/shareCrypto";

const ORIGIN = "https://orbat-mapper.app";
const SECRET = "test-secret";

function createEnv() {
  const objects = new Map<string, { body: ArrayBuffer; contentType: string }>();
  const kv = new Map<string, string>();
  return {
    objects,
    env: {
      UPLOAD_SECRET: SECRET,
      LIMITER_KV: {
        get: async (k: string) => kv.get(k) ?? null,
        put: async (k: string, v: string) => void kv.set(k, v),
      },
      ORBAT_SCENARIO_BUCKET: {
        put: async (
          id: string,
          body: ArrayBuffer,
          opts: { httpMetadata: { contentType: string } },
        ) => void objects.set(id, { body, contentType: opts.httpMetadata.contentType }),
        get: async (id: string) => {
          const o = objects.get(id);
          if (!o) return null;
          return {
            body: o.body,
            uploaded: new Date(),
            writeHttpMetadata: (h: Headers) => h.set("Content-Type", o.contentType),
          };
        },
      },
    },
  };
}

function call(env: unknown, request: Request) {
  return onRequest({ request, env } as never) as Promise<Response>;
}

function post(body: BodyInit, contentType: string) {
  return new Request("https://orbat-mapper.app/share", {
    method: "POST",
    headers: { Origin: ORIGIN, "X-ORBAT-SECRET": SECRET, "Content-Type": contentType },
    body,
  });
}

describe("share function", () => {
  it("stores an encrypted blob and serves it back unchanged", async () => {
    const { env, objects } = createEnv();
    const { blob, key } = await encryptShareBlob({ name: "secret plan" });

    const res = await call(env, post(blob, "application/octet-stream"));
    expect(res.status).toBe(200);
    const { id } = (await res.json()) as { id: string };
    expect(id).toMatch(/^[A-Za-z0-9_-]{21}$/);
    expect(objects.get(id)?.contentType).toBe("application/octet-stream");

    const getRes = await call(
      env,
      new Request(`https://orbat-mapper.app/share?id=${id}`),
    );
    const bytes = new Uint8Array(await getRes.arrayBuffer());
    await expect(decryptShareBlob(bytes, key)).resolves.toEqual({
      name: "secret plan",
    });
  });

  it("rejects plaintext JSON uploads", async () => {
    const { env, objects } = createEnv();
    const json = JSON.stringify({ type: "ORBAT-mapper", name: "plain" });
    expect((await call(env, post(json, "application/json"))).status).toBe(415);
    expect((await call(env, post(json, "application/octet-stream"))).status).toBe(415);
    expect(objects.size).toBe(0);
  });

  it("stores nothing when the rate limiter cannot record the upload", async () => {
    const { env, objects } = createEnv();
    env.LIMITER_KV.put = async () => {
      throw new Error("KV put() limit exceeded for the day.");
    };
    const { blob } = await encryptShareBlob({ name: "plan" });

    const res = await call(env, post(blob, "application/octet-stream"));
    expect(res.status).toBe(503);
    expect(objects.size).toBe(0);
  });
});
