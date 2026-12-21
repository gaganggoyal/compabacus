const mapping =
  'Map columns to UTR,Direction,Amount. Use CREDIT or CR, e.g. 434512345678,CR,"9,999.00".';

// Preserve empty fields. Never guess the amount from a narration, balance or debit column.
function splitRow(line: string) {
  const separator = line.includes("\t") ? "\t" : ",";
  const fields: string[] = [];
  let quoted = false;
  let start = 0;
  for (let i = 0; i <= line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    if (i === line.length || (!quoted && line[i] === separator)) {
      const field = line.slice(start, i).trim();
      if (field.includes('"') && !/^"(?:[^"]|"")*"$/.test(field)) return null;
      fields.push(
        field.replace(/^"|"$/g, "").replaceAll('""', '"').trim().toUpperCase(),
      );
      start = i + 1;
    }
  }
  return fields;
}

function rupees(value: string) {
  const number = value.replace(/^(?:INR|₹)|(?:INR|₹)$/, "").trim();
  // Accept standard thousands or Indian lakh grouping, never arbitrary comma removal.
  if (
    !/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(
      number,
    )
  )
    return;
  const plain = number.replaceAll(",", "");
  if (/^\d{1,8}(?:\.\d{1,2})?$/.test(plain)) return plain;
}

export function parseStatement(raw: string) {
  const lines = raw
    .split(/\r\n?|\n/)
    .map((line, i) => ({ line, number: i + 1 }))
    .filter((r) => r.line.trim());
  const first = splitRow(lines[0]?.line ?? "");
  const header =
    first?.length === 3 &&
    /^(UTR|UTR NO|UTR NUMBER|REFERENCE)$/.test(first[0]) &&
    /^(DIRECTION|TYPE|CR\/DR|DR\/CR|TRANSACTION TYPE)$/.test(first[1]) &&
    /^AMOUNT( \(INR\))?$/.test(first[2]);
  if (header) lines.shift();
  const unknownHeader =
    !header &&
    first?.some((field) =>
      /^(UTR|BALANCE|DATE|DIRECTION|TYPE|AMOUNT|REFERENCE|TRANSACTION TYPE)$/.test(
        field,
      ),
    );
  // An unmatched quote might make a subsequent physical line part of a quoted field.
  const malformed = lines.some(({ line }) => !splitRow(line));
  return lines.map(({ line, number }) => {
    const fields = splitRow(line);
    const [ref = "", direction, value = ""] = fields ?? [];
    const amount = rupees(value);
    let issue = "";
    if (malformed)
      issue =
        (fields
          ? "Fix invalid quotes in the statement. "
          : "Invalid quotes. ") + mapping;
    else if (unknownHeader || fields?.length !== 3) issue = mapping;
    else if (!/^[A-Z0-9]{10,22}$/.test(ref))
      issue = "Expected a 10–22 character alphanumeric UTR. " + mapping;
    else if (!["CREDIT", "CR"].includes(direction))
      issue = "Incoming credits only. " + mapping;
    else if (!amount) issue = "Invalid rupee amount. " + mapping;
    return { number, ref, amount: amount ?? value, issue };
  });
}
