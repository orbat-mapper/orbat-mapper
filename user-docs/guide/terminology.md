<script setup>
import DocMilSymbol from "../components/DocMilSymbol.vue";
</script>

# Terminology

This page explains the terms you will come across when you build a scenario. The underlying data model is loosely inspired
by the [Military Scenario Definition Language (MSDL)](https://en.wikipedia.org/wiki/Military_Scenario_Definition_Language).

## Sides and groups

A scenario consists of _units_ organized into _sides_ and _groups_. A side typically represents a nation or a coalition.
In a WWII scenario, for example, the sides would typically be _Allied forces_ and _Axis forces_.

Each side has a standard identity (affiliation), which determines the color and shape of its unit icons. The most common
identities are friend, neutral and hostile:

<div class="grid grid-cols-3 gap-0 items-center justify-items-center content-end">
    <DocMilSymbol sidc="10031000000000000000" />
    <DocMilSymbol sidc="10041000000000000000" />
    <DocMilSymbol sidc="10061000000000000000" />
    <p>Friend</p>
    <p>Neutral</p>
    <p>Hostile</p>
</div>

You can also choose custom colors. They are useful when you don't want to present a side as hostile, or when you want to
tell nations apart by symbol color.

<div class="grid grid-cols-3 gap-0 items-center justify-items-center content-end">
    <DocMilSymbol sidc="10031000000000000000" :modifiers="{fillColor: '#aab074'}"/>
    <DocMilSymbol sidc="10031000000000000000" :modifiers="{fillColor: '#ffd00b'}"/>
    <DocMilSymbol sidc="10031000000000000000" :modifiers="{fillColor: '#ff3333'}"/>
</div>

Within a side, you can organize units into groups. A group can represent anything you like, for example a branch (army,
navy, air force), a task force or a battlefront. Groups are optional: you can also place units directly under a side.

Sides and groups contain one or more unit hierarchies. The unit at the top of a hierarchy is called the _root unit_.

## Units

A unit is the basic building block of a scenario. It usually represents a military unit, such as a platoon, company or
battalion, but it can also represent infrastructure, a vehicle or other equipment.

<div class="grid grid-cols-3 gap-0 items-center justify-items-center content-end">
    <DocMilSymbol sidc="10031000161211000000" />
    <DocMilSymbol sidc="10031000141205000000" />
    <DocMilSymbol sidc="10061000151301020000" />
</div>

Units are organized in a tree structure:

![ORBAT](images/unit-hierarchy.png)

Each unit has a set of attributes. The most common are:

- _name_
- _symbol/icon_
- _location_

Units can also have additional attributes, such as:

- _description_
- _image_
- _url_
- _symbol modifiers_
- _average speed_
- _maximum speed_

### Unit state

The state of a unit is the set of values its attributes have at a given time. A unit's location changes as it moves, for
example, and its symbol may change if it is damaged or destroyed. ORBAT Mapper is not a simulation tool, but it can record
how some unit attributes change as the scenario unfolds.

### Table of Organization and Equipment (TO&E)

A military unit consists of personnel and equipment. This composition is often described in a [Table of Organization and
Equipment (TO&E)](https://en.wikipedia.org/wiki/Table_of_organization_and_equipment), which outlines the structure, roles
and responsibilities of the unit's personnel, and the types and quantities of its equipment.

ORBAT Mapper has basic support for TO&E data.

## Map layers and features

A scenario map is made up of several layers. The _base layer_ is at the bottom. On top of it you can add _map layers_ and
_feature layers_.

A map layer shows raster images, such as aerial photos or scanned maps. A feature layer contains _features_: points, lines
and polygons that you draw and style on the map.

[//]: # "## Events"
[//]: #
[//]: # "How you organize a scenario is up to you. One example is the Falklands demo scenario. It consists of two sides, Great"
[//]: # "Britain and Argentina."
[//]: #
[//]: # "![](images/sides-and-groups.png)"
