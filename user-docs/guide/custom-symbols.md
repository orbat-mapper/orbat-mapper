# Custom symbols

If the standard military symbols don't cover your needs, you can create your own unit symbols from images and SVG files.

![Custom unit symbols example](images/custom-unit-symbols.png)

## Add custom symbols

Open the **Settings** tab in the sidebar and go to the _Custom unit symbols_ section:

![Custom symbols settings](images/custom-symbols-panel.png)

Click _Add_ to open the _Add custom symbol_ form:

![Add custom symbol form](images/add-symbol-form.png)

### Name

Give your custom symbol a descriptive name.

### URL/URI

Enter the address of the symbol image. You can use:

- A regular URL to an image file, for example `https://example.com/symbol.png`.
  [CORS restrictions](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS) apply.
- A [Data URL](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Schemes/data) containing a base64-encoded image or
  SVG file, for example `data:image/png;base64,...`.

:::info
A Data URL contains the image itself, encoded as text. Symbols added this way are stored in the scenario file, so the file
is self-contained and easy to move. The downside is that large images make the scenario file much larger.
:::

You can use PNG, SVG, JPEG and any other image format that web browsers support. SVG and PNG images with transparent
backgrounds give the best results. SVG images can be scaled to any size without losing quality, and are usually smaller than
raster images.

:::warning
If you use an external URL, make sure that you have permission to use the image and that its server allows cross-origin
requests. [Hotlinking](https://en.wikipedia.org/wiki/Inline_linking) images from other websites without permission may
violate their terms of service.
:::

### Corresponding SIDC

Enter the symbol identification code (SIDC) of the standard symbol that is closest to your custom symbol. ORBAT Mapper uses
it when you filter and select units, and may use it when exporting to formats that support SIDCs.

## Edit custom symbols

Your symbol now appears in the list of custom symbols:

![Custom symbols list](images/custom-symbols-list.png)

To edit or delete symbols, click _Edit symbols_. You can also double-click a row in the list to open the edit form.

![Edit custom symbol form](images/custom-symbols-edit.png)

## Use custom symbols

Click the symbol icon in the unit details panel to open the symbol picker:

![Open symbol picker](images/custom-symbols-open-picker.png)

Your symbols are in the _Custom symbol_ tab:

![Custom symbol picker](images/custom-symbols-picker.png)

To switch back to a standard military symbol, select one from the _Browse_ tab.

## Where to find symbol icons

These are good places to start:

- [Iconify.design](https://icon-sets.iconify.design/) - a large collection of open-source icon sets.
- [Icônes](https://icones.js.org/) - a fast icon explorer based on Iconify.
- [Icon Archive](https://iconarchive.com/) - a large collection of icon sets in different styles and formats.

Some tips:

- Choose SVG icons when you can. They stay sharp at any size.
- Choose icons with transparent backgrounds, so that they work on different maps.
- Check the license to make sure you are allowed to use the icons in your project.
- Avoid large images.
- Test the icons on different backgrounds and at different sizes. A thin outline or a shadow can make them easier to see.

## Troubleshooting

If your custom symbol doesn't show up correctly:

- Open the URL or Data URL in a web browser to check that it is correct and accessible.
- If the symbol appears in the list of custom symbols but not on the map, the cause may be a
  [CORS problem](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS/Errors): browsers can block images from
  servers that don't allow cross-origin requests. Host the image on a different server or use a Data URL instead.
