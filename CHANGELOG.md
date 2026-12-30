# Changelog

All notable changes to this project will be documented in this file.

## December 2026

### Added

- Added Unit halo to the View menu and the map context menu. It sets how unit symbols stand out from the base map: None, Hard outline (the white outline used until now, and still the default) or Soft glow. With Soft glow, the menu also offers its color, blur, spread, opacity, edge, text halo and text halo opacity, and a reset to the defaults. The choices belong to this device, and image exports include the glow.
- Custom unit symbols now get the Hard outline unit halo too: a white outline around the image's shape, as wide as on the other unit symbols.
- Added width, color and opacity settings for the Hard outline unit halo, in the Unit halo menu. They apply to the outline of every unit symbol and to the outline of its text.
- Text to ORBAT now keeps the hierarchy of text pasted or dragged from Word, Word for the web, Google Docs and web pages. List levels and paragraph indents become indentation, and the bullets and numbers are left out.
- Text to ORBAT can now indent many lines at once. Ctrl+click (⌘+click on a Mac) puts a cursor on more lines, also lines that are not next to each other, Alt+drag puts one on each line of a block, and Ctrl+D (⌘+D) selects the next place the selected word occurs. Tab and Shift+Tab then indent or outdent all these lines in one step. Tab now indents the whole line wherever the cursor is in it.
- Added airspace corridors to the control measures: Air Corridor, Low-Level Transit Route, Minimum-Risk Route, Safe Lane, Standard Use Army Aircraft Flight Route, Transit Corridor and Special Corridor. A corridor runs through its anchor points at a true ground width, with an ACP circle at each point, a label on every segment and a Name/Width/Min Alt/Max Alt/DTG box. A new corridor starts at a width that suits the zoom it is drawn at. The Amplifiers tab edits the width and the minimum and maximum altitudes in feet or meters, each altitude with its AGL/MSL datum, and turns the anchor points and the information box on or off. Air corridors in MilX files now import at their width.
- Added the Trip Wire to the control measures. MilX files now import it.
- Added the Range, Range Rings and Range Sector measurement graphics, drawn from the Graphics tab or from new buttons in the measurement toolbar. Range is a ruler, scale bar, dimension line or range and bearing arrow along a route; Range Rings and Range Sector draw rings at a set interval or at listed radii, with optional tinted bands, spokes and labels, in kilometres, metres, nautical miles, statute miles or feet. Unlike Length and Area measurements, they are kept in the scenario. Their Style tab has fields to type an exact range, radius or bearing, which reshape the graphic as one undo step.
- Added the Ellipse, Arc, Corridor and Orbit generic graphics. An Ellipse or Arc takes two clicks, the center and the end of its long axis, and grips then set each radius. A Corridor follows a centerline at a set width, and an Orbit is a racetrack between two points.
- Added the Ticked Line generic graphic, a line with evenly spaced ticks on its left side or centered on it, as on a map's railroad. The length, spacing and angle of the ticks can be set, and Base line width makes the line heavier than its ticks.
- Block Arrows now have a Rear style, as Flow Arrows do: flat, notched, rounded or open.
- Added the elliptical maritime areas Launch Area, Defended Area and Ship Area of Interest. Launch and Defended Areas have a Doctrinal color option, which draws them in the orange or gray that MIL-STD-2525E allows, over a transparent fill.
- MilX files now import their ellipses, and free-drawn shapes keep their hatched fills. Filled shapes drawn without an outline stay without one, unless they have a label.
- Range Rings and Range Sector can now run their labels along the ring, or bend them to it, with Label orientation in the Style tab.
- The command palette now finds control measures. Picking one starts drawing it, and the scenario's own units and items are listed before control measures and actions unless they only match weakly.
- Added Map color to Labs in the MapLibre view, an experimental color grade on the map. Pick a look such as Muted, Dusk, Night, Night vision, Thermal or Red light, or a just-for-fun one such as CRT, Comic, Old paper, VHS or Glitch, and fine-tune brightness, contrast, saturation, gamma, tint and the effects with sliders. It grades the basemap only, so units and drawings keep their colors, or the whole map. Hold Compare to see the original colors. The choice belongs to this device and is not saved with the scenario.

### Changed

- A Sector whose second point is on its center is now a pie slice, and one whose two edges share an azimuth is a full ring.
- Hillshading now lies under the base map's lines and labels instead of over the whole base map, so steep slopes no longer dim roads, borders, coastlines and labels. On Esri World Imagery the imagery keeps its colour over the shading.
- Each hillshade colour now has its own opacity, and a base map can suggest its own hillshade look: Phosphor and Phosphor amber shade relief in their dim line colour. The map follows the base map's look until the hillshade settings are changed, and "Use basemap look" replaces "Reset hillshade". Settings changed in an earlier version are kept.
- The start page loads faster: the control measures library is now loaded only when a scenario is opened.
- Each export format now keeps its own settings, so changing an option for one format, such as Include units for KML, no longer changes it for GeoJSON or MilX. Settings chosen in an earlier version are kept.
- XLSX export now opens the save dialog, like the other formats, instead of downloading the file straight away. GeoJSON export suggests the file name scenario.json and offers a JSON filter in the save dialog.
- The export dialog now remembers the format you exported or cancelled with, not the last one you clicked.
- Share scenario online now always encrypts the scenario in your browser before it is uploaded. The key is only in the link, after the `#`, so the server cannot read the scenario, and anyone with the full link can open it. A password is now an optional extra layer: turn on Also require a password. Links shared before this change still open until they expire.

### Fixed

- Fixed importing a zipped MilX file (`.milxlyz`) with several layer files: all of them are now imported, not only the first.
- Fixed turning or scaling a Sector or Range Sector with the transform box changing its sweep and radii.
- Fixed drawing or editing a long Range Sector swapping its edges or turning it into an almost full circle.
- Fixed changing an option of a control measure while its shape was being edited undoing a size just dragged on the map, such as an air corridor's width.
- Fixed dragging a control measure on the globe changing its size and shape when it moved toward the poles. It now keeps its size and shape.
- Fixed selection boxes and outlines bowing toward the equator on the globe. They now stay straight.
- Fixed the boxes around boxed control measure labels being far bigger than their text, and keeping large corners when zoomed out. The box now fits the text at every zoom.
- Fixed clicks well outside a control measure label's text selecting the label. Lines close to a label are now easier to select.
- Fixed Suspect symbols exported without a fill missing the color of their lines. They are now amber.
- Fixed KML exports drawing a white outline around the fill of an arrow with an open rear.
- Fixed the export dialog closing and reporting an export when you cancelled the save dialog. It now stays open. A failed export or save now shows an error message naming the format.
- Fixed double-clicking Export or Copy in the export dialog making the file twice. Both buttons are disabled, with a spinner, until the file is ready.

- Fixed importing force structures from DATE World (ODIN), whose new spreadsheet export no longer imported. Export the force structure with IOA Data Only and import the JSON file it downloads. Spreadsheets in the earlier DRAGON format still import.
- Fixed DATE World (ODIN) JSON imports of larger force structures putting every unit at the same level. Units now import under their parent formations.
- Fixed the labels above and below lines and arrows sliding while the map zooms and then jumping into place. They now stay the same distance from the line at every zoom.
- Fixed holding an arrow key or +/- to move the map pausing briefly after the first step. The map now moves smoothly from the moment the key is pressed, and keys held together combine, so → and ↑ pan diagonally and → and + pan and zoom at once.
- Fixed the Soft glow unit halo leaving custom unit symbols without a glow.
- Fixed custom unit symbols showing as a broken symbol in ORBAT charts. Charts now show the custom symbol's image, and exported SVG and PNG charts include it, also when the image is given by URL.
- Fixed Text to ORBAT dropping the indentation of paragraphs indented with the Tab key in Google Docs when the pasted text also held a list. Each typed tab before the text is now one level.
- Fixed control measures that cross the antimeridian drawing the long way around the world.

## November 2026

### Added

- Added Pan to for units: in the ORBAT context menu, and as a choice on the Zoom to button in the unit details toolbar, which remembers the last one used.
- Added a zoom button to layer headers in the Layers panel.
- Added a 2D button under the map compass that levels the view while keeping the bearing. It shows only while the map is tilted.
- Added the Atlas base map, drawn in the manner of military history atlas plates: white low ground, buff to brown elevation tints above 100, 200, 500, 1,000 and 2,000 m, pale cyan water and light grey borders. The tints use Mapterhorn elevation data online.
- Added Atlas options to the active Atlas base map in the Layers panel and to the map context menu. Elevation bands picks where the tints start: Alpine (the default), Lowland, Upland or Highland. Show leaves out borders, cities, rivers, lakes and reservoirs or labels, for instance present-day borders, or a reservoir dammed after the period, on a historical map. The sea always draws. Label types hides countries, states, rivers, seas, islands or cities. The choices belong to this device, not to the scenario.
- Added the Flow Arrow and the Split Arrow to the control measures. Hold Ctrl/⌘ and drag from a point while editing the shape to pull out a new flow, or turn on Add flow in the details panel on a touch screen. The details panel lists the flows: pick one to set its own arrowhead, widths or label, or to reverse or remove it.
- Added selecting several flows of a Flow or Split Arrow at once: Shift or Ctrl/⌘-click the flow buttons, Shift-click flows on the map while editing the shape, or press All. A settings change or grip drag applies to every selected flow that has that field, as one undo step, and fields that differ read Mixed. A Split Arrow's Label can be set on several flows at once; the trunk keeps its own, Field T. Reverse, Detach tip and Remove flow stay single-flow.
- Added font settings for the personnel and equipment lines in ORBAT charts, under Equipment and personnel on the Chart, Level, Branch and Units tabs. Personnel lines follow the unit label font and equipment lines follow the personnel font until set. Font settings on the Units tab now also apply to a unit's personnel and equipment lines.
- Added the Line of Contact to the control measures, with Swap sides, LC label and Hostile color options. MilX import reads it from G*G*GLC.
- Added Reverse direction to the shape edit section of the control measure details panel. It runs a line or arrow the other way as one Ctrl+Z step, and shows when the graphic has a direction to reverse.
- Added a Tags list to the Details tab of the feature details panel. It shows the properties a feature brought with it from an imported file, such as GeoJSON attributes.
- Added a Feature tooltip language setting to Map settings. With a language code such as `en`, the feature hover tooltip shows the feature's `name:en` tag when it has one, and otherwise its name. It is empty by default, and the choice belongs to this device.
- Added Hide subordinates below to the unit menu in the ORBAT panel, the unit details menu and a new menu next to the eye button in the unit details toolbar. It keeps a unit's branch on the map down to a number of levels, a smallest echelon or both, and hides the rest as one undo step. It works on several selected units at once, and Show on map in the same menu brings the whole branch back.
- Added a None choice to the Atlas Elevation bands, which leaves all ground white, and a Smallest place choice (Towns, Villages or Hamlets) to the Atlas options. Smallest place belongs to this device.
- Added the Curly Bracket to the control measures. It is drawn as a filled, tapered shape by default; turn off Filled in the Style tab to draw it as a single line with a stroke width.
- Added a Fill color section to the Map symbol tab of the unit details panel. It sets the symbol fill color of one or several selected units as one undo step, and leaves each unit's symbol and reinforced/reduced status alone. Clear custom colors, also in the unit details menu, removes the units' own fill colors so they use their side or side group color again.
- Added the Naval base map: bright green coastlines, borders and labels on black, in the manner of a naval plotting screen.
- Added the Phosphor and Phosphor amber flavours for vector basemap archives. They draw the Naval look from a PMTiles file on your disk, in green or amber, with monospace labels, a soft glow, dotted seas and faint scanlines.
- Added the Phosphor amber base map, the amber version of the Phosphor base map.

### Changed

- Font settings in the ORBAT chart settings are now one compact row each: a size field, Bold and Italic buttons and a colour button. The Bolder and Lighter weights are no longer offered.
- Size settings such as Arrowhead length and Label size now show the label and a typed value on one line, with the slider and the m/px switch below. In meters the slider covers the sizes that are visible at the current zoom.
- Control measure field descriptions now open from an info button next to the field label instead of taking up space under every field.
- Zoom to no longer zooms out, and keeps the current zoom when the map is already zoomed in close.
- Clicking the map compass now resets only the bearing. Double-click it to also level the view.
- The unit menu in the ORBAT panel is shorter: the Duplicate and Move choices and the branch actions (Expand all, Collapse all, Hide on map, Show on map, Hide subordinates below) are now in submenus, choices that do not apply to a unit without subordinates are left out, and Delete is last. The unit details menu has the same Branch submenu.
- The Atlas base map now draws villages and hamlets, town dots in their labels, softer water lines and haloed area names.
- The Naval base map is now called Phosphor, like the matching flavour for basemap archives. Scenarios and settings that use Naval open on Phosphor.

### Fixed

- Fixed Ctrl/⌘ + drag and Shift + drag on a control measure's edit handle also starting a box select or a box zoom, which ended the edit.
- Fixed a control measure dropping out of its edit when Alt-clicking a point on a thin line deleted the point.
- Fixed filled control measures (polygons, circles, block arrows and others) showing a second, full-width Filled switch in their extended style settings.
- Fixed the white outline around echelon markers (III, XX and so on) being drawn above the marker instead of around it.
- Fixed the scenario editor hanging on a scenario file with an unknown symbology standard, such as `app6`. Old names now map to the current standard, and unknown ones fall back to the default.
- Fixed personnel and equipment counts in ORBAT charts starting left of the unit name when labels are placed to the right of the symbol. Their line spacing now also follows the font size.
- Fixed the bottom level of an ORBAT chart being drawn as a pile of overlapping units when the Levels setting was higher than the number of levels in the chart.
- Fixed symbols in the Tree, Tree right and Tree left ORBAT chart layouts being shifted sideways by the width of their labels. Symbols on the same side of a branch now line up.
- Fixed Text to ORBAT pattern mapping aliases in Chinese, Japanese, Korean, Cyrillic or Greek never matching a unit name. An alias such as 师 now matches inside 第1步兵师.
- Fixed Shift-click not firing a Hellfire strike while orbiting. The click started a box zoom instead.

## October 2026

### Added

- Added an experimental Viewshed to Labs: click the map to place draggable observers and see the ground they can see, the dead ground none of them sees, or how high a target must rise to be seen. Nothing is saved with the scenario.
- Viewshed observers can be measured above ground or sea level, reach by slant range, and snap to the highest or lowest ground near the pointer (hold Alt, with Shift for the lowest).
- Added a Snapshot option for side groups in partial ORBAT Mapper exports. A snapshot group holds only the positions, names and symbols of its visible units at a chosen time, so a side can be shown the opposing units it has detected without their history or plans. Importing a file refuses its snapshot groups, so they cannot wipe the scenario's units.
- The Side and Group import can now refresh a snapshot: a side or group that holds only snapshot groups is replaced as a whole by the newer snapshot in a file, so a team can bring the opposing units it has detected up to date without opening the file. Snapshots are still refused where they would replace real units.
- Snapshot groups now include each unit's status at the snapshot time, such as Damaged. Untick "Include unit status" to leave it out.
- Snapshot units are now shown to the recipient only from the snapshot time: their position and status are written as one entry at that time in the unit's history, so moving the clock back hides them. Untick "Show units only from the snapshot time" to show them at every time, as before.
- The Side and Group import now lists the layers in the file and imports the ticked ones with the units, as one undo step.
- Partial ORBAT Mapper exports leave out scenario events unless "Include scenario events" is ticked, and then leave out events after the snapshot time by default.
- Added a Unit changes panel to the scenario timeline, opened from a timeline bin or the Changes button (`h`). It lists the unit and map item changes around the current time, or shows them on lanes where they can be dragged to a new time, snapping to nearby changes, scenario events and the current time.
- Added new control measures: Bomb Area, Smoke, Series or Group of Targets, Lane, Ferry, Raft Site, Ford Easy, Ford Difficult, Unexploded Explosive Ordnance (UXO) Area, and the Interdict mission task.
- Added a Graphics tab to the sidebar: a searchable catalogue of every control measure to draw, or drag onto the map. It includes the point control measures from symbol set 25 that were missing before, such as checkpoints, which can be sized in pixels or meters.
- Added a unique designation (Field T) label to generic lines, polygons, rectangles, circles, sectors, and Classic Arrows.
- Added a Bézier smoothing style to generic lines, polygons, and Classic Arrows, where the control points shape the curve instead of lying on it.
- Added an arrowhead handle to Classic Arrows for adjusting the head length and width while editing. Alt+click the handle to restore the default size.
- MilX imports now bring in tactical graphics as control measures and keep the units' direction and text amplifiers, with a choice of where imported units get their positions.
- Added a terrain button to the map controls that turns 3D terrain and hillshading on or off together and tilts the map to show the relief.
- Added offline 3D terrain from a PMTiles elevation archive, opened from the Terrain submenu or "Add map server". A PMTiles archive of PNG or WebP tiles dropped on the map can also be used for terrain.
- Added DEM tile servers as a source of elevation data: "Add map server" takes a `{z}/{x}/{y}` tile address or a TileJSON document, with the elevation encoding chosen in the dialog.
- `maplibreConfig.json` can now declare an elevation source, a DEM tile server or a PMTiles archive, which replaces the Mapterhorn default. An elevation archive the user opens still takes precedence.
- Added range rings to the Layers panel. All rings, each group and single rings can be shown or hidden there, groups can be added and renamed, and rings can be moved in the layer order.
- Added editing of many units at once in the unit details panel, such as setting the status, changing the symbol or removing from the map, with each change a single undo step.
- Added editing the style of many map features at once. With several features selected, the Style tab shows a group for each kind of feature, such as lines or polygons, and a change applies to every feature in that group as a single undo step.
- Added a label size to scenario features, set with Size in the feature's Text settings.
- Added an experimental Size units by echelon option to Labs: units without a map symbol size of their own are drawn larger or smaller by echelon, with a Battalion at the map symbol size. The size of each echelon can be changed in the Echelon sizes dialog, opened from Labs or a unit's Map symbol size section.
- Added an orbit mode to the map ("Orbit here" in the map context menu, or `o`) that slowly circles a spot, with an optional Hellfire strike (shift-click while orbiting).
- The map context menu marks the clicked spot with a target.
- Added a Unit status category, a Narrow mode and a Zoom to button to the Select tab. Narrow keeps only the selected units in a clicked category, such as one side's land units.
- Unit statuses can now have a colour, set in the scenario settings.
- Added Duplicate to the layer menu, which copies a layer and its map items into a new, unlocked layer.
- Added "Hide until next move" to the "Remove from map" menu in the unit state panel. It takes the unit off the map at the current time and keeps its later moves, so the unit comes back at the next one.
- Added a Location section to the scenario event form: pick units, features or control measures, or capture the current map view, for the map to move to when the event is selected. The map follows the picked units and items as they move.
- Added "Hold here until…" to the waypoint menu on the map: the unit stays at the waypoint until a set time, then still reaches the next waypoint on time. The unit state list shows it as a departure time on the next waypoint.
- Added a way to give a feature a new shape from the current time without redrawing it: paste GeoJSON, for example a shape edited in QGIS, with "Paste geometry as state" in the feature menu or the State tab, or take the shape of another feature of the same kind with "Use geometry from feature", optionally deleting that feature in the same undo step. The pasted shape must be the same kind of geometry as the feature, and circles, rectangles and locked features cannot take one.
- Added Northern Storm 1985, an AI-generated demo scenario of a fictional NATO–Warsaw Pact war inspired by Red Storm Rising, made to test and showcase features.

### Changed

- A scenario file with snapshot groups now opens at the latest snapshot time, so the recipient's own units and the snapshots show the same moment.
- When importing layers from an ORBAT Mapper scenario, a layer with the same ID now defaults to Replace existing layer, so a returned file updates the layer instead of duplicating it.
- Zooming or panning to a unit, item, layer or location now centers it in the part of the map not covered by toolbars or panels, with a margin around it.
- The draw toolbar now shows up to five pinned control measures as buttons, with an All… button for the rest. Edit, Move, Duplicate and Delete appear only while map items are selected, and Record feature geometry has moved to Options.
- The scale and pointer location now move up only when a toolbar would cover them.
- The Falklands example scenario now has range ring groups, ship tracks that no longer cross land, and the sinking or damage of Ardent, Antelope, Coventry, Sir Galahad, Glamorgan and Santa Fe.
- Classic Arrows are now drawn from the tip, and their heads keep the same size whatever the arrow's length. Existing arrows are converted when the scenario opens.
- Playback, timeline scrubbing, dragging units and adding many control measures are much faster in large scenarios.
- Playback speed is now set as scenario time per real second (15 hours by default), so it no longer depends on the frame rate.
- Right-to-left and complex-script labels, such as Arabic and Devanagari, are now drawn by MapLibre without the separate RTL text plugin.
- Range rings now follow the zoom visibility range of their unit, and grouped range rings with different zoom ranges still merge into one shape.
- Units on the map are now clicked and hovered on their symbol only, and the closest one is picked when units overlap.
- 3D terrain and hillshading are no longer experimental. Their settings are in a Terrain submenu and are remembered, and the standalone file asks before reading elevation data from Mapterhorn.
- The Layers panel only reveals time-hidden items when "Show time-hidden items" is on. Control measures show a preview of their symbol, layer actions and a zoom button appear on hover, and hidden items are dimmed.
- Reworked the Select tab, which now sits between Layers and Settings. Its categories are reordered, Status is now Symbol status, categories that can't narrow the selection are hidden, and the mode switch, Invert and a new Clear button stay at the top.
- The unit details header shows the unit's status and an "Add short name" field, and its toolbar has the hide-on-map and lock buttons, with tooltips that say why a button is disabled.
- Unit statuses and range ring groups in the scenario settings use the same sortable grid as the other lists, "Sensor groups" is renamed "Range ring groups", and fill colours show a swatch.
- "Remove from map" now also drops the unit's later planned moves, so a destroyed unit no longer reappears at its next waypoint.
- Partial ORBAT Mapper exports now start with no layers selected, with a Select all layers toggle, so a team's file only holds the layers picked for it.
- ORBAT Mapper exports are now written like Download scenario, without internal fields and with timestamps in the scenario's time zone.
- The ORBAT Mapper import dialog counts unchanged entries the same way everywhere, shows the file description formatted, and gives its controls accessible names.
- The MapLibre map now uses the symbol and unit label settings, and wraps long unit labels by default.
- "Clear location" on a unit state entry is now "Hide until next move", since the unit comes back at its next planned move. Use "Remove from map" to keep a unit off the map.
- The event time can now be edited in the scenario event form, and the form's changes are saved together as one undo step.
- The Amplifiers tab in the control measure details panel is now called Text labels.
- Control measure labels in an area now shrink and fade with the area when zooming out, instead of spilling outside it.

### Fixed

- Fixed assigning a line without timestamps to a unit from the GeoJSON import dialog making the unit jump to the end of the route. The unit now moves along it at its average speed, or 30 km/h if it has none.
- Fixed the Create new scenario form suggesting a start date one month before today.
- Map items and layers with a "visible from" time now show at exactly that time instead of just after it, so items set to appear at a scenario event are shown when the event is selected.
- Fixed Record feature geometry and the Transform tab's "Update geometry at <time>" option adding timed shapes to locked features and features in locked layers.
- Fixed Record feature geometry keeping only the last vertex drag on a line or polygon. Each drag now starts from the shape shown at the current time, so earlier changes are kept, and the edit handles sit on that shape.
- Fixed the MapLibre map getting stuck adding units on every click, even after Cancel or switching tools, when a symbol was picked from the palette (or Add unit was clicked again) while already placing a unit.
- Changing a unit's symbol from the details panel seemed to do nothing when a symbol change on the Unit state tab was in effect, since that change replaces the base symbol from its time on. The details panel now shows a "Symbol from <time>" line under the unit name while a symbol change is in effect, with a menu to edit or remove it, and the symbol picker says it is editing the base symbol. The unit breadcrumbs now show the symbol in effect instead of the base symbol.
- Fixed units being shown in the wrong place when a scenario file or an added unit hierarchy listed their state changes out of time order.
- Fixed a moving unit stopping, and then moving at the wrong speed, when a change without a location was recorded partway along its route.
- Fixed importing a team's units dropping the styles of range ring groups, statuses and fill colours the scenario did not have yet. Ones the scenario already has keep their own styles.
- Fixed "Append states after latest existing timestamp" duplicating a state that the imported file had moved later. Such states are now listed as ignored.
- Fixed partial ORBAT Mapper exports keeping the file and scenario names of an earlier export after another side was selected, which could label a file for the wrong side.
- Fixed removing an equipment, personnel or supply item also deleting the unit's "Remove from map", "None" status and title-only entries.
- Fixed a unit status set to None being lost when the scenario was saved or exported.
- Fixed "Add new states" bringing back a unit removed from the map. A team's later planned moves for it are now left out and listed in the import preview.
- Fixed "Replace state history" bringing back a unit removed from the map. Its later planned moves are left out and listed in the import preview.
- Fixed "Paste text" in the import dialog never enabling Load.
- Fixed one click in the ORBAT counting twice, which added two units while placing with the lock on and made Ctrl/Cmd+click do nothing.
- Fixed units with an untimed base location being drawn near their first destination before their first timed move.
- Fixed importing a side or group being refused when one of its units had a timed attachment to a unit outside it, such as a unit on another side.
- Fixed HTML in unit names, map attributions and KML feature details running script.
- Fixed changing a unit's symbol not updating the map, ORBAT or details panel for units with no recorded state changes.
- Fixed units moving during playback briefly disappearing when they stop, their labels blinking, and the map context menu and rotate tool not recognising them.
- Fixed clicking an empty spot on the map in move mode not clearing the selection.
- Fixed the play button tooltip, which described the undo action.
- Fixed unit labels shown below the symbol covering the status bar or mobility indicator.
- Fixed plain `.milxly` files being detected as TSV instead of MilX, and restored the "keep dialog open" toggle in the import dialog.
- Fixed the Select tab's symbol categories using each unit's starting symbol instead of the one at the current scenario time, symbol modifier rows counting every unit in the symbol set, and long category names running into the count.
- Fixed the add equipment, personnel and supplies shortcuts in the scenario settings, and settings grids not refreshing after an inline edit.
- Fixed drawing doing nothing when the scenario had no feature layer. The layer is now created with the first drawn item.
- Fixed copied units and map items keeping the state entry IDs of the originals when they got new IDs on import or paste.
- Fixed the Exists? column in the import preview not updating after an import with "keep dialog open", or after undo.
- Fixed scenarios in a historical time zone whose offset is not whole minutes, such as Santiago in 1879, losing all unit and event times when saved or duplicated.
- Fixed draft recovery missing drafts written after restoring a draft, or when a side or group fill colour was missing from the colour list.
- Fixed custom symbol label spacing changing when the label size changed.
- Fixed the map not redrawing after some side, hierarchy, timeline and feature edits, and after undoing or redoing them.
- Fixed clicking a waypoint on the map nudging it to the pointer. A click now selects only that waypoint, Shift-click adds to the selection, and the unit state list scrolls to its entry.
- Fixed custom unit symbols whose corresponding SIDC is a 30-character 2525E code not showing in the ORBAT tree, unit details, breadcrumb, symbol picker or on the map.
- Fixed custom unit symbols in the main toolbar symbol palette. A custom symbol picked with "Add symbol" now shows its image in the palette and on the Add unit button, and units added with it keep the custom symbol instead of getting a garbled one. Adding a subordinate to a unit with a custom symbol no longer garbles it either.

## September 2026

### Removed

- Removed the legacy OpenLayers map mode. MapLibre is now the only map view, and old links to the legacy map open the MapLibre view instead.

### Added

- Added the option to replace existing feature and control-measure overlay layers during scenario import, matched by layer ID, or import them as separate copies. Replacement preserves layer order and previews added, changed, removed, and unchanged items. The whole import can be reverted with Undo.
- Added configurable MGRS and latitude/longitude reference grids to MapLibre mode, with adaptive line density and collision-managed labels.
- Added device-level grid preferences for interval, colour, opacity, and line width. Grid visibility remains session-only and starts hidden when a map is opened.
- Added experimental 3D terrain and hillshading to MapLibre mode, available from the Labs menu. Elevation data comes from Mapterhorn and requires a network connection. Terrain exaggeration, hillshade strength, light direction, anchoring, and colours are adjustable, and the pointer location readout shows the ground elevation under the cursor. Terrain and hillshading survive a basemap change, and georeferenced image exports are rendered without terrain.
- Added width grips for editing the arrow width at each vertex of supported control measures. Toggle them from the details panel while editing; the setting is kept between edits. Alt+click a grip to reset it, or use "Reset arrow widths" to clear all width adjustments.
- Added a choice of smoothing style (Rounded or Curve) for control measures that support more than one, such as main attack arrows. The chosen style is remembered as a drawing default.
- Added per-unit hiding on the map. Hide or show units from the unit details header, the ORBAT tree menu, or the Select tab, including "with subordinates" variants. Hiding a unit does not hide its subordinates. The flag is saved with the scenario, and hidden units are left out of map layers, range rings, unit tracks, and GeoJSON/KML exports. Hidden units are dimmed in the ORBAT tree.
- Added "Invert selection" and "Show all hidden" actions and "Visible on map" / "Hidden on map" categories to the Select tab.

### Changed

- Renamed the Filters tab to Select. Clicking a category adds its units to the selection and clicking it again removes them. Each row shows a selected/total count and a tooltip saying what the click will do.
- Moved the Select tab's Hide, Show, and Clear actions to a footer that appears while units are selected and shows how many selected units are hidden.

- Replaced the previous experimental MGRS overlay with the reusable reference-grid implementation and moved its controls into the main map toolbar.
- Reference-grid rendering is now loaded on demand the first time a grid is shown, reducing the initial MapLibre editor download.

### Fixed

- Fixed side duplication omitting units attached directly to a side, including sides without groups. Both duplicate actions now copy these units and their descendants, retaining unit state when requested.
- Fixed "Expand all icons" in the Select tab collapsing expanded sides and not toggling reliably. It now toggles only the icon nodes.

## August 2026

### Added

- Added control-measure authoring and editing in MapLibre mode. Choose from a searchable catalogue, draw measures with snapping, organize them in scenario layers, and edit their geometry from the map or details panel.
- Added control-measure styling and labels, including identity colours, line width, echelon, text amplifiers, and free-form text where supported. Defaults can be configured before drawing, with live previews.
- Added a smooth-resolution setting for supported control measures, available from a slider beside the smoothing toggle.
- Added GeoJSON import, export, clipboard, undo/redo, and scenario persistence support for control measures.
- Added styled KML/KMZ export for rendered control measures, including generated labels and text amplifiers. KMZ exports can keep labels native or embed them as images to preserve orientation, scaling, anchors, and typography.
- Added layer selection to partial scenario import and export, including control-measure layers and safe ID remapping when importing into an existing scenario.
- Added feature and control-measure duplication actions to the details panel and draw toolbar. Control-measure details now also show the doctrinal description for the selected measure.
- Added a reset-size action to the control-measure Style tab and draw palette, letting graphics restore their intended visual size for the current map zoom.

### Changed

- Newly drawn control measures now enter edit mode automatically. A selected control measure can also be edited by clicking it again.
- Duplicated graphics are offset by 24 screen pixels, receive an incrementing name, and become selected. A duplicated control measure enters edit mode immediately.
- Combined the scenario feature drawing tools and control-measure tools into compact split buttons that retain the most recently used tool.
- OpenLayers mode now shows a once-per-session notice that the legacy map is deprecated.

### Fixed

- Fixed selecting a scenario event in MapLibre mode not zooming the map to the event area.
- Fixed zooming to a circle feature so the view frames the full circle instead of only its centre point.
- Fixed MapLibre control measures being drawn beneath image layers instead of above them according to the scenario layer stack.
- Fixed duplicating a control measure after dragging a previous copy, which could create the next copy at an invalid position.

## July 2026

### Added

- Added unit track editing to MapLibre mode: drag waypoints and via points to move them, drag a midpoint handle on a leg to insert a via point, and alt-click a point to delete it. The track redraws while dragging.
- Added the unit track editing gestures to the keyboard shortcuts dialog.
- Added map context menu options for converting a waypoint into a via point and a via point into a waypoint. The new waypoint is timed from the average speed of the leg it sits on.
- Added offline basemap support: open a PMTiles basemap archive from your disk through the Layers panel, the map context menu, or drag and drop. MapLibre reads the file directly, so no tile server is needed. A style is generated for vector archives that carry no style, with five colour flavours.
- Added a standalone single-file build (`orbat-mapper-standalone-<version>.html`) that runs from `file://` with no web server. Both the standalone HTML and the `dist` zip are now attached to each GitHub release.
- Added basemaps by address, including `.pmtiles` URLs. The archive header is read before the layer is activated, so an unreachable address fails while the dialog is still open.
- Chromium browsers can reopen the basemap archive that was active in your last session. Other archives offer a row to restore or reselect.
- Added an offline use guide to the user documentation that describes the three deployment levels.

### Fixed

- Fixed freehand line and polygon drawing on touch devices in MapLibre mode.
- Fixed the ORBAT panel opening again when you select a unit on the map in desktop mode. A closed panel now stays closed. Search, the locate shortcut, and "Locate in ORBAT" still open the panel and show the unit in the tree.
- Fixed right-clicking a unit track in MapLibre edit mode, which inserted a via point and started dragging it instead of opening the context menu.
- Fixed symbol changes from unit events not showing in MapLibre mode, the ORBAT chart, unit search results, or the map context menus, which all drew the base unit symbol instead of the symbol at the current time.
- Fixed the long-press hit tolerance for track points in the map context menu, which used a 12px box on touch devices where every other touch gesture uses 26px.
- Fixed unit travel times for a zero average speed, which left the arrival time unchanged instead of applying the default speed.
- Fixed unit track editing in MapLibre mode, where dragging a waypoint or via point never committed the new position.
- Fixed the unit jumping to the edited waypoint in OpenLayers mode, and via points losing their leg times.

## June 2026

### Added

- Added a copy-to-clipboard button to the MapLibre image export panel for copying the rendered map straight to the clipboard as a PNG.

## May 2026

### Added

- Added a rectangle tool to the draw toolbar for drawing box-shaped polygons.
- Added an add-multiple toggle to the draw toolbar for repeated feature drawing and unit placement.
- Added a toolbar toggle to disable great-circle (geodesic) measurement paths in MapLibre Mercator mode.
- Added experimental KML support for MapLibre mode.
- Added an unsaved changes indicator and quick save button to the navbar.
- Added twilight zones to the day/night terminator overlay (MapLibre mode only).
- Added raster tile layer rendering and management to MapLibre mode.
- Added image layer rendering and transform support to MapLibre mode.
- Added line-placement label rendering in MapLibre mode so labels with `text-placement: line` follow the line geometry.
- Added high-quality map image export to MapLibre mode via the Tools sidebar, with an adjustable viewfinder for framing the output (aspect-ratio presets and a safe-zone guide), an output-resolution scale for crisp symbols and labels, and optional scale bar, north arrow, and attribution overlays.

### Changed

- MapLibre is now the default map mode.

### Fixed

- Fixed the Delete key not removing selected scenario features in MapLibre mode.
- Improved MapLibre feature selection with a click hit tolerance and better shift+click handling.
- Improved MapLibre draw and modify snapping.
- Improved MapLibre geometry editing on touch devices.
- Fixed MapLibre unit redraw after undo/redo.
- Temporary KML/KMZ reference layers are no longer saved into serialized scenarios.
- MapLibre scenario feature labels now honor the configured `text-offset-x`/`text-offset-y` (previously a fixed offset was used). Pixel values are converted to ems to match OpenLayers sizing.
- Circle drawing now works in MapLibre mode.
- Fixed scenario timeline alignment across daylight saving time transitions by recomputing the timezone offset from the current scenario time.
- Map symbol sizes can now be adjusted in MapLibre mode.
- Added a day/night terminator overlay to MapLibre mode.
- Added box zoom support to MapLibre mode.
- Added feature hover tooltips to MapLibre mode.
- Fixed MapLibre scenario feature marker sizes so point features match OpenLayers sizing.
- Fixed MapLibre scenario feature rendering for null polygon fills and zero-opacity fills.
- Added MapLibre support for custom unit symbols, including clearer selected-state highlighting.
- Fixed MapLibre unit labels so they shift correctly for scaled ordinary and custom icons, including hostile diamond frames.
- Fixed MapLibre scenario layer ordering so feature, raster, image, and KML reference layers stay below unit and range ring layers and respect the scenario stack order.
- MapLibre measurement lines and polygon edges now follow great-circle paths, so paths bend correctly across the globe and across the antimeridian instead of being drawn as straight lng/lat chords.
- Fixed MapLibre measurement on mobile so panning the map (especially in globe mode) no longer drops a measurement vertex when the touch gesture moves only slightly.

## April 2026

### Added

- Added snapping support to MapLibre draw and modify tools.
- Added support for route planning with obstacles.
- Added support for pasting GeoJSON from the clipboard directly into the scenario editor as scenario features, including `Ctrl/Cmd+V` import into the active feature layer.
- Added GPX import support, including track conversion and unit track assignment.
- Added draw and modify support for scenario features in MapLibre mode.
- Added measurement tools to MapLibre mode.
- Added symbol text amplifier rendering in MapLibre mode.
- Added geometry statistics to scenario feature details.
- Clicking KML/KMZ features now opens a read-only details view with attached properties, including richer HTML description rendering.
- Added view constraints support (max extent, min/max zoom) to map settings. Constraints are saved as part of the scenario.
- Added experimental MapLibre mode with globe support. Functionality from the main map view will be gradually ported over.
- Added a standalone symbol browser page at `/symbol-browser`.
- Added symbol export with copy and download as PNG and SVG, with configurable size and display options.
- Added "Copy as GeoJSON" to the feature layer menu, individual feature menu, and feature details panel. Circles are exported as polygons.
- Added a missing short name input to the unit details form, including automatic short-name mode support.
- Added multi-select batch delete for stored scenarios in the landing page and import scenario browsers, including filtered select-all and confirmation dialog support.
- Added a sort direction control to the stored scenario browser dropdown, with an icon indicating ascending or descending order.
- Added a recording control dropdown to the navbar.
- Added recovery drafts for scenario editing, along with "Revert to opened state" and "Revert to saved version" actions.
- Added Ctrl/Cmd + drag box select for units in MapLibre mode.

### Changed

- Added a "Paste from clipboard" entry to the Edit menu for scenario and GeoJSON clipboard imports.
- KML/KMZ features with labels are now decluttered by default.
- Moved the dark mode toggle into the main menu on mobile devices.
- Reworked the ORBAT panel footer recording controls into compact direct toggles for hierarchy and position recording.
- Simplified recording button and indicator styling so active states no longer rely on dynamic red styling.
- The stored scenario browser now keeps its header controls visible while long scenario lists scroll within a capped results area.
- The stored scenario browser sort dropdown now shows the active sort field with radio-item selection.
- Scenario editing now uses a hybrid save model: "Save scenario" updates the stored scenario, autosave writes recovery drafts, and leaving or reloading warns only about changes not explicitly saved.
- Switching between OpenLayers and MapLibre now preserves the in-memory map view.
- Feature style slider drags now collapse into a single undo entry.
- The Transform tab now defaults its update target to the selected feature.

### Fixed

- Fixed dragging an unselected unit also moving previously selected units.
- Fixed map selection so clicking a unit or scenario feature switches selection in one click instead of requiring an intermediate deselect.
- Fixed overlapping unit/feature selection on the map so the topmost item takes priority.
- Fixed blank map clicks so they clear selected scenario features.
- Fixed shift-click selection on the map so it only extends the current selection type instead of switching between units and scenario features.
- Fixed KMZ/KML feature clicks in the OpenLayers editor so imported reference features no longer crash the map renderer.
- Fixed transform tool updates so existing features update their geometry kind when a transformation changes the geometry type.
- Fixed the MapLibre scale control so it responds to dynamic measurement unit changes.

## March 2026

### Added

- Added support for time varying ORBATs.
- Show feature name on map hover.
- Added a "Load from file" button to the landing page header for faster local scenario imports.
- Added scenario browser search and filtering.
- Added map symbol size override support per unit.
- Added a button to the unit filters panel to quickly collapse or expand all filter sections.
- Added clipboard and drag and drop functionality to the "Text to ORBAT" tool.
- Added a scratch pad panel to the "Text to ORBAT" tool with undo/redo support.
- Added syntax highlighting and metadata parsing for unit definitions in "Text to ORBAT".
- Added support for comma-separated fields (short name, name, description) in "Text to ORBAT".
- Added a standard identity dropdown to both panels in "Text to ORBAT".
- Added support for dropping ORBAT units as indented text into the "Text to ORBAT" editor.
- Added a clear input button to the "Text to ORBAT" view.
- Added "Text to ORBAT" documentation page.
- Added user-defined pattern mappings to "Text to ORBAT" — add custom icon/echelon aliases or entirely new icon mappings.
- Added inline editing and deletion for pattern mapping entries in "Text to ORBAT".
- Added localStorage persistence for custom pattern mappings with undo/redo support.
- Added a visual symbol picker for selecting icons when adding or editing pattern mappings in "Text to ORBAT".
- Added priority numbers and drag-handle reordering for pattern mappings in "Text to ORBAT".
- Added a configurable default starting echelon setting to "Text to ORBAT".
- Added a "Generate short names" action to the "Text to ORBAT" input toolbar.
- Added short-name settings to the "Text to ORBAT" settings menu, including max length, uppercase, whitespace, force-length, and clear-all actions.
- Added a copy to clipboard button to the export modal.
- Added `//` as an alternative metadata syntax in "Text to ORBAT" and a link to the documentation.
- Added overlay and sidebar display modes for the unit details panel, each with independent pin toggles.
- Added `initiallyOpen` field to sides and side groups, allowing scenario files to specify whether they start collapsed. Toggleable via context menu.

### Changed

- Moved the ORBAT panel from a map overlay to a flex sidebar layout — the map now physically resizes instead of being overlaid.
- Restyled the ORBAT panel open button as a tab on the left edge of the map.
- The ORBAT panel now opens automatically when using the locate-in-orbat action.
- Moved zoom controls to the top-left of the map on mobile.
- Map controls now reposition above the toolbar on narrow screens using container queries.
- Expanded scenario timeline zoom-out range.
- Moved "Copy scenario to clipboard" action from the File menu to the Edit menu.
- Improved dark mode support in the Chart Edit view.
- Added support for symbol outlines in ORBAT charts to improve visibility.
- Moved unit symbol rotation settings from the "Map display" tab to the "Map symbol" tab.
- Improved map editor UX on mobile.
- Improved the text editor in the "Text to ORBAT" tool with better keyboard support and editing features.
- Consolidated "Text to ORBAT" settings (autocomplete, match case, split fields, field order) into a dropdown menu.
- Made right panel toolbars horizontally scrollable on mobile.

### Fixed

- Fixed ORBAT drag-and-drop so that selected units can be used as drop targets.
- Fixed dropping a unit above a side group to make it a side root unit.
- Fixed issue where layer edit form "Change" and clear timestamp buttons submitted the form and closed it immediately.
- Fixed issue where changing a unit symbol in the details panel did not immediately refresh the symbol in the panel or on the map.
- Fixed an issue where TO&E would not update if a unit had no state entries.
- Fixed an issue where "Go to next on save" in TO&E edit mode would not work for sorted tables.
- Fixed timed reinforced/reduced symbol updates so that they be edited in unit events and animated correctly over time.

## February 2026

### Added

- Added resizable columns to the Grid Edit view.
- Added support for dragging and dropping ORBAT units between different browser tabs and windows.
- Added custom icon support for KMZ export.
- Added virtualization to the Grid Edit view to improve performance with large unit lists.
- Added a **"Collapse"** option to the unit context menu to quickly collapse child units.
- Added **"Expand units"** and **"Collapse units"** actions to side and side-group dropdown menus in the ORBAT panel.
- Added scenario details to the conflict alert in the Import view.
- Added virtualization to the ORBAT panel to improve performance with large ORBATs.
- Added a resizable mobile panel.
- Added a new **"Map Visibility"** section to the unit filters panel.
- Added timeline-aware unit symbol rotation with panel controls and a dedicated map rotation mode.
- Added a freehand drawing mode for scenario features.
- Added a UI for setting the scenario bounding box.
- Added support for generic unit spreadsheet imports (CSV/TSV), including custom field mapping and update mode functionality.
- Added a **"Recently Shared"** submenu to the File menu, providing quick access to the history of shared scenario links.
- Added a "Share Scenario" button to the main toolbar.
- Added a CSV/TSV export option with a configurable separator.
- Added support in Text to ORBAT for concatenated echelon abbreviations (for example `2bn`, `1bde`, `Aco`) during echelon detection.
- Added a **"Move up in hierarchy"** action to the unit context menu.

### Changed

- Removed the **"beta"** label from the application name.
- Switched to a dropdown menu for selecting the scenario edit mode on mobile devices.
- Added a dark mode toggle to the main toolbar on mobile devices.
- Optimized unit map rendering by incrementally updating positions instead of recreating features.

### Fixed

- Fixed issue where changing the symbol fill color for a side would immediately update before saving.
- Fixed issue where saving side or side-group symbol fill color did not immediately refresh map symbols.

## January 2026

- Added "Paste scenario from clipboard" feature to the landing page and map editor (includes button and keyboard shortcut detection).
- Added options to include start and end arrowheads on lines.
- Added support for password-protected and encrypted scenarios (export, import, and online sharing).
- Added ability to hide individual scenario features.
- Added `radioFolder` list style option for KML/KMZ export in "multiple events" time mode.
- Added "Share scenario online" feature.
- Added "Share scenario as URL" feature.
- Added a map base layer switcher to the map context menu.
- Improved tab navigation with scrollable tabs.
- Added military time zone support.

## December 2025

- Added support for selecting which KML/KMZ folders to load.
- Added support for loading multiple KML/KMZ files simultaneously.
- Added a dark mode toggle.

## November 2025

- Added support for dragging and dropping multiple units.

## October 2025

- Added support for custom unit symbols.
- Added support for adding custom symbol fill colors.
- New options for customizing map unit labels:
  - show below unit icon
  - adjust font size
  - wrap long names

## September 2025

- New KML/KMZ export options:
  - export scenario events as KML folders
  - draw symbol outline
  - adjust icon and label scale
  - render symbol amplifiers
  - nested folders for sides and groups
  - export only selected units
- Units can now be added directly to a side. A side group is no longer required.

## May 2025

- Add 'add point/marker' action to the map context menu.

## April 2025

- Added support for chaining multiple transformations.
- Added union transformation.
- Added dashed and dotted stroke/line styles.
- Added concave hull transformation.
- Added explode, centroid, center(absolute) and center of mass transformations.
- Added transform panel for units.
- Added zoom level controls for scenario feature labels.

## March 2025

- Use file system access API for file export in supported browsers (Chrome and Edge).

## February 2025

- Added a button to the unit panel for locating the unit in the ORBAT panel.
- Added a keyboard shortcut `l` for locating the active unit in the ORBAT panel.
- Added a new filter panel for selecting units based on their unit icon.

## January 2025

- Added range circle to length measurement tool. Can be switched on/off in the measurement toolbar.
- Added zoom level visibility controls for units and scenario features.
- Added custom fill and stroke color for range rings and scenario features.
- Improved display and editing of unit TO&E.
- Added support for unit supplies (including partial scenario import).

## December 2024

- Added an "Add unit" entry to the map context menu.
- Added support for changing the available / on hand attribute of equipment and personnel through unit events.
- Added an available / on hand attribute to equipment and personnel.
- Added equipment, personnel and units statuses to the scenario data import options.
- Added a "hide timeline" option to the timeline context menu.

## November 2024

- Added more feature label styling options.
- Added edit submenu to the main menu.
- Added basic scenario event support.
- Added support for hiding sides and groups from the map.
- Added multi edit support to the map overlay unit details panel.
- Added support for importing sides and groups from another scenario.

## October 2024

- Added a "smooth" option to the scenario feature transformation panel.
- Added import from browser option to the import dialog.
- Added clone/duplicate side and side group actions.
- Added indicator when dragging using copy mode (ctrl+drag or ctrl+alt+drag).

## September 2024

- Added side, group and unit locking to prevent accidental changes.
- Added preview and more options to the Spatial Illusions unit generator ORBAT import.
- Added support for transforming multiple features simultaneously.
- Enabled drag and drop for unit breadcrumbs onto the map.
- Introduced experimental support for time-varying scenario feature geometries.
- Enabled copying unit hierarchy with state using Ctrl/Meta+Alt+Drag-and-Drop.
- Added an option to duplicate a unit (and its hierarchy) along with its state.
- Added playback keyboard shortcuts: Alt+P or K to play/pause, < and > to adjust playback speed.
- Improved MilX/map.army import functionality.
- Added reinforced/reduced symbol modifier.

## August 2024

- Added more paper sizes.
- Added unit breadcrumb navigation toolbar.
- Enabled opening the symbol browser from the command palette or main menu.
- Enabled copying unit hierarchy using Ctrl/Meta+drag-and-drop.
- Enabled moving a feature by dragging it from the layers panel to the desired location.
- Enabled reordering and moving sides and groups in the ORBAT panel using drag and drop.
- Added basic scenario feature transformations (buffer, convex hull, and bounding box).

## July 2024

- Reorder and move scenario features between layers using drag and drop.
- Modify unit coordinates manually in the unit state panel. Activate the edit mode by double-clicking on the
  coordinates.
- Select multiple features in the layers panel with shift+click.
- Add a duplicate scenario feature action.

## June 2024

- Show list of scenario features under the pointer in the map context menu.
- Add GeoJSON feature import.
- Add a playback dropdown menu to the main navbar.
- Add an "Open in" item to the map context menu to open the current location in a selection of online map providers.

## May 2024

- Add a clear unit state action.
- Add search/filter to symbol picker browser tab.
- Show unit icons in map context menu.
- Add export map as image feature.
- Add translate feature mode to the drawing toolbar.

## April 2024

- Show list of units under the pointer in the map context menu.
- Add custom date and time formatting.
- Select multiple units in the ORBAT panel with shift+click.
- Add basic support for unit text amplifiers.

## March 2024

- Add support for importing data from a URL.
- Add day/night terminator to the map.
- Add unit path timestamp toggle.
- Add a unit path panel to the main toolbar.

## February 2024

- Add [Decisive Action Training Environment (DATE)](https://odin.tradoc.army.mil/DATEWORLD) force structures import .
- Add support for copying and pasting unit hierarchies to and from the clipboard.

## January 2024

- Replace the file menu with a nested main application dropdown menu.
- Show the total number of units in the scenario information panel.
- Add new base map: OpenStreetMap DE. Includes translations of place names.

## December 2023

- Add automatic scenario save.
- Add support for storing multiple scenarios in the browser's local storage.
- Add `loadScenarioURL` URL query parameter for loading a scenario from a URL.

## November 2023

- Add average speed and maximum speed unit properties.
- Add unit status property.

## October 2023

- Delete selected waypoints with the delete key.
- Select multiple waypoints on map with shift+click.
- Show great circle lines between waypoints in a unit path.

## September 2023

- Add symbol modifier search in symbol picker.
- Add navigation sidebar to symbol set browser.
- Make unit name and short name inline editable in the unit panel.
- Add support for adding an image to a feature.
- Add markdown support to scenario feature descriptions.
- Add support for adding an image to a unit.

## August 2023

- Add drag and drop support for temporary KML and KMZ files.
- Add timeline control to scenario editor.
- Add range ring groups. Range rings in the same group will be merged if they overlap.
- Add toggle option for toolbar visibility.
- Add basic support for adding equipment and personnel to units.

## July 2023

- Add basic range ring styling.
- Add unit range rings.
- Add support for image layers.
- Add support for TileJSON layers.
- Add support for XYZ layers.

## June 2023

- Make ORBAT and details panel resizable.
- Add scale bar to map.

## May 2023

- Add place name search.
- New map editing mode layout.

## April 2023

- Add 'DEL' keyboard shortcut for deleting selected units.
- Snap to every feature in drawing mode.
- Add snapping to measurement tool.
- Add a copy current location entry to map context menu.
- Add Order of Battle Generator import (https://www.orbatgenerator.com/) .
- Add Spatial Illusions ORBAT builder import.
- Add Spatial Illusions ORBAT builder export.
- Add imperial and nautical measurement units.
- You can now select a root unit in the chart edit view by searching.

## March 2023

- Add download menu to chart edit mode view.
- Add name field to units when exporting to MilX format.
- Add support for custom symbol fill colors for MilX import and export.
- Add custom symbol fill color support for groups.
- Add custom symbol fill color support for sides.
- Add setting for selecting simple status modifier.
- Create one folder per side when exporting KML.

## February 2023

- Add tool panel for adding units to the map.
- Add 'm' keyboard shortcut for toggling move unit interaction.
- Add context menu to map.
- Make chart mode sidebar resizable.
- Allow adding an arbitrary number of sides and root units in the 'create new scenario form'.

## January 2023

- Add basic root unit icon and echelon selection to 'Create new scenario' form.
- Add basic XLSX export.
- Drop files directly on scenario editor to start import process. No need to select File->Import first.
- Add setting for displaying short unit names in ORBAT panel.

## December 2022

- Add basic chart edit view (work in process).
- Make keyboard shortcuts dialog context aware.
- Add action for cloning a unit with subordinates.
- Simplified standard identity selection.
- Add zooming and panning to ORBAT charts.
- Add vitepress-powered documentation https://docs.orbat-mapper.app (work in progress).

## November 2022

- Improved new scenario form. Contains initial sides and root units.
- Select multiple units on the map with Ctrl+Drag (Command+Drag on Mac)
- Basic MilX (.milxlyz) import from map.army.

## October 2022

- Add letter based SIDC to number SIDC converter to symbol picker
- Grid cell copy/paste
- Grid edit mode keyboard navigation

## September 2022

- Change unit symbol at specific timestamps.
- Add 'remove unit from map/clear location' state action.
- Make sidebars resizable.
- Add filtering to grid edit mode.

## August 2022

- Add grid edit mode (work in progress).
- Embed unit icons in KMZ export.
- Basic KML/KMZ export.
- Basic GeoJSON export.
- Add a configurable widget/control for showing mouse position coordinates on map.
- Zoom to multiple units (z keyboard shortcut).
- Apply actions on multiple units at once (change symbol, duplicate etc.).
- Add button for changing unit symbol directly.
- Add undo and redo buttons to navigation bar.
- Add toggles to unit panel for controlling unit track visibility and unit track editing.
- Select multiple units in the ORBAT panel with shift+click.
- Select multiple units on the map with shift+click.
- Deselect units/features by pressing the escape key.
- Unit state change entries can now have a title.

## July 2022

- Add scenario events panel with a basic timeline to the scenario editor.
- Add button for clearing selected features.
- Edit visibility of multiple features at once.
- Add button for clearing feature visibility timestamp.
- On zoom to a unit with no location zoom to show subordinates instead.
- Add button to the unit panel for setting unit location by clicking on the map.
- Zoom to multiple features using z keyboard shortcut or the zoom button on the feature details panel.
- Select multiple scenario features with shift+click on the features list, or by shift+click on the map.
