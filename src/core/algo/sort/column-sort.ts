/**
 * column-sort.ts – Column Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Column sort treats the array as an r by s matrix and alternates sorting
 * columns with fixed permutation and shift steps. With r ≥ 2s² the eight
 * steps form a sorting network, so the flattened matrix comes out sorted in
 * column-major order. It is a clean example of how reshaping data can expose
 * parallelism.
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
 *   - One bar per stored value, in column-major order.
 *   - Padding entries (+∞) are hidden; only the real values are drawn.
 *   - Cells touched by the current step are YELLOW (comparing).
 *   - Finished values turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every step is a comparison-based sort or a fixed permutation.
 *   - The multiset of values never changes.
 *   - The final column-major read is fully sorted.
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

interface ColumnStep {
    values: number[];
    text: string;
    line: number;
}

/**
 * Leighton's columnsort on a padded r by s matrix (r = 2s², s minimal with
 * r*s ≥ n). Padding values are +∞, so the first n entries of the final
 * column-major read are exactly the sorted input.
 */
export function columnSortSteps(values: number[]): { steps: ColumnStep[]; sorted: number[] } {
    const n = values.length;
    let s = 1;
    while (2 * s * s * s < n) s += 1;
    const r = 2 * s * s;
    const total = r * s;
    const a = [...values, ...new Array<number>(total - n).fill(Infinity)];

    // step 2 permutation: transpose then reshape back to r rows and s columns
    const forward = new Array<number>(total);
    for (let i = 0; i < total; i += 1) forward[i] = (i % s) * r + Math.floor(i / s);
    const inverse = new Array<number>(total);
    for (let i = 0; i < total; i += 1) inverse[forward[i] as number] = i;

    const visible = (src: number[]): number[] => src.filter((v) => Number.isFinite(v));
    const sortColumns = (src: number[]): void => {
        for (let c = 0; c < s; c += 1) {
            const seg = src.slice(c * r, (c + 1) * r).sort((x, y) => x - y);
            for (let k = 0; k < r; k += 1) src[c * r + k] = seg[k] as number;
        }
    };
    const apply = (src: number[], perm: number[]): number[] => {
        const dst = new Array<number>(total);
        for (let i = 0; i < total; i += 1) dst[perm[i] as number] = src[i] as number;
        return dst;
    };

    const steps: ColumnStep[] = [];
    sortColumns(a);
    steps.push({ values: visible(a), text: "Step 1: sort every column.", line: 1 });

    let b = apply(a, forward);
    steps.push({
        values: visible(b),
        text: `Step 2: transpose the ${r} by ${s} matrix and reshape it back.`,
        line: 2,
    });

    sortColumns(b);
    steps.push({ values: visible(b), text: "Step 3: sort every column again.", line: 3 });

    b = apply(b, inverse);
    for (let i = 0; i < total; i += 1) a[i] = b[i] as number;
    steps.push({ values: visible(a), text: "Step 4: undo the transpose.", line: 4 });

    sortColumns(a);
    steps.push({ values: visible(a), text: "Step 5: sort every column once more.", line: 5 });

    // Step 6 shifts values forward by half a column; step 7 sorts the shifted columns.
    for (let i = 0; i < s - 1; i += 1) {
        const start = i * r + r / 2;
        const seg = a.slice(start, start + r).sort((x, y) => x - y);
        for (let k = 0; k < r; k += 1) a[start + k] = seg[k] as number;
    }
    steps.push({
        values: visible(a),
        text: "Steps 6-7: shift by half a column and sort the shifted columns.",
        line: 6,
    });

    const finalOrder = visible(a);
    steps.push({
        values: finalOrder,
        text: "Step 8: undo the shift – the column-major read is sorted.",
        line: 7,
    });
    return { steps, sorted: a.slice(0, n) };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const fallback: number[] = [6, 2, 7, 1, 5, 3, 8, 4];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    let step = 0;
    yield {
        stepNumber: step++,
        entities: makeBars(arr),
        edges: [],
        description: "Matrix of values in column-major order before the first sort.",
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
    const { steps, sorted } = columnSortSteps(arr);
    for (const entry of steps) {
        yield {
            stepNumber: step++,
            entities: makeBars(
                entry.values,
                new Map<number, EntityState>([
                    [0, "comparing"],
                    [Math.max(entry.values.length - 1, 0), "comparing"],
                ]),
            ),
            edges: [],
            description: entry.text,
            codeLineNumber: entry.line,
            layout: "array",
            meta: { length: entry.values.length },
        };
    }
    yield {
        stepNumber: step++,
        entities: makeBars(
            sorted,
            new Map<number, EntityState>(sorted.map((_, i) => [i, "sorted" as EntityState])),
        ),
        edges: [],
        description: `Sorted in column-major order: ${sorted.join(", ")}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { length: sorted.length },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Column sort views the array as a matrix and alternates sorting its columns with fixed permutation and shift steps. Sorting columns makes the matrix nearly ordered; the reshape spreads each sorted column across many rows so the next sort compares values that were far apart. After a few rounds the flattened matrix is sorted. The reshape exposes parallelism that a flat array hides.",
        invariants: [
            "After each sort step, entries in every column are sorted top to bottom.",
            "The transpose-reshape and the shift are bijections, so the set of stored values never changes.",
            "With r ≥ 2s², at most s dirty rows survive the first three steps, so the shift packs them into one column.",
        ],
        correctness:
            "Treat the input as r rows by s columns. After sorting columns and transposing, the clean zero rows move to the top and clean one rows to the bottom, leaving at most s dirty rows; the inverse transpose maps them into at most s² consecutive entries. The half-column shift then aligns that dirty block with a single column, which the next column sort cleans. The final shift only relocates values, so the column-major read is sorted. The padding entries are +∞, so the first n entries of the read are the sorted input.",
        complexityRationale:
            "The eight steps sort columns of total length n a constant number of times, so O(n log n) comparisons overall. The padded matrix and the permutation arrays need O(n) auxiliary storage.",
        uses: [
            "Parallel sorting on mesh-connected machines",
            "Teaching data-layout transformations",
            "Out-of-core sorting experiments",
        ],
        references: [
            "Leighton, Column-Sort Networks, MIT Technical Report, 1985",
            "Cormen, Leiserson, Rivest, Stein, Introduction to Algorithms, problem 8-7",
        ],
        workedExample:
            "For [6, 2, 7, 1, 5, 3, 8, 4] the array is padded to r = 8 rows and s = 2 columns. Sorting columns, transposing, sorting, undoing the transpose, sorting, shifting by half a column and sorting again leaves [1, 2, 3, 4, 5, 6, 7, 8] in the first eight slots.",
    },
    id: "column-sort",
    name: "Column Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [6, 2, 7, 1, 5, 3, 8, 4],
    visualType: "array",
    run,
    pseudocode: [
        "start with values in column-major matrix order, padded with +∞",
        "sort every column top to bottom",
        "transpose the matrix and reshape it back to r rows and s columns",
        "sort every column",
        "undo the transpose",
        "sort every column",
        "shift values forward by half a column and sort the shifted columns",
        "undo the shift; done: column-major read is fully sorted",
    ],
};
export default module;
