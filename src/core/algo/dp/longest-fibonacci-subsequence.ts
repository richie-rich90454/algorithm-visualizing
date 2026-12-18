/**
 * longest-fibonacci-subsequence.ts - Longest Fibonacci Subsequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds the longest subsequence x1, x2, ..., xk of a positive integer array
 * with k >= 3 and xi + x(i+1) = x(i+2) for every consecutive triple.
 *
 * The DP stores, for every ordered pair of values (a, b), the length of the
 * longest Fibonacci-like subsequence ending with a, b. When the pair (a, b) is
 * extended by c, the predecessor pair is (b - a, a), so
 *
 *   pairLength[a, b] = pairLength[b - a, a] + 1
 *
 * with length 2 when no predecessor exists.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2)
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per array element.
 *   - The current right endpoint is PURPLE (pivot).
 *   - The current left endpoint is YELLOW (comparing).
 *   - The matched predecessor values are BLUE (active).
 *   - The best subsequence length is reported in the caption.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Values are positive, so the predecessor b - a is smaller than a and the
 *     pair was already processed.
 *   - Duplicate values are handled by the pair key, not by position.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * Build bars for the array.
 *
 * @param arr Array values.
 * @param states Optional index -> state overrides.
 * @returns Bar entities.
 */
function makeBars(arr: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return arr.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The longest Fibonacci subsequence solver.
 *
 * @param input `{ array }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { array?: number[] } | null) ?? {};
    const arr = (task.array ?? [1, 2, 3, 4, 5, 6, 7, 8]).map((v) => Math.trunc(v));
    const n = arr.length;
    const pairLength = new Map<string, number>();
    let best = 0;
    let step = 0;

    const frame = (
        line: number,
        states: Map<number, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta,
    });

    yield frame(0, new Map(), "Set up: pairLength is empty and best is 0.", { n });

    for (let j = 1; j < n; j += 1) {
        yield frame(1, new Map([[j, "pivot"]]), `Right endpoint j = ${j} (value ${arr[j]}).`, {
            j,
        });
        for (let i = 0; i < j; i += 1) {
            const ai = arr[i] ?? 0;
            const aj = arr[j] ?? 0;
            yield frame(
                2,
                new Map([
                    [i, "comparing"],
                    [j, "pivot"],
                ]),
                `Pair (i, j) = (${i}, ${j}) with values (${ai}, ${aj}).`,
                { i, j },
            );
            const prev = aj - ai;
            yield frame(
                2,
                new Map([
                    [i, "comparing"],
                    [j, "pivot"],
                ]),
                `Predecessor value needed: ${aj} - ${ai} = ${prev}.`,
                { i, j, prev },
            );
            const known = pairLength.get(`${prev},${ai}`);
            const length = known === undefined ? 2 : known + 1;
            yield frame(
                3,
                new Map([
                    [i, "comparing"],
                    [j, "pivot"],
                ]),
                known === undefined
                    ? `No pair (${prev}, ${ai}) stored, so the new length is 2.`
                    : `Pair (${prev}, ${ai}) has length ${known}, so the new length is ${length}.`,
                { i, j, length },
            );
            pairLength.set(`${ai},${aj}`, length);
            yield frame(
                4,
                new Map([
                    [i, "active"],
                    [j, "pivot"],
                ]),
                `Store pairLength[${ai}, ${aj}] = ${length}.`,
                { i, j, length },
            );
            if (length >= 3 && length > best) {
                best = length;
                yield frame(
                    4,
                    new Map([
                        [i, "active"],
                        [j, "sorted"],
                    ]),
                    `New best Fibonacci-like subsequence length: ${best}.`,
                    { best },
                );
            }
        }
    }

    yield frame(
        5,
        new Map(arr.map((_, index) => [index, "sorted"] as [number, EntityState])),
        best === 0
            ? "Done: no Fibonacci-like subsequence of length 3 or more."
            : `Done: the longest Fibonacci-like subsequence has length ${best}.`,
        { best },
    );
}

/** The Fibonacci subsequence module, registered with the engine. */
const module: AlgorithmModule = {
    id: "longest-fibonacci-subsequence",
    name: "Longest Fibonacci Subsequence",
    category: "dynamic-programming",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { array: [1, 2, 3, 4, 5, 6, 7, 8] },
    visualType: "array",
    run,
    pseudocode: [
        "set up pairLength <- empty map and best <- 0",
        "for j <- 1 to n-1, then for i <- 0 to j-1",
        "prev <- A[j] - A[i]",
        "length <- pairLength[prev, A[i]] + 1 if that pair exists, else 2",
        "pairLength[A[i], A[j]] <- length; if length >= 3: best <- max(best, length)",
        "done: best is the longest Fibonacci-like subsequence length",
    ],
    education: {
        intuition:
            "A Fibonacci-like subsequence is fixed by its last two values, because the next value must be their sum and the previous one is determined too. Indexing the DP by the last pair rather than by a position captures every possible continuation with one lookup.",
        invariants: [
            "pairLength[a, b] is the longest Fibonacci-like subsequence ending with a, b.",
            "Every stored length is at least 2.",
            "best never exceeds the length of any stored pair.",
        ],
        correctness:
            "Any Fibonacci-like subsequence ending with a, b either has length 2 or was formed by extending a shorter one ending with b - a, a. The recurrence takes the maximum of the extension and the base case, so it computes exactly the longest such subsequence for each pair. Taking the maximum over pairs gives the global answer, and every triple is checked because the pair is stored when it is created.",
        complexityRationale:
            "There are O(n^2) pairs and each does one hash lookup and one hash insert, so time is O(n^2). Up to O(n^2) pairs are stored, so space is O(n^2).",
        uses: [
            "Finding additive structure in numeric streams",
            "Teaching hash-indexed DP over pairs",
            "Detecting Fibonacci-like patterns in financial data",
        ],
        references: [
            "LeetCode problem 873, Length of Longest Fibonacci Subsequence",
            "Cormen et al., Introduction to Algorithms, dynamic programming chapters",
        ],
        workedExample:
            "For [1,2,3,4,5,6,7,8]: the pair (1,2) extends to (2,3) with length 3, then (3,5) with length 4, then (5,8) with length 5. The answer is 5 for the subsequence 1, 2, 3, 5, 8.",
    },
};

export default module;
