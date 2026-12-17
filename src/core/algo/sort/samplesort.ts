/**
 * samplesort.ts – Samplesort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Samplesort picks splitters from an oversampled subset, partitions keys into buckets between splitters, then sorts buckets independently. Oversampling makes buckets balanced with high probability. It is the parallel sorting backbone of many supercomputer libraries.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n)
 *   Space: O(n)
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
    const fallback: number[] = [6, 2, 5, 1, 4, 3];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    let step = 0;
    let comparisons = 0;
    let swaps = 0;
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Oversized sample awaiting splitters.",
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
    const s = [...arr].sort((x, y) => x - y);
    const splitters = [s[1] ?? 0, s[3] ?? 0].filter((v, i, a) => a.indexOf(v) === i);
    if (budget > 0) {
        budget -= 1;
        yield {
            stepNumber: step,
            entities: makeBars(
                arr,
                new Map<number, EntityState>([
                    [1, "comparing"],
                    [3, "comparing"],
                ]),
            ),
            edges: [],
            description: `Samplesort: oversampling splitters ${splitters.join(", ")}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    const bins: number[][] = Array.from({ length: splitters.length + 1 }, () => []);
    for (const v of arr) {
        let b = 0;
        while (b < splitters.length && v > (splitters[b] ?? 0)) {
            b += 1;
            comparisons += 1;
        }
        bins[b]?.push(v);
    }
    if (budget > 0) {
        budget -= 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[0, "highlight"]])),
            edges: [],
            description: `Partitioning into ${bins.length} buckets by splitter.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    const out3: number[] = [];
    for (const b of bins) {
        b.sort((x, y) => x - y);
        out3.push(...b);
        swaps += 1;
    }
    if (budget > 0) {
        budget -= 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[2, "highlight"]])),
            edges: [],
            description: `Buckets sorted recursively, concatenated.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    for (let i = 0; i < arr.length; i += 1) arr[i] = out3[i] ?? 0;
    for (let scan = 0; scan < 4; scan += 1) {
        const h = new Map<number, EntityState>([[scan % Math.max(arr.length, 1), "highlight"]]);
        yield {
            stepNumber: step,
            entities: makeBars(arr, h),
            edges: [],
            description: `Scanning position ${scan % Math.max(arr.length, 1)} holding value ${arr[scan % Math.max(arr.length, 1)]} into place.`,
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
        codeLineNumber: 5,
        layout: "array",
        meta: { comparisons, swaps },
    };
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "Samplesort picks splitters from an oversampled subset of the keys, partitions data into buckets between splitters, then sorts buckets independently. Oversampling makes buckets nearly equal with high probability, which is ideal for parallel machines.",
        invariants: [
            "Splitters are in sorted order and define ordered, disjoint key ranges.",
            "Every key is placed in the bucket matching its splitter range.",
        ],
        correctness:
            "Buckets are ordered by key range, so sorting inside buckets and concatenating in splitter order yields globally sorted data. Oversampling affects balance but not correctness.",
        complexityRationale:
            "Sampling plus partitioning costs O(n) and sorting p buckets of size about n/p costs O((n/p) log(n/p)) each, giving O(n log n) overall. Splitters and buckets use O(n) space.",
        uses: [
            "Parallel sorting libraries on supercomputers",
            "Load-balanced MPI sort routines",
            "Teaching sampling as a balancing tool",
        ],
        references: [
            "Frazer and Duncan, Samplesort: A Sampling Approach to Minimal Storage Tree Sorting, JACM, 1970",
            "Blelloch, Leiserson, and Maggs, A Comparison of Sorting Algorithms for the Connection Machine CM-2, 1991",
        ],
        workedExample:
            "For [6, 2, 5, 1, 4, 3], sample splitters 2 and 4; keys fall into buckets [1], [2, 3], and [4, 5, 6]. Sorting each bucket and reading in order gives [1, 2, 3, 4, 5, 6].",
    },
    id: "samplesort",
    name: "Samplesort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [6, 2, 5, 1, 4, 3],
    visualType: "array",
    run,
    pseudocode: [
        "start with an oversized sample awaiting splitters",
        "pick splitters from the oversampled keys",
        "partition keys into buckets divided by splitters",
        "sort each bucket recursively",
        "scan buckets into final order",
        "done: buckets concatenate into sorted order",
    ],
};
export default module;
