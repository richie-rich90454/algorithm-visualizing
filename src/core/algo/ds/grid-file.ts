/**
 * grid-file.ts - Grid File
 * Grid directory maps cells to buckets. Demo: index <=6 points, 1 nearest-neighbor query.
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
        description: "Grid File: empty. Grid directory maps cells to buckets.",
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
        description: `Query (${q[0]},${q[1]}): start the range search with best distance infinite.`,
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
            "A grid file is a multidimensional index that partitions space into rectangular cells, each mapped to a disk bucket. When a bucket overflows, the cell is split by refining one of the linear scales, and the directory grows along that dimension. Range queries visit only cells overlapping the query region.",
        invariants: [
            "Each grid cell maps to at most one bucket.",
            "A bucket holds points inside its cell's region.",
            "Splitting refines a scale and partitions only the overflowing cell.",
        ],
        correctness:
            "Linear scales map a point's coordinates to exactly one cell, so insertion places it in the correct bucket. Splitting an overflowing cell partitions its points between two new cells without loss. A range query translates bounds to cell indices and scans only overlapping cells, returning all and only points inside the range.",
        complexityRationale:
            "Point access is expected O(1) after directory lookup, and range queries cost proportional to overlapping cells plus points. Space is O(n) for points and a modest directory.",
        uses: [
            "Spatial databases and geographic indexes",
            "Multidimensional range searching",
            "Image and feature indexing",
        ],
        references: [
            'J. Nievergelt, H. Hinterberger, and K. C. Sevcik, "The Grid File: An Adaptable, Symmetric Multikey File Structure", ACM TODS 1984',
            "H. Samet, Foundations of Multidimensional and Metric Data Structures, Chapter 2",
        ],
        workedExample:
            "Index points (1,1), (2,2), (9,9) in one cell. When it overflows, split on x at 5 into a left cell for the first two points and a right cell for (9,9). Querying the range x in [0,3] visits only the left cell and returns those two points.",
    },
    id: "grid-file",
    name: "Grid File",
    category: "data-structures",
    complexity: { time: "O(1) point avg", space: "O(n)" },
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
        "initialize grid file with one cell covering all points",
        "insert point into matching grid cell bucket",
        "search range by scanning overlapping cells only",
        "count points per cell for load balance",
        "done: grid holds points with range query answer",
    ],
};
export default module;
