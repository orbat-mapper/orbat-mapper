Import and export of MilX layers, e.g. from https://www.map.army/

Point symbols import as units and tactical graphics as control measures.

`src/lib/milx` reads and interprets the files. It is copied as is from TacTrace commit
`88ff92b375756abba047cae4839150537b9ad1ab`: make changes there first, then copy the
folder again.

This folder holds what is ORBAT Mapper's own: `convert.ts` turns the interpreted items
into units and layer items, and `writeMilX.ts` exports.

https://www.gs-soft.com/CMS/en/products/mssstick-mss-and-milx/milx
