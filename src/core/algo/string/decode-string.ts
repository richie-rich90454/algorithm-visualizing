/**
 * decode-string.ts – Decode a Nested Repetition String
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An encoded string uses k[group] to mean "repeat group k times", and the
 * groups may nest, as in 3[a2[c]]. A stack remembers the multiplier and the
 * buffer that were active before each opening bracket; on a closing bracket
 * the inner buffer is repeated and appended to the outer one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m + L) – m encoded characters, L decoded characters
 *   Space: O(depth + L) for the stack and the buffers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The character being scanned is YELLOW (comparing).
 *   - Opening brackets still on the stack are PINK (highlight).
 *   - The final decoded buffer is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Digits may have several places, so the count is built base 10.
 *   - Brackets are balanced, so every closing bracket has a stack entry.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** Upper bound on decoded characters so hostile counts cannot exhaust memory. */
// shortcut: decoded output is capped at 20000 characters, raise the cap if larger strings are needed
const OUTPUT_CAP = 20000;

/**
 * Build the text entities with per-index states.
 *
 * @param text The encoded string.
 * @param states Optional index → state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/**
 * The decoder generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" && task.text.length > 0 ? task.text : "3[a2[c]]";
    const n = text.length;

    let step = 0;
    const stack: Array<{ count: number; buffer: string }> = [];
    const openBrackets: number[] = [];
    let count = 0;
    let buffer = "";
    let index = -1;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(text, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: { index, count, depth: stack.length, buffer, ...extra },
    });

    const baseStates = (): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (const open of openBrackets) {
            states.set(open, "highlight");
        }
        if (index >= 0) {
            states.set(index, "comparing");
        }
        return states;
    };

    yield frame(new Map(), `Decode "${text}".`, 0);
    step += 1;

    for (let i = 0; i < n; i += 1) {
        index = i;
        const ch = text[i] ?? "";
        yield frame(baseStates(), `Scan index ${i}: '${ch}'.`, 1);
        step += 1;

        if (ch >= "0" && ch <= "9") {
            count = count * 10 + (ch.charCodeAt(0) - 48);
            yield frame(baseStates(), `Digit '${ch}' extends the count to ${count}.`, 2);
            step += 1;
        } else if (ch === "[") {
            stack.push({ count, buffer });
            openBrackets.push(i);
            count = 0;
            buffer = "";
            yield frame(baseStates(), "'[' pushes the count and buffer, then resets both.", 3);
            step += 1;
        } else if (ch === "]") {
            const top = stack.pop();
            openBrackets.pop();
            if (top) {
                const room = buffer.length === 0 ? 0 : Math.floor(OUTPUT_CAP / buffer.length);
                const repeats = Math.max(0, Math.min(top.count, room));
                buffer = top.buffer + buffer.repeat(repeats);
                count = 0;
                yield frame(
                    baseStates(),
                    `']' repeats the inner buffer ${top.count} time(s) and appends it to the outer buffer.`,
                    4,
                );
            } else {
                yield frame(baseStates(), "']' with an empty stack is ignored.", 4);
            }
            step += 1;
        } else {
            buffer += ch;
            yield frame(baseStates(), `Letter '${ch}' is appended to the buffer.`, 5);
            step += 1;
        }
    }

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < n; i += 1) {
        finalStates.set(i, "sorted");
    }
    yield frame(finalStates, `Decoded string: "${buffer}".`, 6, { decoded: buffer });
}

/** The Decode String module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of nested boxes. Each '[' opens a box that remembers how many copies it will make and what was outside. Letters fill the innermost box, and each ']' closes it, repeats its contents, and drops them into the box outside.",
        invariants: [
            "The stack depth equals the number of unclosed brackets.",
            "The buffer always holds the fully decoded content of the innermost open group.",
            "Each stack entry stores the multiplier and outer buffer captured at its '['.",
        ],
        correctness:
            "By induction on the nesting depth: while scanning, the buffer decodes exactly the prefix inside the current group, and the stack holds the decodings of all enclosing prefixes. A digit only extends the pending multiplier. '[' saves the outer context, and ']' applies the saved multiplier to the completed inner buffer, which is precisely the definition of the encoding. At the end the stack is empty and the buffer is the full decoding.",
        complexityRationale:
            "Each encoded character is processed once, and each decoded character is written once when appended or repeated, so time is linear in the input plus output. Stack depth is bounded by the nesting, and buffers hold the output, so space is O(depth + L).",
        uses: [
            "Expanding compact configuration and template syntax",
            "Decoding nested serialization formats",
            "Teaching stack-based parsing",
        ],
        references: [
            "LeetCode, Problem 394: Decode String",
            "Aho, Lam, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools",
        ],
        workedExample:
            'For "3[a2[c]]": the inner "c" repeats twice to "cc", the group "acc" repeats three times, giving "accaccacc".',
    },
    id: "decode-string",
    name: "Decode String",
    category: "string",
    complexity: { time: "O(m + L)", space: "O(depth + L)" },
    defaultInput: { text: "3[a2[c]]" },
    visualType: "text",
    run,
    pseudocode: [
        "initialize an empty stack, count = 0, and an empty buffer",
        "for each character of the encoded string",
        "if it is a digit, extend the count by that digit",
        "if it is '[', push the count and buffer, then reset both",
        "if it is ']', pop, repeat the buffer, and append to the outer buffer",
        "otherwise append the letter to the buffer",
        "done: the buffer holds the decoded string",
    ],
};

export default module;
