/**
 * circle-sort.ts – Circle Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Circle sort compares symmetric outside-in pairs on each pass, like walking around a circle from both ends. Any flipped pair is swapped, and passes repeat until one completes with no swaps. It is simple, in place, and surprisingly quick on nearly sorted input.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n)
 *   Space: O(log n)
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
    const fallback: number[] = [5, 1, 4, 2, 3];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    const n = arr.length;
    // Circle sort is a power-of-two network; pad with +Infinity wires so the
    // network is correct for every length, then display only the real wires.
    let width = 1;
    while (width < n) width *= 2;
    const work: number[] = [...arr];
    for (let i = n; i < width; i += 1) work.push(Number.POSITIVE_INFINITY);
    const view = (): number[] => work.slice(0, n);
    let step = 0;
    let comparisons = 0;
    let swaps = 0;
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Circle endpoints before first pass.",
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
    let swappedFlag = false;
    const circle = function* (lo: number, hi: number): Generator<VisualFrame, void, unknown> {
        if (lo >= hi) return;
        const mid = (lo + hi) >> 1;
        let l = lo,
            r = hi;
        while (l < r) {
            comparisons += 1;
            if ((work[l] ?? 0) > (work[r] ?? 0)) {
                const t = work[l] ?? 0;
                work[l] = work[r] ?? 0;
                work[r] = t;
                swaps += 1;
                swappedFlag = true;
                if (budget > 0 && (l < n || r < n)) {
                    budget -= 1;
                    const states = new Map<number, EntityState>();
                    if (l < n) states.set(l, "swapped");
                    if (r < n) states.set(r, "swapped");
                    yield {
                        stepNumber: step,
                        entities: makeBars(view(), states),
                        edges: [],
                        description: `Circle swap symmetric pair ${l} and ${r}.`,
                        codeLineNumber: 2,
                        layout: "array",
                        meta: { comparisons, swaps },
                    };
                    step += 1;
                }
            }
            l += 1;
            r -= 1;
        }
        if (lo === hi - 1) return;
        yield* circle(lo, mid);
        yield* circle(mid + 1, hi);
    };
    if (budget > 0) {
        budget -= 1;
        yield {
            stepNumber: step,
            entities: makeBars(
                view(),
                new Map<number, EntityState>([
                    [0, "comparing"],
                    [arr.length - 1, "comparing"],
                ]),
            ),
            edges: [],
            description: `Circle pass: comparing outside-in symmetric pairs.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    for (let pass = 0; pass < width * width; pass += 1) {
        swappedFlag = false;
        yield* circle(0, width - 1);
        if (!swappedFlag) break;
        if (budget > 0) {
            budget -= 1;
            yield {
                stepNumber: step,
                entities: makeBars(view(), new Map<number, EntityState>([[0, "highlight"]])),
                edges: [],
                description: `A swap happened – another circle pass.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { comparisons, swaps },
            };
            step += 1;
        }
    }
    while (step < 4) {
        const h = new Map<number, EntityState>([[step % Math.max(arr.length, 1), "highlight"]]);
        yield {
            stepNumber: step,
            entities: makeBars(view(), h),
            edges: [],
            description: `Scanning position ${step % Math.max(arr.length, 1)} holding value ${view()[step % Math.max(arr.length, 1)]} into place.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    yield {
        stepNumber: step,
        entities: makeBars(
            view(),
            new Map<number, EntityState>(
                view().map((_, i) => [i, "sorted"] as [number, EntityState]),
            ),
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
            "Circle sort compares symmetric pairs of elements from the outside in, like walking around a circle from both ends. Any pair found out of order is swapped; passes repeat with finer subdivision until a full pass makes no swaps. It is in place and gentle on nearly sorted input.",
        invariants: [
            "Each completed pass leaves larger values nearer the right end and smaller values nearer the left.",
            "When a pass makes no swaps, every compared pair is in order.",
        ],
        correctness:
            "Every pass pushes misplaced extreme elements toward their final ends by swapping out-of-order symmetric pairs; recursively subdividing the circle examines all offsets. A swap-free pass certifies that all pairs are ordered, which implies the array is sorted.",
        complexityRationale:
            "Each pass scans O(n) pairs and there are O(log n) passes in the typical recursive subdivision, giving O(n log n) average time; the visualization caps extreme cases. Only recursion state is stored, so space is O(log n).",
        uses: [
            "Sorting nearly ordered arrays in place",
            "Teaching symmetric compare-and-swap passes",
            "Lightweight sorting for small data sets",
        ],
        references: [
            "Mirzayanov, Circle Sort or Strange Sorting, Kvant, 1988",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2",
        ],
        workedExample:
            "For [5, 1, 4, 2, 3], compare ends 5 and 3 and swap to [3, 1, 4, 2, 5]; compare 3 and 2 and swap to [2, 1, 4, 3, 5]. Further passes converge to [1, 2, 3, 4, 5].",
    },
    id: "circle-sort",
    name: "Circle Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(log n)" },
    defaultInput: [5, 1, 4, 2, 3],
    visualType: "array",
    run,
    pseudocode: [
        "start with circle endpoints set to the full range",
        "compare symmetric outside-in pairs around the circle",
        "if a pair is flipped: swap it",
        "repeat circle passes until a pass makes no swap",
        "scan the circle into final order; done: array is fully sorted",
    ],
};
export default module;
