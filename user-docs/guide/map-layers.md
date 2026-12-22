# Work with map background layers

ORBAT Mapper has two types of background layers:

- **Base layers** are the basemaps below all other layers. Only one can be active at a time. Base layer settings are stored
  on your device, not in the scenario.
- **Map layers** are images and tile layers on top of the basemap. They are stored in the scenario.

## Base layers

To choose a base layer, open the **Settings** menu (hamburger menu) in the navigation bar and go to the **Map layers** tab.
You can also right-click the map and select _Map base layer_.

The _Base layers_ section lists the available basemaps. Here you can also:

- Change the opacity of the base layer.
- Open a basemap archive from your disk with **Open PMTiles archive…**.
- Add a basemap from a server with **Add map server…**.
- Select the **flavour** (colors) of a vector basemap archive.

See [Offline use](offline-use) for more about basemap archives and map servers.

## Map layers

ORBAT Mapper supports these map layer sources:

- [XYZ tiles](#xyz-tiles)
- [TileJSON](#tilejson)
- [Images](#images)

To add a map layer, open the **Layers** tab in the sidebar, click the button at the bottom and select _Add image layer_,
_Add XYZ tile layer_ or _Add TileJSON layer_. The new layer appears in the Layers tab together with the feature layers and
control-measure layers. Drag it to change the drawing order.

![Add a map layer from the Layers tab](images/map-layers.png)

### XYZ tiles

XYZ tiles divide a map into a grid of small square images, each covering a small area. The browser only loads the tiles it
needs, which makes them fast to display.

### TileJSON

[TileJSON](https://github.com/mapbox/tilejson-spec/tree/master/3.0.0) is a JSON format that describes a set of XYZ tiles.
Use TileJSON instead of plain XYZ tiles when you can, because it usually also includes the attribution, available zoom
levels and extent.

### Images

An image layer is a single image placed on the map. You can rotate and resize it to line it up with the map.

## KML/KMZ

You can add a KML or KMZ file as a temporary map layer. Drag the file onto the map, or select _File_ > _Import data..._ in
the main menu, to open the [import data](import-data) dialog. If you select "Extract KML styles", ORBAT Mapper tries to use
the images and styles in the file.

KML/KMZ layers are kept in memory and are not saved with the scenario, so use them for temporary reference only and avoid
adding too many. They are marked with a _Temp_ badge in the Layers tab.
