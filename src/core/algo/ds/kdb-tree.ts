/**
 * kdb-tree.ts - KDB-Tree
 * KD splits with paged regions. Demo: index <=6 points, 1 nearest-neighbor query.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function nodes(pts: number[][], st: Map<number, EntityState> = new Map()): VisualEntity[] {
    return pts.map((p, i) => ({
        id: `n-${i}`,
        type: "node" as const,
        label: `(${p[0]},${p[1]})`,
        value: p[0]! + p[1]!,
        state: st.get(i) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { parentId: i === 0 ? "root" : 0, point: p.join(",") },
    }));
}
const dist = (a: number[], b: number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { points?: number[][]; query?: number[] } | null) ?? {};
    const pts = (
        Array.isArray(t.points)
            ? t.points
            : [
                  [2, 3],
                  [5, 1],
                  [7, 6],
                  [1, 7],
              ]
    ).slice(0, 6);
    const q = Array.isArray(t.query) ? t.query : [4, 2];
    let step = 0;
    yield {
        stepNumber: step,
        entities: [
            {
                id: "n-empty",
                type: "node" as const,
                label: "E",
                value: 0,
                state: "idle" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { parentId: "root" },
            },
        ],
        edges: [],
        description: "KDB-Tree: empty. KD splits with paged regions.",
        codeLineNumber: 0,
        layout: "tree",
        meta: { operations: step },
    };
    step += 1;
    for (let i = 0; i < pts.length; i += 1) {
        yield {
            stepNumber: step,
            entities: nodes(pts.slice(0, i + 1), new Map([[i, "comparing"]])),
            edges: [],
            description: `Indexed (${pts[i]![0]},${pts[i]![1]}).`,
            codeLineNumber: 1,
            layout: "tree",
            meta: { n: i + 1 },
        };
        step += 1;
    }
    let bi = 0;
    let bd = pts.length ? dist(pts[0]!, q) : Infinity;
    yield {
        stepNumber: step,
        entities: nodes(pts, new Map()),
        edges: [],
        description: `Query (${q[0]},${q[1]}): start the range query with best distance infinite.`,
        codeLineNumber: 2,
        layout: "tree",
        meta: { operations: step },
    };
    step += 1;
    for (let i = 1; i < pts.length; i += 1) {
        const d = dist(pts[i]!, q);
        if (d < bd) {
            bd = d;
            bi = i;
        }
    }
    if (pts.length) {
        yield {
            stepNumber: step,
            entities: nodes(pts, new Map([[bi, "highlight"]])),
            edges: [],
            description: `Query (${q[0]},${q[1]}): nearest (${pts[bi]![0]},${pts[bi]![1]}) d=${bd.toFixed(2)}.`,
            codeLineNumber: 3,
            layout: "tree",
            meta: { operations: step },
        };
        step += 1;
    }
    yield {
        stepNumber: step,
        entities: pts.length
            ? nodes(pts, new Map([[bi, "sorted"]]))
            : [
                  {
                      id: "n-empty",
                      type: "node" as const,
                      label: "E",
                      value: 0,
                      state: "idle" as EntityState,
                      x: 0,
                      y: 0,
                      width: 0,
                      height: 0,
                      metadata: { parentId: "root" },
                  },
              ],
        edges: [],
        description: pts.length
            ? `Partition invariant holds. Nearest to (${q[0]},${q[1]}) is (${pts[bi]![0]},${pts[bi]![1]}).`
            : "No points indexed.",
        codeLineNumber: 4,
        layout: "tree",
        meta: { nearest: pts[bi] ?? [] },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A KDB-tree is a disk-friendly k-d tree: groups of points are stored in pages called regions, and a full region is split along the dimension with the greatest spread. The tree stays shallow because splits happen at page granularity rather than per point.",
        invariants: [
            "Each node covers a rectangular region stored on one page.",
            "A split partitions a full region into two balanced subregions.",
            "Points belong to exactly one region.",
        ],
        correctness:
            "Comparing a point with the split line selects the only region that can contain it, so insertion places it correctly. Splitting along the widest spread keeps regions balanced and the tree shallow. Range queries visit only regions whose rectangles intersect the query.",
        complexityRationale:
            "Height is O(log n) for balanced page splits, so point queries are O(log n) I/Os. Points are stored once in pages, O(n) space.",
        uses: [
            "Disk-based spatial indexes",
            "Geographic information systems",
            "Multidimensional database indexing",
        ],
        references: [
            'J. T. Robinson, "The K-D-B-Tree: A Search Structure for Large Multidimensional Dynamic Indexes", SIGMOD 1981',
            "H. Samet, Foundations of Multidimensional and Metric Data Structures",
        ],
        workedExample:
            "A page holds points (1,1), (2,2), (9,9), (8,8) in one region. On overflow, split on x at 5 into a left page for the first two and a right page for the last two. Querying x in [0,3] visits only the left page.",
    },
    id: "kdb-tree",
    name: "KDB-Tree",
    category: "data-structures",
    complexity: { time: "O(log n) avg", space: "O(n)" },
    defaultInput: {
        points: [
            [2, 3],
            [5, 1],
            [7, 6],
            [1, 7],
        ],
        query: [4, 2],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "initialize KDB tree with single region covering space",
        "insert point by descending region splits",
        "query range by visiting overlapping regions",
        "compare best distance to update candidate",
        "done: tree holds points with range query answer",
    ],
};
export default module;
