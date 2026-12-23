# Import data

ORBAT Mapper can import units and features from these sources and formats:

- [ORBAT Mapper scenarios](#orbat-mapper-scenarios)
- [GeoJSON](#geojson)
- [GPX](#gpx)
- [Excel and CSV files](#tabular-data-excel-csv)
- [MilX](#milx)
- [Spatial Illusions ORBAT Builder](#spatial-illusions-orbat-builder)
- [Order of Battle Generator](#order-of-battle-generator)
- [Decisive Action Training Environment (DATE) force structures](#decisive-action-training-environment-date-force-structures)

You can also import KML/KMZ files as temporary map layers. See
[Work with map background layers](map-layers.md#kml-kmz).

## Start the import

Select _Import data..._ from the _File_ menu, or drag a supported file onto the map.

![Import menu](images/import-menu.png)

In the _Import data_ dialog, choose where the data comes from: a local file, a URL, a scenario stored in your browser, or
text that you paste. Then select the file or enter the data. ORBAT Mapper usually detects the format and takes you to the
next step. If it doesn't, select the format under _Override format_ and click _Load_.

![Import data dialog](images/import.png)

## ORBAT Mapper scenarios

You can import parts of another ORBAT Mapper scenario into the one you have open. This is useful when several people work on
the same scenario, for example when a player sends you an updated file for their side.

First choose what to import under **Import type**. Select **Side** or **Group** to import units, and then choose the side or
group you want. The rest of your scenario is left unchanged. If you only want to update part of a side, import the groups one
by one.

### Common tasks

| To                                                    | Action                        | Content to import    |
| ----------------------------------------------------- | ----------------------------- | -------------------- |
| Update units you already have, and add new ones       | **Update included units**     | **Units with state** |
| Update only positions and other state, not the units  | **Update included units**     | **State only**       |
| Update unit details, but keep your own history        | **Update included units**     | **Units only**       |
| Make a side or group identical to the one in the file | **Replace entire side/group** | **Units with state** |
| Add the units as a duplicate                          | **Import as a separate copy** | **Units with state** |

You can undo the whole import, units and layers, in one step with **Undo**.

### Choose an action

Sides, groups and units are matched by ID, not by name.

- **Update included units** (the default) updates the units you select. Units that already exist are updated, not duplicated.
  Units that are not in the file, or that you don't select, are left as they are.
- **Replace entire side/group** treats the file as the complete version of the side or group. Units and groups that are not in
  the file are **removed**, so check the list of removals before you import.
- **Import as a separate copy** gives everything new IDs, so nothing in your scenario is changed.

::: warning
An updated unit is replaced by the version in the file. Fields that are empty in the file are also cleared in your scenario.
ORBAT Mapper does not merge changes field by field.
:::

Updated units also get the parent and order they have in the file. Units that are not part of the import keep their order and
come after the imported ones.

The import is blocked if a unit refers to a parent or another unit that is missing, or that is outside the side or group you
are importing. This also applies to hierarchy changes in the imported history.

### Choose the content

- **Units with state** imports the units and their history (positions, status changes and so on).
- **Units only** imports the units, but keeps the history you already have.
- **State only** updates the history of units you already have. It never adds or removes units, or changes their details or
  place in the hierarchy, even if you choose to replace the side or group.

When you import history, choose what to do with the existing entries under **State history**:

- **Replace state history** uses the history in the file. If a unit has no history in the file, its history is cleared.
- **Append states after latest existing timestamp** keeps your history, and only adds entries that are later than the unit's
  last existing one.

### Review the changes

The table shows the units in the file. Expand rows to see the hierarchy, and use the checkboxes to select what to import. The
**Changes** column describes what will happen to each unit. Hover over a shortened description to read all of it.

Turn on **Show changed entries only** to hide units that are the same in both scenarios. This only affects what you see, not
what is selected. Added units and parent rows are always shown, even if you have unchecked them.

The summary below the table shows how many units will be updated, added, removed and left unchanged. For more detail, expand
**Review changes** to see what changes for each unit, including the removals. **Advanced details** shows the IDs and the full
data before and after.

Nothing in your scenario changes until you click **Import**.

### Layers in the file

If the file has map layers, you can import them together with the units. Select them under **Layers in this file**.

If a layer has the same ID as one in your scenario, you can choose **Replace existing layer** or import it as a separate copy.
Other layers are added as new layers. The summary shows the changes for each selected layer, for example "Blue graphics: 3
added, 1 changed, 1 removed".

Some layers may already be selected for you:

- If the file changes exactly one of your layers, that layer is selected with **Replace existing layer**.
- If the file changes more than one of your layers, none are selected and you see a warning. A file saved from a whole
  scenario contains copies of all its layers, and replacing them all could overwrite newer versions. Select only the layers
  that belong to the side or group you are importing.
- Layers that are new to your scenario, or marked "No changes", are not selected.

To import layers without units, use **Layers** as the import type.

## GeoJSON

You can import [GeoJSON](https://geojson.org/) data in three ways. Choose one under **Import GeoJSON as**, then select the
features you want in the table:

- **Scenario features** adds the features to one of your feature layers. Use **Name column** to choose which property
  provides the feature names.
- **Units** creates a unit from each point and places it under the parent unit you select. Use **Symbol column** to choose
  which property contains the symbol code. Only points can be imported as units.
- **Assign tracks/routes to unit** uses lines as the movements of existing units. Select a unit for each line. If the line
  has a time for each point, the unit follows those times. If not, the movement starts at the current scenario time and its
  duration depends on the unit's average speed. The lines are also added to the selected layer.

## GPX

GPX files hold tracks, routes and waypoints from GPS devices and fitness or navigation apps. ORBAT Mapper converts the file
to GeoJSON, so the import options are the same as for [GeoJSON](#geojson). To replay a recorded GPS track as the movement
of a unit, choose **Assign tracks/routes to unit**.

## MilX

[MilX](https://www.gs-soft.com/CMS/en/products/mssstick-mss-and-milx/milx) is an XML-based format for exchanging military map
overlays. It is used by the excellent [map.army](https://www.map.army/) tool, among others. ORBAT Mapper can load map.army
overlays, both compressed (`.milxlyz`) and uncompressed (`.milxly`).

::: info
Only a small part of the MilX format is supported. Map.army uses letter-based MIL-STD-2525C/APP-6C symbol codes. ORBAT Mapper
tries to convert them to MIL-STD-2525D/APP-6D codes, but this may fail for some symbols.
:::

## Spatial Illusions ORBAT Builder

[Spatial Illusions ORBAT Builder](https://www.spatialillusions.com/unitgenerator/) is a tool for creating military symbols
and ORBATs. ORBAT Mapper can import the JSON files it exports.

## Order of Battle Generator

ORBAT Mapper can import data from [Order of Battle Generator](https://www.orbatgenerator.com/), an online ORBAT chart editor.

## Decisive Action Training Environment (DATE) force structures

The U.S. Army's [Decisive Action Training Environment World](https://odin.tradoc.army.mil/DATEWORLD) (DATE World) contains
ready-made force structures. You can export them as JSON and import them into ORBAT Mapper.

### Export from DATE World

1. Open the force structure in DATE World and find the unit you want to export. To export only part of the force structure,
   select a subordinate unit.
2. Click the export button in the top right corner of the unit (1 in the screenshot).
3. Select _IOA Data Only_ (2 in the screenshot). This downloads a `.json` file with the units, unit templates, equipment and
   personnel.

![DATE World export menu](images/date-world-export.png)

### Import the file

Open the _Import data_ dialog and select the `.json` file, or drag it onto the map. ORBAT Mapper recognizes the file and lists
its units, along with the template each one uses.

::: warning
DATE World force structures can be very large. A whole army can expand to thousands of units and take several seconds to
import, and ORBAT Mapper slows down with very large scenarios. Import only the parts you need.
:::

These options are available:

- **Parent unit**: the root unit to place the imported units under. You can always move them later.
- **Expand templates**: DATE World units refer to templates that define their subordinate units, equipment and personnel. Turn
  this on to import the full force structure. Turn it off to import only the units listed in the file, without the contents of
  their templates.
- **Include equipment**: adds the equipment from the templates to the units' TO&E. Towed and mounted equipment is counted with
  the unit that owns it.
- **Include personnel**: adds the personnel from the templates to the units' TO&E.

### Spreadsheets from DATE World

You can also import older `.xlsx` files that were exported in the _DRAGON (Agnostic)_ format, with the same options. DATE World
has since changed its spreadsheets, and the new version is not supported. If you load one, ORBAT Mapper asks you to export the
force structure again with _IOA Data Only_.

## Tabular data (Excel/CSV)

You can import units from Excel (`.xlsx`) and CSV files, which makes it easy to reuse data from spreadsheets and other tools.

### Column mapping

After you load the file, match its columns to unit properties:

- **Name** (required): the name of the unit.
- **Icon**: the unit's symbol. This can be a full SIDC (15, 20 or 30 characters) or a readable name such as "Infantry".
- **Echelon**: the size of the unit, for example "Platoon" or "Company".

ORBAT Mapper uses the **Icon** and **Echelon** columns to create the symbol of each unit. Rows are skipped if they have no name
or if no valid symbol can be created.

### Import a hierarchy

If your file describes how the units are organized, map these two fields to recreate the hierarchy:

1. **ID field**: the column with the unique ID of each unit.
2. **Parent ID**: the column with the ID of each unit's parent.
