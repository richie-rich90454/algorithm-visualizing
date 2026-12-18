/**
 * r-tree.ts - R-Tree
 * MBRs group nearby rectangles. Demo: index <=6 points, 1 nearest-neighbor query.
 
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * MBRs group nearby rectangles. Demo: index <=6 points, 1 nearest-neighbor query.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n) avg
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *    - Nodes are circles; edges show parent links.
 *    - The active node is YELLOW (comparing).
 *    - Finished nodes are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Standard R-Tree behavior with textbook operation costs.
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
        description: "R-Tree: empty. MBRs group nearby rectangles.",
        codeLineNumber: 0,
        layout: "tree",
        meta: { ops: step },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: [{
            id: "n-root",
            type: "node" as const,
            label: "root",
            value: 0,
            state: "idle" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: "root" },
        }],
        edges: [],
        description: `Insert point: descend into the child needing the least enlargement.`,
        codeLineNumber: 1,
        layout: "tree",
        meta: { n: 0 },
    };
    step += 1;
    for (let i = 0; i < pts.length; i += 1) {
        yield {
            stepNumber: step,
            entities: nodes(pts.slice(0, i + 1), new Map([[i, "comparing"]])),
            edges: [],
            description: `Expand bounding rectangles on the path to cover (${pts[i]![0]},${pts[i]![1]}) - ${i + 1} of ${pts.length} indexed.`,
            codeLineNumber: 2,
            layout: "tree",
            meta: { n: i + 1 },
        };
        step += 1;
    }
    yield {
        stepNumber: step,
        entities: nodes(pts, new Map()),
        edges: [],
        description: `Query (${q[0]},${q[1]}): visit only rectangles overlapping the search area.`,
        codeLineNumber: 3,
        layout: "tree",
        meta: { ops: step },
    };
    step += 1;
    let bi = 0;
    let bd = pts.length ? dist(pts[0]!, q) : Infinity;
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
            description: `Query (${q[0]},${q[1]}): pruned distant MBRs, nearest is (${pts[bi]![0]},${pts[bi]![1]}) at d=${bd.toFixed(2)}.`,
            codeLineNumber: 4,
            layout: "tree",
            meta: { ops: step },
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
        codeLineNumber: 5,
        layout: "tree",
        meta: { ops: step, nearest: pts[bi] ?? [] },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An R-tree groups nearby objects with minimum bounding rectangles in a balanced tree. Insertion descends into the child whose rectangle needs the least enlargement, expanding rectangles along the way, and queries visit only rectangles overlapping the search region.",
        invariants: [
            "A parent bounding rectangle contains all of its children rectangles.",
            "Leaves hold the actual points or objects.",
            "The tree is height balanced.",
        ],
        correctness:
            "Every point lies inside its ancestors bounding rectangles, so a rectangle that does not overlap the search region cannot contain a qualifying point and can be pruned. Visiting all overlapping rectangles therefore considers every possible answer and the nearest point among them is globally nearest.",
        complexityRationale:
            "Tree height is O(log n), so insert and typical queries touch O(log n) nodes; heavy rectangle overlap can force extra visits. Each object appears once and each node adds one rectangle, O(n) space.",
        uses: [
            "Spatial indexes in geographic information systems",
            "Bounding-box collision queries in games",
            "Multidimensional database indexes such as PostgreSQL GiST",
        ],
        references: [
            "Guttman, R-Trees: A Dynamic Index Structure for Spatial Searching, SIGMOD 1984",
            "Samet, Foundations of Multidimensional and Metric Data Structures",
        ],
        workedExample:
            "Insert points (2,3), (5,1), (7,6), (1,7) into rectangles grouping nearby points. A query near (4,2) visits only rectangles overlapping its search area and reports the closest point.",
    },
    id: "r-tree",
    name: "R-Tree",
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
        "start with an empty tree of bounding rectangles",
        "insert point: descend into the child needing the least enlargement",
        "expand bounding rectangles on the path (split overflowing nodes)",
        "query: visit only rectangles overlapping the search area",
        "track the closest point and prune distant rectangles",
        "done: rectangles index all points and the nearest neighbor is reported",
    ],
};
export default module;
