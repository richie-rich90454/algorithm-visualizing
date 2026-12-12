/**
 * incremental-apsp.ts – Incremental All-Pairs Shortest Paths
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Keeps the all-pairs distance matrix up to date as undirected weighted edges
 * are inserted. When a new edge (u, v, w) arrives, every improved path either
 * ignores it or uses it exactly once; with nonnegative weights a path never
 * benefits from using it twice. So the whole update is
 *
 *   d[i][j] ← min(d[i][j], d[i][u] + w + d[v][j], d[i][v] + w + d[u][j])
 *
 * for every pair (i, j), using a snapshot of the matrix taken before the
 * update. One O(V²) pass per inserted edge beats recomputing APSP from
 * scratch at O(V³).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V³) for the initial APSP, O(V²) per insertion
 *   Space: O(V²)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The matrix is drawn as a grid of cells; row i, column j holds d[i][j].
 *   - Cells that improved on this insertion are YELLOW (swapped).
 *   - The diagonal is GREEN (sorted); unreachable pairs show ∞.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Distances only decrease as edges are inserted.
 *   - The matrix stays symmetric because every inserted edge is undirected.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * The incremental APSP generator.
 *
 * @param input `{ vertices, edges, insertions }` with undirected weighted edges.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number]>;
            insertions?: Array<[string, string, number]>;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 4],
        ["A", "C", 2],
        ["B", "C", 1],
        ["C", "D", 5],
        ["D", "E", 3],
    ];
    const insertions: Array<[string, string, number]> = task.insertions ?? [
        ["B", "D", 2],
        ["C", "E", 4],
        ["A", "E", 20],
        ["E", "B", 1],
    ];

    const index = new Map(vertices.map((label, i) => [label, i]));
    const n = vertices.length;

    const dist: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)),
    );
    for (const [a, b, w] of edgeList) {
        const u = index.get(a);
        const v = index.get(b);
        if (u !== undefined && v !== undefined) {
            dist[u]![v] = Math.min(dist[u]![v] ?? Infinity, w);
            dist[v]![u] = Math.min(dist[v]![u] ?? Infinity, w);
        }
    }
    for (let k = 0; k < n; k += 1) {
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const via = (dist[i]![k] ?? Infinity) + (dist[k]![j] ?? Infinity);
                if (via < (dist[i]![j] ?? Infinity)) {
                    dist[i]![j] = via;
                }
            }
        }
    }

    let step = 0;

    const matrix = (changed: Set<string> = new Set()): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const d = dist[i]![j] ?? Infinity;
                const state: EntityState =
                    i === j ? "sorted" : changed.has(`${i},${j}`) ? "swapped" : d === Infinity ? "unvisited" : "idle";
                cells.push({
                    id: `cell-${i}-${j}`,
                    type: "cell",
                    label: d === Infinity ? "∞" : String(d),
                    value: d === Infinity ? -1 : d,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: i, col: j },
                });
            }
        }
        return cells;
    };

    const snapshot = (): number[][] => dist.map((row) => [...row]);
    const changedFrom = (old: number[][]): Set<string> => {
        const changed = new Set<string>();
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                if ((dist[i]![j] ?? Infinity) < (old[i]![j] ?? Infinity)) {
                    changed.add(`${i},${j}`);
                }
            }
        }
        return changed;
    };
    const flat = (): number[][] =>
        dist.map((row) => row.map((d) => (d === Infinity ? -1 : d)));

    yield {
        stepNumber: step,
        entities: matrix(),
        edges: [],
        description: "Initial all-pairs shortest paths computed with Floyd-Warshall.",
        codeLineNumber: 0,
        layout: "matrix",
        meta: { distances: flat(), insertions: 0 },
    };
    step += 1;

    for (let k = 0; k < insertions.length; k += 1) {
        const [a, b, w] = insertions[k] ?? [];
        if (!a || !b || w === undefined) {
            continue;
        }
        const u = index.get(a);
        const v = index.get(b);
        if (u === undefined || v === undefined) {
            continue;
        }

        yield {
            stepNumber: step,
            entities: matrix(),
            edges: [],
            description: `Considering inserted edge ${a} → ${b} (weight ${w}).`,
            codeLineNumber: 1,
            layout: "matrix",
            meta: { distances: flat(), insertions: k },
        };
        step += 1;

        if (w >= (dist[u]![v] ?? Infinity)) {
            yield {
                stepNumber: step,
                entities: matrix(),
                edges: [],
                description: `${a} → ${b} costs ${w}, no better than the current ${dist[u]![v]}, so nothing changes.`,
                codeLineNumber: 2,
                layout: "matrix",
                meta: { distances: flat(), insertions: k },
            };
            step += 1;
            yield {
                stepNumber: step,
                entities: matrix(),
                edges: [],
                description: `Matrix after inserting ${a} → ${b} is again the APSP of the enlarged graph.`,
                codeLineNumber: 5,
                layout: "matrix",
                meta: { distances: flat(), insertions: k + 1 },
            };
            step += 1;
            continue;
        }

        const old = snapshot();

        // Forward orientation: i → u → v → j.
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const candidate = (old[i]![u] ?? Infinity) + w + (old[v]![j] ?? Infinity);
                if (candidate < (dist[i]![j] ?? Infinity)) {
                    dist[i]![j] = candidate;
                }
            }
        }
        yield {
            stepNumber: step,
            entities: matrix(changedFrom(old)),
            edges: [],
            description: `Forward update with ${a} → ${b}: d[i][j] ← min(d[i][j], d[i][${a}] + ${w} + d[${b}][j]).`,
            codeLineNumber: 3,
            layout: "matrix",
            meta: { distances: flat(), insertions: k },
        };
        step += 1;

        // Reverse orientation: i → v → u → j.
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const candidate = (old[i]![v] ?? Infinity) + w + (old[u]![j] ?? Infinity);
                if (candidate < (dist[i]![j] ?? Infinity)) {
                    dist[i]![j] = candidate;
                }
            }
        }
        yield {
            stepNumber: step,
            entities: matrix(changedFrom(old)),
            edges: [],
            description: `Reverse update with ${a} → ${b}: d[i][j] ← min(d[i][j], d[i][${b}] + ${w} + d[${a}][j]).`,
            codeLineNumber: 4,
            layout: "matrix",
            meta: { distances: flat(), insertions: k },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: matrix(),
            edges: [],
            description: `Matrix after inserting ${a} → ${b} is again the APSP of the enlarged graph.`,
            codeLineNumber: 5,
            layout: "matrix",
            meta: { distances: flat(), insertions: k + 1 },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: matrix(),
        edges: [],
        description: `Done: final distance matrix after ${insertions.length} insertion(s).`,
        codeLineNumber: 6,
        layout: "matrix",
        meta: { distances: flat(), insertions: insertions.length },
    };
}

/** The incremental APSP module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Adding one edge can only create new shortest paths that use that edge. For an undirected graph with nonnegative weights, the best such path uses the new edge once, either as u → v or as v → u. Updating every pair with those two formulas repairs the matrix in one quadratic pass.",
        invariants: [
            "d[i][j] is an upper bound on the true shortest-path distance after every processed insertion.",
            "d[i][i] = 0 and distances never increase.",
            "The triangle inequality d[i][j] ≤ d[i][k] + d[k][j] holds after each summary frame.",
        ],
        correctness:
            "Any new shortest path either avoids the inserted edge, in which case its length was already in the matrix, or uses it. Using it once splits the path into i→u, the edge u–v, and v→j (or the swapped roles), all covered by the snapshot; using it more than once would repeat a nonnegative cycle and cannot be shorter. The two passes therefore compute exactly min over old paths and paths through the edge, which is the new APSP.",
        complexityRationale:
            "The initial Floyd-Warshall is O(V³) with O(V²) storage. Each insertion does two O(V²) passes over the matrix plus O(V²) to detect changed cells, so the total cost is O(V³ + k·V²) for k insertions.",
        uses: [
            "Routing tables after link additions",
            "Social and citation graph distance updates",
            "Online recommender systems that add relations",
        ],
        references: [
            "Floyd, Algorithm 97: Shortest Path (1962)",
            "Demetrescu and Italiano, Fully Dynamic All Pairs Shortest Paths (2004)",
        ],
        workedExample:
            "Start with A→B 4, A→C 2, B→C 1, C→D 5, D→E 3. Inserting B→D 2 improves d[B][D] from 6 to 2, then d[A][D] from 7 to 6 and d[A][E] from 10 to 9. Inserting A→E 20 changes nothing because 20 exceeds the current 9.",
    },
    id: "incremental-apsp",
    name: "Incremental All-Pairs Shortest Paths",
    category: "shortest-path",
    complexity: { time: "O(V³ + k·V²)", space: "O(V²)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 4],
            ["A", "C", 2],
            ["B", "C", 1],
            ["C", "D", 5],
            ["D", "E", 3],
        ],
        insertions: [
            ["B", "D", 2],
            ["C", "E", 4],
            ["A", "E", 20],
            ["E", "B", 1],
        ],
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "compute all-pairs distances for the initial graph",
        "for each inserted edge (u, v, w):",
        "if w ≥ d[u][v], the edge changes nothing; skip it",
        "otherwise update d[i][j] ← min(d[i][j], d[i][u] + w + d[v][j])",
        "and update d[i][j] ← min(d[i][j], d[i][v] + w + d[u][j]) for the reverse orientation",
        "the matrix is again the APSP of the enlarged graph",
        "done: report the final distance matrix",
    ],
};

export default module;
