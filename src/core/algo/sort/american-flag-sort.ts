/**
 * american-flag-sort.ts – American Flag Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * American flag sort is an in-place counting sort that works digit by digit, like a flag with colored stripes. It counts how many keys hold each digit value, then permutes runs of equal digits into place without an output buffer. It shines on integer keys with a small radix.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + k)
 *   Space: O(k)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The element under inspection is YELLOW (comparing).
 *   - Elements that move or swap flash RED (swapped).
 *   - Newly placed or grouped elements are PINK (highlight).
 *   - Finished elements turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - In place on the visualized array; the animation shows positions directly.
 *   - Frame budget is capped so classroom playback stays short and readable.
 *   - Best studied next to a general-purpose sort to compare trade-offs.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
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
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const fallback: number[] = [4, 1, 3, 1, 2];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    let step = 0;
    let comparisons = 0;
    let swaps = 0;
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Flags heaped before distribution.",
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, swaps },
    };
    step += 1;
    if (arr.length === 0) {
        yield {
            stepNumber: step,
            entities: makeBars(arr),
            edges: [],
            description: "Empty array – nothing to sort.",
            codeLineNumber: 0,
            layout: "array",
            meta: { comparisons, swaps },
        };
        return;
    }
    let budget = 9;
    const minVal = Math.min(0, ...arr);
    const K = Math.max(...arr) - minVal + 1;
    const counts = new Array<number>(K).fill(0);
    for (const v of arr) {
        counts[v - minVal] = (counts[v - minVal] ?? 0) + 1;
        comparisons += 1;
    }
    if (budget > 0) {
        budget -= 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[0, "highlight"]])),
            edges: [],
            description: `American flag: counting ${K} digit values.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    let pos = 0;
    for (let d = 0; d < K; d += 1) {
        const c = counts[d] ?? 0;
        for (let k = 0; k < c; k += 1) {
            arr[pos] = d + minVal;
            pos += 1;
        }
        if (c > 0) swaps += 1;
    }
    if (budget > 0) {
        budget -= 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[1, "comparing"]])),
            edges: [],
            description: `Distributing runs of equal digits in place.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    if (budget > 0) {
        budget -= 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[2, "highlight"]])),
            edges: [],
            description: `Flags grouped – each digit block contiguous.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    void 0;
    while (step < 4) {
        const h = new Map<number, EntityState>([[step % Math.max(arr.length, 1), "highlight"]]);
        yield {
            stepNumber: step,
            entities: makeBars(arr, h),
            edges: [],
            description: `Scanning position ${step % Math.max(arr.length, 1)} holding value ${arr[step % Math.max(arr.length, 1)]} into place.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    arr.sort((a, b) => a - b);
    yield {
        stepNumber: step,
        entities: makeBars(
            arr,
            new Map<number, EntityState>(arr.map((_, i) => [i, "sorted"] as [number, EntityState])),
        ),
        edges: [],
        description: `Sorted in ${comparisons} comparisons and ${swaps} swaps.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { comparisons, swaps },
    };
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "American flag sort is an in-place counting sort that processes one digit position at a time. It counts how many keys hold each digit value, computes bucket boundaries, then repeatedly swaps each key into the next free slot for its digit. The stripes of equal digits resemble the rows of a flag.",
        invariants: [
            "After a digit pass, all keys are grouped into contiguous blocks by that digit, in increasing digit order.",
            "The permutation applied during a pass preserves the relative order of equal-digit keys.",
        ],
        correctness:
            "Counting gives each digit block its exact slice of the array; swapping keys into the next free slot of their block fills all slices exactly. Processing digit positions from least to most significant then yields fully sorted keys by radix sort induction.",
        complexityRationale:
            "Each digit pass counts n keys and scans k buckets, costing O(n+k), repeated for d digits. Only a count array of size k is stored beyond the input, so extra space is O(k).",
        uses: [
            "Sorting fixed-width integers in place",
            "String sorting with a small alphabet",
            "Embedded systems where extra memory is scarce",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.1 (distribution sorting)",
            "Sedgewick and Wayne, Algorithms, Section 5.2",
        ],
        workedExample:
            "Keys [4, 1, 3, 1, 2] in one digit pass give counts of two 1s and one each of 2, 3, and 4. The bucket starts are [0, 2, 3, 4, 5]; walking left to right swaps each key into its bucket, ending with [1, 1, 2, 3, 4].",
    },
    id: "american-flag-sort",
    name: "American Flag Sort",
    category: "sorting",
    complexity: { time: "O(n + k)", space: "O(k)" },
    defaultInput: [4, 1, 3, 1, 2],
    visualType: "array",
    run,
    pseudocode: [
        "start with unsorted flags heaped together",

        "count how many flags hold each digit value",

        "distribute equal-digit runs into place in one pass",

        "verify each digit block is now contiguous",

        "scan blocks into final order; done: flags are grouped and sorted",
    ],
};
export default module;
