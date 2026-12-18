/**
 * mime-multipart-parser.ts – MIME Multipart Body Parser
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A multipart message is a sequence of parts separated by a boundary token
 * that appears on its own line, prefixed by two dashes. The closing delimiter
 * adds two more dashes. Inside each part, header lines come first, a blank line
 * ends the headers, and the remaining lines are the body. This module splits
 * the message accordingly and records each part's headers and body.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each line is classified once
 *   Space: O(n) for the parts
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The line being classified is shown as characters, all YELLOW (comparing).
 *   - The running part count is reported in the caption and metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The boundary is the only separator; body text may contain anything else.
 *   - Header continuation lines are not handled, which keeps the subset small.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** One parsed MIME part. */
interface Part {
    headers: Record<string, string>;
    body: string[];
}

/** Default multipart body used when no input is supplied. */
const DEFAULT_BODY = [
    "--frontier",
    "Content-Type: text/plain",
    "Content-Disposition: inline",
    "",
    "Hello, multipart!",
    "--frontier",
    "Content-Type: application/json",
    "",
    '{"ok":true}',
    "--frontier--",
].join("\n");

/**
 * Build the character entities for one source line.
 *
 * @param line The line to display.
 * @returns Character entities, all in the comparing state.
 */
function makeLine(line: string): VisualEntity[] {
    const shown = line === "" ? "(blank)" : line;
    return makeCharacters(shown).map((char) => ({ ...char, state: "comparing" as const }));
}

/**
 * Assemble one visual frame.
 *
 * @returns The frame for the current line.
 */
function frameFor(
    step: number,
    line: string,
    codeLine: number,
    description: string,
    parts: Part[],
): VisualFrame {
    return {
        stepNumber: step,
        entities: makeLine(line),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "text",
        meta: {
            parts: parts.length,
            headers: parts.reduce((total, part) => total + Object.keys(part.headers).length, 0),
        },
    };
}

/**
 * The MIME multipart parser generator.
 *
 * @param input `{ text, boundary }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; boundary?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : DEFAULT_BODY;
    const boundary =
        typeof task.boundary === "string" && task.boundary !== "" ? task.boundary : "frontier";
    const delimiter = `--${boundary}`;
    const lines = text.split(/\r?\n/);

    const parts: Part[] = [];
    let current: Part | null = null;
    let inBody = false;
    let sawClosing = false;
    let step = 0;

    yield frameFor(step, "", 0, `Parsing a multipart body with boundary "${boundary}".`, parts);
    step += 1;

    for (const line of lines) {
        const rest = line.startsWith(delimiter) ? line.slice(delimiter.length) : null;
        const closing = rest !== null && rest.trim().startsWith("--");
        if (rest !== null && (closing || rest.trim() === "")) {
            if (current !== null) {
                parts.push(current);
                current = null;
            }
            if (closing) {
                sawClosing = true;
                yield frameFor(step, line, 5, "Closing delimiter – returning the parts.", parts);
                step += 1;
                break;
            }
            current = { headers: {}, body: [] };
            inBody = false;
            const codeLine = parts.length === 0 ? 1 : 2;
            const description =
                parts.length === 0
                    ? "Found the first boundary delimiter."
                    : "New part after a delimiter.";
            yield frameFor(step, line, codeLine, description, parts);
            step += 1;
            continue;
        }

        if (current === null) {
            yield frameFor(step, line, 1, "Scanning the preamble for the first delimiter.", parts);
            step += 1;
            continue;
        }

        if (!inBody) {
            if (line === "") {
                inBody = true;
                yield frameFor(step, line, 3, "Blank line – headers are complete.", parts);
            } else {
                const colon = line.indexOf(":");
                if (colon > 0) {
                    const key = line.slice(0, colon).trim();
                    const value = line.slice(colon + 1).trim();
                    current.headers[key] = value;
                }
                yield frameFor(step, line, 3, "Header line.", parts);
            }
            step += 1;
            continue;
        }

        current.body.push(line);
        yield frameFor(step, line, 4, "Body line appended to the current part.", parts);
        step += 1;
    }

    if (!sawClosing) {
        if (current !== null) {
            parts.push(current);
            current = null;
        }
        yield frameFor(
            step,
            "",
            5,
            "No closing delimiter – returning the parts found so far.",
            parts,
        );
        step += 1;
    }

    const bodies = parts.map((part) => part.body.join("\n"));
    const headerNames = parts.map((part) => Object.keys(part.headers).join(", "));
    yield {
        stepNumber: step,
        entities: makeLine(`${parts.length} part(s)`),
        edges: [],
        description: `Parsed ${parts.length} part(s): ${bodies.map((body, i) => `#${i + 1} ${JSON.stringify(body)}`).join("; ")}.`,
        codeLineNumber: 5,
        layout: "text",
        meta: { parts: parts.length, bodies, headerNames },
    };
}

/** The MIME multipart parser module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of the boundary as a fence between parts. Walk the lines once: before the first fence you are in the preamble, after each fence you are in a new part, header lines run until a blank line, and everything after that blank line is body text until the next fence. A fence ending in two extra dashes closes the message.",
        invariants: [
            "Every line before the current position has been assigned to the preamble, a header, or a body.",
            "The current part exists exactly between an opening delimiter and the next delimiter.",
        ],
        correctness:
            "The loop classifies each line by its position relative to the delimiters. Because the delimiter is the only separator, accumulating lines into the current part until the next delimiter reconstructs each part exactly; the blank line is the unique header/body separator inside a part. The closing delimiter ends the walk with every part pushed.",
        complexityRationale:
            "Each line is inspected once and appended at most once, so time is linear. The parts together contain the same characters as the input, so space is linear as well.",
        uses: [
            "Parsing multipart/form-data uploads",
            "Reading multipart email bodies",
            "Implementing simple HTTP multipart clients",
        ],
        references: [
            "Freed and Borenstein, RFC 2046: Multipart Media Type, 1996",
            "Fielding et al., RFC 7578: Returning Values from Forms: multipart/form-data, 2015",
        ],
        workedExample:
            'With boundary "x", the body "--x\\nA: 1\\n\\nhi\\n--x--" yields one part whose headers are {A: "1"} and whose body is "hi".',
    },
    id: "mime-multipart-parser",
    name: "MIME Multipart Parser",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // Two parts: a text part and a JSON part.
    defaultInput: { text: DEFAULT_BODY, boundary: "frontier" },
    visualType: "text",
    run,
    pseudocode: [
        "start with the body and the boundary token",
        "scan lines until the first boundary delimiter",
        "start a new part after each delimiter",
        "read header lines until a blank line",
        "append body lines until the next delimiter",
        "stop at the closing delimiter and return the parts",
    ],
};

export default module;
