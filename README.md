# Join two CSV files

> Part of a set of thirty-six small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

Two exports, one shared column, and a spreadsheet function you would rather not write again. This page does the join and then tells you the part you usually find out too late: how many rows did not match.

Each of the two sides can be dropped in as a file or pasted as text.

https://mr-noor-aldeen.github.io/sheetmerge/

Part of a set of thirty-six small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

## What it does

- Reads two CSV files, comma or semicolon.
- Matches on the column you pick in each file, ignoring case and surrounding spaces by default.
- Brings across only the columns you tick.
- Left join keeps every row from the main file; inner join keeps only the matches.
- Reports rows with no match, rows with an empty key, and keys that appear more than once in the second file (the first one is used, and you are told about the rest).
- Renames a column if the same name exists in both files, instead of silently overwriting one.

## Why the report matters

A join that quietly drops rows looks exactly like a join that worked. `1200` rows in, `1187` rows out, and nobody notices until a customer asks where their order went. The count and the first few missing keys are on screen before you download.

## Runs offline

One page, two scripts, no dependencies, no network calls. Open `index.html` from disk and it works.

## Checks

```
node test.js
```

Fifteen checks: matches, misses, inner and left joins, case handling, empty keys, duplicate keys, column name collisions and rows longer than the header.
