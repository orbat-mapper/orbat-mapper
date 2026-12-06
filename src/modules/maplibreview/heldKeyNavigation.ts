import type { Map as MlMap } from "maplibre-gl";

/**
 * Keyboard pan, zoom, rotate and pitch driven by which keys are held, replacing
 * MapLibre's built-in `KeyboardHandler`.
 *
 * MapLibre's handler moves the map one fixed step per `keydown`, so holding a key
 * relies on OS key repeat. That gives a visible pause between the first step and
 * the first repeat, and since the OS only repeats the last key pressed, two held
 * keys (→ and +, or → and ↑) never act together. This controller instead tracks
 * the set of held keys and moves the camera every animation frame at a velocity
 * summed from all of them.
 *
 * Bindings match MapLibre's: arrows pan, `+`/`=` and `-` zoom (Shift doubles the
 * zoom speed), Shift+←/→ rotate and Shift+↑/↓ pitch.
 */

type HeldKeyAction = "left" | "right" | "up" | "down" | "zoomIn" | "zoomOut";

interface CameraVelocity {
  /** Screen pixels per second, positive moves the view right. */
  x: number;
  /** Screen pixels per second, positive moves the view down. */
  y: number;
  /** Zoom levels per second. */
  zoom: number;
  /** Degrees per second. */
  bearing: number;
  /** Degrees per second. */
  pitch: number;
}

export const PAN_SPEED = 600;
export const ZOOM_SPEED = 2.5;
const BEARING_SPEED = 90;
const PITCH_SPEED = 45;
/** A tap keeps moving at least this long, so it still nudges the view noticeably. */
export const MIN_HOLD_MS = 200;
/** Time constant for easing velocity in and out, in seconds. */
const VELOCITY_SMOOTHING = 0.08;
/** Each frame's ease aims this far ahead, so frames chain into one movement. */
const EASE_LOOKAHEAD_MS = 100;
const EASE_LOOKAHEAD_S = EASE_LOOKAHEAD_MS / 1000;
const EASE_ID = "heldKeyNavigation";
const linear = (t: number) => t;

const ZERO: CameraVelocity = { x: 0, y: 0, zoom: 0, bearing: 0, pitch: 0 };

const ARROW_ACTIONS: Record<string, HeldKeyAction> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
};

/**
 * Classifies a keydown by the character it produces (not its physical key), so
 * `+` works on layouts where it is not on the `=` key. Returns undefined for keys
 * the controller does not handle.
 */
export function keyAction(
  event: Pick<KeyboardEvent, "key" | "code">,
): HeldKeyAction | undefined {
  const arrow = ARROW_ACTIONS[event.key];
  if (arrow) return arrow;
  if (event.key === "+" || event.key === "=" || event.code === "NumpadAdd")
    return "zoomIn";
  if (event.key === "-" || event.key === "_" || event.code === "NumpadSubtract")
    return "zoomOut";
  return undefined;
}

/** The velocity the held actions ask for, with Shift turning arrows into rotate/pitch. */
export function targetVelocity(
  actions: Iterable<HeldKeyAction>,
  shift: boolean,
): CameraVelocity {
  const held = new Set(actions);
  const axis = (neg: HeldKeyAction, pos: HeldKeyAction) =>
    (held.has(pos) ? 1 : 0) - (held.has(neg) ? 1 : 0);
  const horizontal = axis("left", "right");
  const vertical = axis("up", "down");
  const zoom = axis("zoomOut", "zoomIn") * ZOOM_SPEED * (shift ? 2 : 1);

  if (shift) {
    return {
      ...ZERO,
      zoom,
      bearing: horizontal * BEARING_SPEED,
      pitch: -vertical * PITCH_SPEED,
    };
  }
  return { ...ZERO, x: horizontal * PAN_SPEED, y: vertical * PAN_SPEED, zoom };
}

/** Moves `current` toward `target` over `dt` seconds with exponential smoothing. */
export function smoothVelocity(
  current: CameraVelocity,
  target: CameraVelocity,
  dt: number,
): CameraVelocity {
  const k = 1 - Math.exp(-dt / VELOCITY_SMOOTHING);
  const step = (key: keyof CameraVelocity) => {
    const next = current[key] + (target[key] - current[key]) * k;
    // Snap tiny residuals to rest so the loop can stop.
    return Math.abs(next) < 1e-3 && target[key] === 0 ? 0 : next;
  };
  return {
    x: step("x"),
    y: step("y"),
    zoom: step("zoom"),
    bearing: step("bearing"),
    pitch: step("pitch"),
  };
}

function isAtRest(v: CameraVelocity) {
  return v.x === 0 && v.y === 0 && v.zoom === 0 && v.bearing === 0 && v.pitch === 0;
}

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

interface HeldKey {
  action: HeldKeyAction;
  pressedAt: number;
  /** Infinity while the key is down; after release, when its (minimum-hold) motion ends. */
  heldUntil: number;
}

/**
 * Drives the camera from held keys. Create the map with `keyboard: false` so
 * MapLibre's own step-per-keydown handler does not act as well. Listens on the
 * map container, like MapLibre's handler, so keys only act while the map has
 * focus. Returns a function that detaches it.
 */
export function attachHeldKeyNavigation(map: MlMap): () => void {
  const container = map.getContainer();

  // Keyed by KeyboardEvent.code, so a keyup still finds its key after Shift changed what `key` reports.
  const held = new Map<string, HeldKey>();
  let shift = false;
  let velocity: CameraVelocity = { ...ZERO };
  let frame: number | undefined;
  let lastTime: number | undefined;

  function heldActions(now: number) {
    const actions: HeldKeyAction[] = [];
    for (const [code, key] of held) {
      if (now >= key.heldUntil) held.delete(code);
      else actions.push(key.action);
    }
    return actions;
  }

  function tick(now: number) {
    frame = undefined;
    const dt = lastTime === undefined ? 1 / 60 : Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    velocity = smoothVelocity(velocity, targetVelocity(heldActions(now), shift), dt);
    if (isAtRest(velocity) && held.size === 0) {
      lastTime = undefined;
      return;
    }

    // Opposing keys (← with →) keep the loop alive with nothing to move.
    if (!isAtRest(velocity)) {
      map.easeTo({
        center: map.getCenter(),
        offset: [-velocity.x * EASE_LOOKAHEAD_S, -velocity.y * EASE_LOOKAHEAD_S],
        zoom: map.getZoom() + velocity.zoom * EASE_LOOKAHEAD_S,
        bearing: map.getBearing() + velocity.bearing * EASE_LOOKAHEAD_S,
        pitch: map.getPitch() + velocity.pitch * EASE_LOOKAHEAD_S,
        duration: EASE_LOOKAHEAD_MS,
        easing: linear,
        easeId: EASE_ID,
        // The user is steering, like a drag, so reduced motion should not turn it into jumps.
        essential: true,
      });
    }
    frame = requestAnimationFrame(tick);
  }

  function release(key: HeldKey, now: number) {
    if (key.heldUntil === Infinity) {
      key.heldUntil = Math.max(now, key.pressedAt + MIN_HOLD_MS);
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    shift = event.shiftKey;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (isEditableTarget(event.target)) return;
    const action = keyAction(event);
    if (!action) return;
    if (ARROW_ACTIONS[event.key]) event.preventDefault();
    if (held.get(event.code)?.heldUntil === Infinity) return; // OS key repeat
    held.set(event.code, { action, pressedAt: performance.now(), heldUntil: Infinity });
    frame ??= requestAnimationFrame(tick);
  }

  function onKeyUp(event: KeyboardEvent) {
    shift = event.shiftKey;
    const key = held.get(event.code);
    if (key) release(key, performance.now());
  }

  function releaseAll() {
    const now = performance.now();
    for (const key of held.values()) release(key, now);
    shift = false;
  }

  function onFocusOut(event: FocusEvent) {
    if (event.relatedTarget instanceof Node && container.contains(event.relatedTarget))
      return;
    releaseAll();
  }

  container.addEventListener("keydown", onKeyDown);
  container.addEventListener("keyup", onKeyUp);
  container.addEventListener("focusout", onFocusOut);
  window.addEventListener("blur", releaseAll);

  return () => {
    container.removeEventListener("keydown", onKeyDown);
    container.removeEventListener("keyup", onKeyUp);
    container.removeEventListener("focusout", onFocusOut);
    window.removeEventListener("blur", releaseAll);
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    held.clear();
  };
}
