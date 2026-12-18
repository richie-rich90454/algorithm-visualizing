/**
 * marriage-before-conquest-search.ts – Marriage-Before-Conquest Predecessor Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given sorted keys A and a sorted batch of queries B, this parallel
 * divide-and-conquer finds, for every query, the largest key not exceeding it.
 * It takes the median query q, binary-searches q in the current key range, and
 * uses that position to split both A and B. The two halves then recurse
 * independently, so the whole batch finishes with far less total probing than
 * running a separate binary search for each query. The name comes from the way
 * each half is "married" to a key range before it is conquered.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + m) work for n keys and m queries, O(log n) span in parallel
 *   Space: O(log n) recursion plus O(m) for the answers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current key range is PINK (highlight).
 *   - The probed key is YELLOW (comparing).
 *   - A recorded predecessor turns GREEN (sorted).
 *   - The final frame reports every predecessor in metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Queries must be sorted; sorting them first costs O(m log m).
 *   - Each recursion shrinks both the key range and the query range.
 *   - A query with no smaller key gets predecessor -1.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(keys: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return keys.map((value, index) => ({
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
    const task = (input as { keys?: number[]; queries?: number[] } | null) ?? {};
    const keys = Array.isArray(task.keys)
        ? [...(task.keys as number[])].sort((a, b) => a - b)
        : [2, 5, 8, 12, 16, 23, 38, 56, 72, 91];
    const queries = Array.isArray(task.queries)
        ? [...(task.queries as number[])].sort((a, b) => a - b)
        : [4, 12, 17, 55, 92];
    const predecessors: number[] = new Array(queries.length).fill(-1);
    let step = 0;
    let comparisons = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(keys, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, keys: keys.length, queries: queries.length, ...extra },
    });

    const rangeStates = (aLo: number, aHi: number, probe = -1): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (let i = Math.max(aLo, 0); i <= Math.min(aHi, keys.length - 1); i += 1)
            states.set(i, "highlight");
        if (probe >= 0) states.set(probe, "comparing");
        return states;
    };

    yield frame(`Search ${queries.length} sorted queries among ${keys.length} sorted keys.`, 0);

    function* solve(
        aLo: number,
        aHi: number,
        bLo: number,
        bHi: number,
    ): Generator<VisualFrame, void, unknown> {
        if (bLo > bHi) {
            yield frame(`Query range [${bLo}, ${bHi}] is empty; return.`, 1);
            return;
        }
        yield frame(
            `Conquer queries [${bLo}, ${bHi}] against keys [${aLo}, ${aHi}].`,
            1,
            rangeStates(aLo, aHi),
        );
        const midB = Math.floor((bLo + bHi) / 2);
        const q = queries[midB] ?? 0;
        let lo = aLo;
        let hi = aHi;
        let best = -1;
        while (lo <= hi) {
            const mid = Math.floor((lo + hi) / 2);
            const key = keys[mid] ?? 0;
            comparisons += 1;
            yield frame(
                `Probe key ${key} at index ${mid} for query ${q}.`,
                2,
                rangeStates(aLo, aHi, mid),
                { query: q, probe: mid },
            );
            if (key <= q) {
                best = mid;
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
        }
        predecessors[midB] = best;
        yield frame(
            best >= 0
                ? `Predecessor of query ${q} is key ${keys[best]} at index ${best}.`
                : `No key is ≤ query ${q}; record -1.`,
            3,
            new Map<number, EntityState>(best >= 0 ? [[best, "sorted"]] : []),
            { query: q, predecessor: best },
        );
        if (bLo === bHi) return;
        yield frame(
            `Split: keys [${aLo}, ${best >= 0 ? best : aLo}] with queries [${bLo}, ${midB - 1}], and keys [${best >= 0 ? best : aLo}, ${aHi}] with queries [${midB + 1}, ${bHi}].`,
            4,
            rangeStates(aLo, aHi),
            { query: q, predecessor: best },
        );
        yield frame(`Recurse on the left pair, then on the right pair.`, 5, rangeStates(aLo, aHi), {
            query: q,
        });
        yield* solve(aLo, best >= 0 ? best : aLo, bLo, midB - 1);
        yield* solve(best >= 0 ? best : aLo, aHi, midB + 1, bHi);
    }

    yield* solve(0, keys.length - 1, 0, queries.length - 1);

    yield frame(
        `Done: predecessors ${predecessors.map((p) => (p >= 0 ? keys[p] : "none")).join(", ")} after ${comparisons} comparisons.`,
        6,
        new Map<number, EntityState>(
            predecessors.filter((p) => p >= 0).map((p) => [p, "sorted"] as [number, EntityState]),
        ),
        { predecessors: [...predecessors] },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A single binary search answers one query. For a batch of sorted queries, the median answer tells us where every other query must lie, so one probe splits the whole batch into two independent subproblems.",
        invariants: [
            "Every query in the left subproblem is at most the median query and only needs keys at or below its predecessor position.",
            "Every query in the right subproblem is at least the median query and only needs keys at or above that position.",
        ],
        correctness:
            "The median query's predecessor is exact because it comes from a full binary search. Queries smaller than it cannot have a predecessor to its right, and larger queries cannot have one to its left, so discarding the opposite side loses no answer. Induction on the query range proves every recorded index is the largest key not exceeding its query.",
        complexityRationale:
            "Each level partitions both arrays, so the key ranges across a level are disjoint. Summing the binary-search cost over the recursion gives O(n + m) for n keys and m sorted queries, while the recursion depth is O(log n), which is the parallel span.",
        uses: [
            "Parallel merging and predecessor queries on large sorted batches",
            "Joining sorted database columns or inverted lists",
            "Multisearch in computational geometry",
        ],
        references: [
            "Karp, Ramachandran and Ullman, Parallel algorithms for shared-memory machines, Handbook of Theoretical Computer Science, 1990",
            "JaJa, An Introduction to Parallel Algorithms, Section 5 (merging and sorting)",
        ],
        workedExample:
            "For keys [2, 5, 8, 12, 16, 23, 38, 56, 72, 91] and queries [4, 12, 17, 55, 92], the median query 17 probes to key 16 at index 4. Queries 4 and 12 recurse left, queries 55 and 92 recurse right, and the final predecessors are 2, 12, 16, 38, 91.",
    },
    id: "marriage-before-conquest-search",
    name: "Marriage-Before-Conquest Search",
    category: "searching",
    complexity: { time: "O(n + m)", space: "O(log n + m)" },
    defaultInput: { keys: [2, 5, 8, 12, 16, 23, 38, 56, 72, 91], queries: [4, 12, 17, 55, 92] },
    visualType: "array",
    run,
    pseudocode: [
        "start with sorted keys A and sorted queries B",
        "recurse on a query range; an empty range returns immediately",
        "for the median query q: binary-search q in the current key range A",
        "record the predecessor index found for q",
        "split A at that position and B at the median",
        "recurse on the left pair, then on the right pair",
        "done: every query has a predecessor (or -1 when none exists)",
    ],
};

export default module;
