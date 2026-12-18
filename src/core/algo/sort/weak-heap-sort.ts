/**
 * weak-heap-sort.ts – Weak Heap Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Weak-heap sort relaxes the heap so each node needs only one distinguished
 * child plus a reverse bit, halving the bookkeeping of heap sort. A node only
 * has to be at least as large as its distinguished ancestor, so building the
 * heap and repairing it after an extraction cost one comparison per level.
 * Repeated extraction of the root maximum sorts the array.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n)
 *   Space: O(n) for the reverse bits
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two joined cells are YELLOW (comparing).
 *   - Cells that swap flash RED (swapped).
 *   - Extracted maxima are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - For every node j ≥ 1, A[d(j)] ≥ A[j], where d(j) is j's distinguished ancestor.
 *   - The root holds the maximum of the heap.
 *   - Swaps never change the multiset of stored values.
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

/** d(j): climb while j is a left child, then take the parent. Requires j ≥ 1. */
function distinguishedAncestor(rev: number[], j: number): number {
    let x = j;
    while ((x & 1) === (rev[x >> 1] ?? 0)) x >>= 1;
    return x >> 1;
}

/** join(i, j) for i = d(j): make A[i] the larger of A[i] and A[j]. */
function join(arr: number[], rev: number[], i: number, j: number): boolean {
    if ((arr[i] ?? 0) < (arr[j] ?? 0)) {
        const t = arr[i] ?? 0;
        arr[i] = arr[j] ?? 0;
        arr[j] = t;
        rev[j] = 1 - (rev[j] ?? 0);
        return true;
    }
    return false;
}

interface WeakTrace {
    frames: Array<{
        arr: number[];
        rev: number[];
        hot: [number, number];
        swapped: boolean;
        text: string;
        line: number;
    }>;
    comparisons: number;
    swaps: number;
    sorted: number[];
}

/** Pure run of Dutton's weak heapsort, recording every join. */
export function weakHeapSortTrace(values: number[]): WeakTrace {
    const arr = [...values];
    const n = arr.length;
    const rev = new Array<number>(n).fill(0);
    const frames: WeakTrace["frames"] = [];
    let comparisons = 0;
    let swaps = 0;

    for (let j = n - 1; j >= 1; j -= 1) {
        const d = distinguishedAncestor(rev, j);
        comparisons += 1;
        const swapped = join(arr, rev, d, j);
        if (swapped) swaps += 1;
        frames.push({
            arr: [...arr],
            rev: [...rev],
            hot: [d, j],
            swapped,
            text: swapped
                ? `Build: join node ${j} with distinguished ancestor ${d} – swap and flip bit ${j}.`
                : `Build: join node ${j} with distinguished ancestor ${d} – already ordered.`,
            line: 1,
        });
    }
    for (let m = n - 1; m >= 2; m -= 1) {
        const t = arr[0] ?? 0;
        arr[0] = arr[m] ?? 0;
        arr[m] = t;
        swaps += 1;
        frames.push({
            arr: [...arr],
            rev: [...rev],
            hot: [0, m],
            swapped: true,
            text: `Extract the maximum to index ${m}; heap is now A[0..${m - 1}].`,
            line: 2,
        });
        let x = 1;
        while (2 * x + (rev[x] ?? 0) < m) x = 2 * x + (rev[x] ?? 0);
        while (x > 0) {
            comparisons += 1;
            const swapped = join(arr, rev, 0, x);
            if (swapped) swaps += 1;
            frames.push({
                arr: [...arr],
                rev: [...rev],
                hot: [0, x],
                swapped,
                text: swapped
                    ? `Repair: join spine node ${x} with the root – swap and flip bit ${x}.`
                    : `Repair: join spine node ${x} with the root – root already larger.`,
                line: 3,
            });
            x >>= 1;
        }
    }
    if (n >= 2) {
        const t = arr[0] ?? 0;
        arr[0] = arr[1] ?? 0;
        arr[1] = t;
        swaps += 1;
    }
    return { frames, comparisons, swaps, sorted: arr };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const fallback: number[] = [5, 1, 4, 2, 3];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    const trace = weakHeapSortTrace(arr);
    const n = arr.length;
    let step = 0;
    const emit = (
        current: number[],
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(current, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons: 0, swaps: 0, ...extra },
    });

    yield emit(arr, new Map(), "Values before the weak-heap build.", 0);
    if (n === 0) {
        yield emit(arr, new Map(), "Empty array – nothing to sort.", 0);
        return;
    }
    const shown = [...arr];
    let budget = 60;
    let comparisons = 0;
    let swaps = 0;
    for (const frame of trace.frames) {
        if (budget <= 0) break;
        budget -= 1;
        comparisons += 1;
        if (frame.swapped) swaps += 1;
        for (let i = 0; i < n; i += 1) shown[i] = frame.arr[i] ?? 0;
        const states = new Map<number, EntityState>();
        const [a, b] = frame.hot;
        states.set(a, frame.swapped ? "swapped" : "comparing");
        if (b !== a) states.set(b, frame.swapped ? "swapped" : "comparing");
        yield emit(shown, states, frame.text, frame.line, {
            comparisons,
            swaps,
            reverseBits: frame.rev.reduce((acc, bit) => acc + bit, 0),
        });
    }
    const sorted = trace.sorted;
    yield emit(
        sorted,
        new Map<number, EntityState>(sorted.map((_, i) => [i, "sorted" as EntityState])),
        `Sorted with ${trace.comparisons} comparisons and ${trace.swaps} swaps; reverse bits decided every join.`,
        4,
        { comparisons: trace.comparisons, swaps: trace.swaps },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A weak heap relaxes the heap order: a node only has to beat its distinguished ancestor, which the reverse bits place implicitly, instead of beating both children. That makes every join a single comparison, so weak heapsort needs about half the comparisons of ordinary heapsort while still keeping the maximum at the root.",
        invariants: [
            "For every node j ≥ 1, A[d(j)] ≥ A[j], where d(j) is the distinguished ancestor of j.",
            "The root holds the maximum of the current weak heap.",
            "Swaps only exchange values, so the multiset of stored values never changes.",
        ],
        correctness:
            "A join makes the distinguished ancestor the larger of the two compared values, and flipping the reverse bit of the smaller node makes its old left subtree the new right subtree, so the weak-heap order is restored. Building joins nodes bottom-up from n-1 to 1, which leaves the maximum at the root. Extraction moves the root maximum to its final slot and repairs only the left spine of node 1, the nodes whose distinguished ancestor is the root, bottom-up. After n-2 extractions the last two values are ordered by a final swap.",
        complexityRationale:
            "The build makes n-1 comparisons and each extraction repairs a spine of at most ⌈log2 m⌉ nodes with one comparison each, so the total is below n log2 n + 0.09n comparisons. Climbing to distinguished ancestors is O(n) work overall, giving O(n log n) time. The reverse bits need n bits of extra space.",
        uses: [
            "Sorting when comparisons are much more expensive than moves",
            "Priority queues with cheap pointer storage",
            "Teaching relaxed heap invariants",
        ],
        references: [
            "Dutton, Weak-heap sort, BIT 33(3), 1993",
            "Edelkamp and Wegener, On the performance of weak-heapsort, STACS 2000",
        ],
        workedExample:
            "For [5, 1, 4, 2, 3]: the build joins nodes with their distinguished ancestors and ends with 5 at the root; extracting it, repairing the spine, and repeating drains 5, then 4, then 3, then 2, 1 – sorted.",
    },
    id: "weak-heap-sort",
    name: "Weak Heap Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [5, 1, 4, 2, 3],
    visualType: "array",
    run,
    pseudocode: [
        "start with values before the weak-heap build",
        "build the weak heap bottom-up: join each node with its distinguished ancestor",
        "extract the root maximum to the end and repair the left spine",
        "join spine nodes with the root from the bottom up",
        "done: array is fully sorted",
    ],
};
export default module;
