/**
 * hpa-star.ts – Hierarchical Pathfinding A* (HPA*)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Speeds up grid pathfinding by searching an abstract graph instead of every
 * cell:
 *
 *   1. Split the grid into rectangular clusters.
 *   2. An entrance is a passable cell on a cluster boundary whose neighbor in
 *      the next cluster is passable too.
 *   3. Inside a cluster, connect every pair of entrances with the BFS distance
 *      between them; across a boundary, entrances are adjacent (cost 1).
 *   4. Attach start and goal to the entrances of their own clusters.
 *   5. Run A* on that small abstract graph, then expand each abstract edge
 *      back into the cells it stands for.
 *
 * The abstraction keeps every route reachable, so the refined path is valid.
 * It is usually optimal on open grids and can be slightly longer when
 * clusters force a detour inside a block.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P² · A + Q) for P entrances, cluster area A, and query work Q
 *   Space: O(P + A) for the abstract graph and the grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Walls are RED (error), open cells GREY (unvisited).
 *   - Entrance cells are PURPLE (pivot), the start GREEN (sorted).
 *   - The goal is YELLOW (highlight) and the refined route CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Queries are much cheaper than a full-grid search on large maps.
 *   - The abstraction is complete even when entrances are re-entered.
 *   - Refinement reuses the same BFS used to build intra-cluster edges.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";

interface AbstractEdge {
    to: string;
    cost: number;
    /** Cluster to re-expand through, or null when the cells are adjacent. */
    cluster: number | null;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            rows?: number;
            cols?: number;
            walls?: Array<[number, number]>;
            start?: [number, number];
            goal?: [number, number];
            cluster?: number;
        } | null) ?? {};
    const rows = Math.max(2, Math.min(16, Math.floor(task.rows ?? 10)));
    const cols = Math.max(2, Math.min(16, Math.floor(task.cols ?? 10)));
    const clusterSize = Math.max(2, Math.min(6, Math.floor(task.cluster ?? 5)));
    const walls = new Set<number>(
        (task.walls ?? [
            ...Array.from({ length: 8 }, (_, r) => [r, 5] as [number, number]),
            [3, 7],
            [4, 7],
            [4, 8],
        ]).map(([r, c]) => r * cols + c),
    );
    const start: [number, number] = task.start ?? [0, 0];
    const goal: [number, number] = task.goal ?? [rows - 1, cols - 1];

    const clusterRows = Math.ceil(rows / clusterSize);
    const clusterCols = Math.ceil(cols / clusterSize);
    const clusterOf = (r: number, c: number): number =>
        Math.floor(r / clusterSize) * clusterCols + Math.floor(c / clusterSize);
    const inBounds = (r: number, c: number): boolean => r >= 0 && r < rows && c >= 0 && c < cols;
    const passable = (r: number, c: number): boolean => inBounds(r, c) && !walls.has(r * cols + c);
    const startCell = start[0] * cols + start[1];
    const goalCell = goal[0] * cols + goal[1];

    let step = 0;
    const states = new Map<number, EntityState>();
    const resetStates = (): void => {
        states.clear();
        for (let i = 0; i < rows * cols; i += 1) {
            states.set(i, walls.has(i) ? "error" : "unvisited");
        }
    };
    resetStates();
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: Array.from({ length: rows * cols }, (_, i) => ({
            id: `cell-${i}`,
            type: "cell" as const,
            label: walls.has(i) ? "×" : "",
            value: i,
            state: states.get(i) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: Math.floor(i / cols),
                col: i % cols,
                cluster: clusterOf(Math.floor(i / cols), i % cols),
                wall: walls.has(i),
            },
        })),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid" as const,
        meta,
    });

    states.set(startCell, "sorted");
    states.set(goalCell, "highlight");
    yield snap(
        `HPA* on a ${rows}×${cols} grid with ${walls.size} wall(s), clusters of ${clusterSize}.`,
        0,
        { distance: -1, portals: 0, expanded: 0 },
    );
    step += 1;

    // ---------------------------------------------------------------
    // Cluster the grid.
    // ---------------------------------------------------------------
    for (let i = 0; i < rows * cols; i += 1) {
        if (walls.has(i)) continue;
        const cluster = clusterOf(Math.floor(i / cols), i % cols);
        const palette: EntityState[] = ["visited", "active", "comparing", "highlight"];
        states.set(i, palette[cluster % palette.length] as EntityState);
    }
    states.set(startCell, "sorted");
    states.set(goalCell, "highlight");
    yield snap(`Partitioned into ${clusterRows * clusterCols} cluster(s).`, 0, {
        distance: -1,
        portals: 0,
        expanded: 0,
        clusters: clusterRows * clusterCols,
    });
    step += 1;

    // ---------------------------------------------------------------
    // Entrances and inter-cluster edges.
    // ---------------------------------------------------------------
    const cellOf = new Map<string, number>();
    const adjacency = new Map<string, AbstractEdge[]>();
    const addNode = (key: string, cell: number): void => {
        if (!cellOf.has(key)) {
            cellOf.set(key, cell);
            adjacency.set(key, []);
        }
    };
    const addEdge = (a: string, b: string, cost: number, cluster: number | null): void => {
        adjacency.get(a)?.push({ to: b, cost, cluster });
        adjacency.get(b)?.push({ to: a, cost, cluster });
    };
    const portalKey = (cluster: number, cell: number): string => `p${cluster}:${cell}`;

    const boundaries: Array<[number, number]> = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            if (!passable(r, c)) continue;
            if (c + 1 < cols && passable(r, c + 1)) {
                const ca = clusterOf(r, c);
                const cb = clusterOf(r, c + 1);
                if (ca !== cb) boundaries.push([r * cols + c, r * cols + c + 1]);
            }
            if (r + 1 < rows && passable(r + 1, c)) {
                const ca = clusterOf(r, c);
                const cb = clusterOf(r + 1, c);
                if (ca !== cb) boundaries.push([r * cols + c, (r + 1) * cols + c]);
            }
        }
    }
    for (const [a, b] of boundaries) {
        const ca = clusterOf(Math.floor(a / cols), a % cols);
        const cb = clusterOf(Math.floor(b / cols), b % cols);
        addNode(portalKey(ca, a), a);
        addNode(portalKey(cb, b), b);
    }
    for (const [cell] of cellOf) {
        const index = cellOf.get(cell) as number;
        states.set(index, "pivot");
    }
    states.set(startCell, "sorted");
    states.set(goalCell, "highlight");
    yield snap(`Found ${boundaries.length} boundary contact(s) and ${cellOf.size} entrance(s).`, 1, {
        distance: -1,
        portals: cellOf.size,
        expanded: 0,
    });
    step += 1;

    for (const [a, b] of boundaries) {
        const ca = clusterOf(Math.floor(a / cols), a % cols);
        const cb = clusterOf(Math.floor(b / cols), b % cols);
        addEdge(portalKey(ca, a), portalKey(cb, b), 1, null);
    }
    yield snap("Connected entrance pairs across each boundary with cost 1.", 2, {
        distance: -1,
        portals: cellOf.size,
        expanded: 0,
    });
    step += 1;

    // ---------------------------------------------------------------
    // Intra-cluster BFS edges.
    // ---------------------------------------------------------------
    const bfsPath = (from: number, to: number, cluster: number): number[] | null => {
        if (from === to) return [from];
        const prev = new Map<number, number>([[from, -1]]);
        const queue = [from];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head] as number;
            const r = Math.floor(u / cols);
            const c = u % cols;
            for (const [nr, nc] of [
                [r - 1, c],
                [r + 1, c],
                [r, c - 1],
                [r, c + 1],
            ] as Array<[number, number]>) {
                if (!passable(nr, nc) || clusterOf(nr, nc) !== cluster) continue;
                const v = nr * cols + nc;
                if (prev.has(v)) continue;
                prev.set(v, u);
                queue.push(v);
                if (v === to) {
                    const path = [v];
                    let cursor = v;
                    while (cursor !== from) {
                        cursor = prev.get(cursor) as number;
                        path.push(cursor);
                    }
                    return path.reverse();
                }
            }
        }
        return null;
    };

    const byCluster = new Map<number, string[]>();
    for (const key of cellOf.keys()) {
        const cluster = Number(key.slice(1).split(":")[0]);
        byCluster.set(cluster, [...(byCluster.get(cluster) ?? []), key]);
    }
    let intraEdges = 0;
    for (const [cluster, keys] of byCluster) {
        for (let i = 0; i < keys.length; i += 1) {
            for (let j = i + 1; j < keys.length; j += 1) {
                const path = bfsPath(cellOf.get(keys[i] as string) as number, cellOf.get(keys[j] as string) as number, cluster);
                if (path) {
                    addEdge(keys[i] as string, keys[j] as string, path.length - 1, cluster);
                    intraEdges += 1;
                }
            }
        }
    }
    yield snap(`Built ${intraEdges} intra-cluster entrance edge(s) by BFS.`, 3, {
        distance: -1,
        portals: cellOf.size,
        expanded: 0,
    });
    step += 1;

    // ---------------------------------------------------------------
    // Attach start and goal.
    // ---------------------------------------------------------------
    const startId = "S";
    const goalId = "G";
    addNode(startId, startCell);
    addNode(goalId, goalCell);
    const startCluster = clusterOf(start[0], start[1]);
    const goalCluster = clusterOf(goal[0], goal[1]);
    for (const key of byCluster.get(startCluster) ?? []) {
        const path = bfsPath(startCell, cellOf.get(key) as number, startCluster);
        if (path) addEdge(startId, key, path.length - 1, startCluster);
    }
    for (const key of byCluster.get(goalCluster) ?? []) {
        const path = bfsPath(goalCell, cellOf.get(key) as number, goalCluster);
        if (path) addEdge(goalId, key, path.length - 1, goalCluster);
    }
    if (startCluster === goalCluster) {
        const path = bfsPath(startCell, goalCell, startCluster);
        if (path) addEdge(startId, goalId, path.length - 1, startCluster);
    }
    yield snap(`Attached start and goal to the entrances of their clusters.`, 4, {
        distance: -1,
        portals: cellOf.size,
        expanded: 0,
    });
    step += 1;

    // ---------------------------------------------------------------
    // Abstract A*.
    // ---------------------------------------------------------------
    const manhattan = (cell: number): number => {
        const r = Math.floor(cell / cols);
        const c = cell % cols;
        return Math.abs(r - goal[0]) + Math.abs(c - goal[1]);
    };
    const gScore = new Map<string, number>([[startId, 0]]);
    const parent = new Map<string, { node: string; edge: AbstractEdge }>();
    const closed = new Set<string>();
    const open: string[] = [startId];
    while (open.length > 0) {
        let bestIndex = 0;
        let bestValue = Infinity;
        open.forEach((node, i) => {
            const value = (gScore.get(node) ?? Infinity) + manhattan(cellOf.get(node) as number);
            if (value < bestValue) {
                bestValue = value;
                bestIndex = i;
            }
        });
        const current = open.splice(bestIndex, 1)[0] as string;
        if (closed.has(current)) continue;
        closed.add(current);
        if (current === goalId) break;
        for (const edge of adjacency.get(current) ?? []) {
            const tentative = (gScore.get(current) ?? Infinity) + edge.cost;
            if (tentative < (gScore.get(edge.to) ?? Infinity)) {
                gScore.set(edge.to, tentative);
                parent.set(edge.to, { node: current, edge });
                open.push(edge.to);
            }
        }
    }
    yield snap(
        `Abstract A* expanded ${closed.size} node(s); abstract distance is ${gScore.get(goalId) ?? -1}.`,
        5,
        { distance: gScore.get(goalId) ?? -1, portals: cellOf.size, expanded: closed.size },
    );
    step += 1;

    // ---------------------------------------------------------------
    // Refine the abstract path.
    // ---------------------------------------------------------------
    const cellPath: number[] = [];
    if (parent.has(goalId)) {
        const chain: Array<{ node: string; edge: AbstractEdge }> = [];
        let cursor = goalId;
        while (cursor !== startId) {
            const entry = parent.get(cursor);
            if (!entry) break;
            chain.push(entry);
            cursor = entry.node;
        }
        chain.reverse();
        cellPath.push(cellOf.get(startId) as number);
        for (const { node, edge } of chain) {
            const fromCell = cellOf.get(node) as number;
            const toCell = cellOf.get(edge.to) as number;
            if (edge.cluster === null) {
                cellPath.push(toCell);
            } else {
                const segment =
                    bfsPath(fromCell, toCell, edge.cluster) ?? [fromCell, toCell];
                cellPath.push(...segment.slice(1));
            }
        }
    }

    for (const cell of cellPath) {
        states.set(cell, "path");
    }
    states.set(startCell, "sorted");
    states.set(goalCell, "highlight");
    yield snap(
        parent.has(goalId)
            ? `Expanded the abstract path into ${cellPath.length} cell(s).`
            : `No abstract path connects start and goal.`,
        6,
        {
            distance: parent.has(goalId) ? cellPath.length - 1 : -1,
            portals: cellOf.size,
            expanded: closed.size,
        },
    );
    step += 1;

    yield snap(
        parent.has(goalId)
            ? `Done: refined path of length ${cellPath.length - 1} from start to goal.`
            : `Done: the goal is unreachable from the start.`,
        7,
        {
            distance: parent.has(goalId) ? cellPath.length - 1 : -1,
            portals: cellOf.size,
            expanded: closed.size,
            route: cellPath.map((cell) => `${Math.floor(cell / cols)},${cell % cols}`).join(";"),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Searching a million grid cells is wasteful when the route only matters at a few doorways. HPA* groups cells into clusters, records the entrances between them, and precomputes short distances inside each cluster. A* then runs on the tiny entrance graph and the answer is expanded back to cells.",
        invariants: [
            "Every abstract edge corresponds to a real passable cell path.",
            "Every entrance pair is connected inside its cluster when BFS reaches it.",
            "Refinement concatenates segments that share endpoints exactly.",
        ],
        correctness:
            "Any grid path induces a walk in the abstract graph: each cluster crossing uses a boundary contact, and each within-cluster stretch is at least the precomputed BFS distance. Conversely, every abstract edge is realized by a concrete cell path, so refining an abstract path yields a valid grid path. The abstract A* with an admissible Manhattan heuristic returns the cheapest abstract path, which refines to a valid, usually optimal route.",
        complexityRationale:
            "If a cluster has P entrances, building intra-cluster edges costs O(P² · A) for cluster area A. The abstract A* and refinement are polynomial in P and the path length, far below the O(rows · cols) of a flat search.",
        uses: [
            "Real-time strategy game unit movement",
            "Robot navigation on occupancy grids",
            "Large warehouse and logistics routing maps",
        ],
        references: [
            "Botea, Müller, and Schaeffer, Near Optimal Hierarchical Path-Finding (2004)",
            "Sturtevant and Buro, Partial Pathfinding Using Map Abstraction and Refinement (2005)",
        ],
        workedExample:
            "On the default 10×10 grid a vertical wall blocks the direct route. The abstract graph connects the two entrances at the wall's gap, A* picks that crossing, and refinement fills in the cells on both sides, giving a shortest detour around the wall.",
    },
    id: "hpa-star",
    name: "Hierarchical A* (HPA*)",
    category: "shortest-path",
    complexity: { time: "O(P²·A + Q)", space: "O(P + A)" },
    defaultInput: {
        rows: 10,
        cols: 10,
        cluster: 5,
        walls: [
            [0, 5],
            [1, 5],
            [2, 5],
            [3, 5],
            [4, 5],
            [5, 5],
            [6, 5],
            [7, 5],
            [3, 7],
            [4, 7],
            [4, 8],
        ],
        start: [0, 0],
        goal: [9, 9],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "split the grid into rectangular clusters",
        "find entrance cells where neighboring clusters touch",
        "connect entrances across each boundary with cost 1",
        "inside each cluster connect entrance pairs by BFS distance",
        "attach start and goal to entrances of their clusters",
        "run A* on the abstract graph with Manhattan heuristic",
        "expand the abstract path back into a full grid path",
        "done: report the refined path and its length",
    ],
};

export default module;
