# Color grade

Adjusts the colors a map draws, with one WebGL fragment shader run over what
the map has already drawn:

- **Grade:** brightness, contrast, saturation, gamma, and a tint.
- **Effects:** sharpen, vignette, grain, thermal (white-hot false color), CRT,
  and halftone.
- **Fun effects:** old paper, VHS, glitch and wobble. VHS, glitch and wobble
  move the image, so under symbols that stay put they are for show.

It is the future `@orbat-mapper/color-grade` package. It imports nothing from
the app, Vue or Pinia, and takes only types from MapLibre. ESLint enforces
this boundary.

## Parts

| Export                                                                  | Needs                 | Use                                                  |
| ----------------------------------------------------------------------- | --------------------- | ---------------------------------------------------- |
| `ColorGrade`, `readColorGrade`, `sameColorGrade`, `COLOR_GRADE_PRESETS` | nothing               | The model: plain JSON, safe to save, read tolerantly |
| `createColorGradePass(gl)`                                              | any WebGL 1/2 context | Grades the bound framebuffer in place                |
| `attachColorGrade(map, { placement })`                                  | a MapLibre map        | A custom layer that grades every layer beneath it    |

## MapLibre

```ts
const grade = attachColorGrade(map, {
  // Grade the layers beneath "first-symbol-layer"; undefined grades everything.
  placement: () => "first-symbol-layer",
});
grade.setGrade(COLOR_GRADE_PRESETS.find((p) => p.id === "night")!.grade);
```

## OpenLayers

`createColorGradePass` takes any WebGL context. In a WebGL layer, call
`pass.draw(grade, { pixelRatio, time })` from the layer's `postrender` event.
A Canvas 2D layer (OSM, XYZ) has no WebGL context. To grade one, draw its
canvas into a WebGL canvas, run the pass there, then draw the result back.
