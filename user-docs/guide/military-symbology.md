<script setup>
import DocMilSymbol from "../components/DocMilSymbol.vue";
</script>

# Military symbology

ORBAT Mapper primarily uses the military map symbols defined in
[MIL-STD-2525D](https://www.jcs.mil/Portals/36/Documents/Doctrine/Other_Pubs/ms_2525d.pdf) and
[NATO APP-6D](https://nso.nato.int/nso/nsdd/main/standards/ap-details/1912/EN) for units, equipment and installations. The
symbols are drawn by the excellent [Milsymbol](https://spatialillusions.com/milsymbol/index.html) library.

<div class="grid grid-cols-4 gap-8 items-center justify-items-center content-end">
    <DocMilSymbol sidc="10031000131211004600" /> 
    <DocMilSymbol sidc="10061000151205010000" />
    <DocMilSymbol sidc="10031500331105030000" />
    <DocMilSymbol sidc="10032000001213010000" />
    <DocMilSymbol sidc="10011000000000000000" />
    <DocMilSymbol sidc="10031000000000000000" />
    <DocMilSymbol sidc="10041000000000000000" />
    <DocMilSymbol sidc="10061000000000000000" />
</div>

Military symbols may look strange at first, but they follow a logical system that is easy to read once you know the basics.
Here are some good places to start:

- [Military Symbols Study Guide](https://mgrs-mapper.com/blog/military_symbols_fundamentals/)
- [NATO Joint Military Symbology on Wikipedia](https://en.wikipedia.org/wiki/NATO_Joint_Military_Symbology)
- The standards themselves:
  [MIL-STD-2525D](https://www.jcs.mil/Portals/36/Documents/Doctrine/Other_Pubs/ms_2525d.pdf) and
  [NATO APP-6D](https://nso.nato.int/nso/nsdd/main/standards/ap-details/1912/EN)

## Symbol identification codes

MIL-STD-2525D and APP-6D identify each symbol with a 20-digit symbol identification code (SIDC). You rarely need to work
with these codes directly, but it is useful to know how they are built up. To explore them, try the
[Joint military symbology explorer](https://explorer.milsymb.net/#/explore/) or browse the standards.

### Legacy symbol codes

Earlier versions of the standards use a shorter, letter-based code, and many systems still rely on it. ORBAT Mapper can
convert letter-based codes to numeric codes with the
[convert-symbology](https://github.com/orbat-mapper/convert-symbology) library. Most symbols from MIL-STD-2525C and APP-6C
are also available in MIL-STD-2525D and APP-6D, but they may look different.

## Differences between MIL-STD-2525D and APP-6D

You can choose between MIL-STD-2525D and APP-6D for each scenario. The most notable difference is that only APP-6D has
symbols for dismounted individuals:

<div class="grid grid-cols-2 gap-8 items-center justify-items-center content-end">
    <DocMilSymbol sidc="10032700001101010039" />
    <DocMilSymbol sidc="10032700001102090001" />
</div>

## Custom unit symbols

If the standard symbols don't cover your needs, you can create your own. See
[Custom symbols](./custom-symbols.md).

![Custom unit symbols example](images/custom-symbols-small.jpg)
