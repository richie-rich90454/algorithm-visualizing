/**
 * cube-sort.ts – Cube Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cube sort routes values along the dimensions of a hypercube, comparing
 * neighbors that differ in one bit. The compare-exchange schedule is the
 * bitonic sorting network: at every stage the array is a collection of
 * bitonic sequences, and each dimension pass merges them pairwise with
 * compare-exchanges whose direction alternates by block. It is parallel by
 * construction: all edges of one dimension fire at once.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log² n)
 *   Space: O(n) for the padded cube
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The element under inspection is YELLOW (comparing).
 *   - Elements that move or swap flash RED (swapped).
 *   - Padding entries (+∞) are hidden; only real values are drawn.
 *   - Finished elements turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every pass is a fixed compare-exchange network, independent of values.
 *   - The value multiset never changes.
 *   - After the last pass the cube holds the sorted values in ascending order.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(arr: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    const shown = arr.filter((value) => Number.isFinite(value));
    return shown.map((value, index) => ({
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

export interface BitonicPass {
    cube: number[];
    dimension: number;
    swapped: number[];
}

/** Bitonic sorting network on the smallest power-of-two cube holding the values. */
export function bitonicPasses(values: number[]): { passes: BitonicPass[]; sorted: number[] } {
    const n = values.length;
    let size = 1;
    while (size < n) size <<= 1;
    const cube = [...values, ...new Array<number>(size - n).fill(Infinity)];
    const passes: BitonicPass[] = [];
    for (let k = 2; k <= size; k <<= 1) {
        for (let j = k >> 1; j > 0; j >>= 1) {
            const swapped: number[] = [];
            for (let i = 0; i < size; i += 1) {
                const l = i ^ j;
                if (l <= i) continue;
                const ascending = (i & k) === 0;
                if (
                    (ascending && (cube[i] as number) > (cube[l] as number)) ||
                    (!ascending && (cube[i] as number) < (cube[l] as number))
                ) {
                    const t = cube[i] as number;
                    cube[i] = cube[l] as number;
                    cube[l] = t;
                    swapped.push(i, l);
                }
            }
            passes.push({ cube: [...cube], dimension: Math.round(Math.log2(j)), swapped });
        }
    }
    return { passes, sorted: cube.slice(0, n) };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const fallback: number[] = [5, 2, 7, 1, 6, 3, 8, 4];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    let step = 0;
    yield {
        stepNumber: step++,
        entities: makeBars(arr),
        edges: [],
        description: "Cube vertices holding values.",
        codeLineNumber: 0,
        layout: "array",
        meta: { length: arr.length },
    };
    if (arr.length === 0) {
        yield {
            stepNumber: step++,
            entities: makeBars(arr),
            edges: [],
            description: "Empty array – nothing to sort.",
            codeLineNumber: 0,
            layout: "array",
            meta: { length: 0 },
        };
        return;
    }
    const { passes, sorted } = bitonicPasses(arr);
    let budget = 40;
    for (const [passIndex, pass] of passes.entries()) {
        if (budget <= 0) break;
        budget -= 1;
        const states = new Map<number, EntityState>();
        const visibleIndex = new Map<number, number>();
        let shown = 0;
        pass.cube.forEach((value, index) => {
            if (Number.isFinite(value)) visibleIndex.set(index, shown++);
        });
        for (const index of pass.swapped.slice(0, 12)) {
            const vi = visibleIndex.get(index);
            if (vi !== undefined) states.set(vi, "swapped");
        }
        yield {
            stepNumber: step++,
            entities: makeBars(pass.cube, states),
            edges: [],
            description: `Dimension ${pass.dimension}: merge bitonic blocks with ${pass.swapped.length / 2} exchange(s).`,
            codeLineNumber: passIndex === passes.length - 1 ? 3 : passIndex % 2 === 0 ? 1 : 2,
            layout: "array",
            meta: { length: arr.length, exchanges: pass.swapped.length / 2 },
        };
    }
    yield {
        stepNumber: step++,
        entities: makeBars(
            sorted,
            new Map<number, EntityState>(sorted.map((_, i) => [i, "sorted" as EntityState])),
        ),
        edges: [],
        description: `Cube sorted: ${sorted.join(", ")}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { length: sorted.length },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Cube sort arranges values at the vertices of a hypercube and compares neighbors that differ in exactly one coordinate bit. The bitonic schedule turns the cube into sorted order in log-squared rounds: first short bitonic sequences are built and merged, then longer ones, and every edge of one dimension is compared in parallel.",
        invariants: [
            "After each merge stage, every block is bitonic (increasing then decreasing, or the reverse).",
            "Compare-exchanges never change the multiset of stored values.",
            "All edges of one dimension use the same direction rule, so the pass is fully parallel.",
        ],
        correctness:
            "The bitonic 0-1 principle: a compare-exchange network sorts every input iff it sorts every 0-1 input. A bitonic sequence of 0s and 1s has at most two transitions, and comparing distance j pairs for j = half, quarter, ... splits it into two bitonic halves, each of which is recursively clean. After the final stage the whole cube is ascending, so the first n entries – all real values, since padding is +∞ – are the sorted input.",
        complexityRationale:
            "There are log n stages and each has log n dimension passes over n vertices, so O(n log² n) compare-exchanges, with depth O(log² n) when a pass runs in parallel. The padded cube uses O(n) space.",
        uses: [
            "Parallel sorting on hypercube topologies",
            "Teaching dimension-by-dimension local sorting",
            "Network-on-chip sorting demonstrations",
        ],
        references: [
            "Batcher, Sorting networks and their applications, AFIPS Spring Joint Computer Conference, 1968",
            "Leighton, Introduction to Parallel Algorithms and Architectures, Chapter 4",
        ],
        workedExample:
            "For [6, 3, 7, 1] on four cube vertices: the first merge orders pairs (6, 3) and (7, 1) in opposite directions, the next pass merges each half; after two more dimension passes the vertices read [1, 3, 6, 7].",
    },
    id: "cube-sort",
    name: "Cube Sort",
    category: "sorting",
    complexity: { time: "O(n log² n)", space: "O(n)" },
    defaultInput: [5, 2, 7, 1, 6, 3, 8, 4],
    visualType: "array",
    run,
    pseudocode: [
        "start with values sitting on cube vertices, padded to a power of two",
        "merge bitonic blocks along one cube dimension with compare-exchanges",
        "swap every out-of-order neighbor pair found on that dimension",
        "repeat for every dimension and every block size",
        "done: cube order is sorted",
    ],
};
export default module;
