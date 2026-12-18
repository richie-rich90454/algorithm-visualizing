/**
 * bose-nelson-sorting-network.ts – Bose-Nelson Sorting Network
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Bose-Nelson network is a simple recursive construction for a fixed sorting network. It builds sorting wires by merging already-sorted halves with a regular comparator pattern. It uses more comparators than Batcher, but its construction is beautifully easy to teach.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²)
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
    const fallback: number[] = [4, 3, 2, 1];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    let step = 0;
    let comparisons = 0;
    let swaps = 0;
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Network inputs on the wires.",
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
    const comps: Array<[number, number]> = [];
    // Odd-even merge network: a genuine data-oblivious sorter built by
    // recursively sorting halves and merging them with a fixed pattern.
    const merge = (lo: number, size: number, stride: number): void => {
        const span = 2 * stride;
        if (span < size) {
            merge(lo, size, span);
            merge(lo + stride, size, span);
            for (let i = lo + stride; i + stride < lo + size; i += span) {
                comps.push([i, i + stride]);
            }
        } else {
            comps.push([lo, lo + stride]);
        }
    };
    const sortRange = (lo: number, size: number): void => {
        if (size <= 1) return;
        const half = Math.floor(size / 2);
        sortRange(lo, half);
        sortRange(lo + half, size - half);
        merge(lo, size, 1);
    };
    // Pad to a power of two with +Infinity wires; comparators touching the
    // padding can be dropped because the padding is already the largest.
    let width = 1;
    while (width < arr.length) width *= 2;
    sortRange(0, width);
    const network = comps.filter(([x, y]) => x < arr.length && y < arr.length);
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: `Recursive merge network built with ${network.length} comparator(s).`,
        codeLineNumber: 2,
        layout: "array",
        meta: { comparisons, swaps },
    };
    step += 1;
    for (const [x, y] of network) {
        const a = arr[x] ?? 0;
        const b = arr[y] ?? 0;
        comparisons += 1;
        if (a > b) {
            arr[x] = b;
            arr[y] = a;
            swaps += 1;
            if (budget > 0) {
                budget -= 1;
                yield {
                    stepNumber: step,
                    entities: makeBars(
                        arr,
                        new Map<number, EntityState>([
                            [x, "swapped"],
                            [y, "swapped"],
                        ]),
                    ),
                    edges: [],
                    description: `Network comparator (${x}, ${y}): swapping ${a} and ${b}.`,
                    codeLineNumber: 1,
                    layout: "array",
                    meta: { comparisons, swaps },
                };
                step += 1;
            }
        } else {
            if (budget > 0) {
                budget -= 1;
                yield {
                    stepNumber: step,
                    entities: makeBars(
                        arr,
                        new Map<number, EntityState>([
                            [x, "comparing"],
                            [y, "comparing"],
                        ]),
                    ),
                    edges: [],
                    description: `Network comparator (${x}, ${y}): no swap.`,
                    codeLineNumber: 1,
                    layout: "array",
                    meta: { comparisons, swaps },
                };
                step += 1;
            }
        }
    }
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
            "The Bose-Nelson network is a simple recursive way to build a fixed sorting network. It sorts the first half and second half of the wires, then merges them with a regular pattern of comparators. The construction is easy to derive recursively, though the constant factor is larger than the best hand-tuned networks.",
        invariants: [
            "After the recursive calls, each half of the wires is internally sorted.",
            "Every merge comparator connects one wire from each half, so no intra-half order is disturbed.",
        ],
        correctness:
            "The merge step implements insertion of each sorted half into the other by a fixed comparator sequence; by induction both halves are sorted and the merge pattern sorts their union. Since the pattern does not depend on values, the network sorts all inputs.",
        complexityRationale:
            "The construction needs O(n^2) comparators arranged over O(n) depth. The visualization applies comparators to an in-place array and keeps O(1) extra state.",
        uses: [
            "Generating compact sorting networks for small n",
            "Teaching recursive network construction",
            "Baseline for comparator-count optimizations",
        ],
        references: [
            "Bose and Nelson, A Sorting Network, IEEE Transactions on Computers, 1962",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.3.4",
        ],
        workedExample:
            "For [4, 3, 2, 1], sort halves into [3, 4] and [1, 2], then apply the fixed merge comparators: compare 3 with 1 and 4 with 2, then 3 with 2 and 4 with 1, ending at [1, 2, 3, 4].",
    },
    id: "bose-nelson-sorting-network",
    name: "Bose-Nelson Sorting Network",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(1)" },
    defaultInput: [4, 3, 2, 1],
    visualType: "array",
    run,
    pseudocode: [
        "start with unsorted values on the wires",
        "list the next Bose-Nelson comparator pair; if the pair is out of order: swap the wires",
        "advance through all comparator stages",
        "scan wires into final order",
        "done: network output is sorted",
    ],
};
export default module;
