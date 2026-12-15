// Flatten a JSON array of nested objects into a dotted-column CSV table.
//
// JSON.parse does the decoding (escapes, numbers, unicode) at native
// speed. Each row is walked once, collecting [column, finishedCell]
// pairs; column names live in a null-prototype object so keys such as
// "__proto__" and "constructor" behave like any other name. After the
// walk the column names are sorted with JavaScript's default string
// order (UTF-16 code units) and each row is assembled by dropping its
// cells into a pre-sized array of empty strings and joining once.
//
// Cell forms: a string as itself, a number/boolean via String (the same
// text JSON.stringify writes), null as empty, an array as compact
// JSON.stringify text, a nested object flattened with dotted keys, an
// empty object naming no column. A field is quoted exactly when it
// holds a comma, a double quote, an LF or a CR, with inner quotes
// doubled. Every line, header included, ends with one LF.
//
// Reads the single case file in $MAKEFUN_INPUT_DIR (default /input) and
// writes the matching .out file in $MAKEFUN_OUTPUT_DIR (default
// /output). With no input directory present it falls back to
// stdin/stdout so the listing's sample check works locally.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";

function quote(field) {
  return field.includes(",") ||
    field.includes('"') ||
    field.includes("\n") ||
    field.includes("\r")
    ? '"' + field.replaceAll('"', '""') + '"'
    : field;
}

// Append [column, cell] pairs for every leaf under obj to pairs, and
// record each column name in columns. prefix is "" at the top level,
// otherwise the dotted path so far including its trailing dot.
function walk(obj, prefix, pairs, columns) {
  for (const key of Object.keys(obj)) {
    const value = obj[key];
    const name = prefix + key;
    if (value !== null && typeof value === "object") {
      if (Array.isArray(value)) {
        columns[name] = true;
        pairs.push(name, quote(JSON.stringify(value)));
      } else {
        walk(value, name + ".", pairs, columns);
      }
    } else {
      columns[name] = true;
      pairs.push(
        name,
        value === null
          ? ""
          : typeof value === "string"
            ? quote(value)
            : String(value),
      );
    }
  }
}

function solve(text) {
  const rows = JSON.parse(text);
  const columns = Object.create(null);
  const rowPairs = new Array(rows.length);
  for (let i = 0; i < rows.length; i++) {
    const pairs = [];
    walk(rows[i], "", pairs, columns);
    rowPairs[i] = pairs;
  }

  const names = Object.keys(columns).sort();
  const index = Object.create(null);
  for (let i = 0; i < names.length; i++) index[names[i]] = i;

  const lines = new Array(rows.length + 1);
  lines[0] = names.map(quote).join(",");
  const cells = new Array(names.length);
  for (let i = 0; i < rows.length; i++) {
    cells.fill("");
    const pairs = rowPairs[i];
    for (let j = 0; j < pairs.length; j += 2) {
      cells[index[pairs[j]]] = pairs[j + 1];
    }
    lines[i + 1] = cells.join(",");
  }
  return lines.join("\n") + "\n";
}

const inDir = process.env["MAKEFUN_INPUT_DIR"] || "/input";
const outDir = process.env["MAKEFUN_OUTPUT_DIR"] || "/output";
let names = [];
try {
  names = readdirSync(inDir).filter((name) => name.endsWith(".in"));
} catch {
  names = [];
}
if (names.length === 0) {
  process.stdout.write(solve(readFileSync(0, "utf8")));
} else {
  const name = names[0];
  const text = readFileSync(inDir + "/" + name, "utf8");
  writeFileSync(outDir + "/" + name.slice(0, -3) + ".out", solve(text));
}
