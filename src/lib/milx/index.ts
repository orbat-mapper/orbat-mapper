/**
 * Reads MilX layer files, such as map.army exports, into point symbols and
 * control measures any app can turn into its own objects. This folder is shared
 * with ORBAT Mapper, which copies it as is, so it imports nothing from the app,
 * Vue, Pinia or a map library. App code imports only this file.
 */
export {
  parseMilX,
  readMilXFile,
  type MilXDocument,
  type MilXGraphic,
  type MilXLayer,
  type MilXStyle,
} from "./read";
export {
  interpretMilX,
  type MilXControlMeasure,
  type MilXInterpretation,
  type MilXInterpretedLayer,
  type MilXItem,
  type MilXSymbol,
} from "./interpret";
export type { HexColor, MilXGraphicStyle } from "./genericGraphics";
export { groundSizedOptions } from "./groundSizing";
