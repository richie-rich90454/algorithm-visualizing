/**
 * batcher-odd-even-merge-sort.ts – Batcher Odd-Even Merge Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Batcher's odd-even merge network sorts with a fixed pattern of compare-and-swap wires, no branching required. Each stage merges odd and even subsequences with a widening then narrowing stride. It is a classic parallel sorting network that maps directly onto hardware.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log² n)
 *   Space: O(1)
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
    const fallback: number[] = [6, 3, 7, 1, 5, 2, 8, 4];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    let step = 0;
    let comparisons = 0;
    let swaps = 0;
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Merge network wires before stage one.",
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
    const n2 = arr.length;
    // Batcher's network is defined for power-of-two sizes; pad conceptually
    // with +Infinity so non-power-of-two inputs still sort correctly.
    let size = 1;
    while (size < n2) size *= 2;
    const exchange = (x: number, y: number): void => {
        if (x >= n2 || y >= n2) return;
        const a = arr[x] ?? 0;
        const b = arr[y] ?? 0;
        comparisons += 1;
        if (a <= b) return;
        arr[x] = b;
        arr[y] = a;
        swaps += 1;
        if (budget > 0) {
            budget -= 1;
            stageFrames.push({
                stepNumber: step,
                entities: makeBars(
                    arr,
                    new Map<number, EntityState>([
                        [x, "swapped"],
                        [y, "swapped"],
                    ]),
                ),
                edges: [],
                description: `Exchanging indices ${x} and ${y}.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { comparisons, swaps },
            });
            step += 1;
        }
    };
    const stageFrames: VisualFrame[] = [];
    const oddEvenMerge = (lo: number, count: number, stride: number): void => {
        const double = stride * 2;
        if (double < count) {
            oddEvenMerge(lo, count, double);
            oddEvenMerge(lo + stride, count, double);
            for (let i = lo + stride; i + stride < lo + count; i += double) exchange(i, i + stride);
        } else {
            exchange(lo, lo + stride);
        }
    };
    const oddEvenMergeSort = (lo: number, count: number): void => {
        if (count <= 1) return;
        const half = count >> 1;
        oddEvenMergeSort(lo, half);
        oddEvenMergeSort(lo + half, half);
        oddEvenMerge(lo, count, 1);
    };
    stageFrames.push({
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: `Network size rounded up to ${size}; wires past ${n2} are skipped.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { comparisons, swaps },
    });
    step += 1;
    oddEvenMergeSort(0, size);
    for (const frame of stageFrames) yield frame;
    for (let scan = 0; scan < 4; scan += 1) {
        const h = new Map<number, EntityState>([[scan % Math.max(arr.length, 1), "highlight"]]);
        yield {
            stepNumber: step,
            entities: makeBars(arr, h),
            edges: [],
            description: `Scanning position ${scan % Math.max(arr.length, 1)} holding value ${arr[scan % Math.max(arr.length, 1)]} into place.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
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
            "Batcher's odd-even merge sort is a fixed network of compare-and-swap wires with no data-dependent branching. It merges two sorted halves by comparing odd-indexed wires, then even-indexed wires, with strides that widen and then narrow. Every comparison is predetermined, so the network maps cleanly onto parallel hardware.",
        invariants: [
            "After a stage, each pair of wires joined by a comparator is in sorted local order.",
            "Merging two sorted subsequences of length m produces one sorted subsequence of length 2m.",
        ],
        correctness:
            "The odd-even merge recurrence merges the odd positions and even positions of two sorted lists recursively, then compares adjacent pairs to interleave them correctly. By induction on list length the merged output is sorted, and the network applies this recurrence for every power-of-two size.",
        complexityRationale:
            "The network has O(log^2 n) stages, each with up to n/2 comparators that can run in parallel, so depth is O(log^2 n) and total comparators O(n log^2 n). The visualization treats wires as an in-place array with O(1) extra storage per comparator.",
        uses: [
            "GPU and SIMD sorting where branches are costly",
            "Hardware sorting networks in ASICs and FPGAs",
            "Foundational example of a fixed comparison network",
        ],
        references: [
            "Batcher, Sorting Networks and Their Applications, AFIPS Spring Joint Computer Conference, 1968",
            "CLRS, Introduction to Algorithms, Chapter 27",
        ],
        workedExample:
            "Merge the sorted runs [1, 4] and [2, 3]: compare odd-position wires (1 with 2, 4 with 3), then even-position wires (2 with 3). The fixed comparator sequence yields [1, 2, 3, 4] regardless of the input values.",
    },
    id: "batcher-odd-even-merge-sort",
    name: "Batcher Odd-Even Merge Sort",
    category: "sorting",
    complexity: { time: "O(log² n)", space: "O(1)" },
    defaultInput: [6, 3, 7, 1, 5, 2, 8, 4],
    visualType: "array",
    run,
    pseudocode: [
        "start with unsorted wires before stage one",
        "round the wire count up to a power of two, skipping out-of-range wires",
        "compare and exchange wires distance p apart; strides widen then narrow through the recursion",
        "scan wires into final order",
        "done: network output is sorted",
    ],
};
export default module;
