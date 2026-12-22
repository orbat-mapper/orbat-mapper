# Export data

ORBAT Mapper can export units and features to these data formats:

- [ORBAT Mapper](#orbat-mapper)
- [GeoJSON](#geojson)
- [KML/KMZ](#kml)
- [MilX](#milx)
- [XLSX](#xlsx)
- [CSV/TSV](#csv-tsv)
- [Spatial Illusions ORBAT Builder](#spatial-illusions-orbat-builder)

## Start the export

Select _Export scenario data..._ from the _File_ menu, and choose a format.

![Export menu](images/export.png)

## ORBAT Mapper

Choose **ORBAT Mapper** to export parts of your scenario as a new scenario file, for example to give each team a file with
only its own units.

1. Select the groups to include. For a side without groups, select **Include side**.
2. Select the layers to include. No layers are selected when you open the export, so that you don't share another team's plans
   by accident. Use **Select all layers** and **Clear layers** to change them all at once.
3. Turn on **Include scenario events** if the recipient should see them. Events are shared with every side and may reveal
   plans or outcomes, so they are left out by default. If you include them, events after the snapshot time are still left
   out unless you turn off **Leave out later events**.
4. Check the scenario name and filename. ORBAT Mapper suggests them based on your selection, for example **Northern Exercise —
   Blue** and `northern-exercise-blue.json`. You can edit them, for example to add a turn number.
5. Click **Preview recipient data** to check what the file will contain. See [below](#preview-recipient-data).
6. Click **Export**.

::: warning
Hidden units and layers are included in the file if you select their group or layer. The scenario description, templates, catalogs and
settings are always included. Check the preview before you send the file to anyone who shouldn't see everything.
:::

### Snapshot groups

Use a snapshot to show units without revealing everything about them, for example enemy units that a side has detected. Tick
**Snapshot** under a selected group to export it as a snapshot.

A snapshot contains the name, short name, symbol and position of each visible unit at the snapshot time and, unless you turn it
off, its status. It leaves out:

- Earlier and planned moves
- Descriptions, equipment, personnel, supplies and range rings
- The chain of command
- Units that are hidden or not on the map at that time

If all the exported groups of a side are snapshots, the description of the side and any units attached directly to it are also
left out.

Snapshots are taken at the current scenario time. Click **Change snapshot time** to use a different time, and **Use current
time** to go back.

There are two options, both on by default:

- **Include unit status** shows the recipient the status of each unit at the snapshot time, such as **Damaged** or
  **Destroyed**, in the unit details. Turn it off if the recipient shouldn't know the result of an attack. Units without a
  status, or with the status **None**, have no status in the file.
- **Show units only from the snapshot time** hides the units until the snapshot time, so the recipient can tell when they were
  observed. After that, they stay at their last known position. Turn it off to show the units at their snapshot positions all
  the time.

The recipient can use the **Side** or **Group** [import](import-data#orbat-mapper-scenarios) to replace an older snapshot with
a newer one. Snapshots can't replace real units, so importing one never overwrites their plans or history.

### Reuse an export preset

If you export for the same recipient several times, save your choices as a preset. A preset remembers the selected groups, empty
sides and layers, the snapshot choices and options, the scenario name and the filename.

1. Make your selections and expand **Export presets**.
2. Enter a **Preset name**, for example "Blue contacts update".
3. Click **Save as new preset**.

To use a preset, choose it under **Saved preset**. If you make changes, click **Update preset** to save them, or **Save as new
preset** to keep both versions. **Delete preset** removes the preset, but keeps your current selection.

Groups and layers you add to the scenario later are not added to existing presets. If a group or layer in the preset has been
deleted, it is skipped and you see a notice. Check the selection before you export.

Presets are stored in your browser for the current scenario. They are not included in scenario files.

### Preview recipient data

Click **Preview recipient data** to see the groups, unit counts, layers and scenario-wide data in the file. Expand an entry to
see its contents, or expand **Inspect complete recipient data** to see everything. The preview updates when you change your
selection.

Look for information you don't intend to share in descriptions, events, templates, catalogs, settings and unit histories.

The exported file gets a new scenario ID and export timestamp.

## GeoJSON

GeoJSON is an open standard for geographic data that is supported by many applications. You can export the units that have a
location at the current scenario time, the scenario features, or both.

## KML

KML (Keyhole Markup Language) is an XML-based format used by Google Earth and other mapping applications. For more information,
see the [KML documentation](https://developers.google.com/kml/documentation).

Use KMZ, a compressed version of KML, if you want to include unit icons.

![Google Earth](images/google-earth.png)

### Control measures in KML and KMZ

Control measures keep their shape, line, fill, opacity, width and label styling. KML does not support dashed lines or patterned
fills, so these appear as solid.

When you export to KMZ, you can choose how control-measure labels are exported:

- **Native** labels are searchable and keep the file small, but are always drawn upright.
- **Rendered** labels are included as transparent images, so they look the same as in ORBAT Mapper, including rotation, size,
  font, background and halo.

Plain KML files can't contain images, so they always use native labels.

## XLSX

Export units to Microsoft Excel (`.xlsx`) for use in spreadsheet applications or for further analysis.

### Export options

- **One sheet per side**: turn this on to get a separate worksheet for each side. Otherwise, all units are in one sheet.

### Unit attributes

Select which unit attributes to export:

| Attribute   | Description                       |
| ----------- | --------------------------------- |
| id          | Unique unit identifier            |
| name        | Unit name                         |
| sidc        | Symbol Identification Code (SIDC) |
| shortName   | Abbreviated unit name             |
| description | Unit description                  |
| url         | External URL                      |
| location    | Current position of the unit      |
| parent ID   | ID of the parent unit             |
| side ID     | ID of the side of the unit        |
| side name   | Name of the side                  |

### Location format

Select how coordinates are written:

| Format                  | Example                |
| ----------------------- | ---------------------- |
| JSON array [lon, lat]   | `[10.7522, 59.9139]`   |
| Lat, Lon                | `59.9139, 10.7522`     |
| Lon, Lat                | `10.7522, 59.9139`     |
| MGRS                    | `32VNM9797943118`      |
| Degrees Minutes Seconds | `59°54'50"N 10°45'8"E` |
| Decimal Degrees         | `N59.9139° E10.7522°`  |

## CSV/TSV

Export units as a delimited text file. Choose the separator, then the unit attributes and the
[location format](#location-format), which work the same way as in the XLSX export.

## MilX

ORBAT Mapper has experimental support for exporting a scenario as MilX layers, which you can use with
[map.army](https://map.army).

::: warning
Only a small part of the MilX format is supported. Map.army uses letter-based MIL-STD-2525C/APP-6C symbol codes, and not all
MIL-STD-2525D/APP-6D codes can be converted to them. ORBAT Mapper tries to find the closest match, but this may fail.
:::

## Spatial Illusions ORBAT Builder

Export a unit hierarchy as JSON for use in the
[Spatial Illusions ORBAT Builder](https://spatialillusions.com/unitgenerator/).

- **Root unit**: the unit at the top of the exported hierarchy.
- **Max levels/depth**: how many levels below the root unit to include. The default is 3.

The export contains the name, symbol, fill color, reinforced/reduced status and additional information of each unit. Click
**Export** to save a file, or **Copy** to copy the JSON to the clipboard.
