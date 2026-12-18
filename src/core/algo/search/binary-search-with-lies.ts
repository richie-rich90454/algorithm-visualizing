/**
 * binary-search-with-lies.ts – Binary Search with One Lie
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A comparison oracle answers "is the target at or before index m?" but may
 * lie at most once. Plain binary search breaks under a single lie, so this
 * module keeps every index as a candidate together with a contradiction count.
 * Each candidate has weight 2^(-contradictions). The next query is placed where
 * the prefix weight is closest to half of the total, which guarantees that one
 * answer side loses weight no matter how the oracle replies. A candidate with
 * two contradictions cannot be the target, because only one lie exists, so it
 * is discarded. The last surviving candidate is then checked directly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n) comparisons for the weight-balanced strategy
 *   Space: O(n) for the candidate weights
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Untouched candidates are PINK (highlight).
 *   - A candidate with one contradiction is PURPLE (pivot).
 *   - The queried index is YELLOW (comparing).
 *   - Discarded candidates flash RED (error); the survivor turns GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires a sorted, strictly increasing array.
 *   - Handles at most one adversarial lie per search.
 *   - The weighted split is what makes progress; a naive midpoint can stall
 *     when the remaining weight is lopsided.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of bars with unset positions for the layout engine to fill.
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

/** Index of the first element that is not less than target. */
function lowerBound(arr: number[], target: number): number {
    let lo = 0;
    let hi = arr.length;
    while (lo < hi) {
        const mid = lo + ((hi - lo) >> 1);
        const value = arr[mid];
        if (value !== undefined && value < target) {
            lo = mid + 1;
        } else {
            hi = mid;
        }
    }
    return lo;
}

/**
 * The Binary Search with One Lie generator.
 *
 * The input is `{ array: number[], target: number, lieAt?: number }`, where
 * `lieAt` is the zero-based query number that gets a flipped answer.
 *
 * @param input The search task.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { array?: number[]; target?: number; lieAt?: number } | null) ?? {};
    const arr = Array.isArray(task.array)
        ? [...(task.array as number[])]
        : [1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
    const target = typeof task.target === "number" ? task.target : 13;
    const lieAt = typeof task.lieAt === "number" ? task.lieAt : 1;
    const n = arr.length;

    let step = 0;
    let comparisons = 0;
    let queryIndex = 0;

    // lies[i] is the number of answers that contradicted candidate i.
    const lies = new Array<number>(n).fill(0);

    const statesFromLies = (): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < n; i += 1) {
            const count = lies[i] ?? 0;
            if (count > 1) {
                states.set(i, "error");
            } else if (count === 1) {
                states.set(i, "pivot");
            } else {
                states.set(i, "highlight");
            }
        }
        return states;
    };

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, query: queryIndex, ...extra },
    });

    yield frame(statesFromLies(), `Every index is a candidate for ${target}.`, 0);

    if (n === 0) {
        yield frame(new Map(), "The array is empty – the target is absent.", 6, { found: false });
        return;
    }

    // The truthful insertion point, used only to simulate the oracle.
    const truthPosition = lowerBound(arr, target);

    const activeCount = (): number =>
        lies.reduce((count, value) => count + (value <= 1 ? 1 : 0), 0);

    // With a strictly increasing array the weighted split always makes
    // progress. The cap keeps malformed (duplicate-heavy) inputs finite.
    const maxQueries = 2 * (n + 1) + 4;

    while (activeCount() > 1 && queryIndex < maxQueries) {
        yield frame(
            statesFromLies(),
            `Round ${queryIndex + 1}: ${activeCount()} candidates remain.`,
            1,
            { candidates: activeCount() },
        );

        // Choose the query whose prefix weight is closest to half the total.
        let total = 0;
        for (const count of lies) {
            if (count <= 1) {
                total += count === 0 ? 1 : 0.5;
            }
        }
        let prefix = 0;
        let queryIndexAt = 0;
        let bestDistance = Infinity;
        for (let i = 0; i < n; i += 1) {
            const count = lies[i] ?? 0;
            if (count > 1) {
                continue;
            }
            prefix += count === 0 ? 1 : 0.5;
            const distance = Math.abs(prefix - total / 2);
            if (distance < bestDistance) {
                bestDistance = distance;
                queryIndexAt = i;
            }
        }
        const m = queryIndexAt;

        comparisons += 1;
        yield frame(
            new Map<number, EntityState>([[m, "comparing"]]),
            `Query index ${m}: is ${target} ≤ ${arr[m]}?`,
            2,
        );

        const truthful = truthPosition <= m;
        const lieHere = queryIndex === lieAt;
        const answer = lieHere ? !truthful : truthful;

        yield frame(
            new Map<number, EntityState>([[m, "pivot"]]),
            `Oracle answers ${answer ? "yes" : "no"}${lieHere ? " (a deliberate lie)" : ""}.`,
            3,
            { answer, lied: lieHere },
        );

        let contradicted = 0;
        for (let i = 0; i < n; i += 1) {
            const count = lies[i] ?? 0;
            if (count > 1) {
                continue;
            }
            const consistent = i <= m === answer;
            if (!consistent) {
                lies[i] = count + 1;
                contradicted += 1;
            }
        }

        yield frame(
            statesFromLies(),
            answer
                ? `${contradicted} candidate(s) above ${m} contradicted; two contradictions discard.`
                : `${contradicted} candidate(s) at or below ${m} contradicted; two contradictions discard.`,
            answer ? 4 : 5,
            { candidates: activeCount() },
        );

        queryIndex += 1;
    }

    const undecided = activeCount() > 1;
    const survivor = lies.findIndex((count) => count <= 1);
    const found = !undecided && survivor >= 0 && arr[survivor] === target;

    yield frame(
        !undecided && survivor >= 0
            ? new Map<number, EntityState>([[survivor, "sorted"]])
            : new Map(),
        undecided
            ? `Query cap reached with ${activeCount()} candidates still possible – result undecided.`
            : found
              ? `Found ${target} at index ${survivor} after ${comparisons} comparisons.`
              : `${target} is not in the array after ${comparisons} comparisons.`,
        6,
        { found, foundIndex: found ? survivor : -1, undecided },
    );
}

/** The Binary Search with One Lie module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "With a possibly lying oracle, a single index is no longer trustworthy. Keep every index alive with a count of how many answers contradicted it. Candidates contradicted once are still possible; candidates contradicted twice are not, because only one lie exists. Query where the remaining weight is split most evenly.",
        invariants: [
            "The true target index has at most one contradiction.",
            "Each query places the prefix weight as close to half as possible.",
            "No candidate with two contradictions can be the target.",
        ],
        correctness:
            "Every answer is either truthful or the single lie. A candidate is discarded only after two contradictions, so the true index is never discarded. Conversely, a candidate with two contradictions is inconsistent with at least two answers, which cannot both be true, so it is safe to drop. When one candidate remains it must be the true one, and the final value check confirms presence.",
        complexityRationale:
            "The weighted split ensures the total weight drops by a constant factor after each answer, so O(log n) queries suffice. Each query scans n weights, giving O(n log n) time in this teaching implementation; storing the weights takes O(n) space. The comparison count is the interesting part and is logarithmic.",
        uses: [
            "Fault-tolerant search and decision trees",
            "Twenty-questions games with a noisy answerer",
            "Modeling adversarial errors in communication",
        ],
        references: [
            "Rényi, On a problem in information theory, 1961",
            "Ulam, Adventures of a Mathematician, 1976",
            "Pelc, Searching games with errors, Theoretical Computer Science, 2002",
        ],
        workedExample:
            "Search 13 in [1, 3, 5, 7, 9, 11, 13, 15, 17, 19]. The first split near index 4 answers no, so the upper half gains weight. A lie on the next query says no again, but 13 now has only one contradiction while the lower candidates have two, so it survives and is reported at index 6.",
    },
    id: "binary-search-with-lies",
    name: "Binary Search with One Lie",
    category: "searching",
    complexity: { time: "O(n log n) teaching form", space: "O(n)" },
    defaultInput: { array: [1, 3, 5, 7, 9, 11, 13, 15, 17, 19], target: 13, lieAt: 1 },
    visualType: "array",
    run,
    pseudocode: [
        "start: every index 0..n-1 is a candidate with zero contradictions",
        "while more than one candidate remains: begin a new round",
        "query m ← the index whose prefix weight is closest to half the total",
        "ask the oracle: is target ≤ A[m]? (it may lie at most once)",
        "if yes: candidates above m are inconsistent; if no: candidates at or below m",
        "add one contradiction to inconsistent candidates; discard any with two",
        "done: check the survivor's value and report found or absent",
    ],
};

export default module;
