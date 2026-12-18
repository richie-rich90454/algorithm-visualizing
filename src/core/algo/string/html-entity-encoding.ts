/**
 * html-entity-encoding.ts – HTML Entity Encoding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * HTML reserves five characters: ampersand, less-than, greater-than, double
 * quote, and apostrophe. Writing them literally inside markup would change the
 * structure of the document, so each one is replaced by a named or numeric
 * entity such as `&amp;` or `&#39;`. Every other character passes through
 * unchanged.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one lookup per input character
 *   Space: O(n) for the escaped output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The input text is shown before the arrow.
 *   - The escaped output grows after the arrow.
 *   - The characters appended by the latest step are YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The five reserved characters are the whole rule.
 *   - Ampersand must be escaped first when using search-and-replace, or the
 *     entities themselves get double-escaped; this character-by-character
 *     version has no such ordering hazard.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** Reserved character to entity replacement table. */
const ENTITIES: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
};

/**
 * Build the frame entities for the input and the output produced so far.
 *
 * @param text The original input text.
 * @param output The escaped text produced so far.
 * @param activeFrom First output index appended by the current step, or -1.
 * @returns Character entities for the text layout.
 */
function makeView(text: string, output: string, activeFrom = -1): VisualEntity[] {
    const display = `${text} => ${output}`;
    const outputStart = text.length + 4;
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index >= outputStart) {
            const isNew = activeFrom >= 0 && index - outputStart >= activeFrom;
            state = isNew ? "comparing" : "sorted";
        }
        return { ...char, state };
    });
}

/**
 * The HTML entity encoder generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : `<a href="x">Tom & Jerry's</a>`;

    let output = "";
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeView(text, output),
        edges: [],
        description: `Escaping reserved HTML characters in "${text}".`,
        codeLineNumber: 0,
        layout: "text",
        meta: { characters: 0, escapes: 0, output },
    };
    step += 1;

    let escapes = 0;
    for (let i = 0; i < text.length; i += 1) {
        const char = text.charAt(i);
        const before = output.length;

        yield {
            stepNumber: step,
            entities: makeView(text, output),
            edges: [],
            description: `Read character ${i + 1}: "${char}".`,
            codeLineNumber: 1,
            layout: "text",
            meta: { characters: i + 1, escapes, output },
        };
        step += 1;

        const entity = ENTITIES[char];
        if (entity !== undefined) {
            output += entity;
            escapes += 1;

            yield {
                stepNumber: step,
                entities: makeView(text, output, before),
                edges: [],
                description: `"${char}" is reserved – appended "${entity}".`,
                codeLineNumber: 2,
                layout: "text",
                meta: { characters: i + 1, escapes, output },
            };
        } else {
            output += char;

            yield {
                stepNumber: step,
                entities: makeView(text, output, before),
                edges: [],
                description: `"${char}" is safe – copied unchanged.`,
                codeLineNumber: 3,
                layout: "text",
                meta: { characters: i + 1, escapes, output },
            };
        }
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeView(text, output),
        edges: [],
        description: `Escaped ${escapes} reserved character(s): "${output}".`,
        codeLineNumber: 4,
        layout: "text",
        meta: { characters: text.length, escapes, output },
    };
}

/** The HTML entity encoding module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Walk the text one character at a time. If the character has a special meaning in HTML, write its entity instead; otherwise write the character itself. The result is text that displays exactly like the input but cannot be mistaken for markup.",
        invariants: [
            "The output so far is the escaped form of the input consumed so far.",
            "Only the five reserved characters expand; all others keep their identity.",
        ],
        correctness:
            "By induction over the input: each step appends either the character itself (when it is not reserved) or the unique entity that the HTML parser turns back into that character. Concatenating the steps therefore yields a string that parses to the original text while containing no unescaped reserved character.",
        complexityRationale:
            "Each input character triggers one table lookup and at most six appended characters, so the work and the output are both linear in the input length.",
        uses: [
            "Rendering user-supplied text safely inside HTML",
            "Building attribute values and email templates",
            "Preparing text for XML and HTML serializers",
        ],
        references: [
            "WHATWG, HTML Standard, Section 13.5: Named Character References",
            "W3C, Character Model for the World Wide Web",
        ],
        workedExample:
            "For \"a < b & c\", the space and letters pass through, '<' becomes &lt;, and '&' becomes &amp;, giving \"a &lt; b &amp; c\".",
    },
    id: "html-entity-encoding",
    name: "HTML Entity Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // Contains all five reserved characters plus ordinary text.
    defaultInput: { text: `<a href="x">Tom & Jerry's</a>` },
    visualType: "text",
    run,
    pseudocode: [
        "start with the input text and an empty output",
        "read the next character",
        "if it is one of &, <, >, double quote, or apostrophe, append its entity",
        "otherwise append the character unchanged",
        "done: return the escaped text",
    ],
};

export default module;
