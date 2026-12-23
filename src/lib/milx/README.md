# MilX reader

Reads MilX layer files (`.milxly` and `.milxlyz`), such as exports from
[map.army](https://www.map.army/), into point symbols and control measures that
any app can turn into its own objects.

TacTrace is the source of this folder. ORBAT Mapper copies it as is, so make
changes here first. It imports nothing from TacTrace, Vue, Pinia or a map
library, and ESLint enforces this boundary. It needs a DOM (`DOMParser`) and
these packages:

- `@orbat-mapper/control-measures` and `@orbat-mapper/convert-symbology`
- `@turf/destination`
- `fflate`, loaded only for `.milxlyz` archives

## Use

```ts
const document = await readMilXFile(file); // or parseMilX(xml)
const { layers, unsupported, skipped, omittedLayers } = interpretMilX(document);
for (const { index, name, items } of layers)
  for (const item of items) {
    if (item.type === "symbol") addUnit(item.sidc, item.position, item.textAmplifiers);
    else addGraphic(item.kind, item.controlPoints, item.options, item.style);
  }
```

- `readMilXFile` and `parseMilX` read the file without interpreting it, and
  throw an error with a message fit to show when it is not MilX.
- `interpretMilX` resolves symbol codes, adapts 2525C anchors to 2525E, and
  reads colors, fills and RTF text. Every control measure it returns has
  rendered once without an error. What it could not use comes back as the source
  graphics and layers, for the app to report in its own words.
- `groundSizedOptions` sizes a control measure's decorations in meters rather
  than pixels.

## Left to the app

- Ids, item and layer types, and what a nameless layer is called.
- The identity of free-format graphics, which carry none.
- Text amplifiers the app doesn't know, and blank ones.
- Symbol size, the scale an import is framed at, and all wording but the read
  errors.
