/**
 * bibtex-parser.ts – BibTeX Parser
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A BibTeX database is a sequence of entries that look like
 * @type{key, field = value, ...}. The parser finds each '@', reads the entry
 * type and key, then reads fields until the entry's closing delimiter. A value
 * may be brace-balanced, quoted, or a bare token, so the reader tracks brace
 * depth instead of stopping at the first '}'.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – every character is read once
 *   Space: O(n) for the parsed entries
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The BibTeX source is drawn as character boxes.
 *   - The span being parsed is YELLOW (comparing).
 *   - Everything before the cursor is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Field names are lowercased.
 *   - Braced values keep their inner braces, so {a {b} c} parses as a {b} c.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** One parsed BibTeX entry. */
interface Entry {
    type: string;
    key: string;
    fields: Record<string, string>;
}

/**
 * Build the character entities for the current span.
 *
 * @param source The full BibTeX text.
 * @param from First character of the active span.
 * @param to One past the last character of the active span.
 * @param done When true every character is painted as consumed.
 */
function makeView(source: string, from: number, to: number, done: boolean): VisualEntity[] {
    return makeCharacters(source).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (done || index < from) state = "sorted";
        else if (index >= from && index < to) state = "comparing";
        return { ...char, state };
    });
}

/**
 * The BibTeX parser generator.
 *
 * @param input `{ bibtex }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bibtex?: string } | null) ?? {};
    const source =
        typeof task.bibtex === "string"
            ? task.bibtex
            : '@article{einstein1905,\n  author = {Albert Einstein},\n  title = "On the Electrodynamics of Moving Bodies",\n  year = 1905\n}\n@book{knuth1984,\n  author = {Donald E. Knuth},\n  title = {The TeXbook},\n  publisher = {Addison-Wesley}\n}';

    const entries: Entry[] = [];
    let pos = 0;
    let step = 0;
    let current: Entry | null = null;

    const frame = (
        from: number,
        to: number,
        description: string,
        codeLineNumber: number,
        done = false,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeView(source, from, to, done),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: {
            position: pos,
            entries: entries.map((entry) => `${entry.type}:${entry.key}`),
            fields: current ? Object.keys(current.fields) : [],
        },
    });

    yield frame(0, 0, "Start at the first entry with an empty database.", 0);

    while (pos < source.length) {
        const at = source.indexOf("@", pos);
        if (at === -1) break;
        pos = at + 1;

        const typeStart = pos;
        while (pos < source.length && /[A-Za-z]/.test(source[pos] ?? "")) pos += 1;
        const type = source.slice(typeStart, pos).toLowerCase();
        yield frame(typeStart, pos, `Read the entry type "${type}".`, 1);

        const open = source[pos];
        if (open !== "{" && open !== "(") {
            pos += 1;
            continue;
        }
        const close = open === "{" ? "}" : ")";
        pos += 1;
        while (pos < source.length && /\s/.test(source[pos] ?? "")) pos += 1;

        const keyStart = pos;
        while (pos < source.length && source[pos] !== "," && source[pos] !== close) pos += 1;
        const key = source.slice(keyStart, pos).trim();
        current = { type, key, fields: {} };
        yield frame(keyStart, pos, `Read the citation key "${key}".`, 2);
        if (source[pos] === ",") pos += 1;

        while (pos < source.length) {
            while (pos < source.length && /\s/.test(source[pos] ?? "")) pos += 1;
            if (source[pos] === close) {
                pos += 1;
                break;
            }
            if (source[pos] === ",") {
                pos += 1;
                continue;
            }

            const nameStart = pos;
            while (pos < source.length && /[A-Za-z0-9_-]/.test(source[pos] ?? "")) pos += 1;
            const name = source.slice(nameStart, pos).toLowerCase();
            if (!name) {
                pos += 1;
                continue;
            }
            yield frame(nameStart, pos, `Read the field name "${name}".`, 3);
            while (pos < source.length && /\s/.test(source[pos] ?? "")) pos += 1;
            if (source[pos] === "=") pos += 1;
            while (pos < source.length && /\s/.test(source[pos] ?? "")) pos += 1;

            const valueStart = pos;
            let value = "";
            if (source[pos] === "{") {
                let depth = 1;
                let cursor = pos + 1;
                while (cursor < source.length && depth > 0) {
                    if (source[cursor] === "{") depth += 1;
                    else if (source[cursor] === "}") depth -= 1;
                    cursor += 1;
                }
                value = source.slice(pos + 1, depth === 0 ? cursor - 1 : cursor);
                pos = cursor;
            } else if (source[pos] === '"') {
                let cursor = pos + 1;
                while (cursor < source.length && source[cursor] !== '"') cursor += 1;
                value = source.slice(pos + 1, cursor);
                pos = Math.min(cursor + 1, source.length);
            } else {
                let cursor = pos;
                while (cursor < source.length && source[cursor] !== "," && source[cursor] !== close)
                    cursor += 1;
                value = source.slice(pos, cursor).trim();
                pos = cursor;
            }
            yield frame(
                valueStart,
                pos,
                `Read the value of "${name}" (${value.length} character(s)).`,
                4,
            );

            if (current) current.fields[name] = value;
            yield frame(valueStart, pos, `Store "${name}" in entry "${key}".`, 5);

            if (source[pos] === ",") {
                yield frame(
                    pos,
                    Math.min(pos + 1, source.length),
                    "Comma: read the next field.",
                    6,
                );
                pos += 1;
            }
        }

        if (current) entries.push(current);
        yield frame(
            at,
            pos,
            `Finish entry "${key}": ${current ? Object.keys(current.fields).length : 0} field(s).`,
            7,
        );
        current = null;
        yield frame(at, pos, "Look for the next '@' and repeat.", 8);
    }

    yield frame(source.length, source.length, `Done: ${entries.length} entry(ies).`, 9, true);
}

/** The BibTeX parser module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "BibTeX is a sequence of records with a regular shape: an at-sign, a type, a delimited key, and a list of name = value fields. The only subtlety is that a braced value may itself contain braces, so the reader has to count nesting instead of stopping at the first closing brace.",
        invariants: [
            "Every character before the cursor belongs to a completed entry, field, or separator.",
            "Inside a braced value the brace depth is positive until the matching close.",
            "The closing delimiter seen at field level always ends the current entry.",
        ],
        correctness:
            "The parser consumes an entry type, then a key up to a comma or the closing delimiter, then alternating field names and values. A braced value is consumed with a depth counter, so nested braces cannot end it early, while quoted and bare values end at their natural terminators. Each loop iteration consumes at least one character, so the scan always terminates.",
        complexityRationale:
            "Every character is examined a constant number of times by the outer scan and the value readers, giving linear time. The entries store each field value once, which is at most the input size.",
        uses: [
            "Reading bibliography databases for citation managers",
            "Validating and normalizing .bib files",
            "Converting BibTeX to other reference formats",
        ],
        references: [
            "Patashnik, BibTeXing: The BibTeX documentation, 1988",
            "The LaTeX Project, BibTeX reference documentation",
        ],
        workedExample:
            "@article{a, title = {Hi}, year = 2020} produces one entry of type article with key a and two fields: title is Hi and year is 2020.",
    },
    id: "bibtex-parser",
    name: "BibTeX Parser",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        bibtex: '@article{einstein1905,\n  author = {Albert Einstein},\n  title = "On the Electrodynamics of Moving Bodies",\n  year = 1905\n}\n@book{knuth1984,\n  author = {Donald E. Knuth},\n  title = {The TeXbook},\n  publisher = {Addison-Wesley}\n}',
    },
    visualType: "text",
    run,
    pseudocode: [
        "start at the first '@' with an empty database",
        "read the entry type and its opening delimiter",
        "read the citation key up to the first comma",
        "read a field name up to '='",
        "read the field value, balancing braces or quotes",
        "store the field in the current entry",
        "on a comma, continue with the next field",
        "on the closing delimiter, finish the entry",
        "repeat while another '@' remains",
        "done: return the entries",
    ],
};

export default module;
