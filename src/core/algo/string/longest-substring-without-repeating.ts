/**
 * longest-substring-without-repeating.ts – Longest Substring Without Repeating Characters
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A sliding window [start, right] always holds a substring with no repeated
 * character. When the next character has been seen inside the window, start
 * jumps just past its previous position; otherwise the window simply grows.
 * A last-seen map turns each jump into a constant-time lookup, so the whole
 * scan is linear instead of re-checking every substring.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – right and start only move forward
 *   Space: O(k) for the last-seen map, k = number of distinct characters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current window is PINK (highlight).
 *   - The character entering the window is YELLOW (comparing).
 *   - A previous occurrence that forces a jump is RED (error).
 *   - The best window found is GREEN (sorted) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The window never contains a repeated character.
 *   - Each index enters and leaves the window at most once.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build the text entities with per-index states.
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

/**
 * The sliding-window generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = (
        typeof task.text === "string" && task.text.length > 0 ? task.text : "abcabcbb"
    ).slice(0, 400);
    const n = text.length;

    let step = 0;
    let start = 0;
    let best = 0;
    let bestStart = 0;
    const lastSeen = new Map<string, number>();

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
        meta: { start, best, bestStart, ...extra },
    });

    yield frame(
        new Map(),
        `Find the longest substring of "${text}" with no repeated character.`,
        0,
    );
    step += 1;

    for (let right = 0; right < n; right += 1) {
        const ch = text[right] ?? "";

        const extendStates = new Map<number, EntityState>();
        for (let k = start; k <= right; k += 1) {
            extendStates.set(k, "highlight");
        }
        extendStates.set(right, "comparing");
        yield frame(extendStates, `Extend the window to index ${right} ('${ch}').`, 1, { right });
        step += 1;

        const seen = lastSeen.get(ch);
        const inside = seen !== undefined && seen >= start;
        const newStart = inside ? (seen as number) + 1 : start;
        const checkStates = new Map<number, EntityState>();
        for (let k = newStart; k <= right; k += 1) {
            checkStates.set(k, "highlight");
        }
        if (seen !== undefined) {
            checkStates.set(seen, inside ? "error" : "active");
        }
        checkStates.set(right, "comparing");
        yield frame(
            checkStates,
            inside
                ? `'${ch}' last appeared at ${seen}, inside the window – move start to ${newStart}.`
                : `'${ch}' is new in the window – start stays at ${start}.`,
            2,
            { right, seen: seen ?? -1 },
        );
        step += 1;
        start = newStart;

        lastSeen.set(ch, right);
        const recordStates = new Map<number, EntityState>();
        for (let k = start; k <= right; k += 1) {
            recordStates.set(k, "highlight");
        }
        recordStates.set(right, "comparing");
        yield frame(recordStates, `Record '${ch}' at index ${right}.`, 3, { right });
        step += 1;

        const length = right - start + 1;
        const previousBest = best;
        const improved = length > best;
        if (improved) {
            best = length;
            bestStart = start;
        }
        const bestStates = new Map<number, EntityState>();
        for (let k = start; k <= right; k += 1) {
            bestStates.set(k, improved ? "sorted" : "highlight");
        }
        bestStates.set(right, "comparing");
        yield frame(
            bestStates,
            improved
                ? `Window length ${length} is the new best (was ${previousBest}).`
                : `Window length ${length} does not beat the best ${best}.`,
            4,
            { right },
        );
        step += 1;
    }

    const finalStates = new Map<number, EntityState>();
    for (let k = bestStart; k < bestStart + best; k += 1) {
        finalStates.set(k, "sorted");
    }
    yield frame(
        finalStates,
        `Longest substring without repeats: "${text.slice(bestStart, bestStart + best)}" (length ${best}).`,
        5,
        { right: n - 1 },
    );
}

/** The Longest Substring Without Repeating Characters module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Keep a window that never contains the same character twice. When a new character is already inside the window, no window starting before that earlier copy can be valid, so move the left edge just past it. The right edge only moves forward, which makes the scan linear.",
        invariants: [
            "At the end of each step, text[start..right] has all distinct characters.",
            "start never moves backward and never passes right.",
            "best is the length of the longest valid window seen so far.",
        ],
        correctness:
            "Whenever the entering character repeats inside the window, every window ending at right and starting at or before the old copy is invalid, so start must move past that copy; the new window is then the longest valid one ending at right. Because any longer substring would have been a valid window at some earlier right, taking the maximum over all right gives the global answer.",
        complexityRationale:
            "Each index is added once by right and removed at most once by start, so the loop body runs O(n) times in total. The last-seen map holds at most one entry per distinct character, giving O(k) space.",
        uses: [
            "Streaming de-duplication of identifiers",
            "Finding a longest window with a uniqueness constraint",
            "Teaching the sliding-window pattern",
        ],
        references: [
            "LeetCode, Problem 3: Longest Substring Without Repeating Characters",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, hashing chapters",
        ],
        workedExample:
            'For "abcabcbb": the window reaches "abc" at right 2, then the second a at index 3 forces start to 1, and the best stays 3; later repeats keep shortening the window, so the answer is "abc" with length 3.',
    },
    id: "longest-substring-without-repeating",
    name: "Longest Substring Without Repeating Characters",
    category: "string",
    complexity: { time: "O(n)", space: "O(k)" },
    defaultInput: { text: "abcabcbb" },
    visualType: "text",
    run,
    pseudocode: [
        "initialize window start = 0 and an empty last-seen map",
        "for each right end of the window",
        "if the character was last seen at or after start, move start past it",
        "store the current position as the last seen for the character",
        "if the window is the longest so far, remember it",
        "done: return the longest window",
    ],
};

export default module;
