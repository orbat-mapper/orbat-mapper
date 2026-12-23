# Getting started

The quickest way to see what ORBAT Mapper can do is to open one of the demo scenarios. When you are ready to build your
own, select _Create new scenario_.

![Select scenario](images/getting-started.png)

## Create a new scenario

The _Create new scenario_ form lets you fill in some basic information first. Everything on it is optional and can be
changed later, so you can also click _Create scenario_ right away to go straight to the scenario editor.

### Name and description

Start with a name and a description:

![Create new scenario](images/create-new-scenario.png)

### Initial ORBAT

Next, add an initial ORBAT. Name the sides and their root units, and select a standard identity for each side. The
standard identity determines the color and shape of the unit icons, but you can choose a different fill color.

You can also give each root unit an icon and an echelon. The form only offers a small selection of icons, so don't worry
if you can't find the right one. You can change it later.

![Initial ORBAT](images/initial-orbat.png)

### Start time

Set the start time and time zone of the scenario. This is especially important for historical scenarios.

![Select scenario start time](images/scenario-start-time.png)

### Symbology standard

Finally, select a symbology standard. If you are not sure which one to use, read about
[the differences between them](./military-symbology.md#differences-between-mil-std-2525d-and-app-6d).

![Symbology settings](images/symbology-standard.png)

Click _Create scenario_ to open your new scenario in the scenario editor.

## Make your first unit move

This short exercise introduces the most important idea in ORBAT Mapper: units have positions _in time_.

1. **Place a unit.** Drag a unit symbol from the **ORBAT** tab in the sidebar and drop it on the map. Drag the symbol
   itself, not the unit name.
2. **Move forward in time.** Drag the timeline at the bottom of the screen, or use the button that goes to the next day.
3. **Move the unit.** Select the **Move unit** tool in the map toolbar (or press **M**), and drag the
   unit to a new position. ORBAT Mapper records the new position at the current scenario time.
4. **Play it back.** Go back to the start time and press **K** to play the scenario. The unit moves from the first
   position to the second. Press **K** again to pause.

If the map moves instead of the unit, the **Move unit** tool is not active. If you can't select the tool, turn on _Unit
position_ recording. See [Recording](./map-edit-mode.md#recording).

## Next steps

- [Terminology](./terminology.md) explains sides, groups, units and layers.
- [Map edit mode](./map-edit-mode.md) describes the scenario editor in detail.
- [Text to ORBAT](./text-to-orbat.md) turns an indented list of unit names into an ORBAT.
- [Load and save](./storage.md) explains where your scenarios are stored and how to back them up.
