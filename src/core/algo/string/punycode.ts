/**
 * punycode.ts – Punycode encoding (RFC 3492)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Punycode turns a Unicode string into an ASCII string that can travel inside
 * a DNS label. Basic (ASCII) code points are copied verbatim; the non-basic
 * ones are encoded as base-36 integers that describe both their value and
 * their insertion position. A running offset `delta` counts how far each code
 * point is from the previous one, and an adaptive `bias` keeps the integer
 * digits short as the string grows.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) in the worst case for n code points
 *   Space: O(n) for the output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The growing ASCII output is PINK (highlight).
 *   - The code point being encoded is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The output never contains a non-ASCII character.
 *   - Decoding the output recovers the original string exactly.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const BASE = 36;
const T_MIN = 1;
const T_MAX = 26;
const SKEW = 38;
const DAMP = 700;
const INITIAL_BIAS = 72;
const INITIAL_N = 128;

/**
 * Adapt the bias after an integer has been written.
 *
 * @param delta The encoded offset.
 * @param points Number of code points processed so far.
 * @param first True during the first pass.
 * @returns The new bias.
 */
function adapt(delta: number, points: number, first: boolean): number {
    let d = first ? Math.floor(delta / DAMP) : Math.floor(delta / 2);
    d += Math.floor(d / points);
    let k = 0;
    while (d > ((BASE - T_MIN) * T_MAX) / 2) {
        d = Math.floor(d / (BASE - T_MIN));
        k += BASE;
    }
    return k + Math.floor(((BASE - T_MIN + 1) * d) / (d + SKEW));
}

/**
 * Map a base-36 digit to its character.
 *
 * @param digit A value in [0, 36).
 * @returns A letter for 0-25, a digit for 26-35.
 */
function digitToChar(digit: number): string {
    return String.fromCharCode(digit < 26 ? digit + 97 : digit + 22);
}

/**
 * Build a frame's character entities with per-character states.
 *
 * @param text The display string.
 * @param states Optional index -> state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/**
 * The Punycode encoder generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = task.text ?? "münchen";
    const codePoints = Array.from(text).map((char) => char.codePointAt(0) ?? 0);

    const separator = " => ";
    const offset = text.length + separator.length;
    const output: string[] = [];
    let step = 0;

    const frame = (
        line: number,
        description: string,
        meta: Record<string, number | string | boolean>,
        highlightFrom = offset,
    ): VisualFrame => {
        const display = `${text}${separator}${output.join("")}`;
        const states = new Map<number, EntityState>();
        for (let index = highlightFrom; index < display.length; index += 1) {
            states.set(index, "highlight");
        }
        return {
            stepNumber: step,
            entities: makeText(display, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta,
        };
    };

    for (const codePoint of codePoints) {
        if (codePoint < 128) output.push(String.fromCharCode(codePoint));
    }
    const basic = output.length;
    let handled = basic;

    yield frame(0, `Copy the ${basic} basic code point(s) of "${text}".`, {
        output: output.join(""),
        handled,
        n: INITIAL_N,
        delta: 0,
        bias: INITIAL_BIAS,
    });
    step += 1;

    // RFC 3492 appends the delimiter whenever there is a basic code point,
    // even if nothing non-basic follows (e.g. "hello" -> "hello-").
    if (basic > 0) {
        output.push("-");
        yield frame(
            1,
            `Append the delimiter; ${codePoints.length - handled} code point(s) still to encode.`,
            {
                output: output.join(""),
                handled,
                n: INITIAL_N,
                delta: 0,
                bias: INITIAL_BIAS,
            },
        );
        step += 1;
    }

    let n = INITIAL_N;
    let delta = 0;
    let bias = INITIAL_BIAS;

    while (handled < codePoints.length) {
        let next = Infinity;
        for (const codePoint of codePoints) {
            if (codePoint >= n && codePoint < next) next = codePoint;
        }
        delta += (next - n) * (handled + 1);
        n = next;

        yield frame(2, `Choose n = ${n}, the next code point; delta is now ${delta}.`, {
            output: output.join(""),
            handled,
            n,
            delta,
            bias,
        });
        step += 1;

        for (const codePoint of codePoints) {
            if (codePoint < n) {
                delta += 1;
                yield frame(3, `Code point ${codePoint} is below n; increment delta to ${delta}.`, {
                    output: output.join(""),
                    handled,
                    n,
                    delta,
                    bias,
                });
                step += 1;
            } else if (codePoint === n) {
                yield frame(3, `Code point ${codePoint} equals n; encode delta = ${delta}.`, {
                    output: output.join(""),
                    handled,
                    n,
                    delta,
                    bias,
                });
                step += 1;

                let q = delta;
                for (let k = BASE; ; k += BASE) {
                    const t = k <= bias ? T_MIN : k >= bias + T_MAX ? T_MAX : k - bias;
                    if (q < t) break;
                    output.push(digitToChar(t + ((q - t) % (BASE - t))));
                    q = Math.floor((q - t) / (BASE - t));
                }
                output.push(digitToChar(q));

                bias = adapt(delta, handled + 1, handled === basic);
                delta = 0;
                handled += 1;

                yield frame(4, `Wrote the base-36 digits; the bias adapts to ${bias}.`, {
                    output: output.join(""),
                    handled,
                    n,
                    delta,
                    bias,
                });
                step += 1;
            }
        }

        delta += 1;
        n += 1;

        yield frame(
            5,
            `Advance n to ${n}; ${handled} of ${codePoints.length} code points encoded.`,
            {
                output: output.join(""),
                handled,
                n,
                delta,
                bias,
            },
        );
        step += 1;
    }

    yield frame(6, `Done: "${text}" encodes to "${output.join("")}".`, {
        output: output.join(""),
        handled,
        n,
        delta,
        bias,
    });
}

/** The Punycode module, registered with the engine. */
const module: AlgorithmModule = {
    id: "punycode",
    name: "Punycode",
    category: "string",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { text: "münchen" },
    visualType: "text",
    run,
    pseudocode: [
        "copy the basic (ASCII) code points to the output",
        "append the delimiter when non-basic code points remain",
        "choose the next smallest code point n and add its gap to delta",
        "scan code points: below n adds to delta, equal to n encodes delta",
        "write delta in base 36 with the adaptive threshold and update the bias",
        "reset delta and advance n, then repeat for the remaining code points",
        "done: return the Punycode string",
    ],
    education: {
        intuition:
            "Keep the ASCII characters where they are and describe the others by a number that mixes their value with where they belong. The adaptive bias shrinks those numbers so common cases stay short.",
        invariants: [
            "The output so far contains only ASCII characters.",
            "handled counts exactly the code points already represented in the output.",
            "delta equals the offset of the current code point accumulated over all earlier insertions.",
        ],
        correctness:
            "Each pass picks the smallest not-yet-encoded code point n. Code points below n each shift the insertion position, which is why delta grows by one for every one of them, while a code point equal to n is written as the current delta and then marked handled. Advancing n afterwards guarantees termination, and the decoder inverts the same digit stream by reading n and delta back in the same order.",
        complexityRationale:
            "The outer loop runs once per distinct non-basic code point and each pass scans all n code points, giving O(n^2) time in the worst case. The output is never longer than a constant factor times the input, so space is O(n).",
        uses: [
            "Internationalized domain names (the xn-- label prefix)",
            "Encoding Unicode identifiers in ASCII-only protocols",
            "Teaching adaptive base conversion",
        ],
        references: [
            "Costello, Punycode: A Bootstring encoding of Unicode for Internationalized Domain Names in Applications, RFC 3492, 2003",
            "Klensin, Internationalized Domain Names in Applications (IDNA), RFC 5890",
        ],
        workedExample:
            'For "münchen" the basic part is "mnchen", the only non-basic code point is ü (252), and the encoded label is "mnchen-3ya".',
    },
};

export default module;
