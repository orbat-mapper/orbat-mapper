# Load and save scenarios

ORBAT Mapper stores your scenarios on your own computer. By default they are kept in your browser's storage
([IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)), and you can also download them as files.

Nothing is uploaded unless you choose to [share a scenario online](sharing-scenarios). Sharing uploads an encrypted copy
that expires after 90 days, so don't use it as a backup.

::: warning
Browser storage is not a backup. Clearing your browser data deletes all your scenarios, and the browser may also clear
the storage by itself if it runs out of space.

**Download your scenarios regularly to back them up.**

:::

## Scenario files

An ORBAT Mapper scenario is a single `.json` file. To load one, drag it onto the ORBAT Mapper window, or select
_Load scenario..._ from the _File_ menu.

You can load scenario files from your computer or from a URL.
