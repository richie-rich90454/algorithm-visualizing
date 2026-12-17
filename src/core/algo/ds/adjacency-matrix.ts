/**
 * adjacency-matrix.ts – Adjacency Matrix
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An adjacency matrix stores a graph as a V×V matrix where entry [u][v] is 1
 * (or the edge weight) if there is an edge from u to v. Checking whether an
 * edge exists is O(1), but the matrix always costs O(V²) memory, which is
 * wasteful for sparse graphs.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Edge check / add / remove: O(1)
 *   List neighbors:           O(V)
 *   Space:                     O(V²)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The matrix is a grid of cells.
 *   - The queried edge cell is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The "check any edge in O(1)" strength is the entire point.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * The Adjacency Matrix generator.
 *
 * @param input `{ matrix, query }` – the matrix and an edge query [u, v].
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { matrix?: number[][]; query?: [number, number] } | null) ?? {};
    const matrix: number[][] = task.matrix ?? [
        [0, 1, 1, 0],
        [1, 0, 0, 1],
        [1, 0, 0, 1],
        [0, 1, 1, 0],
    ];
    const [qu, qv] = task.query ?? [1, 3];

    let step = 0;

    const makeCells = (highlight: [number, number] | null = null): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        matrix.forEach((row, r) => {
            row.forEach((value, c) => {
                cells.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: String(value),
                    value,
                    state:
                        highlight && highlight[0] === r && highlight[1] === c
                            ? "comparing"
                            : ((value ? "sorted" : "unvisited") as EntityState),
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c },
                });
            });
        });
        return cells;
    };

    // Frame 0: the matrix.
    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Adjacency matrix (${matrix.length}×${matrix.length}) – checking edge (${qu}, ${qv}).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { size: matrix.length },
    };
    step += 1;

    // Check the edge.
    const edge = matrix[qu]?.[qv] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells([qu, qv]),
        edges: [],
        description: `Edge (${qu}, ${qv}) ${edge ? "EXISTS" : "does not exist"} – answered in O(1).`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { edge, exists: edge !== 0 },
    };
    step += 1;

    // Every nonzero entry is an edge.
    const entries = matrix.reduce((sum, row) => sum + row.filter((value) => value !== 0).length, 0);
    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Filled matrix from the edge set – ${entries} directed entries.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { size: matrix.length, entries },
    };
    step += 1;

    // Listing neighbors scans the queried row.
    const neighbors = (matrix[qu] ?? []).flatMap((value, v) => (value !== 0 ? [v] : []));
    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Row ${qu} scan lists neighbors [${neighbors.join(", ")}] in O(V) time.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { size: matrix.length, degree: neighbors.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `The matrix uses ${matrix.length * matrix.length} cells regardless of how sparse the graph is.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { size: matrix.length },
    };
}

/** The Adjacency Matrix module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "An adjacency matrix is a square grid with one row and column per vertex; cell u,v is 1 or a weight when an edge runs from u to v. Because the cell address is computed directly from the two vertex ids, checking an edge is a single array read. The tradeoff is that the grid has V squared cells whether or not edges exist.",
        invariants: [
            "Cell u,v holds the edge weight or 1 exactly when the edge u->v exists.",
            "For an undirected graph the matrix is symmetric.",
            "A zero or absent cell means no edge.",
        ],
        correctness:
            "Setting cell u,v when an edge is inserted creates a one-to-one correspondence between nonzero cells and edges, so reading that cell answers edge existence correctly. Degrees come from counting nonzero entries in a row. Listing neighbors by scanning the row returns exactly the vertices whose cells are set.",
        complexityRationale:
            "Index arithmetic gives O(1) edge test, insertion, and removal. The matrix always allocates V squared cells, so space is O(V²) independent of the number of edges.",
        uses: [
            "Dense graphs where most vertex pairs are connected",
            "Floyd-Warshall all-pairs shortest paths",
            "Small fixed-size graphs in games and circuit analysis",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 22",
            "Robert Sedgewick and Kevin Wayne, Algorithms, Section 4.1",
        ],
        workedExample:
            "For vertices A, B, C with directed edges A->B and B->C, the 3 by 3 matrix has 1 at A,B and B,C and 0 elsewhere. Checking A->C reads cell A,C, finds 0, and reports no edge. The row for A contains one nonzero cell, so the out-degree of A is 1.",
    },
    id: "adjacency-matrix",
    name: "Adjacency Matrix",
    category: "data-structures",
    complexity: { time: "O(1) edge check", space: "O(V²)" },
    defaultInput: {
        matrix: [
            [0, 1, 1, 0],
            [1, 0, 0, 1],
            [1, 0, 0, 1],
            [0, 1, 1, 0],
        ],
        query: [1, 3],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize n by n zero matrix for n vertices",
        "fill matrix[u][v] for every edge (u, v)",
        "answer edge query by reading matrix[u][v] in O(1)",
        "scan matrix row to list all neighbors of vertex",
        "done: matrix stores graph and edge query answer",
    ],
};

export default module;
