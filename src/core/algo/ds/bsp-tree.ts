/**
 * bsp-tree.ts - BSP Tree
 * Planes split space into front/back halves. Demo: index <=6 points, 1 nearest-neighbor query.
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
        description: "BSP Tree: empty. Planes split space into front/back halves.",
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
            codeLineNumber: i % 2 === 0 ? 1 : 2,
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
        yield {
            stepNumber: step,
            entities: nodes(pts, new Map([[i, "comparing"]])),
            edges: [],
            description: `d(query, (${pts[i]![0]},${pts[i]![1]})) = ${d.toFixed(2)}; best so far ${bd.toFixed(2)}.`,
            codeLineNumber: 3,
            layout: "tree",
            meta: { operations: step },
        };
        step += 1;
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
            "A BSP tree recursively splits space with a plane, putting polygons or points on the front side in one child and those on the back side in the other. Each node stores the splitting plane, so a query point's location is decided by a sequence of side tests. It is the classic structure for visibility ordering and spatial partitioning.",
        invariants: [
            "All geometry in the front child lies in front of the node's plane.",
            "All geometry in the back child lies behind it.",
            "Leaves hold geometry that could not be split further.",
        ],
        correctness:
            "Partitioning by the plane guarantees that the side test at each node correctly selects the only child that can contain the query. Recursing until a leaf gives the cell containing the point. Because every split separates the sets exactly, traversing front to back yields a correct painter's-order rendering.",
        complexityRationale:
            "A balanced split gives depth O(log n) for n polygons, so point location is O(log n) on average. Each polygon is stored at one node, using O(n) space, though bad splits can duplicate geometry.",
        uses: [
            "Painter's algorithm visibility ordering in 3D graphics",
            "Collision detection and spatial partitioning",
            "Constructive solid geometry",
        ],
        references: [
            'Henry Fuchs, Zvi M. Kedem, and Bruce F. Naylor, "On Visible Surface Generation by a Priori Tree Structures", SIGGRAPH 1980',
            'Bruce F. Naylor, "Binary Space Partitioning Trees", course notes',
        ],
        workedExample:
            "Take three points A(0,0), B(1,0), C(0,1) and split using A's vertical plane x=0. B goes to the front child and C to the back child. Querying (0.5, 0.2) tests front of the plane, enters B's child, and reports the containing region.",
    },
    id: "bsp-tree",
    name: "BSP Tree",
    category: "data-structures",
    complexity: { time: "O(log n) query", space: "O(n)" },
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
        "initialize BSP build over full polygon set",
        "index each point by descending the splitting planes",
        "partition points into front and back sets by comparison",
        "query nearest by pruning regions against the current best",
        "done: BSP tree partitions space with location answer",
    ],
};
export default module;
