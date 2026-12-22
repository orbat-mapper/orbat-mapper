# Map edit mode

![Map edit mode on desktop](images/map-edit-mode-parts.png)

Map edit mode is the main editing mode. The screen has these parts:

1. Navigation bar
2. Sidebar (ORBAT, Events, Layers, Select, Graphics, Settings and Tools tabs)
3. Map
4. Details panel
5. Map toolbar
6. Timeline

## Navigation bar

![Navigation bar](images/navigation-bar.png)

The navigation bar is at the top of the screen. From left to right, it contains:

- **Main menu**: the ORBAT Mapper logo.
- **Scenario name**: click it to see the scenario information.
- **Save**: saves the scenario. The button only appears when you have unsaved changes.
- **Help**, **Share scenario** and **Search**.
- **Rec**: controls which changes are recorded on the timeline. See [Recording](#recording).
- **Playback**: the play/pause button and the playback menu. See [Playback](#playback).
- **Editing mode switch**: MapLibre view (map), Grid and Chart. See [Editing modes](editing-modes).
- **Undo** and **Redo**.
- **Keyboard shortcuts** and **Toggle dark mode**.
- **Settings** (hamburger menu): settings for the map view, [base layers](map-layers), ORBAT display, and time and date.
  These settings are stored on your device, not in the scenario.

### Main menu

![Main menu with the View submenu](images/file-menu.png)

Most scenario actions are in the main menu:

- **File**: save, load, download, share, import and export the scenario. You can also export the map as an image and
  duplicate the scenario.
- **Edit**: undo, redo, revert to the saved version, and copy or paste the scenario using the clipboard.
- **View**: show or hide parts of the screen (map toolbar, timeline, ORBAT panel, unit breadcrumbs, scale line,
  pointer location). This menu also has the unit label options, measurement units, coordinate format and the
  **Terrain** submenu.
- **Tools**: _Browse symbols_.
- **Help**: the documentation and the keyboard shortcuts.

Press **Ctrl/Cmd+K** to search for units, features, places and actions.

## Sidebar

The sidebar is on the left side of the screen. It has these tabs:

| Tab          | Use it to                                                          |
| ------------ | ------------------------------------------------------------------ |
| **ORBAT**    | View and edit the hierarchy of sides, groups and units.            |
| **Events**   | View the scenario events.                                          |
| **Layers**   | Manage feature layers, control-measure layers and more.            |
| **Select**   | Select many units by category.                                     |
| **Graphics** | Find a control measure and draw it on the map.                     |
| **Settings** | Change the settings that are stored in the scenario.               |
| **Tools**    | Export the map as a PNG image, with print sizes and a custom area. |

### ORBAT tab

The ORBAT tab shows the order of battle (sides, groups and units) as an expandable tree.

#### Browse and select

- **Click** a unit to select it. **Shift**-click to select a range, or **Ctrl/Cmd**-click to add or remove a single unit.
- Use the **arrow keys** to move around in the tree.
- Click the chevron to expand or collapse a unit. To expand or collapse a whole side, use the actions on the side itself.
- To find units by name, click the **filter** icon of a side and type in the _Filter_ field. Turn on the location filter
  to show only units near the current map view.

#### Drag and drop

::: tip
The unit symbol is the drag handle, so drag the symbol, not the unit name. The pointer changes to a move cursor when it
is over the symbol.
:::

- Drag a symbol onto the map to place the unit there. _Unit position_ recording must be on.
- Drag a symbol to another place in the tree to reorder units or give them a new parent.
- Hold **Ctrl/Cmd** while dragging to copy the units instead of moving them.
- Hold **Ctrl/Cmd+Alt** while dragging to copy the units with their state (positions and timeline data).
- If several units are selected, you can drag them all at once.
- If _Unit hierarchy_ recording is on, the change is recorded at the current scenario time. See
  [Recording](#recording).

#### Clipboard

- **Ctrl/Cmd+C** copies the selected units, and **Ctrl/Cmd+V** pastes them into the target unit.

#### Context menus

Right-click a side, group or unit, or open its dropdown menu, for actions such as edit, add subordinate, duplicate, move
up/down, hide/show on map, lock/unlock and delete.

- Locked units and groups can't be dragged or changed.
- _Hide on map_ removes a unit from the map, along with its range rings and unit tracks, and leaves it out of GeoJSON and
  KML exports. The unit stays in the ORBAT, but is dimmed. Its subordinates remain visible unless you select _Branch_ >
  _Hide on map_. This setting is stored in the scenario.

### Layers tab

The Layers tab lists the scenario layers in the order they are drawn on the map:

- **Feature layers**: points, lines, polygons, rectangles and circles.
- **Control-measure layers**: tactical graphics such as phase lines, boundaries and attack arrows.
- **Map layers**: image, XYZ tile and TileJSON layers. See [Map layers](map-layers).
- **Range rings**: the range rings of all units. See [Range rings](#range-rings).

Use the button at the bottom of the tab to add a layer. Drag layers to reorder them.

Hover over a layer or an item to see its actions:

- **Zoom to**: zoom the map to the layer or item.
- **Toggle visibility**: show or hide the layer or item. Hidden items are dimmed in the tab.
- **More actions**: set as active layer, edit, move up/down, duplicate, copy as GeoJSON and delete.

New features are added to the **active layer**. You can lock a control-measure layer to prevent changes.

Some layers and items are only visible for part of the scenario. Those that are hidden at the current scenario time are
left out of the list by default. Turn on **Show time-hidden items** to see them.

### Select tab

Use the Select tab to select many units at once. Click a category row to select the units in it. Counts and results
reflect the current scenario time.

The categories are _Side_, _Main unit icon_, _Command level_, _Unit status_, _Map visibility_, _Standard identity_,
_Symbol status_, _HQ / Task force / Dummy_ and _Symbol modifiers_. Categories that would not change the selection are
hidden.

The **Add/Narrow** switch at the top of the tab controls what a click does:

- **Add**: adds the units in the category to the selection. Click the category again to remove them.
- **Narrow**: keeps only the selected units that are in the category. For example, to get the land units of one side,
  select _Land unit_, switch to _Narrow_ and click the side.

There are also buttons for these actions:

- **Invert**: select all the units that are not selected.
- **Clear**: clear the selection.
- **Show all hidden**: show all the units that are hidden on the map.

When units are selected, a footer shows how many, along with these actions:

- **Zoom to**: zoom the map to the selected units that have a location at the current time.
- **Hide** and **Show**: hide or show the selected units on the map.

### Graphics tab

The Graphics tab is a catalog of all the control measures.

- To find a control measure, type in the search field or use the filters: _All_, _Points_, _Lines_, _Areas_, _Tasks_
  and _Generic_.
- Click a control measure to start drawing it on the map. Click it again to cancel.
- To place a control measure at a specific position, drag it onto the map.
- Use the footer to change the cell size, collapse or expand the sections, and show descriptions.

The **px/m** switch determines how new point symbols are sized:

- **px**: the symbol stays the same size on the screen when you zoom.
- **m**: the symbol has a fixed size on the ground, so it grows and shrinks with the map.

### Settings tab

The Settings tab contains the settings that are stored in the scenario:

- Equipment categories, personnel categories, supply categories, supply classes and supply units of measure
- Range ring groups
- Unit statuses, each with an optional color
- Map settings and bounding box
- Symbol fill colors
- [Custom unit symbols](custom-symbols)

## Map

The map is the main work area. It shows your units as military symbols, together with map features and control measures.

### Select and move units

- **Click** a unit symbol to select it. **Shift**-click to add a unit to the selection, or **drag a box** to select all
  the units in an area.
- Click the symbol itself, not its labels. If units overlap, the nearest one is selected.
- To place a unit on the map, drag its symbol from the [ORBAT tab](#orbat-tab) or the unit breadcrumbs.
- To move a unit, select the **Move unit** tool in the [map toolbar](#map-toolbar) or press **M**, and **drag** the unit to
  its new position. With the **Select unit** tool, dragging moves the map instead.

_Unit position_ recording must be on to place or move units. See [Recording](#recording).

You can also rotate unit symbols and show labels with the unit names.

### Map controls

The map controls are in the top-left corner of the map:

- **Globe**: switch between a globe and a flat map.
- **Zoom** and **compass**: the compass shows the rotation and tilt of the map.
- **Terrain**: turn 3D terrain and hillshading on or off. The map tilts to show the relief when you turn terrain on, and
  becomes flat again when you turn it off. An amber button means that no elevation data is available. See
  [Terrain and hillshading without an internet connection](offline-use#terrain-and-hillshading-without-an-internet-connection).

To change the exaggeration, the hillshade settings or the source of the elevation data, use the **Terrain** submenu in
the map context menu or in _View_ in the main menu. ORBAT Mapper remembers these settings between visits.

### Map context menu

Right-click the map to open the context menu. A target marker shows where you clicked. The menu contains:

- The coordinates of the position. Click them to copy them.
- **Orbit here**: see [Orbit mode](#orbit-mode).
- **Units** and **Features** at the position.
- **Add**: add a unit or a point at the position.
- **Map base layer**, **Map flavour** and **Terrain**: see [Map layers](map-layers) and [Offline use](offline-use).
- **Map settings**: coordinate format, measurement units, unit rotation, scale line, pointer location, feature
  tooltip, day/night terminator, unit labels and the Hellfire option.
- **Playback** and options to show or hide parts of the screen.

If you right-click a unit track in edit mode, the menu also has _Convert waypoint to via point_ and _Convert via point to
waypoint_. Waypoints have _Hold here until…_ as well, and _Clear hold_ if the unit already holds there.

### Orbit mode

In orbit mode, the camera moves to a position and slowly circles around it.

- To start, select **Orbit here** in the map context menu, or press **O** to orbit the center of the screen.
- Click the map to choose a new center.
- The orbit pauses while you zoom or tilt the map, and then continues.
- Press **O** or **Escape** to stop.

#### Hellfire strike

The Hellfire strike is an optional animation for orbit mode. To turn it on, select _Hellfire (orbit mode)_ under _Map
settings_ in the map context menu, or use the command palette (**Ctrl/Cmd+K**).

To fire a missile, **Shift**-click a position while the map orbits, or use the _Hellfire_ submenu in the map context menu.
The _On impact_ setting determines what happens to the units that are hit:

- Nothing (only the animation)
- Hide units
- Remove units from map
- Delete units
- Set destroyed status

You can also turn the map shake on or off. Each strike is a single undo step.

### Range rings

Range rings are circles around a unit that show, for example, the range of a sensor or weapon.

- To add a range ring, select the unit, open the **Map display** tab in the details panel and click _Add_ in the _Range
  rings_ section.
- You can organize range rings into **range ring groups**. Where the rings in a group overlap, the map merges them into
  one shape.
- Range rings follow the zoom visibility range of their unit.

The _Range rings_ row in the [Layers tab](#layers-tab) controls all the range rings:

- Show or hide all the range rings, a single group, or the ungrouped rings. This is stored in the scenario and does not
  change the visibility setting of each ring.
- Open a group to see its rings. Each ring has its own visibility toggle.
- Add, rename and style range ring groups.
- Drag the row to change where the rings are drawn relative to other layers.

## Map toolbar

The map toolbar is at the bottom of the map. It has these tools:

- **Select unit**, **Move unit** and **Rotate unit**. Moving units requires _Unit position_ recording. In rotate mode,
  drag a unit (or the selected units) to set the rotation of the symbol at the current scenario time.
- **Keep tool active to add multiple**: keep using the same tool without selecting it again.
- **Measurements**: measure lengths and areas.
- **Draw**: open the [draw toolbar](#draw-toolbar).
- **Unit track**: show and edit unit tracks.
- **Add unit**: choose an echelon and a symbol, then click the map to add a unit.
- **Toggle reference grid**: see [Reference grid](#reference-grid).
- Undo and redo, and buttons that go to the previous or next day or event.

### Measurements

The measure toolbar has _Length_ and _Area_ tools. You can also show segment lengths, a range circle and great-circle
paths, keep several measurements on the map, and snap to nearby objects.

### Unit tracks

Select **Unit track**, then **Show unit track** to see the path of the selected units. To edit the path, also select
**Edit track**:

| To                                             | Do this                                                |
| ---------------------------------------------- | ------------------------------------------------------ |
| Add a waypoint                                 | **Ctrl/Cmd**-click the map                             |
| Add a via point                                | Drag the midpoint handle of a leg                      |
| Move a waypoint or via point                   | Drag it                                                |
| Delete a waypoint or via point                 | **Alt**-click it                                       |
| Convert between waypoint and via point         | Right-click it                                         |
| Make the unit stay at a waypoint for some time | Right-click the waypoint and select _Hold here until…_ |

When you add a waypoint, ORBAT Mapper calculates the arrival time from the unit's speed. The initial location can't be
deleted.

#### Hold at a waypoint

A hold keeps the unit at a waypoint until the time you set. The arrival time at the next waypoint does not change, so the
unit moves faster on the next leg to make up for the delay. The hold must therefore end before that arrival time.

In the unit's state list, the end of the hold is shown as _Departs_ on the next waypoint. Click it to change the time, or
use _Set departure time…_ and _Clear departure time_ in the waypoint's menu.

### Draw toolbar

Use the draw toolbar to draw control measures and map features. The tools are grouped like this:

- **Control measures**: up to five pinned control measures, such as the ones you used last. Select **All…** to search all
  control measures. The palette button sets the style of the selected control measures or, if none are selected, of new
  ones.
- **Shapes**: _Point_, _Line_, _Polygon_, _Rectangle_ and _Circle_. Lines and polygons also have a **Freehand** mode.
- **Options**: _Keep tool active to add multiple_, _Snap to grid_ and _Record feature geometry_.
- **Selection**: only shown when map items are selected:
  - **Edit**: change the vertices of the selected item.
  - **Move**: move the selected items.
  - **Duplicate** and **Delete**.

A new control measure opens in edit mode right away. To edit an existing one, select it and click it again. If the
scenario has no suitable layer for a new item, ORBAT Mapper creates one.

On touch devices, an action bar appears while you draw. Use it to finish or cancel the drawing.

### Reference grid

Use the **Toggle reference grid** button to show or hide a coordinate grid. In its dropdown you can choose between
**MGRS** and **latitude/longitude**, and set the intervals, color, opacity and line width. The interval you choose is the
finest one shown: when you zoom out, the map draws fewer lines to keep the grid readable.

The grid settings are stored on your device, not in the scenario. ORBAT Mapper remembers the grid type, intervals and
appearance, but the grid is always hidden when you open a map.

## Details panel

The details panel appears when you select a unit or a map item. Use it to view and edit the selected item.

### Unit details

The header shows the unit's symbol, name, short name and status. Click the symbol to change it. If the unit has no short
name, click _Add short name_. Locked units have a lock icon, which you can click to unlock them.

The toolbar below the header has these actions: zoom to, show in ORBAT, hide on map, edit, set location, and more actions
(duplicate, move, create subordinate, delete, clear state). Hover over a button to see what it does, or why it is
disabled.

The panel has these tabs:

- **Details**: name, short name, description, external URL and initial location.
- **Map symbol**: the SIDC and the appearance of the symbol.
- **Unit state**: timeline entries showing position changes, status changes and other recorded state.
- **TO&E/S**: table of organization, equipment and supplies.
- **Map display**: the zoom levels where the unit is visible, and its [range rings](#range-rings).
- **Properties**: maximum speed and average speed, with selectable units of measure.

#### Edit many units at the same time

Select several units to edit them together. The header shows how many are selected, and lets you remove units from the
selection.

You can set the status, change the symbol, remove the units from the map, edit text amplifiers and speeds, lock the units,
and remove TO&E items. Changes apply to all the selected units except locked ones, and each change is a single undo step.

A field shows **Mixed** if the selected units have different values.

### Control measure details

When you select a control measure, the panel has these tabs:

- **Style**: color, line width, echelon and size.
- **Text labels**: the text amplifiers of the control measure, such as its unique designation.
- **Details**: name, description and the doctrinal description of the control measure.
- **State**: the state entries at different times.

The toolbar has zoom to, duplicate, style, edit shape and edit data. In edit mode you can also move the labels and
change the arrow widths. **Alt**-click a width grip to reset it.

### Feature details

When you select a map feature, the panel has these tabs:

- **Style**: visibility, marker (for points), stroke, arrows (for lines), fill and text labels.
- **Details**: name, description and media.
- **State**: the state entries at different times. You can also assign the feature's track to a unit.
- **Transform**: create a new geometry with operations such as buffer, convex hull, simplify and smooth.

## Recording

Recording determines which of your edits become timed changes on the scenario timeline. The **Rec** button in the
navigation bar shows what is currently being recorded.

### Recording modes

There are three recording modes, which you can turn on or off independently:

- **Unit position**: records where units are on the map. This is the only mode that is on by default, so units you move are
  recorded on the timeline right away. When it is off, you can't drag units on the map.
- **Unit hierarchy**: records changes to the organization of the units. When it is on, dragging a unit to a new parent or
  reordering units in the ORBAT tab adds an entry to the timeline. When it is off, the hierarchy itself is changed.
- **Feature geometry**: records changes to the shapes of map features (points, lines, polygons). When it is on, drawing or
  editing a feature's geometry adds an entry to the timeline. When it is off, the feature itself is changed. You can also
  set this mode under _Options_ in the draw toolbar.

Changes are recorded at the current scenario time. As you move along the timeline, ORBAT Mapper uses the recorded entries
to work out what the scenario looks like at each point in time.

### Use the Rec button

Click the **Rec** button to turn recording on or off:

- While recording is on, a red indicator and icons show which modes are active.
- Clicking the button while recording stops all recording.
- Clicking it again turns the same modes back on.

To turn individual modes on or off, open **Recording Settings** from the dropdown menu to the right of the button.

## Timeline

The timeline is at the bottom of the map editor and shows the time range of the scenario. An amber histogram shows when
the most changes happen.

### Move in time

- **Click** a position on the timeline to go to that time.
- **Drag** left or right to move continuously through the scenario.
- Use the **scroll wheel** to zoom in and out.
- Click an **event marker** (amber circle) to go to that scenario event.

The time controller shows the current scenario time, and has buttons for the previous and next day and the previous and
next event.

### Playback

Use the playback controls in the navigation bar to animate the scenario:

- **Play/Pause** (**K**) starts or stops playback.
- **Speed** is how much scenario time passes per second. The default is _15 h/s_. Use **Speed up** (**>**) and
  **Slow down** (**<**) to change it.
- **Loop playback** repeats the selected time range.
- **Add marker** sets the start and end of the playback range. **Clear markers** removes them.

### Unit changes

The **Unit changes** panel lists changes to units and map items:

- Click a bar in the histogram to see the changes in that time interval.
- Click the **Changes** button on the timeline, or press **H**, to see the changes near the current time.

The panel has two views:

- **List**: the changes in chronological order, with a line marking the current time and links to the previous and next
  change.
- **Lanes**: one lane for each unit or map item along a time axis. You can also show the units' trips. Drag a change to
  move it to a different time, or drag a box to select several. Changes snap to changes on nearby lanes, to scenario
  events and to the current time. Hold **Alt** to snap only to a 5-minute grid.

You can filter by type of change, by name, or with _Only in map view_, and choose a time window from ±1 hour to ±7 days.
The panel can float over the map or be docked below it. ORBAT Mapper remembers the view, columns and sort order.

### Context menu

Right-click the timeline for more options:

- Zoom in / Zoom out
- Add a scenario event at the time you clicked
- Hide the timeline
