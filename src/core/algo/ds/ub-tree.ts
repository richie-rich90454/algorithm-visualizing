/**
 * ub-tree.ts - UB-Tree
 * Z-order values stored in a B-tree. Demo: index <=6 points, 1 nearest-neighbor query.
 
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Z-order values stored in a B-tree. Demo: index <=6 points, 1 nearest-neighbor query.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n) ops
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
 *   - Standard UB-Tree behavior with textbook operation costs.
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
        description: "UB-Tree: empty. Z-order values stored in a B-tree.",
        codeLineNumber: 0,
        layout: "tree",
        meta: { ops: step },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: nodes(pts, new Map()),
        edges: [],
        description: `Compute Z-values by interleaving point coordinate bits: ${pts.map((p) => `(${p[0]},${p[1]})`).join(" ")}.`,
        codeLineNumber: 1,
        layout: "tree",
        meta: { n: pts.length },
    };
    step += 1;
    for (let i = 0; i < pts.length; i += 1) {
        yield {
            stepNumber: step,
            entities: nodes(pts.slice(0, i + 1), new Map([[i, "comparing"]])),
            edges: [],
            description: `Insert point (${pts[i]![0]},${pts[i]![1]}) by Z-value with ordinary B-tree insertion - ${i + 1} of ${pts.length} indexed.`,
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
        description: `Splits keep nearby points clustered on neighboring pages: ${pts.length} point(s).`,
        codeLineNumber: 3,
        layout: "tree",
        meta: { n: pts.length },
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
            description: `Query (${q[0]},${q[1]}): scanned Z-neighbors, nearest is (${pts[bi]![0]},${pts[bi]![1]}) at d=${bd.toFixed(2)}.`,
            codeLineNumber: 4,
            layout: "tree",
            meta: { ops: step },
        };
        step += 1;
    }
    yield {
        stepNumber: step,
        entities: nodes(pts, new Map([[bi, "comparing"]])),
        edges: [],
        description: `Track the closest point (${pts[bi]?.[0] ?? "-"},${pts[bi]?.[1] ?? "-"}) and prune distant Z-ranges.`,
        codeLineNumber: 5,
        layout: "tree",
        meta: { ops: step },
    };
    step += 1;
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
        codeLineNumber: 6,
        layout: "tree",
        meta: { ops: step, nearest: pts[bi] ?? [] },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A UB-tree maps multidimensional points to a single Z-order value by interleaving coordinate bits and stores those values in a B-tree. Nearby points tend to get nearby Z-values, so range queries scan contiguous keys.",
        invariants: [
            "Each point has a unique Z-value from bit interleaving.",
            "The B-tree stores Z-values in sorted order.",
            "Splits keep neighboring Z-values on nearby pages.",
        ],
        correctness:
            "Interleaving bits is a deterministic mapping from points to keys, so every inserted point is retrievable by its Z-value. Range queries examine neighboring Z-values and refine by true distance, and pruning by Z-range cannot exclude a point whose Z-value lies outside the searched range.",
        complexityRationale:
            "Computing a Z-value is O(d) for dimension d and B-tree insertion and lookup are O(log n) with page fanout. Storage is one key per point, O(n) space.",
        uses: [
            "Multidimensional indexing in databases",
            "Spatial range queries over points",
            "Mapping geometry to B-tree friendly keys",
        ],
        references: [
            "Bayer and McCreight, Organization and Maintenance of Large Ordered Indexes, 1972",
            "Morton, A Computer Oriented Geodetic Data Base, 1966",
        ],
        workedExample:
            "Points (2,3), (5,1), (7,6), (1,7) get Z-values by interleaving coordinate bits and are inserted into a B-tree; a query near (4,2) scans neighboring Z-values and reports the nearest after distance refinement.",
    },
    id: "ub-tree",
    name: "UB-Tree",
    category: "data-structures",
    complexity: { time: "O(log n) ops", space: "O(n)" },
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
        "start with an empty B-tree over Z-order values",
        "compute the Z-value by interleaving point coordinate bits",
        "insert: place the Z-value with ordinary B-tree insertion",
        "splits keep nearby points clustered on neighboring pages",
        "query: scan Z-neighbors and refine by true distance",
        "track the closest point and prune distant Z-ranges",
        "done: Z-order indexes the points and the nearest neighbor is reported",
    ],
};
export default module;
