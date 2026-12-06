import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Map as MlMap } from "maplibre-gl";
import {
  attachHeldKeyNavigation,
  keyAction,
  MIN_HOLD_MS,
  PAN_SPEED,
  smoothVelocity,
  targetVelocity,
  ZOOM_SPEED,
} from "./heldKeyNavigation";

describe("keyAction", () => {
  it("maps arrows and zoom characters", () => {
    expect(keyAction({ key: "ArrowLeft", code: "ArrowLeft" })).toBe("left");
    expect(keyAction({ key: "+", code: "Minus" })).toBe("zoomIn"); // Nordic layout
    expect(keyAction({ key: "=", code: "Equal" })).toBe("zoomIn");
    expect(keyAction({ key: "-", code: "Slash" })).toBe("zoomOut");
    expect(keyAction({ key: "", code: "NumpadAdd" })).toBe("zoomIn");
    expect(keyAction({ key: "a", code: "KeyA" })).toBeUndefined();
  });
});

describe("targetVelocity", () => {
  it("combines pan directions and zoom from several held keys", () => {
    expect(targetVelocity(["right", "down", "zoomIn"], false)).toEqual({
      x: PAN_SPEED,
      y: PAN_SPEED,
      zoom: ZOOM_SPEED,
      bearing: 0,
      pitch: 0,
    });
  });

  it("cancels opposite keys", () => {
    expect(targetVelocity(["left", "right"], false).x).toBe(0);
  });

  it("turns arrows into rotate and pitch with Shift, and doubles zoom", () => {
    const v = targetVelocity(["right", "up", "zoomOut"], true);
    expect(v.x).toBe(0);
    expect(v.bearing).toBeGreaterThan(0);
    expect(v.pitch).toBeGreaterThan(0);
    expect(v.zoom).toBe(-2 * ZOOM_SPEED);
  });
});

describe("smoothVelocity", () => {
  it("converges to the target and settles at exactly zero", () => {
    let v = { x: 0, y: 0, zoom: 0, bearing: 0, pitch: 0 };
    const target = targetVelocity(["right"], false);
    for (let i = 0; i < 120; i++) v = smoothVelocity(v, target, 1 / 60);
    expect(v.x).toBeCloseTo(PAN_SPEED);
    const rest = targetVelocity([], false);
    for (let i = 0; i < 120; i++) v = smoothVelocity(v, rest, 1 / 60);
    expect(v.x).toBe(0);
  });
});

describe("attachHeldKeyNavigation", () => {
  let container: HTMLDivElement;
  let map: MlMap & { easeTo: ReturnType<typeof vi.fn> };
  let detach: () => void;

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"],
    });
    container = document.createElement("div");
    document.body.appendChild(container);
    map = {
      getContainer: () => container,
      getCenter: () => ({ lng: 0, lat: 0 }),
      getZoom: () => 5,
      getBearing: () => 0,
      getPitch: () => 0,
      easeTo: vi.fn(),
    } as unknown as MlMap & { easeTo: ReturnType<typeof vi.fn> };
    detach = attachHeldKeyNavigation(map);
  });

  afterEach(() => {
    detach();
    container.remove();
    vi.useRealTimers();
  });

  const key = (
    type: "keydown" | "keyup",
    k: string,
    code = k,
    init: KeyboardEventInit = {},
    target: EventTarget = container,
  ) =>
    target.dispatchEvent(
      new KeyboardEvent(type, { key: k, code, bubbles: true, ...init }),
    );

  function expectStopped() {
    vi.advanceTimersByTime(2000);
    const calls = map.easeTo.mock.calls.length;
    vi.advanceTimersByTime(500);
    expect(map.easeTo.mock.calls.length).toBe(calls);
  }

  it("moves on the very next frame, with no wait for key repeat", () => {
    key("keydown", "ArrowRight");
    vi.advanceTimersByTime(16);
    expect(map.easeTo).toHaveBeenCalledTimes(1);
    const [opts] = map.easeTo.mock.calls[0]!;
    expect(opts.offset[0]).toBeLessThan(0);
    expect(opts.easeId).toBe("heldKeyNavigation");
  });

  it("pans and zooms together while both keys are held", () => {
    key("keydown", "ArrowRight");
    key("keydown", "+", "Equal");
    vi.advanceTimersByTime(500);
    const opts = map.easeTo.mock.lastCall![0];
    expect(opts.offset[0]).toBeLessThan(0);
    expect(opts.zoom).toBeGreaterThan(5);
  });

  it("ignores OS key repeat and stops after release", () => {
    key("keydown", "ArrowUp");
    vi.advanceTimersByTime(300);
    key("keydown", "ArrowUp", "ArrowUp", { repeat: true });
    key("keyup", "ArrowUp");
    expectStopped();
  });

  it("keeps a quick tap moving for the minimum hold", () => {
    key("keydown", "ArrowLeft");
    key("keyup", "ArrowLeft");
    vi.advanceTimersByTime(MIN_HOLD_MS - 20);
    expect(map.easeTo.mock.lastCall![0].offset[0]).toBeGreaterThan(0);
  });

  it("ignores keys typed into inputs inside the map", () => {
    const input = document.createElement("input");
    container.appendChild(input);
    key("keydown", "ArrowLeft", "ArrowLeft", {}, input);
    vi.advanceTimersByTime(100);
    expect(map.easeTo).not.toHaveBeenCalled();
  });

  it("releases held keys when the window loses focus", () => {
    key("keydown", "ArrowDown");
    vi.advanceTimersByTime(300);
    window.dispatchEvent(new Event("blur"));
    expectStopped();
  });

  it("does not ease while opposing keys cancel out", () => {
    key("keydown", "ArrowLeft");
    key("keydown", "ArrowRight");
    vi.advanceTimersByTime(500);
    expect(map.easeTo).not.toHaveBeenCalled();
  });
});
