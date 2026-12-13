/**
 * string-to-integer-atoi.ts – String to Integer (atoi)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Parse the leading integer of a string the way the classic atoi does: skip
 * whitespace, accept one optional sign, consume digits until something else
 * appears, then saturate to the signed 32-bit range. The interesting part is
 * the edge cases – no digits, a lone sign, and overflow in either direction.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – a single left-to-right pass
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The character under the cursor is YELLOW (comparing).
 *   - The sign is PINK (highlight).
 *   - A rejected non-digit is RED (error).
 *   - The accepted prefix turns GREEN (sorted) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Accumulating in BigInt avoids precision loss on long digit runs.
 *   - Clamping happens once, at the end, in the correct direction.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const INT_MAX = 2147483647n;
const INT_MIN = -2147483648n;

/**
 * Build the text entities with per-index states.
 *
 * @param text The input string.
 * @param states Optional index → state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/** True for ASCII whitespace, matching the classic atoi skip set. */
function isSpace(ch: string): boolean {
    return ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f" || ch === "\v";
}

/**
 * The atoi generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "   -2147483649x";
    const n = text.length;

    let step = 0;
    let index = -1;
    let sign = 1;
    let digits = 0;
    let value = 0n;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(text, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: { index, sign, digits, magnitude: value.toString(), ...extra },
    });

    yield frame(new Map(), `Parse the leading integer of "${text}".`, 0);
    step += 1;

    let i = 0;
    while (i < n && isSpace(text[i] as string)) {
        index = i;
        yield frame(new Map([[i, "comparing"]]), `Skip whitespace at index ${i}.`, 0);
        step += 1;
        i += 1;
    }

    index = i;
    if (i < n && (text[i] === "+" || text[i] === "-")) {
        sign = text[i] === "-" ? -1 : 1;
        yield frame(new Map([[i, "highlight"]]), `Read the sign '${text[i]}'.`, 1);
        step += 1;
        i += 1;
    } else {
        yield frame(i < n ? new Map([[i, "comparing"]]) : new Map(), "No sign present, assume positive.", 1);
        step += 1;
    }

    while (i < n && (text[i] as string) >= "0" && (text[i] as string) <= "9") {
        index = i;
        const digit = (text[i] as string).charCodeAt(0) - 48;
        value = value * 10n + BigInt(digit);
        digits += 1;
        yield frame(new Map([[i, "comparing"]]), `Read digit '${text[i]}': magnitude is now ${value}.`, 2);
        step += 1;
        i += 1;
    }

    index = i;
    if (i < n) {
        yield frame(new Map([[i, "error"]]), `Stop at '${text[i]}', which is not a digit.`, 3);
    } else {
        yield frame(new Map(), "Reached the end of the input.", 3);
    }
    step += 1;

    const signed = sign < 0 ? -value : value;
    const clamped = signed > INT_MAX ? INT_MAX : signed < INT_MIN ? INT_MIN : signed;
    const wasClamped = clamped !== signed;
    yield frame(
        new Map(),
        wasClamped
            ? `Clamp ${signed.toString()} into the 32-bit range: ${clamped.toString()}.`
            : `${signed.toString()} already fits in the 32-bit range.`,
        4,
        { clamped: wasClamped },
    );
    step += 1;

    const finalStates = new Map<number, EntityState>();
    for (let k = 0; k < i; k += 1) {
        finalStates.set(k, "sorted");
    }
    yield frame(finalStates, `Parsed value: ${Number(clamped)}.`, 5, {
        value: Number(clamped),
        clamped: wasClamped,
    });
}

/** The String to Integer (atoi) module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Strip the noise at both ends of the number: leading spaces, then one sign, then as many digits as follow. Anything after the digits is irrelevant. Because a long digit run can overflow, accumulate exactly first and clamp once at the end.",
        invariants: [
            "The cursor only moves right and never re-reads a character.",
            "magnitude holds exactly the digits consumed so far.",
            "sign is applied once, after all digits are read.",
        ],
        correctness:
            "After the whitespace loop the cursor is at the first non-space, and after the sign step it is at the first digit or a non-digit. The digit loop consumes exactly the maximal digit prefix and updates magnitude by the base-10 recurrence, so it equals that prefix as an integer. Clamping then returns the value when it is in range and the nearest bound otherwise, which is the specified saturation. If no digit was read, magnitude is zero and the result is zero.",
        complexityRationale:
            "Each character is visited at most once by one of the three loops, so time is O(n). Only a few scalars and one BigInt accumulator are kept, so auxiliary space is O(1).",
        uses: [
            "Parsing numeric fields from untrusted text",
            "Teaching overflow saturation and input validation",
            "Reading configuration values with mixed content",
        ],
        references: [
            "LeetCode, Problem 8: String to Integer (atoi)",
            "C standard library, strtol specification",
        ],
        workedExample:
            'For "   -2147483649x": skip two spaces, read the minus sign, accumulate 2147483649, stop at x, and clamp -2147483649 to -2147483648.',
    },
    id: "string-to-integer-atoi",
    name: "String to Integer (atoi)",
    category: "string",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { text: "   -2147483649x" },
    visualType: "text",
    run,
    pseudocode: [
        "skip leading whitespace",
        "read an optional plus or minus sign",
        "read consecutive digits, accumulating the value",
        "stop at the first non-digit",
        "clamp the value to the signed 32-bit range",
        "done: return the parsed integer",
    ],
};

export default module;
