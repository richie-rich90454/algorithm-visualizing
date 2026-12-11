/**
 * sqrt-tree.ts - Sqrt Tree (Static RMQ)
 *
 * A sqrt tree answers range-minimum queries in O(1) after O(n log log n)
 * preprocessing. Each level splits its segment into blocks of size sqrt(len),
 * recurses on every block, and stores block minima in a sparse table. Prefix
 * and suffix minima inside a block answer the two partial ends, so a query is
 * a constant number of lookups plus one recursive call.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Level {
    lo: number;
    hi: number;
    leaf: boolean;
    bs: number;
    nb: number;
    blockMin: number[];
    blockMinPos: number[];
    prefix: number[];
    suffix: number[];
    st: number[][];
    children: Level[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[]; queries?: Array<[number, number]> } | null) ?? {};
    const values = (Array.isArray(task.values) ? task.values : [5, 2, 8, 1, 9, 3, 7, 4, 6, 0, 5, 2, 8, 1, 3, 9]).map(Number);
    const queries: Array<[number, number]> = Array.isArray(task.queries)
        ? task.queries.map((q) => [Number(q[0]), Number(q[1])] as [number, number])
        : [
              [2, 11],
              [4, 5],
              [0, 15],
          ];
    const n = values.length;
    let step = 0;

    const bars = (hot: Map<number, EntityState> = new Map()): VisualEntity[] =>
        values.map((value, index) => ({
            id: `bar-${index}`,
            type: "bar" as const,
            label: String(value),
            value,
            state: hot.get(index) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        }));

    const frame = (
        line: number,
        description: string,
        hot: Map<number, EntityState> = new Map(),
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: bars(hot),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta,
    });

    if (n === 0) {
        yield {
            stepNumber: 0,
            entities: [
                {
                    id: "empty-note",
                    type: "cell" as const,
                    label: "(empty)",
                    value: 0,
                    state: "idle" as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: 0, col: 0 },
                },
            ],
            edges: [],
            description: "Empty array - no range-minimum queries to answer.",
            codeLineNumber: 7,
            layout: "grid",
            meta: { answers: [] },
        };
        return;
    }

    const rangeHot = (l: number, r: number, state: EntityState): Map<number, EntityState> => {
        const hot = new Map<number, EntityState>();
        for (let i = Math.max(0, l); i <= Math.min(n - 1, r); i += 1) hot.set(i, state);
        return hot;
    };

    function* build(lo: number, hi: number): Generator<VisualFrame, Level, unknown> {
        const length = hi - lo + 1;
        if (length <= 4) {
            const leaf: Level = {
                lo,
                hi,
                leaf: true,
                bs: length,
                nb: 1,
                blockMin: [],
                blockMinPos: [],
                prefix: [],
                suffix: [],
                st: [],
                children: [],
            };
            return leaf;
        }
        const bs = Math.ceil(Math.sqrt(length));
        const nb = Math.ceil(length / bs);
        const boundary = new Map<number, EntityState>();
        for (let b = 0; b < nb; b += 1) boundary.set(lo + b * bs, "pivot");
        yield frame(0, `Split [${lo}, ${hi}] into ${nb} blocks of size at most ${bs}.`, boundary, {
            segment: `${lo}-${hi}`,
            blocks: nb,
        });

        const children: Level[] = [];
        for (let b = 0; b < nb; b += 1) {
            const bl = lo + b * bs;
            const bh = Math.min(hi, bl + bs - 1);
            yield frame(1, `Recursively build the sqrt tree for block ${b} = [${bl}, ${bh}].`, rangeHot(bl, bh, "active"), {
                block: b,
            });
            children.push(yield* build(bl, bh));
        }

        const blockMin: number[] = [];
        const blockMinPos: number[] = [];
        const minHot = new Map<number, EntityState>();
        for (let b = 0; b < nb; b += 1) {
            const bl = lo + b * bs;
            const bh = Math.min(hi, bl + bs - 1);
            let best = values[bl] as number;
            let bestPos = bl;
            for (let i = bl; i <= bh; i += 1) {
                if ((values[i] as number) < best) {
                    best = values[i] as number;
                    bestPos = i;
                }
            }
            blockMin.push(best);
            blockMinPos.push(bestPos);
            minHot.set(bestPos, "sorted");
        }
        yield frame(2, `Store the minimum of each of the ${nb} blocks.`, minHot, {
            minima: blockMin.join(","),
        });

        const st: number[][] = [blockMin];
        for (let k = 1; 1 << k <= nb; k += 1) {
            const prev = st[k - 1] as number[];
            const row: number[] = [];
            for (let b = 0; b + (1 << k) <= nb; b += 1) {
                row.push(Math.min(prev[b] as number, prev[b + (1 << (k - 1))] as number));
            }
            st.push(row);
        }
        yield frame(3, `Build a sparse table over the ${nb} block minima (${st.length} rows).`, minHot, {
            levels: st.length,
        });

        const prefix: number[] = [];
        const suffix: number[] = [];
        for (let b = 0; b < nb; b += 1) {
            const bl = lo + b * bs;
            const bh = Math.min(hi, bl + bs - 1);
            let running = Infinity;
            for (let i = bl; i <= bh; i += 1) {
                running = Math.min(running, values[i] as number);
                prefix[i - lo] = running;
            }
            running = Infinity;
            for (let i = bh; i >= bl; i -= 1) {
                running = Math.min(running, values[i] as number);
                suffix[i - lo] = running;
            }
        }
        const firstBlockEnd = Math.min(hi, lo + bs - 1);
        yield frame(4, "Precompute prefix and suffix minima inside every block.", rangeHot(lo, firstBlockEnd, "comparing"), {
            block: 0,
        });

        return { lo, hi, leaf: false, bs, nb, blockMin, blockMinPos, prefix, suffix, st, children };
    }

    const root = yield* build(0, n - 1);

    const sparseMin = (level: Level, l: number, r: number): number => {
        if (l > r) return Infinity;
        const k = Math.floor(Math.log2(r - l + 1));
        const row = level.st[k] as number[];
        return Math.min(row[l] as number, row[r - (1 << k) + 1] as number);
    };

    function* query(level: Level, l: number, r: number): Generator<VisualFrame, number, unknown> {
        if (level.leaf) {
            let best = Infinity;
            for (let i = l; i <= r; i += 1) best = Math.min(best, values[i] as number);
            yield frame(5, `Leaf block [${level.lo}, ${level.hi}]: scan at most four values for [${l}, ${r}].`, rangeHot(l, r, "comparing"), {
                answer: best,
            });
            return best;
        }
        const bl = Math.floor((l - level.lo) / level.bs);
        const br = Math.floor((r - level.lo) / level.bs);
        if (bl === br) {
            yield frame(5, `[${l}, ${r}] lies in one block ${bl}; recurse instead of combining.`, rangeHot(l, r, "active"), {
                block: bl,
            });
            const child = level.children[bl] as Level;
            return yield* query(child, l, r);
        }
        const left = level.suffix[l - level.lo] as number;
        const right = level.prefix[r - level.lo] as number;
        const middle = sparseMin(level, bl + 1, br - 1);
        const answer = Math.min(left, right, middle);
        const hot = rangeHot(l, r, "active");
        hot.set(l, "pivot");
        hot.set(r, "pivot");
        yield frame(6, `Blocks ${bl}..${br}: min(suffix ${left}, middle ${middle}, prefix ${right}) = ${answer}.`, hot, {
            answer,
        });
        return answer;
    }

    const answers: number[] = [];
    for (const [l, r] of queries) {
        const clampedL = Math.max(0, Math.min(n - 1, l));
        const clampedR = Math.max(clampedL, Math.min(n - 1, r));
        const answer = yield* query(root, clampedL, clampedR);
        answers.push(answer);
    }

    const depthOf = (level: Level): number =>
        level.leaf ? 1 : 1 + Math.max(...level.children.map((child) => depthOf(child)));
    yield frame(7, `Done: answered ${queries.length} range-minimum queries over ${depthOf(root)} levels.`, new Map(), {
        answers,
    });
}

const module: AlgorithmModule = {
    id: "sqrt-tree",
    name: "Sqrt Tree",
    category: "data-structures",
    complexity: { time: "O(log log n) query, O(n log log n) build", space: "O(n log log n)" },
    defaultInput: {
        values: [5, 2, 8, 1, 9, 3, 7, 4, 6, 0, 5, 2, 8, 1, 3, 9],
        queries: [
            [2, 11],
            [4, 5],
            [0, 15],
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "split the array into blocks of size sqrt(n)",
        "build a sqrt tree recursively on each block",
        "store the minimum of every block",
        "build a sparse table over the block minima",
        "precompute prefix and suffix minima inside each block",
        "query: if both ends share a block, recurse there",
        "query: otherwise combine suffix, prefix, and middle blocks",
        "done: answer each range-minimum query from precomputed minima",
    ],
    education: {
        intuition:
            "A sqrt tree is divide and conquer tuned so the number of levels is log log n. A range either sits inside one block, where the same question is answered recursively, or it crosses blocks, where it is the minimum of a suffix of the left block, a prefix of the right block, and a sparse-table query over whole blocks in between. Each of those three pieces is a constant-time lookup.",
        invariants: [
            "Every level's blocks partition its segment, and block minima match the underlying values.",
            "The sparse table answers the minimum over any contiguous run of whole blocks.",
            "Prefix[i] is the minimum from i's block start through i, and suffix[i] is the minimum from i through its block end.",
            "A query only recurses into a segment that fully contains its range.",
        ],
        correctness:
            "If both endpoints are in one block, the range is contained in that block's segment and recursion preserves the answer. Otherwise the range is exactly the union of a suffix of the left block, a prefix of the right block, and the whole blocks between them, which are disjoint and cover every index. Taking the minimum of the three pieces therefore returns the true range minimum, and prefix, suffix, and sparse-table entries are each minima over exactly those sets.",
        complexityRationale:
            "A segment of length m has blocks of size sqrt(m), so the recurrence T(m) = sqrt(m) * T(sqrt(m)) + O(m) solves to O(m log log m) time and space. A query does O(1) work and recurses into at most one block per level. The segment length shrinks from m to sqrt(m) each time, so there are O(log log n) levels in the worst case; for n below 2^32 that is at most five recursive calls, which is why the bound is often quoted as constant.",
        uses: [
            "Static range-minimum queries in competitive programming",
            "Succinct indexes that need fast orthogonal range aggregates",
            "Any read-only array with millions of queries between updates",
        ],
        references: [
            "M. Bender and M. Farach-Colton, \"The LCA Problem Revisited\", LATIN 2000",
            "O. Weimann, \"Sqrt Tree\", competitive-programming notes, 2013",
            "T. H. Cormen, C. E. Leiserson, R. L. Rivest, and C. Stein, Introduction to Algorithms, Chapter 23",
        ],
        workedExample:
            "Array 5,2,8,1,9,3,7,4,6,0,5,2,8,1,3,9 has 16 entries, so the root uses blocks of size 4. Query [2,11] crosses blocks 0 and 2: it takes the suffix minimum from index 2 in block 0 (1), the prefix minimum through index 11 in block 2 (2), and the minimum of block 1 (3), giving 1. Query [4,5] stays in block 1 and recurses into that four-element leaf, scanning 9 and 3 to return 3.",
    },
};

export default module;
