import type { LayerFeatureItem } from "@/types/scenarioGeoModels";
import type { NUnit, ScenarioEventType } from "@/types/internalModels";
import type { ScenarioActions, SideAction, UnitAction } from "@/types/constants";
import type { InjectionKey } from "vue";
import type { CurrentState, UnitSymbolOptions } from "@/types/scenarioModels";
import type { DropTarget, EntityId } from "@/types/base";
import type { ControlMeasureId } from "@orbat-mapper/control-measures";

export interface ButtonGroupItem {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

export interface RadioGroupItemData<T = string> {
  name: string;
  description?: string;
  value: T;
}

export interface SelectItem<T = string | number> {
  label: string;
  value: T;
}

export interface NewSelectItem<T = string | number> {
  label: string;
  value: T;
  disabled?: boolean;
  description?: string;
}

export interface SearchResult {
  category:
    | "Units"
    | "Features"
    | "Events"
    | "Places"
    | "Actions"
    | "Map layers"
    | "Control measures";
  index: number;
  id: string | number;
  score: number;
  name: string;
  highlight: string;
}

export interface UnitSearchResult extends SearchResult {
  category: "Units";
  sidc: string;
  parent?: {
    sidc: string;
    name: string;
    symbolOptions?: UnitSymbolOptions;
  };
  symbolOptions?: UnitSymbolOptions;
  _state?: CurrentState;
}

export interface LayerFeatureSearchResult extends LayerFeatureItem, SearchResult {
  category: "Features";
}

export interface MapLayerSearchResult extends SearchResult {
  category: "Map layers";
  type: "ImageLayer" | "TileJSONLayer";
}

export interface EventSearchResult extends SearchResult {
  category: "Events";
  id: EntityId;
  _type: ScenarioEventType;
  startTime: number;
}

export interface ActionSearchResult extends SearchResult {
  category: "Actions";
  action: ScenarioActions;
  icon?: string;
}

export interface ControlMeasureSearchResult extends SearchResult {
  category: "Control measures";
  id: ControlMeasureId;
  entity: string;
  qualifier: string;
}

export type CloneTarget = "end" | "above" | "below";
export type { DropTarget } from "@/types/base";

export interface UnitEmits {
  (e: "unit-action", unit: NUnit, action: UnitAction): void;
  (e: "unit-click", unit: NUnit): void;
  (e: "unit-drop", unit: NUnit, destinationUnit: NUnit, target: DropTarget): void;
}

export interface MenuItemData<T = string | Function> {
  label: string;
  action: T;
  disabled?: boolean;
  active?: boolean;
  variant?: "default" | "destructive";
}

export interface MenuItemSeparator {
  separator: true;
}

interface MenuSubmenuData<T = string | Function> {
  label: string;
  children: (MenuItemData<T> | MenuItemSeparator)[];
  disabled?: boolean;
}

/** An entry in a DotsMenu: an item, a separator, or a one-level submenu. */
export type MenuEntry<T = string | Function> =
  MenuItemData<T> | MenuItemSeparator | MenuSubmenuData<T>;

export type DropdownMenuItemType = Exclude<
  MenuEntry<SideAction>,
  MenuSubmenuData<SideAction>
>;

export interface BreadcrumbItem {
  name: string;
  static?: boolean;
}

export interface TabsState {
  selectedIndex: number;
  count: number;
  tabClass?: string;
}

export const tabsProviderKey = Symbol("TabsProvider") as InjectionKey<TabsState>;

export type TabItem = string | { label: string; title?: string };
export type MyTabItem = string | { label: string; value: string; disabled?: boolean };
