/**
 * database-cracking.ts - Database Cracking
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Database cracking builds indexes lazily from the query workload. The column
 * starts as one unsorted piece. A query [lo, hi) first cracks the piece around
 * lo, partitioning it into values below lo and the rest, then cracks around
 * hi. After both partitions the matching values are contiguous, so the query
 * is answered by counting that range, and every later query that reuses lo or
 * hi inherits the work. Cracks accumulate into a set of pieces, each of which
 * is known to hold values in a fixed interval.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) per first crack of a piece, O(1) for a repeated boundary
 *   Space: O(n + C) for the array and the C crack points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per array element, labeled with its value.
 *   - The element under the partition cursor is YELLOW (comparing).
 *   - Elements moved by a swap are PINK (swapped); the answered range is GREEN.
 *   - meta carries the crack points and the comparison count.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Crack {
    key: number;
    pos: number;
}

interface Query {
    lo: number;
    hi: number;
}

interface Task {
    data: number[];
    queries: Query[];
}

const DEFAULT_DATA = [8, 3, 12, 1, 9, 5, 14, 2, 11, 7, 4, 10];
const DEFAULT_QUERIES: Query[] = [
    { lo: 4, hi: 8 },
    { lo: 2, hi: 6 },
    { lo: 4, hi: 8 },
    { lo: 9, hi: 13 },
];

function normalize(input: unknown): Task {
    const task = (input as { data?: unknown; queries?: unknown } | null) ?? {};
    const data = Array.isArray(task.data)
        ? task.data.map(Number).filter((v) => Number.isFinite(v))
        : [...DEFAULT_DATA];
    const queries = Array.isArray(task.queries)
        ? (task.queries as Array<{ lo?: unknown; hi?: unknown }>)
              .filter((q) => Number.isFinite(q.lo) && Number.isFinite(q.hi))
              .map((q) => {
                  const lo = Number(q.lo);
                  const hi = Number(q.hi);
                  return lo <= hi ? { lo, hi } : { lo: hi, hi: lo };
              })
        : DEFAULT_QUERIES.map((q) => ({ ...q }));
    return {
        data: data.length > 0 ? data : [...DEFAULT_DATA],
        queries: queries.length > 0 ? queries : DEFAULT_QUERIES.map((q) => ({ ...q })),
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { data, queries } = normalize(input);
    const a = [...data];
    const n = a.length;
    const cracks: Crack[] = [
        { key: Number.NEGATIVE_INFINITY, pos: 0 },
        { key: Number.POSITIVE_INFINITY, pos: n },
    ];
    let comparisons = 0;
    let step = 0;
    let cursor = -1;
    let swapped: number[] = [];
    let answered: Array<[number, number]> = [];
    let queryIndex = -1;

    const keyText = (key: number): string =>
        key === Number.NEGATIVE_INFINITY
            ? "-inf"
            : key === Number.POSITIVE_INFINITY
              ? "inf"
              : String(key);

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = a.map((value, index) => {
            let state: EntityState = "idle";
            if (answered.some(([lo, hi]) => index >= lo && index < hi)) state = "sorted";
            if (swapped.includes(index)) state = "swapped";
            if (index === cursor) state = "comparing";
            return {
                id: `bar-${index}`,
                type: "bar" as const,
                label: String(value),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                cracks: cracks.map((c) => `${keyText(c.key)}@${c.pos}`),
                comparisons,
                queryIndex,
                answered: answered.map(([lo, hi]) => `${lo}..${hi}`),
                ...extra,
            },
        };
    };

    yield frame(`Read ${n} column values and ${queries.length} range queries.`, 0);
    yield frame(`One piece covers indices 0..${n}; no crack has been made yet.`, 1);

    function* crack(
        key: number,
        crackLine: number,
        recordLine: number,
    ): Generator<VisualFrame, Crack, unknown> {
        const existing = cracks.find((c) => c.key === key);
        if (existing) {
            yield frame(
                `A crack at ${key} already exists at position ${existing.pos}; reuse it.`,
                crackLine,
                {
                    key,
                    reused: true,
                },
            );
            return existing;
        }
        let index = 0;
        for (let i = 0; i < cracks.length; i += 1) {
            if ((cracks[i] as Crack).key <= key) index = i;
        }
        const left = cracks[index] as Crack;
        const right = cracks[index + 1] as Crack;
        yield frame(
            `Crack at ${key}: its piece spans indices ${left.pos}..${right.pos} with values in [${keyText(left.key)}, ${keyText(right.key)}).`,
            crackLine,
            { key, piece: `${left.pos}..${right.pos}` },
        );

        let i = left.pos;
        for (let j = left.pos; j < right.pos; j += 1) {
            cursor = j;
            swapped = [];
            comparisons += 1;
            const below = (a[j] as number) < key;
            yield frame(
                `Compare ${a[j]} with ${key}: ${below ? "below" : "not below"}, so it stays ${below ? "left" : "right"}.`,
                crackLine,
                { key, j, i, below },
            );
            if (below) {
                if (i !== j) {
                    const tmp = a[i] as number;
                    a[i] = a[j] as number;
                    a[j] = tmp;
                }
                swapped = i === j ? [j] : [i, j];
                i += 1;
                yield frame(
                    `Move ${a[i - 1]} into the below region at index ${i - 1}.`,
                    crackLine,
                    {
                        key,
                        j,
                        i,
                        swapped: true,
                    },
                );
            }
        }
        const crack: Crack = { key, pos: i };
        let insert = 0;
        while (insert < cracks.length && (cracks[insert] as Crack).key < key) insert += 1;
        cracks.splice(insert, 0, crack);
        swapped = [];
        cursor = -1;
        yield frame(`Record the crack ${key} at position ${i}.`, recordLine, { key, pos: i });
        return crack;
    }

    for (let q = 0; q < queries.length; q += 1) {
        const { lo, hi } = queries[q] as Query;
        queryIndex = q;
        answered = [];
        yield frame(`Query ${q}: count values in [${lo}, ${hi}).`, 2, { lo, hi });

        const low = yield* crack(lo, 3, 4);
        const high = yield* crack(hi, 5, 6);

        answered = [[low.pos, high.pos]];
        const inRange = high.pos - low.pos;
        const brute = a.slice(low.pos, high.pos).filter((v) => v >= lo && v < hi).length;
        yield frame(
            `Cracks at ${lo} and ${hi} leave the matching values contiguous at ${low.pos}..${high.pos}.`,
            7,
            { lo, hi, inRange },
        );
        yield frame(
            `Answer query ${q}: ${inRange} element(s) in [${lo}, ${hi})${inRange === brute ? "" : " (mismatch!)"}.`,
            8,
            { lo, hi, inRange, consistent: inRange === brute },
        );
    }

    answered = [];
    cursor = -1;
    yield frame(
        `Done: ${cracks.length} crack point(s), ${comparisons} comparison(s), and the array is partitioned into sorted pieces.`,
        9,
        { crackCount: cracks.length },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A database does not know which columns will be queried, so building every index up front can be wasted work. Cracking takes the opposite stance: do the minimum sorting that the current query needs, and keep it. Each query partitions a piece around its two boundaries, so the matching values become contiguous and future queries with the same boundaries are free.",
        invariants: [
            "The array is always a permutation of the input values.",
            "For consecutive cracks (k1, p1) and (k2, p2), every element in [p1, p2) lies in [k1, k2).",
            "Crack positions are nondecreasing in crack keys.",
            "A query's answer is the length of the piece between its two boundaries.",
        ],
        correctness:
            "Partitioning a piece around a key k with a single forward scan places every element below k before every element at least k, so after the partition the new crack separates exactly those two sets; this maintains the piece invariant because the piece's outer bounds do not change. Cracking at lo and then at hi therefore isolates the elements in [lo, hi) in one contiguous interval, and counting that interval is exact. Repeated boundaries hit an existing crack and are answered in constant time, which is the whole point of amortizing the work.",
        complexityRationale:
            "The first crack of a boundary scans the piece it belongs to, costing O(piece size) comparisons and swaps; the total over all distinct boundaries is O(n) per level of nesting, hence O(n) amortized per crack and O(n + C) work for C distinct boundaries. Looking up a crack is O(C). Space is the array plus one record per crack.",
        uses: [
            "Adaptive indexing in column stores",
            "Self-tuning databases that learn a workload",
            "Interactive analytics where queries arrive one at a time",
        ],
        references: [
            "S. Idreos, M. Kersten, S. Manegold, 'Database Cracking', CIDR 2007",
            "S. Idreos, M. Kersten, S. Manegold, 'Self-organizing Tuple Reconstruction in Column-stores', SIGMOD 2009",
            "G. Graefe, 'Modern B-Tree Techniques', Foundations and Trends in Databases, 2011",
        ],
        workedExample:
            "With [8, 3, 12, 1, 9, 5, 14, 2, 11, 7, 4, 10] and a query [4, 8), the crack at 4 moves 3 and 1 left of the boundary, and the crack at 8 then isolates the four values 4, 5, 7, 8. The next identical query finds both cracks already in place and only reads the four positions.",
    },
    id: "database-cracking",
    name: "Database Cracking",
    category: "databases",
    complexity: { time: "O(n) per new boundary", space: "O(n + C)" },
    defaultInput: { data: DEFAULT_DATA, queries: DEFAULT_QUERIES },
    visualType: "array",
    run,
    pseudocode: [
        "read the array and the query workload",
        "start with one piece covering the whole array",
        "for each query [lo, hi)",
        "crack at lo: find its piece and partition it into values below lo and the rest",
        "record lo at the new boundary",
        "crack at hi: find its piece and partition it into values below hi and the rest",
        "record hi at the new boundary",
        "the elements in [lo, hi) are now one contiguous piece",
        "answer the query by counting that piece",
        "done: report the cracked array and the comparison count",
    ],
};

export default module;
