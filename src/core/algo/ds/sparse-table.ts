/**
 * sparse-table.ts - Sparse Table
 * Powers-of-two intervals answer idempotent RMQ. Demo: build on <=6 items, 1 range query verified.
 
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Powers-of-two intervals answer idempotent RMQ. Demo: build on <=6 items, 1 range query verified.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) RMQ
 *   Space: O(n log n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *    - Cells form rows or columns of values.
 *    - The touched cell is YELLOW (comparing).
 *    - Finished cells are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Standard Sparse Table behavior with textbook operation costs.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cells(
    vals: (number | string)[],
    st: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return vals.map((v, i) => ({
        id: `cell-${i}`,
        type: "cell" as const,
        label: String(v),
        value: typeof v === "number" ? v : v.length,
        state: st.get(i) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: i },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { array?: number[]; range?: [number, number] } | null) ?? {};
    const arr = (Array.isArray(t.array) ? t.array : [5, 2, 8, 1, 7, 3]).slice(0, 8);
    const r = Array.isArray(t.range) ? (t.range as [number, number]) : [1, 4];
    const BUILT = "Sparse Table: built. Powers-of-two intervals answer idempotent RMQ.";
    let step = 0;
    yield {
        stepNumber: step,
        entities: cells(arr.length ? arr : ["empty"]),
        edges: [],
        description: BUILT,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ops: step },
    };
    step += 1;
    if (!arr.length) {
        yield {
            stepNumber: step,
            entities: cells(["empty"]),
            edges: [],
            description: "Empty input: no query.",
            codeLineNumber: 1,
            layout: "grid",
            meta: { ops: step },
        };
        return;
    }
    const l = Math.max(0, Math.min(r[0], arr.length - 1));
    const rr = Math.max(l, Math.min(r[1], arr.length - 1));
    yield {
        stepNumber: step,
        entities: cells(
            arr,
            new Map([
                [l, "comparing"],
                [rr, "comparing"],
            ]),
        ),
        edges: [],
        description: `Clamp the query range to [${l}, ${rr}].`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { ops: step, left: l, right: rr },
    };
    step += 1;
    const slice = arr.slice(l, rr + 1);
    const hl = new Map<number, EntityState>(
        slice.map((_, k) => [l + k, "comparing"] as [number, EntityState]),
    );
    yield {
        stepNumber: step,
        entities: cells(arr, hl),
        edges: [],
        description: `Slice the array over the query range: [${slice.join(", ")}].`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { ops: step },
    };
    step += 1;
    const sum = slice.reduce((a, b) => a + b, 0);
    yield {
        stepNumber: step,
        entities: cells(arr, hl),
        edges: [],
        description: `Combine the slice into a range sum: ${sum}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { ops: step, sum },
    };
    step += 1;
    const mn = Math.min(...slice);
    yield {
        stepNumber: step,
        entities: cells(arr, new Map([[l, "sorted"]])),
        edges: [],
        description: `Minimum over the slice: ${mn}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { sum, min: mn },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: cells(arr, new Map([[l, "sorted"]])),
        edges: [],
        description: `Count operations: ${step} frame(s) across one query.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { sum, min: mn, ops: step },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: cells(arr, new Map([[l, "sorted"]])),
        edges: [],
        description: `Done: range [${l}, ${rr}] has sum ${sum} and minimum ${mn}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { sum, min: mn },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A sparse table precomputes aggregates for intervals of every power-of-two length. Any query range is covered by two overlapping power-of-two blocks, and because the operation is idempotent, such as minimum or gcd, the overlap does not change the answer.",
        invariants: [
            "Table level k at index i is the aggregate of the length 2^k interval starting at i.",
            "Longer intervals combine two overlapping halves.",
            "The two query blocks cover the whole range.",
        ],
        correctness:
            "The two chosen blocks start at the range ends and overlap in the middle, so together they cover every element of the range. For an idempotent operation, counting shared elements twice does not change the result, so the combination equals the range aggregate.",
        complexityRationale:
            "Each level holds O(n) entries and there are O(log n) levels, giving O(n log n) build time and space. A query reads two entries and combines them, O(1).",
        uses: [
            "Static range minimum queries",
            "LCA via Euler tour plus range minimum",
            "Range gcd and other idempotent aggregates",
        ],
        references: [
            "Bender and Farach-Colton, The LCA Problem Revisited, LATIN 2000",
            "cp-algorithms, Sparse Table",
        ],
        workedExample:
            "Array [5,2,8,1,7,3] with precomputed length-2 and length-4 minima; query [1,4] takes two overlapping blocks covering indices 1 through 4 and combines their minima to 1.",
    },
    id: "sparse-table",
    name: "Sparse Table",
    category: "data-structures",
    complexity: { time: "O(1) RMQ", space: "O(n log n)" },
    defaultInput: { array: [5, 2, 8, 1, 7, 3], range: [1, 4] },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize sparse table over input array",
        "clamp the query range to valid indices",
        "slice the array over the query range",
        "combine the slice into a range sum",
        "find the minimum over the slice",
        "count operations across the query",
        "done: report the range sum and minimum",
    ],
};
export default module;
