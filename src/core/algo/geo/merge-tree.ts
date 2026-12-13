/**
 * merge-tree.ts – Merge Tree of a Scalar Field
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The merge tree (also called the join tree or max-tree) records how the
 * connected components of the superlevel sets {x : f(x) >= t} are born and
 * merge as the threshold t decreases. Each local maximum starts a component,
 * each saddle merges several components into one, and the global minimum is
 * the root. It is the simplest topological summary of a scalar field and the
 * first step toward a full contour tree.
 *
 * The construction is a sweep in decreasing height with a union-find:
 *   - A vertex with no higher neighbor starts a new leaf.
 *   - A vertex touching one component joins it.
 *   - A vertex touching several components is a saddle; one tree edge is
 *     added from the saddle to each merged component.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – dominated by sorting the n vertices
 *   Space: O(n) for the union-find, order, and tree edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Unprocessed cells are GRAY (unvisited).
 *   - The current cell is YELLOW (comparing).
 *   - Processed cells are BLUE (visited).
 *   - Cells that became tree nodes are GREEN (sorted).
 *   - Tree edges are drawn between cell centers.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Leaves of the tree are local maxima; the root is the global minimum.
 *   - The number of superlevel components at a threshold equals the number
 *     of tree nodes above it minus the number of tree edges above it.
 *   - The tree is invariant under strictly increasing transformations of f.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_VALUES: number[][] = [
    [3, 5, 2, 6, 4],
    [4, 6, 3, 7, 5],
    [2, 4, 1, 5, 3],
    [5, 7, 4, 8, 6],
    [3, 5, 2, 6, 4],
    [4, 6, 3, 7, 5],
];

interface Grid {
    rows: number;
    cols: number;
    values: number[][];
}

function cellId(r: number, c: number): string {
    return `cell-${r}-${c}`;
}

/**
 * Build the grid cells for a frame.
 *
 * @param grid The scalar field.
 * @param processed Vertices already swept.
 * @param current Vertex being processed, or -1.
 * @param treeNodes Cells that became tree nodes.
 * @returns Cell entities with row/col metadata.
 */
function makeCells(
    grid: Grid,
    processed: boolean[],
    current: number,
    treeNodes: Set<number>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let r = 0; r < grid.rows; r += 1) {
        for (let c = 0; c < grid.cols; c += 1) {
            const index = r * grid.cols + c;
            const value = grid.values[r]?.[c] ?? 0;
            let state: VisualEntity["state"] = "unvisited";
            if (processed[index]) state = "visited";
            if (treeNodes.has(index)) state = "sorted";
            if (index === current) state = "comparing";
            cells.push({
                id: cellId(r, c),
                type: "cell",
                label: String(value),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, height: value },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[][] } | null) ?? {};
    const values =
        Array.isArray(task.values) && task.values.length > 0 ? task.values : DEFAULT_VALUES;
    const rows = values.length;
    const cols = Math.max(1, ...values.map((row) => (Array.isArray(row) ? row.length : 0)));
    const grid: Grid = { rows, cols, values };
    const n = rows * cols;

    const height = (index: number): number => {
        const r = Math.floor(index / cols);
        const c = index % cols;
        return grid.values[r]?.[c] ?? 0;
    };

    let step = 0;

    // Frame 0: the scalar field.
    yield {
        stepNumber: step,
        entities: makeCells(grid, new Array<boolean>(n).fill(false), -1, new Set()),
        edges: [],
        description: `Merge tree of a ${rows} by ${cols} scalar field – sort the ${n} vertices by height.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows, cols },
    };
    step += 1;

    const order: number[] = [];
    for (let i = 0; i < n; i += 1) order.push(i);
    order.sort((a, b) => height(b) - height(a) || a - b);

    const parent: number[] = Array.from({ length: n }, (_, i) => i);
    const componentNode: number[] = Array.from({ length: n }, (_, i) => i);
    const find = (x: number): number => {
        let root = x;
        while (parent[root] !== root) root = parent[root] as number;
        let cur = x;
        while (parent[cur] !== cur) {
            const next = parent[cur] as number;
            parent[cur] = root;
            cur = next;
        }
        return root;
    };

    const processed = new Array<boolean>(n).fill(false);
    const treeNodes = new Set<number>();
    const treeEdges: Array<[number, number]> = [];

    // Frame for the first vertex, so line 1 is always shown.
    yield {
        stepNumber: step,
        entities: makeCells(grid, processed, order[0] ?? -1, treeNodes),
        edges: [],
        description: `Process vertices from highest (${height(order[0] ?? 0)}) to lowest.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { rows, cols },
    };
    step += 1;

    let leaves = 0;
    let saddles = 0;

    for (const v of order) {
        processed[v] = true;
        const r = Math.floor(v / cols);
        const c = v % cols;
        const neighbors: number[] = [];
        if (r > 0) neighbors.push(v - cols);
        if (r + 1 < rows) neighbors.push(v + cols);
        if (c > 0) neighbors.push(v - 1);
        if (c + 1 < cols) neighbors.push(v + 1);
        const higher = neighbors.filter((u) => processed[u] && u !== v);

        const roots: number[] = [];
        for (const u of higher) {
            const root = find(u);
            if (!roots.includes(root)) roots.push(root);
        }

        yield {
            stepNumber: step,
            entities: makeCells(grid, processed, v, treeNodes),
            edges: [],
            description: `Vertex (${r}, ${c}) with height ${height(v)} touches ${roots.length} higher component(s).`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { rows, cols, vertex: v, components: roots.length },
        };
        step += 1;

        if (roots.length === 0) {
            leaves += 1;
            treeNodes.add(v);
            componentNode[v] = v;
            yield {
                stepNumber: step,
                entities: makeCells(grid, processed, v, treeNodes),
                edges: [],
                description: `Height ${height(v)} starts a new leaf component.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { rows, cols, leaves },
            };
            step += 1;
        } else if (roots.length === 1) {
            parent[v] = roots[0] as number;
            yield {
                stepNumber: step,
                entities: makeCells(grid, processed, v, treeNodes),
                edges: [],
                description: `Height ${height(v)} joins the existing component without a new tree node.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { rows, cols },
            };
            step += 1;
        } else {
            saddles += 1;
            treeNodes.add(v);
            for (const root of roots) {
                treeEdges.push([v, componentNode[root] ?? root]);
            }
            for (const root of roots) {
                parent[root] = v;
            }
            parent[v] = v;
            componentNode[v] = v;
            yield {
                stepNumber: step,
                entities: makeCells(grid, processed, v, treeNodes),
                edges: treeEdges.map(([from, to], i) => ({
                    id: `tree-${i}`,
                    sourceId: cellId(Math.floor(from / cols), from % cols),
                    targetId: cellId(Math.floor(to / cols), to % cols),
                    label: "",
                    state: "path" as const,
                    directed: false,
                })),
                description: `Saddle at height ${height(v)} merges ${roots.length} components into one.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { rows, cols, saddles },
            };
            step += 1;
        }
    }

    // Final frame: the completed merge tree.
    yield {
        stepNumber: step,
        entities: makeCells(grid, processed, -1, treeNodes),
        edges: treeEdges.map(([from, to], i) => ({
            id: `tree-${i}`,
            sourceId: cellId(Math.floor(from / cols), from % cols),
            targetId: cellId(Math.floor(to / cols), to % cols),
            label: "",
            state: "path" as const,
            directed: false,
        })),
        description: `Merge tree complete: ${leaves} leaves, ${saddles} saddles, rooted at the global minimum.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { rows, cols, leaves, saddles, edges: treeEdges.length },
    };
}

/** The Merge Tree module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine flooding a landscape from above. At a high water level only the tallest peaks poke out as separate islands. As the level drops, islands grow and eventually touch at a saddle, becoming one island. The merge tree records exactly this history: leaves are peaks, internal nodes are saddles where islands join, and the root is the lowest point.",
        invariants: [
            "Each tree node is a vertex that either created or merged superlevel components.",
            "Every tree edge connects a saddle to a component that existed above it.",
            "The number of superlevel components at threshold t is nodes above t minus edges above t.",
            "Union-find components always match the superlevel components of processed vertices.",
        ],
        correctness:
            "Vertices are processed from high to low, so when a vertex is handled all strictly higher vertices are already in the structure. Its processed neighbors are exactly the superlevel components that touch it. If there are none it must start a component; if there is one it belongs to that component; if there are several, those components become connected exactly at this height and must merge. Recording one edge per merged component therefore captures every birth and merge, and the final structure is the merge tree.",
        complexityRationale:
            "Sorting n vertices costs O(n log n). Each vertex is processed once, and each union-find operation is effectively constant with path compression, so the sweep is O(n). The order, parent, and edge arrays use O(n) space.",
        uses: [
            "Topological data analysis of images and scientific fields",
            "Feature tracking in time-varying data",
            "Terrain analysis and watershed hierarchy",
        ],
        references: [
            "Carr, Snoeyink, and Axen, Computing Contour Trees in All Dimensions, Computational Geometry 24 (2003)",
            "Edelsbrunner and Harer, Computational Topology: An Introduction",
        ],
        workedExample:
            "On a 2 by 2 field with heights 1, 3, 2, 4, the sweep starts at 4 (leaf), then 3 (leaf), then 2 joins the 3 component, and finally 1 touches both components and becomes the root saddle, so the tree has two leaves and one root.",
    },
    id: "merge-tree",
    name: "Merge Tree (Topological Component Tree)",
    category: "geometry",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { values: DEFAULT_VALUES },
    visualType: "grid",
    run,
    pseudocode: [
        "sort the grid vertices by height, highest first",
        "process vertices in that order, growing superlevel components",
        "for each vertex, find the components of its processed neighbors",
        "no neighbor component means the vertex starts a new leaf",
        "one component means the vertex simply joins it",
        "several components merge at a saddle: link each to the vertex",
        "done: the links form the merge tree, rooted at the global minimum",
    ],
};

export default module;
