/**
 * permutation-pattern-matching.ts - Permutation Pattern Matching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A permutation pattern describes only the relative order of its entries.
 * The pattern 2,1,3 means "middle, smallest, largest". Given a text of numbers,
 * the task is to find every subsequence whose values have exactly that relative
 * order. Unlike substring matching, the chosen positions need not be adjacent,
 * and unlike order-preserving matching of equal-length windows, the pattern may
 * be shorter than the text. The general problem is NP-hard, so this module
 * uses depth-first backtracking with an order check that prunes a branch as
 * soon as one chosen pair disagrees with the pattern.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C(n, m) * m^2) worst case, exponential because the problem is
 *          NP-hard; pruning usually cuts the tree far below that bound
 *   Space: O(m) recursion depth plus the reported occurrences
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per text value.
 *   - The candidate index is YELLOW (comparing).
 *   - The current partial subsequence is PINK (path).
 *   - Indices that appear in a completed occurrence stay GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every increasing index sequence of length m is tried exactly once.
 *   - The order check is exact, including ties: equal pattern entries require
 *     equal text values.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_TEXT = [3, 1, 4, 2, 5];
const DEFAULT_PATTERN = [2, 1, 3];
const MAX_TEXT = 8;
const MAX_PATTERN = 4;

interface PpmInput {
    text?: number[];
    pattern?: number[];
}

/** Build the bar entities for a frame. */
function makeBars(
    values: number[],
    chosen: number[],
    candidate: number,
    matched: Set<number>,
): VisualEntity[] {
    return values.map((value, index) => {
        let state: EntityState = "idle";
        if (index === candidate) state = "comparing";
        else if (chosen.includes(index)) state = "path";
        else if (matched.has(index)) state = "sorted";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: String(value),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

/** The permutation pattern matching generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PpmInput | null) ?? {};
    const rawText = Array.isArray(task.text) ? task.text : DEFAULT_TEXT;
    const rawPattern = Array.isArray(task.pattern) ? task.pattern : DEFAULT_PATTERN;
    const text = rawText
        .slice(0, MAX_TEXT)
        .map((value) => (typeof value === "number" && Number.isFinite(value) ? value : 0));
    const pattern = rawPattern
        .slice(0, MAX_PATTERN)
        .map((value) => (typeof value === "number" && Number.isFinite(value) ? value : 0));
    const safeText = text.length > 0 ? text : [...DEFAULT_TEXT];
    const m = pattern.length;

    const chosen: number[] = [];
    const matches: number[][] = [];
    const matchedIndices = new Set<number>();
    let comparisons = 0;
    let candidate = -1;
    let step = 0;

    const frame = (codeLineNumber: number, description: string): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(safeText, chosen, candidate, matchedIndices),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            depth: chosen.length,
            candidate,
            chosen: [...chosen],
            matches: matches.map((match) => [...match]),
            comparisons,
        },
    });

    yield frame(0, `Searching for pattern [${pattern.join(", ")}] in [${safeText.join(", ")}].`);
    yield frame(1, "The chosen subsequence and the result list both start empty.");

    if (m === 0) {
        matches.push([]);
        yield frame(3, "The pattern is empty, so the empty subsequence is the only occurrence.");
        return;
    }

    const consistent = (index: number, depth: number): boolean => {
        for (let d = 0; d < depth; d += 1) {
            const other = chosen[d] ?? 0;
            const textSign = Math.sign(safeText[index]! - safeText[other]!);
            const patternSign = Math.sign(pattern[depth]! - pattern[d]!);
            if (textSign !== patternSign) return false;
        }
        return true;
    };

    const search = function* (depth: number, start: number): Generator<VisualFrame, void, unknown> {
        candidate = -1;
        yield frame(2, `Enter the search at depth ${depth}, next index at least ${start}.`);
        if (depth === m) {
            matches.push([...chosen]);
            for (const index of chosen) matchedIndices.add(index);
            yield frame(3, `Recorded occurrence [${chosen.join(", ")}].`);
            return;
        }
        for (let index = start; index < safeText.length; index += 1) {
            candidate = index;
            yield frame(
                4,
                `Try index ${index} (value ${safeText[index]}) for pattern position ${depth}.`,
            );
            comparisons += 1;
            const ok = consistent(index, depth);
            yield frame(
                5,
                ok
                    ? `Value ${safeText[index]} agrees with pattern position ${depth} against the chosen ranks.`
                    : `Value ${safeText[index]} breaks the order required by pattern position ${depth}.`,
            );
            if (!ok) continue;
            chosen.push(index);
            yield frame(
                5,
                `Push index ${index}; the partial subsequence is [${chosen.join(", ")}].`,
            );
            yield frame(5, `Recurse at depth ${depth + 1} after index ${index}.`);
            yield* search(depth + 1, index + 1);
            chosen.pop();
            candidate = index;
            yield frame(5, `Pop index ${index} and try the next candidate.`);
        }
        candidate = -1;
    };

    yield* search(0, 0);

    yield frame(6, `Done: ${matches.length} occurrence(s) of the pattern permutation.`);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Relative order is all a permutation pattern cares about, so the actual values can be replaced by their ranks. Grow an occurrence one position at a time: whenever a new index is appended, check that its value compares to every earlier chosen value exactly the way the new pattern entry compares to the earlier pattern entries. A disagreement can never be repaired later, so the branch is abandoned.",
        invariants: [
            "The chosen indices are strictly increasing, so each subsequence is considered in exactly one order.",
            "For every pair of chosen positions, the comparison sign of their text values equals the comparison sign of the corresponding pattern entries.",
            "Every completed occurrence is recorded once, and no pruned branch could have become an occurrence.",
        ],
        correctness:
            "The recursion enumerates every increasing index sequence of length m exactly once, because at each depth it tries every index greater than the previous one. The consistency test is exactly the definition of order isomorphism for the pairs chosen so far: a pair that disagrees now will still disagree when more positions are appended, so pruning it loses no occurrence. When depth reaches m, all pairs have been checked, so the recorded sequence is an occurrence. Hence the result list is exactly the set of occurrences.",
        complexityRationale:
            "In the worst case every one of the C(n, m) index sequences is visited, and each extension costs O(m) comparisons against the already chosen positions, for O(C(n, m) * m^2) time. The problem is NP-hard when the pattern is part of the input, so no polynomial bound is expected. The recursion holds at most m indices and the reported occurrences, giving O(m) auxiliary space apart from the output.",
        uses: [
            "Mining order patterns in financial and sensor time series",
            "Searching musical motifs that preserve melodic contour",
            "Detecting ranked structures in biological sequences",
        ],
        references: [
            "Bose, Buss, and Lubiw, Pattern Matching for Permutations, Information Processing Letters, 1998",
            "Bruner and Lackner, A Fast Algorithm for Permutation Pattern Matching Based on Alternating Runs, Algorithmica, 2013",
            "Crochemore and Rytter, Text Algorithms, Oxford University Press",
        ],
        workedExample:
            "Text [3, 1, 4, 2, 5] with pattern [2, 1, 3] asks for a subsequence whose first value is between the other two, whose second is smallest, and whose third is largest. The occurrences are [0, 1, 2] with 3, 1, 4, [0, 1, 4] with 3, 1, 5, [0, 3, 4] with 3, 2, 5, and [2, 3, 4] with 4, 2, 5. Trying [0, 2, 3] fails because 3, 4, 2 has its largest value first, not last.",
    },
    id: "permutation-pattern-matching",
    name: "Permutation Pattern Matching",
    category: "searching",
    complexity: { time: "O(C(n,m)*m^2)", space: "O(m)" },
    defaultInput: { text: DEFAULT_TEXT, pattern: DEFAULT_PATTERN },
    visualType: "array",
    run,
    pseudocode: [
        "given text A[0..n-1] and pattern P[0..m-1]",
        "chosen ← empty; results ← empty",
        "procedure SEARCH(depth, start):",
        "    if depth = m: append a copy of chosen to results; return",
        "    for i ← start to n-1:",
        "        if A[i] has the same order as P[depth] against every chosen rank: push i onto chosen, SEARCH(depth + 1, i + 1), pop chosen",
        "return results",
    ],
};

export default module;
