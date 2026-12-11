/**
 * coordinate-compression.ts – Coordinate Compression
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Coordinate compression replaces arbitrary values with their dense ranks:
 * the smallest distinct value becomes 0, the next becomes 1, and so on. It
 * sorts the distinct keys once, then binary-searches each original value in
 * that table. The result is an array of small integers that preserves every
 * ordering and equality, which lets later algorithms index arrays by value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – sorting the distinct keys plus n binary searches
 *   Space: O(n) – the distinct table and the output ranks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The rank table is drawn as bars, one per distinct key.
 *   - The key under inspection is YELLOW (comparing).
 *   - A key whose rank has been handed out is GREEN (sorted).
 *   - The value currently being compressed is announced in the caption.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Equal values always receive the same rank.
 *   - Order is preserved: x < y implies rank(x) < rank(y).
 *   - Ranks are exactly 0..k-1 for k distinct values.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `key-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { rank: index },
    }));
}

function makeItems(values: number[]): VisualEntity[] {
    return values.map((value, index) => ({
        id: `item-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: "idle" as const,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const values = Array.isArray(input) ? [...(input as number[])] : [42, 7, 19, 7, 3, 42, 100];

    let step = 0;
    let comparisons = 0;
    const ranks: number[] = new Array(values.length).fill(-1);

    const frame = (
        entities: VisualEntity[],
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { comparisons, ...extra },
    });

    yield frame(makeItems(values), `Collecting the distinct keys of [${values.join(", ")}].`, 0);
    step += 1;

    const unique = [...new Set(values)].sort((a, b) => a - b);

    yield frame(makeBars(unique), `Rank table: ${unique.join(" < ")}.`, 1);
    step += 1;

    if (unique.length === 0) {
        yield frame([], "Done: nothing to compress.", 6, { ranks: [] });
        return;
    }

    for (let p = 0; p < values.length; p += 1) {
        const x = values[p] as number;
        yield frame(makeBars(unique), `Compressing value ${x} at position ${p}.`, 2, {
            current: x,
            position: p,
        });
        step += 1;

        let lo = 0;
        let hi = unique.length - 1;
        let rank = -1;
        while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            const key = unique[mid] as number;
            comparisons += 1;
            yield frame(
                makeBars(unique, new Map<number, EntityState>([[mid, "comparing"]])),
                `Compare ${x} with key ${key} at rank ${mid}.`,
                3,
                { current: x, position: p, probe: mid },
            );
            step += 1;

            if (key === x) {
                rank = mid;
                yield frame(
                    makeBars(unique, new Map<number, EntityState>([[mid, "pivot"]])),
                    `${x} equals key ${key} – rank ${mid}.`,
                    4,
                    { current: x, position: p, probe: mid },
                );
                step += 1;
                break;
            }
            if (x < key) {
                hi = mid - 1;
                yield frame(
                    makeBars(unique, new Map<number, EntityState>([[mid, "comparing"]])),
                    `${x} < ${key} – search the left half.`,
                    4,
                    { current: x, position: p, probe: mid },
                );
            } else {
                lo = mid + 1;
                yield frame(
                    makeBars(unique, new Map<number, EntityState>([[mid, "comparing"]])),
                    `${x} > ${key} – search the right half.`,
                    4,
                    { current: x, position: p, probe: mid },
                );
            }
            step += 1;
        }

        ranks[p] = rank;
        yield frame(
            makeBars(unique, new Map<number, EntityState>([[rank, "sorted"]])),
            `Recorded rank ${rank} for ${x}; ranks = [${ranks.join(", ")}].`,
            5,
            { current: x, position: p, rank },
        );
        step += 1;
    }

    const finalStates = new Map<number, EntityState>();
    for (let r = 0; r < unique.length; r += 1) {
        finalStates.set(r, "sorted");
    }
    yield frame(
        makeBars(unique, finalStates),
        `Done: compressed to ranks [${ranks.join(", ")}].`,
        6,
        { ranks: [...ranks] },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Many algorithms want to index an array by value, but real values can be huge, negative, or sparse. Coordinate compression sorts the distinct values once and replaces each value by its position in that sorted list. The small ranks keep every comparison and equality of the original data, so the algorithm behaves the same while using compact indices.",
        invariants: [
            "The rank table is sorted ascending and contains each distinct value once.",
            "Equal values always map to the same rank.",
            "After processing position p, ranks[0..p] are final and preserve order.",
        ],
        correctness:
            "Binary search finds the unique position of x in the sorted distinct table, because that table is sorted. Since the table is sorted, a smaller value has a smaller index, so the mapping is strictly order-preserving on distinct values and constant on duplicates. Every original value appears in the table, so every rank is found.",
        complexityRationale:
            "Deduplicating and sorting takes O(n log n) time. Each of the n values costs one O(log k) binary search, where k ≤ n, so the searches add O(n log n). The distinct table and the rank output each need O(n) space.",
        uses: [
            "Preprocessing values before using them as array indices",
            "Discretizing large or negative coordinates for Fenwick trees",
            "Encoding categorical labels in machine learning pipelines",
            "Compressing sparse identifiers in databases",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 2 (sorting)",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 6.2.2 (binary search)",
            "Skiena, The Algorithm Design Manual, hashing and discretization",
        ],
        workedExample:
            "For [42, 7, 19, 7, 3, 42, 100] the distinct keys are [3, 7, 19, 42, 100]. Binary search maps 42 to rank 3, 7 to rank 1, 19 to rank 2, 7 again to 1, 3 to 0, 42 to 3, and 100 to 4, giving [3, 1, 2, 1, 0, 3, 4].",
    },
    id: "coordinate-compression",
    name: "Coordinate Compression",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [42, 7, 19, 7, 3, 42, 100],
    visualType: "array",
    run,
    pseudocode: [
        "start: read the values and collect the distinct keys",
        "sort the distinct keys ascending into a rank table",
        "for each original value x: binary search the rank table",
        "compare x with the middle key",
        "if x is smaller search left, otherwise search right",
        "record rank[x] and continue with the next value",
        "done: every value is replaced by its dense rank",
    ],
};

export default module;
