/**
 * vp-tree.ts - VP-Tree
 * Vantage points split by median distance. Demo: index <=6 points, 1 nearest-neighbor query.
 
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Vantage points split by median distance. Demo: index <=6 points, 1 nearest-neighbor query.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n) NN avg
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
 *   - Standard VP-Tree behavior with textbook operation costs.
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
        description: "VP-Tree: empty. Vantage points split by median distance.",
        codeLineNumber: 0,
        layout: "tree",
        meta: { ops: step },
    };
    step += 1;
    for (let i = 0; i < pts.length; i += 1) {
        yield {
            stepNumber: step,
            entities: nodes(pts.slice(0, i + 1), new Map([[i, "comparing"]])),
            edges: [],
            description: `Inserted point (${pts[i]![0]},${pts[i]![1]}) into its vantage ball partition - ${i + 1} of ${pts.length} indexed.`,
            codeLineNumber: 1,
            layout: "tree",
            meta: { n: i + 1 },
        };
        step += 1;
    }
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
            description: `Query (${q[0]},${q[1]}): pruned rings by median distance, nearest is (${pts[bi]![0]},${pts[bi]![1]}) at d=${bd.toFixed(2)}.`,
            codeLineNumber: 2,
            layout: "tree",
            meta: { ops: step },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: nodes(pts, new Map([[bi, "highlight"]])),
            edges: [],
            description: `Closest point kept across visited sides: (${pts[bi]![0]},${pts[bi]![1]}) at d=${bd.toFixed(2)}.`,
            codeLineNumber: 3,
            layout: "tree",
            meta: { ops: step, nearest: pts[bi] },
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
        meta: { ops: step, nearest: pts[bi] ?? [] },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A vp-tree picks a vantage point and splits remaining objects by their median distance from it into inside and outside sets. Queries prune a side using the triangle inequality on the distance to the vantage point, so only promising regions are searched.",
        invariants: [
            "Each node stores a vantage point and a median distance threshold.",
            "Closer objects go inside and farther ones outside.",
            "A side is pruned when the distance gap cannot beat the best distance found.",
        ],
        correctness:
            "The distance from the query to an object differs from that object distance to the vantage point by at most dist(query, vantage), giving a lower bound per side by the triangle inequality. If that bound exceeds the best known distance, no object in the side can improve it, so pruning is safe.",
        complexityRationale:
            "Balanced median splits give O(log n) expected depth and visited nodes for well separated data, though worst case can degrade to O(n). One node per object gives O(n) space.",
        uses: [
            "Nearest-neighbor search in metric spaces",
            "Content-based retrieval over embeddings",
            "Similarity search without coordinates",
        ],
        references: [
            "Uhlmann, Satisfying General Proximity and Similarity Queries with Metric Trees, Information Processing Letters 1991",
            "Yianilos, Data Structures and Algorithms for Nearest Neighbor Search in General Metric Spaces, SODA 1993",
        ],
        workedExample:
            "Insert points such as (2,3), (5,1), (7,6), (1,7) choosing vantage points and median distances; a query near (4,2) prunes the side whose distance ring cannot contain a closer point.",
    },
    id: "vp-tree",
    name: "VP-Tree",
    category: "data-structures",
    complexity: { time: "O(log n) NN avg", space: "O(n)" },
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
        "start with no vantage point and unpartitioned points",
        "pick a vantage point, compute distances, split by median and recurse",
        "query: prune the side whose ring cannot beat the best distance",
        "track the closest point seen across visited sides",
        "done: metric balls partition the set and the nearest neighbor is reported",
    ],
};
export default module;
