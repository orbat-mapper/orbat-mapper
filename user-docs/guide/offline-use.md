# Use ORBAT Mapper without an internet connection

ORBAT Mapper runs entirely in your browser and keeps your data there, so it can work without an internet connection. What
it normally gets from the internet is map data. To work offline, you need to provide a basemap yourself.

There are three ways to do this, each needing less infrastructure than the one before:

| Level                        | The application comes from   | The basemap comes from         |
| ---------------------------- | ---------------------------- | ------------------------------ |
| **Level 1**: Self-hosted     | A web server on your network | A tile server on your network  |
| **Level 2**: Local map file  | A web server                 | A basemap archive on your disk |
| **Level 3**: Standalone file | A file on your disk          | A basemap archive on your disk |

::: tip Which level should I choose?

- **Level 1** if several people on the same network will use ORBAT Mapper.
- **Level 2** if you can't set up a tile server, or want to bring a basemap into the field on a laptop.
- **Level 3** if you have no web server at all, only a computer with a browser.

:::

The levels are about infrastructure, not about how much internet access you need. A Level 1 setup on an isolated network needs
no internet at all, while a Level 2 setup on a public website still needs the internet to load the application.

::: info Place name search always needs the internet
The place name search uses the online service [Photon](https://photon.komoot.io/), and there is no offline alternative. It
doesn't work offline at any level.
:::

## Level 1: Self-hosted

At Level 1 you host the application on your own web server and the basemap on your own tile server. This is the best option for
an isolated network with several users. The two servers can run on different machines, and one tile server can serve everyone on
the network.

Download `orbat-mapper-<version>.zip` from the [releases page](https://github.com/orbat-mapper/orbat-mapper/releases) and put
the contents on your web server. You can also build the same files yourself. They end up in the `dist` directory:

```sh
pnpm run build
```

### Host your own basemap

Anything from a simple web server with a directory of map tiles to a full map server will do. Some options:

- [TileServer GL](https://tileserver.readthedocs.io/en/latest/) serves vector tiles, styles, glyphs and sprites for MapLibre.
  See this [tutorial](https://openmaptiles.org/docs/host/tileserver-gl/).
- [MapProxy](https://mapproxy.org/) caches and serves tiles from other servers.
- [GeoServer](https://geoserver.org/) serves maps from your own geographic data.
- [MapTiler](https://www.maptiler.com/data/) provides map data that you can host.

### Configure the basemap layers

The basemap layers are configured in `public/config/maplibreConfig.json`, which the build copies to
`dist/config/maplibreConfig.json`. You can edit the copy in `dist` directly, but it is overwritten the next time you build.

If ORBAT Mapper can't read the file, it uses a small set of built-in online basemaps.

The file contains a JSON array of basemap layers. Each layer has a `sourceType`. For a tile server, use `style` or `raster`:

```json
[
  {
    "name": "localBasemap",
    "title": "Local basemap",
    "sourceType": "style",
    "styleUrl": "http://localhost:8080/styles/basic/style.json"
  },
  {
    "name": "localTopo",
    "title": "Local topographic map",
    "sourceType": "raster",
    "tiles": ["http://localhost:8080/tiles/topo/{z}/{x}/{y}.png"],
    "tileSize": 256,
    "bounds": [2, 57, 33, 72],
    "maxZoom": 16,
    "attribution": "<a href=\"http://www.kartverket.no/\">Kartverket</a>"
  }
]
```

A `style` layer uses `styleUrl` for a remote MapLibre style, or `style` for an inline style specification, but not both. For
offline use, the style must also refer to local glyphs (fonts) and a local sprite. Otherwise, labels and icons will be missing.

A `raster` layer uses `tiles` with one or more tile URL templates. The optional `scheme` property can be `xyz` or `tms`.

All layers accept these optional properties: `title`, `minZoom`, `maxZoom`, `opacity`, `attribution` and `bounds`.

The file can also contain a JSON object instead of an array. Put the basemap layers in `basemaps` and, if you want, elevation
data for 3D terrain and hillshading in `elevation`. See
[Elevation data in the configuration](#elevation-data-in-the-configuration).

```json
{
  "basemaps": [
    {
      "name": "localBasemap",
      "title": "Local basemap",
      "sourceType": "style",
      "styleUrl": "http://localhost:8080/styles/basic/style.json"
    }
  ],
  "elevation": {
    "sourceType": "pmtiles",
    "url": "/maps/terrain.pmtiles"
  }
}
```

If you leave out `basemaps`, ORBAT Mapper uses the built-in online basemaps.

For all configuration options, see the `MlLayerConfigFile` type in
[`maplibreLayerConfigTypes.ts`](https://github.com/orbat-mapper/orbat-mapper/blob/main/src/geo/maplibreLayerConfigTypes.ts).

### Use a tile server on a different machine

The examples above use `localhost`, which only works when the tile server runs on the same machine as the browser. Otherwise, use
the name or IP address of the machine with the tile server:

```json
{
  "name": "networkBasemap",
  "title": "Network basemap",
  "sourceType": "style",
  "styleUrl": "http://mapserver.example.local:8080/styles/basic/style.json"
}
```

There are two requirements when the tile server is on a different machine:

- **The tile server must send the `Access-Control-Allow-Origin` header.** Otherwise the browser blocks the tiles, and the map is
  empty. Some map servers send this header by default, while others must be configured to do so.
- **Both servers must use the same protocol.** If the application is served over `https`, the tile server must also use `https`,
  because browsers block `http` content on `https` pages.

### Add a map server without the configuration file

If you can't edit `maplibreConfig.json`, or if you use the standalone file, which can't read it, you can add a map server in the
application instead:

1. Open the **Settings** menu (hamburger menu) in the navigation bar, go to the **Map layers** tab and select **Add map
   server…**. You can also right-click the map and select _Map base layer_ > _Add map server…_.
2. Enter the address and select **Add**.

ORBAT Mapper works out the type of map server from the address:

| Address                                    | Type            | Example                                                       |
| ------------------------------------------ | --------------- | ------------------------------------------------------------- |
| A MapLibre style                           | Style           | `http://mapserver.example.local:8080/styles/basic/style.json` |
| A tile address with `{z}`, `{x}` and `{y}` | Raster tiles    | `http://mapserver.example.local:8080/{z}/{x}/{y}.png`         |
| A file with the extension `.pmtiles`       | Basemap archive | `http://mapserver.example.local:8080/denmark.pmtiles`         |

The address must start with `http://` or `https://`. To use a file on your disk, select _Open PMTiles archive…_ instead.

The address is saved in your browser, so the basemap is still there after a reload. The two requirements above also apply here.
To remove the basemap, use the remove button in its row on the **Map layers** tab.

## Level 2: Local map file

At Level 2 the application still comes from a web server, but the basemap comes from a **basemap archive**: a single file on your
disk that contains a whole basemap. You don't need a tile server. ORBAT Mapper only reads the parts of the file that the current
map view needs.

### Get a PMTiles archive

Basemap archives use the [PMTiles](https://docs.protomaps.com/pmtiles/) format, with the extension `.pmtiles`. There are several
ways to get one:

- Extract an area from a larger archive with the
  [`pmtiles` command line tool](https://docs.protomaps.com/guide/getting-started). Protomaps publishes a daily archive of the
  whole planet:

  ```sh
  pmtiles extract https://build.protomaps.com/20260726.pmtiles \
    denmark.pmtiles --bbox=8,54.5,15.2,57.8
  ```

  This archive is about 960 MB, because it contains all the zoom levels.

  You can also limit the zoom levels instead of the area. This example covers the whole world, but only down to zoom level 6. It
  is about 60 MB, and shows countries and large cities:

  ```sh
  pmtiles extract https://build.protomaps.com/20260726.pmtiles \
    planet_z6.pmtiles --maxzoom=6
  ```

  Combine the two options to get one area with less detail:

  ```sh
  pmtiles extract https://build.protomaps.com/20260726.pmtiles \
    denmark_z12.pmtiles --bbox=8,54.5,15.2,57.8 --maxzoom=12
  ```

  The address contains the date of the build. Replace it with a recent date.

- Create an archive from your own data with [Tippecanoe](https://github.com/felt/tippecanoe).
- Create an archive from OpenStreetMap data with [Planetiler](https://github.com/onthegomap/planetiler).

An archive contains either vector tiles or raster tiles. ORBAT Mapper detects which from the file itself, so you can name the file
whatever you like.

### Open a basemap archive

There are three ways to open an archive:

- Drag the file onto the map.
- Right-click the map and select _Map base layer_ > _Open PMTiles archive…_.
- Open the _Settings_ menu in the navigation bar, go to the _Map layers_ tab and use the button in the _Base layers_ section.

ORBAT Mapper shows a message when the archive has loaded, and adds it to the list of base layers.

You can drop basemap archives and scenario files at the same time. The archives open on the map, and the other files open in the
[import](import-data) dialog.

### Select a flavour

A vector archive contains map data, but no colors or styling. ORBAT Mapper adds a style, and the **flavour** determines its
colors. You can choose between `light` (the default), `dark`, `white`, `black` and `grayscale`.

To change the flavour, right-click the map and select _Map flavour_, or use the setting near the opacity control in the _Base
layers_ section of the _Map layers_ tab.

You only see these controls when the active base layer is a vector archive. Raster archives contain finished images, so they have
no flavour. The flavour is also independent of the application's dark mode.

::: warning Vector archives must use the Protomaps schema
Vector archives must follow the [Protomaps basemap schema](https://docs.protomaps.com/basemaps/layers). Archives from the
Protomaps builds do, and so do Tippecanoe archives made with that schema. Archives with a different schema, such as OpenMapTiles
or the default Planetiler profile, will load, but you only see the background color.

Raster archives have no schema, so they all work.
:::

### Limits of a local map file

ORBAT Mapper doesn't copy the basemap into the browser. It only keeps a **reference** to the file on your disk, and whether that
reference survives a reload depends on your browser and how you opened the file:

| Browser                              | How you opened the archive | Reference |
| ------------------------------------ | -------------------------- | --------- |
| Google Chrome, Microsoft Edge, Brave | _Open PMTiles archive…_    | Yes       |
| Google Chrome, Microsoft Edge, Brave | Drag and drop              | No        |
| Firefox, Safari, standalone file     | All ways                   | No        |

- **With a reference, ORBAT Mapper can reopen the archive.** This happens automatically if the archive is the active base layer and
  the browser still has your permission to read the file. That is usually the case after a reload, but not after you have closed
  the browser. Otherwise, select _Restore PMTiles archive_ in the archive's row, and give the browser permission when it asks.
- **Without a reference, you must select the file again after each reload.** Select _Select PMTiles archive…_ in the archive's row
  and choose the file.
- **Only the active archive reopens by itself.** ORBAT Mapper keeps a row for each archive you have opened. Select a row to open
  that archive.
- **The reference breaks if you move, rename or delete the file.** ORBAT Mapper then forgets the reference and asks you to select
  the file.
- **Labels may look different from an online map.** For vector archives, the browser draws the labels with the fonts on your
  computer instead of fonts from a server.

### Add an archive to the configuration

You can also add an archive to `maplibreConfig.json`, so that it is always in the list of base layers. Set `sourceType` to
`pmtiles` and `url` to the address of the archive. This is a Level 1 setup: the archive is on a server, and the browser reads
parts of it with range requests.

```json
[
  {
    "name": "localArchive",
    "title": "Local map file",
    "sourceType": "pmtiles",
    "url": "/maps/basemap.pmtiles",
    "flavor": "light",
    "lang": "en",
    "glyphs": "/fonts/{fontstack}/{range}.pbf"
  }
]
```

The fields are:

| Field    | Required | Description                                                                                                           |
| -------- | -------- | --------------------------------------------------------------------------------------------------------------------- |
| `url`    | yes      | Address of the archive. ORBAT Mapper reads its header on startup to find out if it contains raster or vector tiles.   |
| `flavor` | no       | Initial flavour of a vector archive: `light`, `dark`, `white`, `black` or `grayscale`. The default is `light`.        |
| `lang`   | no       | Language of the labels in a vector archive, for example `en` or `fr`. The default is `en`.                            |
| `glyphs` | no       | Address of a font server for a vector archive. Only use it if you have one. Without it, the browser draws the labels. |

::: warning `url` is required
The configuration can't refer to a file on a user's disk, because ORBAT Mapper reads the archive on startup. To use an archive on
your disk, [open it in the application](#open-a-basemap-archive).
:::

### Remove a basemap archive

To remove an archive, use the remove button in its row in the _Base layers_ section of the _Map layers_ tab. If it is the active
base layer, you can also right-click the map and select the remove item under _Map base layer_.

ORBAT Mapper forgets the reference and removes the archive from the list. If it was active, another base layer takes over. The file
on your disk is not affected, and you can open it again at any time.

You can only remove archives that you opened from your disk, not archives from `maplibreConfig.json` or the built-in online
basemaps.

## Terrain and hillshading without an internet connection

3D terrain and hillshading need **elevation data**. By default, ORBAT Mapper gets it from [Mapterhorn](https://mapterhorn.com/) on
the internet. Without a connection, the terrain button on the map turns amber and the map stays flat.

To use terrain offline, open an **elevation archive**: a PMTiles archive that contains elevation data instead of map images.

### Get an elevation archive

Mapterhorn publishes its elevation data as PMTiles archives. Use the
[`pmtiles` command line tool](https://docs.protomaps.com/guide/getting-started) to extract the area you need. The archive of the
whole planet has zoom levels 0 to 12:

```sh
pmtiles extract https://download.mapterhorn.com/planet.pmtiles \
  japan-terrain.pmtiles --bbox=115.5,5,153,60 --maxzoom=10
```

Elevation archives are large, and each extra zoom level makes them about three times larger. The area in the example is about
400 MB at zoom level 9, 1.2 GB at zoom level 10 and 13 GB at zoom level 12. Add `--dry-run` to see the size without downloading
anything.

You can usually use a lower maximum zoom level than for the basemap, especially for large areas. Mapterhorn's tiles are 512 pixels
wide, so zoom level 10 has about the same detail as zoom level 11 in a basemap.

#### High detail for a small area

For areas with more precise data, zoom levels 13 and up are available in regional archives. Each one covers a single tile at zoom
level 6 and is named after it, for example `6-32-21.pmtiles`. See
[Mapterhorn data access](https://mapterhorn.com/data-access/).

Extract the low zoom levels from the planet archive and the high ones from the regional archive, and then merge them:

```sh
pmtiles extract https://download.mapterhorn.com/planet.pmtiles \
  low.pmtiles --bbox=0.97,49.62,1.52,49.87 --maxzoom=12
pmtiles extract https://download.mapterhorn.com/6-32-21.pmtiles \
  high.pmtiles --bbox=0.97,49.62,1.52,49.87 --minzoom=13 --maxzoom=15
pmtiles merge low.pmtiles high.pmtiles normandy-terrain.pmtiles
```

### Open an elevation archive

Elevation archives and raster basemap archives have the same file format, so you need to tell ORBAT Mapper that the file contains
elevation data. You can do this in several ways:

- Right-click the map and select _Terrain_ > _Open elevation archive…_.
- Drag the file onto the map. It opens as a basemap, and a message appears for 10 seconds. Select _Use for terrain_ in the message.
- In the standalone file, select the terrain button on the map. See [Level 3](#level-3-standalone-file).

ORBAT Mapper now uses the archive instead of Mapterhorn. Areas outside the archive are flat. You can only use one elevation archive
at a time. To switch to another one, select _Open elevation archive…_ again.

The file is remembered in the same way as a basemap archive, with the same
[limits](#limits-of-a-local-map-file). It reopens by itself only if terrain or hillshading was on. If it can't be reopened, the
_Terrain_ menu shows _Restore_ or _Select_ with the name of the file.

To stop using the archive, select _Terrain_ > _Remove elevation archive_. The file on your disk is not affected. ORBAT Mapper goes
back to the elevation data in `maplibreConfig.json`, or to Mapterhorn if there is none. The standalone file only goes back to
Mapterhorn if you have selected _Use Mapterhorn online_.

### Elevation data on a server

At Level 1 you can also host elevation data on a server. Select **Add map server…**, enter the address and select **Elevation
data**. You can use three types of address:

| Address                                    | Type              | Example                                                       |
| ------------------------------------------ | ----------------- | ------------------------------------------------------------- |
| A file with the extension `.pmtiles`       | Elevation archive | `http://mapserver.example.local:8080/terrain.pmtiles`         |
| A tile address with `{z}`, `{x}` and `{y}` | DEM tile server   | `http://mapserver.example.local:8080/terrain/{z}/{x}/{y}.png` |
| All other addresses                        | TileJSON document | `http://mapserver.example.local:8080/terrain/tiles.json`      |

For a DEM tile server or a TileJSON document, also select the **Encoding**: `Terrarium` or `Mapbox`. ORBAT Mapper can't detect it
from the tiles. See [the warning below](#elevation-data-in-the-configuration) for which one to use. The tile size is detected when
you add the server.

The address is saved in your browser, and replaces any elevation archive you have opened. To stop using a tile server, select
_Terrain_ > _Remove elevation tile server_.

This only affects your own browser. To set up elevation data for all users, add it to `maplibreConfig.json`.

### Elevation data in the configuration

If you add elevation data to `maplibreConfig.json`, all users get terrain and hillshading from your servers instead of from
Mapterhorn. Use the object form of the file, and put the elevation data in `elevation`. There are two types.

For a **PMTiles archive** on your web server, set `sourceType` to `pmtiles` and `url` to the address of the archive:

```json
{
  "elevation": {
    "sourceType": "pmtiles",
    "title": "Local terrain",
    "url": "/maps/terrain.pmtiles"
  }
}
```

The archive must contain PNG or WebP tiles. The tile size is read from the archive.

For a **DEM tile server**, set `sourceType` to `raster-dem`. Use either `tiles` for the tile URL templates or `url` for the address
of a TileJSON document, but not both:

```json
{
  "elevation": {
    "sourceType": "raster-dem",
    "title": "Local terrain",
    "tiles": ["http://mapserver.example.local:8080/terrain/{z}/{x}/{y}.webp"],
    "tileSize": 512,
    "maxZoom": 12,
    "encoding": "terrarium"
  }
}
```

The fields are:

| Field         | Required | Description                                                                                                               |
| ------------- | -------- | ------------------------------------------------------------------------------------------------------------------------- |
| `sourceType`  | yes      | `pmtiles` or `raster-dem`.                                                                                                |
| `url`         | see text | Address of the archive (`pmtiles`) or of a TileJSON document (`raster-dem`).                                              |
| `tiles`       | see text | Tile URL templates (`raster-dem` only). Use `tiles` or `url`, not both.                                                   |
| `title`       | no       | Name shown in the _Terrain_ menu.                                                                                         |
| `encoding`    | no       | How elevation is stored in the tiles: `terrarium` (the default) or `mapbox`. See the warning below.                       |
| `attribution` | no       | Attribution text. For an archive, it replaces the attribution in the archive.                                             |
| `tileSize`    | no       | Width of the tiles in pixels (`raster-dem` only). The default is 512, as used by Mapterhorn. Many other datasets use 256. |
| `minZoom`     | no       | Lowest zoom level of the tiles (`raster-dem` only).                                                                       |
| `maxZoom`     | no       | Highest zoom level of the tiles (`raster-dem` only).                                                                      |
| `bounds`      | no       | Area covered by the tiles, `[west, south, east, north]` (`raster-dem` only).                                              |

::: warning Use the correct encoding
Mapterhorn and most open datasets use `terrarium`. Data from Mapbox and MapTiler uses `mapbox`. With the wrong encoding, the terrain
is wrong.

If you leave out `encoding`, ORBAT Mapper uses the one given in the archive or TileJSON document, if any. An `encoding` in a TileJSON
document always takes priority over the configuration.
:::

ORBAT Mapper uses the first of these that is available:

1. An elevation archive or map server that the user has added in the application.
2. The elevation data in `maplibreConfig.json`.
3. Mapterhorn on the internet.

If the elevation data in the configuration can't be used, for example because the archive is missing from the server, the map has no
terrain and the _Terrain_ menu shows a message. ORBAT Mapper does not fall back to Mapterhorn. Check the browser console for the
cause. Remember that a tile server on a different machine must
[send the `Access-Control-Allow-Origin` header](#use-a-tile-server-on-a-different-machine).

## Level 3: Standalone file

At Level 3 you don't need a web server. The whole application is a single HTML file that you open in your browser, together with a
basemap archive as at Level 2.

There are two ways to get the file:

- Download `orbat-mapper-standalone-<version>.html` from the
  [releases page](https://github.com/orbat-mapper/orbat-mapper/releases).
- Build it yourself. The result is `dist-singlefile/index.html`:

  ```sh
  pnpm run build:singlefile
  ```

Copy the file to the computer where you want to use it, and double-click it to open it in the browser. You can rename the file if
you like.

::: tip File size
The file is about 8 MB, because it contains the whole application, including images and icons, without compression. This doesn't make
the application slow, but compress the file before you send it by email.
:::

### What works

- Everything you need to edit a scenario.
- Loading, saving, importing and exporting scenarios.
- Basemap archives, as at Level 2.
- 3D terrain and hillshading from an elevation archive. See
  [Terrain and hillshading without an internet connection](#terrain-and-hillshading-without-an-internet-connection).
- Storing scenarios in the browser.

::: warning Don't move the file after you start using it
Scenarios in the browser belong to the HTML file at its current location. If you move the file, you won't see them. Download your
scenarios as files before you move it.
:::

### Limitations

Features that need a server are left out of the standalone file. They don't come back if the computer gets an internet connection.

- **No demo scenarios.** They are files on the server.
- **No place name search.** It needs an online service.
- **No `maplibreConfig.json`.** The map has the built-in online basemaps, which work if the computer is online. To use your own map
  server, see [Add a map server without the configuration file](#add-a-map-server-without-the-configuration-file).
- **Basemap archives are not remembered.** You must select the archive again after each reload. See
  [Limits of a local map file](#limits-of-a-local-map-file).
- **Online elevation data is off until you turn it on.** The first time you select the terrain button, choose _Use Mapterhorn online_
  if the computer is online, or _Open elevation archive…_ to use a file. This also turns on terrain and hillshading. Your choice is
  remembered. To change it, right-click the map and select _Terrain_.
- **Links are different.** Addresses in the standalone file contain a `#`, so they don't work in the hosted application.
- **No automatic updates.** To get a newer version, download or build a new file. Put it in the same place with the same name to keep
  access to the scenarios in your browser.

## Mapbundle (planned)

A **mapbundle** is another type of basemap archive that contains the style, fonts and icons as well as the tiles. It will therefore
work with any schema, unlike vector PMTiles archives.

Mapbundles are not supported yet. If you select one, ORBAT Mapper tells you so.
