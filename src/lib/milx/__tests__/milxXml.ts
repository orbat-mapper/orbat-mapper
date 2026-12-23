/** A MilX document with one layer holding `graphics`. */
export function milx(graphics: string, layer = "Layer"): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<MilXDocument_Layer xmlns="http://gs-soft.com/MilX/V3.1">
  <MilXLayer><Name>${layer}</Name><LayerType>Normal</LayerType>
    <GraphicList>${graphics}</GraphicList>
    <CoordSystemType>WGS84</CoordSystemType>
  </MilXLayer>
</MilXDocument_Layer>`;
}

/** One `<MilXGraphic>` for an MSS symbol XML string. */
export function graphic(symbol: string, points: number[][], name = "", radius?: number): string {
  const pointList = points.map(([x, y]) => `<Point><X>${x}</X><Y>${y}</Y></Point>`).join("");
  const escaped = symbol.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const locations =
    radius === undefined
      ? ""
      : `<LocationAttributeList><LocationAttribute><AttrType>Radius</AttrType><Value>${radius}</Value></LocationAttribute></LocationAttributeList>`;
  return `<MilXGraphic><MssStringXML>${escaped}</MssStringXML><Name>${name}</Name><PointList>${pointList}</PointList>${locations}</MilXGraphic>`;
}
