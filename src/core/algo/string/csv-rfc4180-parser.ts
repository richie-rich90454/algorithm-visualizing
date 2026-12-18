/**
 * csv-rfc4180-parser.ts - A character-by-character CSV reader.
 *
 * The parser follows RFC 4180: records are separated by CRLF (a lone LF is
 * also accepted), fields by commas, and a field may be quoted. Inside quotes a
 * comma or line break is data, and two consecutive quotes stand for one literal
 * quote. A small state machine tracks the current field, record, and whether
 * the reader is inside a quoted field.
 *
 *   Time:  O(n)
 *   Space: O(n) for the parsed records
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Render the input characters, marking the cursor.
 *
 * @param text The CSV text.
 * @param cursor Current character index.
 * @param final Whether the whole input has been consumed.
 * @returns Character entities.
 */
function textEntities(text: string, cursor: number, final = false): VisualEntity[] {
    return makeCharacters(text, "csv").map((char) => {
        const at = Number(char.metadata["index"]);
        const state: EntityState = final
            ? "sorted"
            : at === cursor
              ? "comparing"
              : at < cursor
                ? "visited"
                : "unvisited";
        return { ...char, state };
    });
}

/**
 * The CSV generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = (
        typeof task.text === "string" ? task.text : 'name,age\r\n"Doe, John",42\r\n"Say ""hi""",7'
    ).slice(0, 200);

    const rows: string[][] = [];
    let row: string[] = [];
    let field = "";
    let inQuotes = false;
    let cursor = 0;
    let step = 0;
    let touched = false;

    const frame = (
        codeLineNumber: number,
        description: string,
        meta: VisualFrame["meta"] = {},
        final = false,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: textEntities(text, cursor, final),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: {
            index: cursor,
            inQuotes,
            field,
            row: row.slice(),
            rows: rows.map((record) => record.slice()),
            ...meta,
        },
    });

    yield frame(0, "Start a new record and an empty field.");

    while (cursor < text.length) {
        const char = text[cursor] as string;
        touched = true;
        yield frame(3, `Read character ${cursor}: ${JSON.stringify(char)}.`);

        if (inQuotes) {
            if (char === '"') {
                if (text[cursor + 1] === '"') {
                    field += '"';
                    cursor += 2;
                    yield frame(1, "A doubled quote inside a field becomes one literal quote.", {
                        escaped: true,
                    });
                } else {
                    inQuotes = false;
                    cursor += 1;
                    yield frame(1, "A lone quote closes the quoted field.", { escaped: false });
                }
            } else {
                field += char;
                cursor += 1;
                yield frame(6, `Append ${JSON.stringify(char)} inside the quoted field.`);
            }
        } else if (char === '"' && field === "") {
            inQuotes = true;
            cursor += 1;
            yield frame(2, "A quote at the start of a field opens quoting.");
        } else if (char === ",") {
            row.push(field);
            field = "";
            cursor += 1;
            yield frame(4, `A comma ends field ${row.length - 1}.`);
        } else if (char === "\r" || char === "\n") {
            row.push(field);
            rows.push(row);
            row = [];
            field = "";
            if (char === "\r" && text[cursor + 1] === "\n") cursor += 2;
            else cursor += 1;
            touched = false;
            yield frame(5, `A line break ends record ${rows.length - 1}.`);
        } else {
            field += char;
            cursor += 1;
            yield frame(6, `Append ${JSON.stringify(char)} to the current field.`);
        }
    }

    if (touched) {
        row.push(field);
        rows.push(row);
    }

    yield frame(
        7,
        `Parsed ${rows.length} record(s): ${rows.map((record) => `[${record.map((value) => JSON.stringify(value)).join(", ")}]`).join(", ")}.`,
        { final: true },
        true,
    );
}

/** The CSV parser module. */
const module: AlgorithmModule = {
    id: "csv-rfc4180-parser",
    name: "CSV Parser (RFC 4180)",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: 'name,age\r\n"Doe, John",42\r\n"Say ""hi""",7' },
    visualType: "text",
    run,
    pseudocode: [
        "start a new record and an empty field",
        "inside quotes: a doubled quote is one literal quote, a lone quote closes the field",
        "outside quotes: a quote at the start of a field opens quoting",
        "for each character, dispatch on the parser state",
        "outside quotes: a comma ends the current field",
        "outside quotes: a line break ends the field and the record",
        "append any other character to the current field",
        "done: return the parsed records",
    ],
    education: {
        intuition:
            "CSV looks like splitting on commas until quoted fields appear. Quotes suspend the normal meaning of commas and line breaks, and a doubled quote is the escape for a quote character. Tracking only two facts, whether we are inside quotes and what the current field contains, is enough to read the format exactly.",
        invariants: [
            "The completed records plus the current row and field always equal the input prefix consumed so far.",
            "A comma or line break is treated as a separator only while outside quotes.",
            "Every doubled quote inside a quoted field contributes exactly one quote to the field.",
        ],
        correctness:
            "Each character is dispatched by the state machine to exactly one rule, and each rule appends to the field or closes a field or record in the way the grammar prescribes. By induction on the number of characters read, the stored records reconstruct the consumed prefix. At end of input the remaining field and row are flushed when non-empty, so the result is the full parse.",
        complexityRationale:
            "Every character is examined once and each branch does constant work, so time is linear. The output stores every character of the input inside fields and rows, so space is O(n) apart from the frames.",
        uses: [
            "Importing spreadsheet and database exports",
            "Reading tabular logs and configuration data",
            "Interoperating with RFC 4180 tooling in data pipelines",
        ],
        references: [
            "Shafranovich, Common Format and MIME Type for Comma-Separated Values (CSV) Files, RFC 4180, 2005",
            "Aho, Lam, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, lexical analysis chapter",
        ],
        workedExample:
            'For the line "Doe, John",42 the opening quote starts a quoted field. The comma is appended rather than splitting, the closing quote ends the field, and the following comma separates "Doe, John" from "42". The record is therefore two fields, not three.',
    },
};

export default module;
