/**
 * maximum-sum-increasing-subsequence.ts - Maximum Sum Increasing Subsequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds the strictly increasing subsequence whose element sum is largest.
 * For each index i it keeps msis[i], the best sum of an increasing
 * subsequence that ends exactly at i:
 *
 *   msis[i] = nums[i] + max(0, max over j < i with nums[j] < nums[i] of msis[j])
 *
 * The answer is the maximum msis value over all indices.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the input values.
 *   - Row 1 holds the running msis values.
 *   - The index being extended is YELLOW (comparing); its predecessor is
 *     BLUE (active); a finished entry is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every predecessor has a smaller index, so its msis is already final.
 *   - Requiring nums[j] < nums[i] keeps the subsequence strictly increasing.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { nums?: number[] } | null) ?? {};
    const nums = task.nums ?? [1, 101, 2, 3, 100, 4, 5];
    const n = nums.length;
    let step = 0;
    if (n === 0) {
        yield {
            stepNumber: step,
            entities: makeCells([[0]]),
            edges: [],
            description: "Empty input - nothing to compute.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { answer: 0 },
        };
        return;
    }
    const msis = nums.slice();
    const show = () => [nums.slice(), msis.slice()];
    yield {
        stepNumber: step,
        entities: makeCells(show()),
        edges: [],
        description: `Start with msis[i] = nums[i] for all ${n} indices.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n },
    };
    step += 1;
    for (let i = 0; i < n; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(show(), new Map<string, EntityState>([[`1,${i}`, "active"]])),
            edges: [],
            description: `Index ${i} (value ${nums[i]}): look for smaller predecessors.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { i },
        };
        step += 1;
        let best = nums[i] ?? 0;
        for (let j = 0; j < i; j += 1) {
            const nj = nums[j] ?? 0;
            const ni = nums[i] ?? 0;
            if (nj < ni) {
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        show(),
                        new Map<string, EntityState>([
                            [`1,${j}`, "comparing"],
                            [`1,${i}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `nums[${j}] = ${nj} < ${ni}, so it can extend the run ending at ${j}.`,
                    codeLineNumber: 2,
                    layout: "grid",
                    meta: { i, j },
                };
                step += 1;
                const candidate = (msis[j] ?? 0) + ni;
                if (candidate > best) best = candidate;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        show(),
                        new Map<string, EntityState>([
                            [`1,${j}`, "comparing"],
                            [`1,${i}`, "comparing"],
                        ]),
                    ),
                    edges: [],
                    description: `Candidate msis[${j}] + ${ni} = ${candidate}; best so far ${best}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { i, j, candidate, best },
                };
                step += 1;
            }
        }
        msis[i] = best;
        yield {
            stepNumber: step,
            entities: makeCells(show(), new Map<string, EntityState>([[`1,${i}`, "sorted"]])),
            edges: [],
            description: `msis[${i}] = ${best}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { i, best },
        };
        step += 1;
    }
    let answer = Number.NEGATIVE_INFINITY;
    let bestIndex = 0;
    for (let i = 0; i < n; i += 1) {
        if ((msis[i] ?? Number.NEGATIVE_INFINITY) > answer) {
            answer = msis[i] ?? Number.NEGATIVE_INFINITY;
            bestIndex = i;
        }
    }
    yield {
        stepNumber: step,
        entities: makeCells(show(), new Map<string, EntityState>([[`1,${bestIndex}`, "sorted"]])),
        edges: [],
        description: `Largest msis is ${answer} ending at index ${bestIndex}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { answer, bestIndex },
    };
}

const module: AlgorithmModule = {
    id: "maximum-sum-increasing-subsequence",
    name: "Maximum Sum Increasing Subsequence",
    category: "dynamic-programming",
    complexity: { time: "O(n\u00b2)", space: "O(n)" },
    defaultInput: { nums: [1, 101, 2, 3, 100, 4, 5] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up msis[i] <- nums[i] for every index i",
        "for each index i in increasing order",
        "for each earlier index j with nums[j] < nums[i]",
        "candidate <- msis[j] + nums[i]; keep the largest",
        "msis[i] <- max(nums[i], best candidate)",
        "answer <- max over i of msis[i]",
    ],
    education: {
        intuition:
            "A best increasing subsequence ending at index i either is the single element nums[i] or is a best increasing subsequence ending at some smaller-valued predecessor j extended by nums[i]. Since every predecessor is processed first, one pass over pairs settles every entry.",
        invariants: [
            "msis[i] is the maximum sum of a strictly increasing subsequence that ends exactly at i.",
            "Every predecessor j considered for i satisfies j < i and nums[j] < nums[i].",
            "Once index i is processed, msis[i] never changes again.",
        ],
        correctness:
            "Take any increasing subsequence ending at i. Its second-to-last index j, if present, is smaller and has a smaller value, and the part before i is itself an increasing subsequence ending at j with sum at most msis[j]. So its total is at most msis[j] + nums[i], which the algorithm considers. Conversely every candidate extends a valid subsequence. Taking the maximum over i therefore returns the global optimum.",
        complexityRationale:
            "The outer loop runs n times and the inner loop scans up to i predecessors, so the pair count is n(n-1)/2, giving O(n^2) time. The msis array stores one value per index, giving O(n) space.",
        uses: [
            "Selecting a rising sequence of investments or bids with maximal total value",
            "Weighted chain selection where later items must exceed earlier ones",
            "A base pattern for longest-increasing and weighted-LIS variants",
        ],
        references: [
            "GeeksforGeeks, Maximum Sum Increasing Subsequence",
            "Cormen et al., Introduction to Algorithms, Chapter 15 (dynamic programming)",
        ],
        workedExample:
            "For [1, 101, 2, 3, 100, 4, 5] the best run is 1, 2, 3, 100 with sum 106. Extending 3 with 100 beats extending 1 with 101, so the final answer is 106.",
    },
};

export default module;
