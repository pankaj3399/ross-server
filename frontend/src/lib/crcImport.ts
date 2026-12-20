/**
 * CSV import for CRC controls. Columns are matched by header NAME, never by position, so they can be
 * reordered freely. Unknown columns are reported and ignored; optional columns that are absent (or
 * blank cells) are left out of the result, so overwriting a control keeps its existing values.
 */

const COLUMN_ALIASES: Record<string, string> = {
  title: "control_title",
  category_id: "category",
  statement: "control_statement",
  timeline: "expected_timeline",
};

const REQUIRED_COLUMNS = ["control_id", "control_title", "category", "priority"];
const OPTIONAL_COLUMNS = ["control_statement", "control_objective", "risk_description", "expected_timeline"];
const KNOWN_COLUMNS = [...REQUIRED_COLUMNS, ...OPTIONAL_COLUMNS];

export type ControlCsvRow = Partial<
  Record<
    | "control_id"
    | "control_title"
    | "category"
    | "priority"
    | "control_statement"
    | "control_objective"
    | "risk_description"
    | "expected_timeline",
    string
  >
>;

/** Handles quoted fields, doubled-quote escaping ("") and newlines inside quotes. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const endRow = () => {
    row.push(cell.trim());
    if (row.some((value) => value.length > 0)) rows.push(row);
    row = [];
    cell = "";
  };

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else inQuotes = false;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      endRow();
    } else cell += c;
  }

  if (inQuotes) throw new Error("The CSV has an unclosed quote. Fix it and try again.");
  endRow();
  return rows;
}

const toColumnName = (header: string) => {
  const name = header
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return COLUMN_ALIASES[name] ?? name;
};

/** Throws an Error with a user-facing message when the header row can't be mapped safely. */
export function parseControlsCsv(text: string): { rows: ControlCsvRow[]; ignoredColumns: string[] } {
  const [headers, ...records] = parseCsv(text);
  if (!headers || records.length === 0) {
    throw new Error("CSV must have a header row and at least one data row");
  }

  const columns = headers.map(toColumnName);
  const missing = REQUIRED_COLUMNS.filter((name) => !columns.includes(name));
  if (missing.length > 0) {
    throw new Error(`CSV is missing required column(s): ${missing.join(", ")}`);
  }
  const duplicates = KNOWN_COLUMNS.filter((name) => columns.filter((column) => column === name).length > 1);
  if (duplicates.length > 0) {
    throw new Error(`CSV has more than one column for: ${duplicates.join(", ")}`);
  }

  const rows = records.map((record) => {
    const row: Record<string, string> = {};
    columns.forEach((name, i) => {
      if (KNOWN_COLUMNS.includes(name) && record[i]) row[name] = record[i];
    });
    return row as ControlCsvRow;
  });

  return { rows, ignoredColumns: headers.filter((header, i) => header && !KNOWN_COLUMNS.includes(columns[i])) };
}
