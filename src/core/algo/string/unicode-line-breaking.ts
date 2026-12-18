/**
 * unicode-line-breaking.ts – Unicode Line Breaking (UAX #14 Subset)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Text needs break opportunities between characters so a renderer can wrap a
 * line without splitting a word. UAX #14 assigns every character a line-break
 * class and then applies an ordered list of pair rules: never break before a
 * closing bracket or a combining mark, always break after a space, keep
 * numeric expressions together, and so on. This module implements the core of
 * that rule set for Latin text, punctuation, numbers, and hard separators.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n characters
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair under inspection is YELLOW (comparing).
 *   - A recorded break opportunity is GREEN (sorted).
 *   - A prohibited position is RED (error).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build a frame's character entities with per-character states.
 *
 * @param text The text to display.
 * @param states Optional index → state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

type BreakClass =
    | "AL"
    | "NU"
    | "SP"
    | "ZW"
    | "ZWJ"
    | "WJ"
    | "GL"
    | "CM"
    | "OP"
    | "CL"
    | "QU"
    | "EX"
    | "IS"
    | "HY"
    | "BA"
    | "PR"
    | "PO"
    | "B2"
    | "IN"
    | "RI"
    | "BK"
    | "CR"
    | "LF";

/**
 * Map one character to its line-break class.
 *
 * @param char A single UTF-16 code unit.
 * @returns The simplified UAX #14 class.
 */
function classify(char: string): BreakClass {
    const code = char.codePointAt(0) ?? 0;
    if (char === "\n") return "LF";
    if (char === "\r") return "CR";
    if (char === "\u2028" || char === "\u2029") return "BK";
    if (char === " " || char === "\t") return "SP";
    if (char === "\u200B") return "ZW";
    if (char === "\u200D") return "ZWJ";
    if (char === "\u2060" || char === "\uFEFF") return "WJ";
    if (char === "\u00A0" || char === "\u202F") return "GL";
    if (
        (code >= 0x0300 && code <= 0x036f) ||
        (code >= 0x1ab0 && code <= 0x1aff) ||
        (code >= 0x1dc0 && code <= 0x1dff) ||
        (code >= 0x20d0 && code <= 0x20ff) ||
        (code >= 0xfe00 && code <= 0xfe0f) ||
        (code >= 0xfe20 && code <= 0xfe2f)
    ) {
        return "CM";
    }
    if ("([{".includes(char)) return "OP";
    if (")]}".includes(char)) return "CL";
    if ("\"'".includes(char)) return "QU";
    if ("!?".includes(char)) return "EX";
    if (char === "-") return "HY";
    if ("/;".includes(char)) return "BA";
    if (code >= 0x30 && code <= 0x39) return "NU";
    if (",.:".includes(char)) return "IS";
    if ("$+".includes(char)) return "PR";
    if (char === "%") return "PO";
    if (char === "\u2014" || char === "\u2013") return "B2";
    if (char === "\u2026") return "IN";
    if (code >= 0x1f1e6 && code <= 0x1f1ff) return "RI";
    return "AL";
}

/**
 * Apply the ordered pair rules to one adjacent pair.
 *
 * @param before Class of the left character.
 * @param after Class of the right character.
 * @returns True when a break is allowed between them.
 */
function breakAllowed(before: BreakClass, after: BreakClass): boolean {
    // Hard separators: CR followed by LF is one separator; otherwise break
    // after a hard separator (LB4/LB5) before the no-break-before rule (LB6).
    if (before === "CR" && after === "LF") return false;
    if (before === "BK" || before === "CR" || before === "LF") return true;
    if (after === "BK" || after === "CR" || after === "LF") return false;

    // LB6/LB7: no break before spaces or a zero width space.
    if (after === "SP" || after === "ZW") return false;
    // LB8/LB8a: break after ZW, never after a ZWJ.
    if (before === "ZW") return true;
    if (before === "ZWJ") return false;
    // LB9: combining marks attach to the previous character.
    if (after === "CM" || after === "ZWJ") return false;
    // LB11: word joiner glues both sides.
    if (before === "WJ" || after === "WJ") return false;
    // LB12: no break after a non-breaking glue character.
    if (before === "GL") return false;
    // LB13: no break before closing punctuation.
    if (after === "CL" || after === "EX" || after === "IS") return false;
    // LB14: no break after an opening bracket.
    if (before === "OP") return false;
    // LB15/LB19: keep quoted runs together.
    if (before === "QU" || after === "QU") return false;
    // LB17: no break inside a pair of em dashes.
    if (before === "B2" && after === "B2") return false;
    // LB21: no break before a break-after, hyphen, or inseparable character.
    if (after === "BA" || after === "HY" || after === "IN") return false;
    // LB23: letters and digits stay together.
    if ((before === "AL" || before === "NU") && after === "NU") return false;
    if (before === "NU" && after === "AL") return false;
    // LB24: numeric prefixes and postfixes bind to letters and numbers.
    if ((before === "PR" || before === "PO") && (after === "AL" || after === "NU")) return false;
    if ((before === "AL" || before === "NU") && (after === "PR" || after === "PO")) return false;
    // LB25: a numeric expression is one unit.
    const numeric = new Set<BreakClass>(["NU", "IS", "PR", "PO", "CL"]);
    if (numeric.has(before) && numeric.has(after)) return false;
    // LB28: no break inside an alphabetic run.
    if (before === "AL" && after === "AL") return false;
    // LB29: an infix separator stays with a following letter.
    if (before === "IS" && after === "AL") return false;
    // LB30: brackets bind to the alphanumeric text they enclose.
    if ((before === "AL" || before === "NU") && after === "OP") return false;
    if (before === "CL" && (after === "AL" || after === "NU")) return false;
    // LB31: anything not prohibited above may break; a space run has already
    // been collapsed by the early no-break-before-space rule.
    return true;
}

/**
 * The line-breaking generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text =
        typeof task.text === "string" && task.text.length > 0 ? task.text : "Hi, world-wide web.";

    let step = 0;
    const frame = (
        shown: string,
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(shown, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta,
    });

    yield frame(text, `Read the text "${text}".`, 0, new Map(), { length: text.length });
    step += 1;

    // Index by UTF-16 code unit so classes line up with the break positions and
    // the rendered character boxes (a code-point split would desync on astral text).
    const classes = text.split("").map((char) => classify(char));
    yield frame(
        text,
        `Classified ${text.length} characters into line-break classes.`,
        1,
        new Map(),
        { classes: classes.join(" ") },
    );
    step += 1;

    const breaks: number[] = [];
    for (let i = 1; i < text.length; i += 1) {
        const before = classes[i - 1] ?? "AL";
        const after = classes[i] ?? "AL";
        const pairStates = new Map<number, EntityState>([
            [i - 1, "comparing"],
            [i, "comparing"],
        ]);
        const allowed = breakAllowed(before, after);
        yield frame(
            text,
            `Pair ${i - 1}/${i}: ${before} x ${after} – ${allowed ? "break allowed" : "no break"}.`,
            2,
            pairStates,
            { before, after, allowed },
        );
        step += 1;

        if (allowed) {
            breaks.push(i);
            const breakStates = new Map<number, EntityState>([
                [i - 1, "sorted"],
                [i, "sorted"],
            ]);
            yield frame(text, `Record break opportunity at position ${i}.`, 3, breakStates, {
                position: i,
                count: breaks.length,
            });
            step += 1;
        }
    }

    const unique = [...new Set(breaks)].sort((a, b) => a - b);
    const finalStates = new Map<number, EntityState>();
    for (const position of unique) {
        finalStates.set(position - 1, "highlight");
        finalStates.set(position, "highlight");
    }
    yield frame(
        text,
        `Sort and deduplicate: ${unique.length} break opportunit${unique.length === 1 ? "y" : "ies"}.`,
        4,
        finalStates,
        { positions: unique.join(","), count: unique.length },
    );
    step += 1;

    const marked = [...text]
        .map((char, index) => `${unique.includes(index) ? "|" : ""}${char}`)
        .join("");
    const doneStates = new Map<number, EntityState>();
    for (let i = 0; i < marked.length; i += 1) {
        doneStates.set(i, "sorted");
    }
    yield frame(
        marked,
        `Done: breaks at ${unique.length > 0 ? unique.join(", ") : "none"}.`,
        5,
        doneStates,
        { positions: unique.join(","), count: unique.length },
    );
}

/** The line-breaking module, registered with the engine. */
const module: AlgorithmModule = {
    id: "unicode-line-breaking",
    name: "Unicode Line Breaking",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "Hi, world-wide web." },
    visualType: "text",
    run,
    pseudocode: [
        "read the text",
        "classify each character into a line-break class",
        "for each adjacent pair, apply the UAX #14 rules in order",
        "record a break opportunity when no rule prohibits it",
        "sort and deduplicate the recorded positions",
        "done: report the break positions",
    ],
    education: {
        intuition:
            "Wrapping text is not as simple as breaking at spaces. Punctuation, quotes, numbers, combining marks, and non-breaking glue all constrain where a renderer may break. UAX #14 gives every character a class and then applies an ordered list of pair rules, so a decision depends on the two characters around a position rather than on the words themselves.",
        invariants: [
            "No break is ever placed before a combining mark, a closing bracket, or a space.",
            "A break is never placed inside an alphabetic run or a numeric expression.",
            "Every mandatory separator is followed by a break opportunity.",
        ],
        correctness:
            "The rules are checked in the standard's order of precedence, and each rule either forbids or permits the pair. Later rules such as the space rule only run when no earlier rule decided the pair, so the result matches the specified behavior for the classes modeled here. Positions are then deduplicated, leaving an increasing list.",
        complexityRationale:
            "Classification is one pass over the characters, and each adjacent pair is tested against a constant number of rules, so the total work is linear. The class list, break list, and marked output each use O(n) space.",
        uses: [
            "Text editors and terminals that wrap lines",
            "Browser and PDF layout engines",
            "Subtitles and e-book renderers",
        ],
        references: [
            "Unicode Standard Annex #14, Unicode Line Breaking Algorithm",
            "Bringhurst, The Elements of Typographic Style, on line-breaking practice",
        ],
        workedExample:
            'For "Hi, world-wide web." the comma forbids a break before it, the space after it allows one, the hyphen allows a break after it, and the space before "web" allows another. The reported positions are 4, 10, and 15.',
    },
};

export default module;
