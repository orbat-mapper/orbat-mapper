# Text to ORBAT

Text to ORBAT is the quickest way to build an order of battle. Type or paste a list of unit names, indented to show the
hierarchy, and the tool works out the unit types and echelons and creates the military symbols for you.

Open it from the start page, or go directly to
[orbat-mapper.app/text-to-orbat](https://orbat-mapper.app/text-to-orbat).

## Basic syntax

Write one unit per line. Indent a line (with 2 spaces or a tab) to make it a subordinate of the unit above. Empty lines are
ignored.

```
1st Infantry Division
  1st Brigade
    1st Battalion
    2nd Battalion
  2nd Brigade
    3rd Battalion
  Artillery Regiment
```

Lines that start with `#` are comments, and are also ignored:

```
# This is a comment
1st Infantry Division
  # Brigade-level units
  1st Brigade
```

## Automatic detection

The tool recognizes common military terms and abbreviations:

- **Echelons**: Division, Brigade, Battalion, Company, Platoon, Squad, Team, Corps, Army (and abbreviations such as div,
  bde, bn, co, plt, sqd)
- **Unit types**: Infantry, Armor, Artillery, Engineer, Reconnaissance, Medical, Airborne, and many more

You can write a number and an echelon abbreviation without a space between them. For example, `2bn` is read as `2 bn` (2nd
Battalion).

If a unit name has no recognized term, the unit gets its parent's unit type and the echelon
below its parent's.

## Custom pattern mappings

Click **Patterns** in the toolbar to see and change the terms used to detect unit types and echelons. You can add, remove and
edit entries.

::: info
Entries are checked from top to bottom, and the first match is used. Put specific entries before general ones, for example
"airborne infantry" before "infantry". In edit mode, drag entries by their handle to reorder them.
:::

To change many entries at once, export the mappings to an Excel spreadsheet, edit them there and import them again.

### Alias syntax

Aliases are plain-text terms. They automatically match common variations, following these rules:

| Syntax       | Example        | Matches                                   | Rule                                                      |
| ------------ | -------------- | ----------------------------------------- | --------------------------------------------------------- |
| `(text)`     | `marine(s)`    | marine, Marines, MARINES                  | Text in parentheses is optional                           |
| several `()` | `armo(u)r(ed)` | armor, Armour, ARMORED, armoured          | You can combine several optional parts                    |
| `.`          | `R.A.`         | RA, R.A., r.a., R.A                       | Dots are optional                                         |
| space        | `anti tank`    | anti tank, Anti-Tank, ANTITANK, anti.tank | A space matches a space, hyphen or dot, or nothing at all |

Aliases only match whole words, so `inf` matches "2nd inf" but not "information".

Upper and lower case and accents make no difference. For example, the alias "blinde" also matches "blindé".

### Raw regex patterns

Aliases can't handle everything, such as case-sensitive abbreviations (`AT`, `RM`) or patterns with digits (`BM-21`). For
these, use the **Patterns** field. Each pattern is a regular expression and is used exactly as you write it.

## Metadata syntax

Sometimes the unit name isn't enough to find the right symbol. You can then add metadata, which is used to find the symbol but
is not shown in the unit name.

### Pipe syntax

Put the metadata after a single `|`:

```
1st | tank bn
```

The unit is shown as "1st" and gets a tank battalion symbol.

### Double-slash syntax

You can use `//` instead of the pipe. Everything after it is metadata:

```
1st // tank bn
```

### Bracket syntax

You can also put metadata in square brackets:

```
2nd Art [bty]
```

The unit is shown as "2nd Art", and "bty" (battery) determines the echelon. A line can have several pairs of brackets.

::: info
The metadata is checked first. The unit name is only used for what the metadata doesn't cover.
:::

## Settings

Click **Settings** in the toolbar to change these options:

- **Autocomplete**: show suggestions while you type.
- **Match input case**: make the suggestions follow the case of what you type.
- **Split fields**: use commas to separate fields. See [Split fields](#split-fields).
- **Starting echelon**: the echelon of the top-level unit when none is detected. The default is Brigade. Its subordinates get
  progressively smaller echelons.

## Split fields

Turn on **Split fields** in the Settings menu to enter a short name and a description together with the unit name, separated by
commas.

You can choose between two field orders:

| Order                         | Example                                  |
| ----------------------------- | ---------------------------------------- |
| name, short name, description | `Alpha Company, A, Main assault element` |
| short name, name, description | `A, Alpha Company, Main assault element` |

- A single value is used as the name.
- Two values are used as the first two fields in the order you chose.
- Everything after the second comma is the description.

::: info
All the fields are used to find the symbol, so terms in the short name or description also count.
:::

You can combine split fields with metadata:

```
A, Alpha Company | infantry bn
A, Alpha Company [armor]
```

## Editor features

### Paste from Word and other documents

When you paste or drag text from Microsoft Word, Word for the web, Google Docs or a web page, the editor keeps the hierarchy.
Paragraph indents and the levels of bulleted and numbered lists become indentation, and the bullets and numbers are removed. If
you paste under an indented line, the new units are added at that level.

Text without any indentation is pasted as plain text.

### Indent many lines at once

Press <kbd>Tab</kbd> to indent the current line one level, and <kbd>Shift</kbd>+<kbd>Tab</kbd> to outdent it. Both work on
every line that has a cursor or a selection, so you can quickly turn a flat list into a hierarchy:

- Hold <kbd>Ctrl</kbd> (<kbd>⌘</kbd> on a Mac) and click to place cursors on several lines. They don't have to be next to each
  other.
- Hold <kbd>Alt</kbd> and drag to place a cursor on each line in a block.
- Press <kbd>Ctrl</kbd>+<kbd>D</kbd> (<kbd>⌘</kbd>+<kbd>D</kbd> on a Mac) to select the word at the cursor. Press it again to
  add the next occurrence. For example, select "Battalion", repeat until all the battalions are selected, and press
  <kbd>Tab</kbd>.

Press <kbd>Esc</kbd> to go back to one cursor.

### Autocomplete

When **Autocomplete** is on, the editor suggests unit types and echelons as you type, together with their symbols.

### Pattern and icon browsers

- **Patterns** shows all the entries used to detect icons and echelons, with their priority. Drag the handles to reorder them.
- **Icons** lets you browse all the available icon codes and their aliases.

### Debug info

Turn on **Debug info** in the output panel to see the echelon and icon code of each unit in the tree.

## Output options

The panel on the right shows a live preview of your ORBAT as a tree with military symbols. When you are happy with it, there are
several ways to use it.

### Open in editor

Click **Open** to open the ORBAT as a new scenario in the scenario editor.

### Copy to clipboard

Click **Copy** to copy the ORBAT as JSON. You can then paste it into the scenario editor.

### Drag and drop

Drag units by their icons directly into the ORBAT tree of the scenario editor.

### Export

Click **Export** to download the ORBAT in one of these formats:

- **Battle Staff Tools JSON**: the Spatial Illusions format.
- **ORBAT Mapper Scenario**: a full scenario file that you can load in ORBAT Mapper.
