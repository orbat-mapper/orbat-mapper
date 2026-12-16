import type { Side, SideGroup, Unit } from "@/types/scenarioModels";

type WalkSideCallback = (
  unit: Unit,
  level: number,
  parent: Unit | SideGroup | Side,
  sideGroup: SideGroup | undefined | null,
  side: Side,
) => void;

type WalkSubUnitCallback = (unit: Unit) => void;

/** Visit every unit on a side, depth first. */
export function walkSide(side: Side, callback: WalkSideCallback) {
  let level = 0;

  function helper(
    currentUnit: Unit,
    parent: Unit | SideGroup | Side,
    sideGroup?: SideGroup,
  ) {
    callback(currentUnit, level, parent, sideGroup, side);
    if (currentUnit.subUnits) {
      level += 1;
      for (const subUnit of currentUnit.subUnits) {
        helper(subUnit, currentUnit, sideGroup);
      }
      level -= 1;
    }
  }

  for (const sideGroup of side.groups) {
    sideGroup.subUnits.forEach((unit) => helper(unit, sideGroup, sideGroup));
  }

  if (side.subUnits) {
    side.subUnits.forEach((unit) => helper(unit, side));
  }
}

export function walkSubUnits(
  parentUnit: Unit,
  callback: WalkSubUnitCallback,
  includeParent = false,
) {
  function helper(currentUnit: Unit) {
    callback(currentUnit);
    if (currentUnit.subUnits) {
      for (const subUnit of currentUnit.subUnits) {
        helper(subUnit);
      }
    }
  }

  if (includeParent) callback(parentUnit);

  if (!parentUnit.subUnits) {
    return;
  }

  for (const unit of parentUnit.subUnits) {
    helper(unit);
  }
}
