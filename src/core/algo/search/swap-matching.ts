/**
 * swap-matching.ts – Swap Matching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Swap matching asks whether a window of the text can be turned into the
 * pattern by exchanging adjacent characters, where each text position takes
 * part in at most one exchange. It generalizes exact matching: an exact match
 * is just a swap match that never opens a swap. A two-state dynamic program
 * over the pattern index decides each alignment in O(m) time.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n·m) worst – one m-column table per alignment
 *   Space: O(m) – two rolling rows of booleans
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The text window under the pattern is PINK (highlight).
 *   - The pattern position being processed is YELLOW (comparing).
 *   - Already consumed characters turn BLUE (visited).
 *   - An accepting window turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires no preprocessing and works on any alphabet.
 *   - The "at most one swap per position" rule is what keeps the state small:
 *     only one swap can ever be pending at a time.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the character entities for a frame.
 *
 * @param text The full text, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns One `character` entity per text position.
 */
function makeChars(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return [...text].map((character, index) => ({
        id: `char-${index}`,
        type: "character" as const,
        label: character,
        value: character,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Swap Matching generator.
 *
 * The input is `{ text: string, pattern: string }`.
 *
 * @param input The search task with the text and the pattern.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; pattern?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "aabbx";
    const pattern = typeof task.pattern === "string" ? task.pattern : "abab";
    const n = text.length;
    const m = pattern.length;

    let step = 0;
    let comparisons = 0;
    const matches: number[] = [];

    const emit = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeChars(text, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta,
        };
        step += 1;
        return frame;
    };

    const windowStates = (
        start: number,
        j: number,
        extra: Map<number, EntityState> = new Map(),
    ): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (let k = start; k < Math.min(start + m, n); k += 1) states.set(k, "highlight");
        for (let k = start; k < Math.min(start + j, n); k += 1) states.set(k, "visited");
        if (start + j < n) states.set(start + j, "comparing");
        for (const [index, state] of extra) states.set(index, state);
        return states;
    };

    yield emit(
        new Map(),
        `Searching for pattern ${pattern} in text ${text} with adjacent swaps allowed.`,
        0,
        { pattern, text, matches: [...matches] },
    );

    if (m === 0) {
        for (let start = 0; start <= n; start += 1) matches.push(start);
        yield emit(new Map(), "The empty pattern matches at every alignment.", 7, {
            comparisons,
            matches: [...matches],
        });
        return;
    }

    if (m > n) {
        yield emit(new Map(), "The pattern is longer than the text, so no alignment can fit.", 7, {
            comparisons,
            matches: [...matches],
        });
        return;
    }

    for (let start = 0; start + m <= n; start += 1) {
        // dp0[j]: prefix of length j matched, no swap pending.
        // dp1[j]: prefix of length j matched, P[j-1] waiting to swap with P[j].
        const dp0 = new Array<boolean>(m + 1).fill(false);
        const dp1 = new Array<boolean>(m + 1).fill(false);
        dp0[0] = true;

        yield emit(
            windowStates(start, 0),
            `Aligning the pattern at start ${start}; dp[0][0] = true.`,
            1,
            { j: 0, start, pending: false },
        );

        for (let j = 0; j < m; j += 1) {
            const textJ = text[start + j] ?? "";
            const patternJ = pattern[j] ?? "";

            // Direct match: consume S[j] and P[j] together.
            if (dp0[j] === true && textJ === patternJ) {
                dp0[j + 1] = true;
                comparisons += 1;
                yield emit(
                    windowStates(start, j),
                    `Direct match at j=${j}: P[${j}] = S[${start + j}] = ${textJ}.`,
                    2,
                    { j, start, pending: false, comparisons },
                );
            }

            // Close a pending swap: P[j-1] had been paired with S[j].
            if (dp1[j] === true && j > 0 && textJ === (pattern[j - 1] ?? "")) {
                dp0[j + 1] = true;
                comparisons += 1;
                yield emit(
                    windowStates(start, j),
                    `Closing the pending swap at j=${j}: P[${j - 1}] = S[${start + j}] = ${textJ}.`,
                    3,
                    { j, start, pending: true, comparisons },
                );
            }

            // Open a swap: pair P[j+1] with S[j] and P[j] with S[j+1].
            if (
                dp0[j] === true &&
                j + 1 < m &&
                start + j + 1 < n &&
                textJ === (pattern[j + 1] ?? "") &&
                (text[start + j + 1] ?? "") === patternJ
            ) {
                dp1[j + 1] = true;
                comparisons += 1;
                yield emit(
                    windowStates(start, j, new Map([[start + j + 1, "comparing"]])),
                    `Opening a swap at j=${j}: P[${j}] and P[${j + 1}] exchange to cover S[${start + j}..${start + j + 1}].`,
                    4,
                    { j, start, pending: true, comparisons },
                );
            }
        }

        const accepted = dp0[m] === true;
        if (accepted) matches.push(start);
        yield emit(
            windowStates(
                start,
                m,
                accepted
                    ? new Map(
                          Array.from(
                              { length: m },
                              (_, k) =>
                                  [start + k, "sorted" as EntityState] as [number, EntityState],
                          ),
                      )
                    : new Map(),
            ),
            accepted
                ? `Alignment ${start} is accepted, so the pattern occurs there.`
                : `Alignment ${start} is rejected: no valid swap sequence covers the whole pattern.`,
            5,
            { accept: accepted, start, matches: [...matches] },
        );
    }

    yield emit(new Map(), `Next alignment after the last window: the scan is complete.`, 6, {
        matches: [...matches],
    });

    yield emit(
        new Map(
            Array.from(
                { length: n },
                (_, k) => [k, "idle" as EntityState] as [number, EntityState],
            ),
        ),
        matches.length > 0
            ? `Finished: the pattern occurs at ${matches.join(", ")} in ${comparisons} comparisons.`
            : `Finished: the pattern does not occur under swap matching after ${comparisons} comparisons.`,
        7,
        { comparisons, matches: [...matches] },
    );
}

const module: AlgorithmModule = {
    id: "swap-matching",
    name: "Swap Matching",
    category: "searching",
    complexity: { time: "O(n·m)", space: "O(m)" },
    defaultInput: { text: "aabbx", pattern: "abab" },
    visualType: "text",
    run,
    pseudocode: [
        "align the pattern P under the text S at start i",
        "initialize dp[0][0] ← true: empty prefix matched, no pending swap",
        "for pattern index j: if dp[j][0] and P[j] = S[j], set dp[j+1][0]",
        "if dp[j][1] and P[j-1] = S[j], close the pending swap into dp[j+1][0]",
        "if dp[j][0], j+1 < m, P[j+1] = S[j], and P[j] = S[j+1], open a swap into dp[j+1][1]",
        "accept alignment i when dp[m][0] is true",
        "advance to the next alignment i+1",
        "done: return all accepting alignments",
    ],
    education: {
        intuition:
            "Swap matching checks whether a text window can become the pattern by trading adjacent characters, with no position traded twice. At any point only one trade can be pending, so two booleans per pattern position are enough: one for a clean prefix and one for a prefix whose last character still owes a swap.",
        invariants: [
            "dp0[j] is true only if the first j pattern characters match the first j text characters with no pending swap.",
            "dp1[j] is true only if those prefixes match with P[j-1] waiting to swap with P[j].",
            "A text position is consumed by at most one swap because a pending swap must close before another can open.",
        ],
        correctness:
            "By induction on j, every valid swap sequence for a prefix either ends cleanly, giving dp0, or leaves exactly the last pattern character waiting, giving dp1. The three transitions enumerate every way to extend a sequence by one text position. Accepting only dp0[m] discards sequences that end with an unmatched pending swap, so the alignment is accepted exactly when a complete swap sequence exists.",
        complexityRationale:
            "Each alignment fills an m-column table with two booleans per column, which is O(m) work, and there are n-m+1 alignments, so the total is O(n·m). Only two rolling rows of length m+1 are stored, giving O(m) space.",
        uses: [
            "Approximate matching where transpositions are a common typo",
            "Analyzing mutations that reorder adjacent symbols",
            "Teaching dynamic programming over matching states",
        ],
        references: [
            "Amir, Aumann, Landau, Lewenstein, and Lewenstein, Pattern Matching with Swaps, Journal of Algorithms, 2000",
            "Navarro, A Guided Tour to Approximate String Matching, ACM Computing Surveys, 2001",
        ],
        workedExample:
            "For S = aabbx and P = abab at start 0, a matches a directly, then b and a swap to cover the text ab, then b matches b directly. The final state dp[4][0] is true, so the alignment is accepted.",
    },
};

export default module;
