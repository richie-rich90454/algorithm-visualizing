/**
 * subgoal-graphs.ts – Subgoal Graphs for Grid Pathfinding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Subgoal graphs compress a grid before searching it. Cells that sit on the
 * boundary of an obstacle are the only places where a taut path can turn, so
 * they become "subgoals". Two subgoals are joined by an edge exactly when a
 * shortest grid path between them avoids every other subgoal; the edge weight
 * is the Manhattan distance. Start and goal are added as temporary subgoals,
 * A* searches this much smaller graph with the Manhattan heuristic, and each
 * chosen edge is then expanded back into its grid path.
 *
 * Because every edge is a true shortest path and the subgoals include every
 * possible turn, the resulting path has the same length as a full-grid BFS.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n³) for n cells in the pair checks, then A* on k subgoals
 *   Space: O(n) for the grid and O(k²) for the subgoal graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every grid cell is a CELL; blocked cells are RED (error).
 *   - Subgoals are PURPLE (pivot).
 *   - The start is BLUE (active) and the goal is PINK (highlight).
 *   - A* frontier cells are YELLOW (comparing), settled cells GREEN (sorted).
 *   - The final path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every subgoal graph edge is a shortest grid path avoiding other nodes.
 *   - The A* heuristic (Manhattan distance) is consistent on the grid.
 *   - The expanded path is simple, collision-free, and optimal.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

/** Input for the subgoal search. */
export interface SubgoalInput {
    width?: number;
    height?: number;
    obstacles?: Point[];
    start?: Point;
    goal?: Point;
}

/** Output of the subgoal search. */
export interface SubgoalResult {
    distance: number;
    path: Point[];
    subgoals: Point[];
    expanded: number;
    expansionOrder: Point[];
}

const key = (p: Point): string => `${p[0]},${p[1]}`;
const manhattan = (a: Point, b: Point): number => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

/** Breadth-first search on the grid, returning distance and one shortest path. */
function bfs(
    width: number,
    height: number,
    blocked: Set<string>,
    start: Point,
    goal: Point,
): { distance: number; path: Point[] } {
    const startKey = key(start);
    const goalKey = key(goal);
    if (blocked.has(startKey) || blocked.has(goalKey)) {
        return { distance: -1, path: [] };
    }
    const distance = new Map<string, number>([[startKey, 0]]);
    const parent = new Map<string, string>();
    const queue: Point[] = [start];
    let head = 0;
    while (head < queue.length) {
        const current = queue[head++] as Point;
        const currentKey = key(current);
        if (currentKey === goalKey) {
            break;
        }
        for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ] as Point[]) {
            const next: Point = [current[0] + dx, current[1] + dy];
            if (next[0] < 0 || next[1] < 0 || next[0] >= width || next[1] >= height) {
                continue;
            }
            const nextKey = key(next);
            if (blocked.has(nextKey) || distance.has(nextKey)) {
                continue;
            }
            distance.set(nextKey, (distance.get(currentKey) ?? 0) + 1);
            parent.set(nextKey, currentKey);
            queue.push(next);
        }
    }
    if (!distance.has(goalKey)) {
        return { distance: -1, path: [] };
    }
    const path: Point[] = [];
    let cursor: string | undefined = goalKey;
    while (cursor) {
        const [x, y] = cursor.split(",").map(Number) as Point;
        path.push([x, y]);
        cursor = parent.get(cursor);
    }
    return { distance: distance.get(goalKey) ?? -1, path: path.reverse() };
}

/**
 * Run subgoal-graph planning on a 4-connected grid.
 *
 * @param input Grid size, blocked cells, start, and goal.
 * @returns Optimal distance, expanded grid path, subgoals, and A* expansions.
 */
export function subgoalSearch(input: SubgoalInput = {}): SubgoalResult {
    const width = input.width ?? 9;
    const height = input.height ?? 7;
    const obstacles = input.obstacles ?? [
        [4, 0],
        [4, 1],
        [4, 2],
        [4, 4],
        [4, 5],
        [4, 6],
        [7, 2],
        [7, 3],
        [7, 4],
        [7, 5],
        [7, 6],
    ];
    const start: Point = input.start ?? [0, 0];
    const goal: Point = input.goal ?? [8, 6];
    const blocked = new Set(obstacles.map(key));
    if (blocked.has(key(start)) || blocked.has(key(goal))) {
        return { distance: -1, path: [], subgoals: [], expanded: 0, expansionOrder: [] };
    }

    // Boundary subgoals: clear cells with at least one blocked orthogonal neighbor.
    const subgoals: Point[] = [];
    for (let x = 0; x < width; x += 1) {
        for (let y = 0; y < height; y += 1) {
            const cell: Point = [x, y];
            if (blocked.has(key(cell))) {
                continue;
            }
            const onBoundary = ([
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1],
            ] as Point[]).some(([dx, dy]) => blocked.has(`${x + dx},${y + dy}`));
            if (onBoundary) {
                subgoals.push(cell);
            }
        }
    }

    const nodes: Point[] = [];
    const nodeKeys = new Set<string>();
    for (const point of [...subgoals, start, goal]) {
        if (!nodeKeys.has(key(point))) {
            nodeKeys.add(key(point));
            nodes.push(point);
        }
    }

    // Direct-h-reachable edges.
    const adjacency = new Map<string, Array<{ to: string; weight: number }>>();
    for (const node of nodes) {
        adjacency.set(key(node), []);
    }
    for (let i = 0; i < nodes.length; i += 1) {
        for (let j = i + 1; j < nodes.length; j += 1) {
            const u = nodes[i] as Point;
            const v = nodes[j] as Point;
            const avoid = new Set(blocked);
            for (const other of nodes) {
                const k = key(other);
                if (k !== key(u) && k !== key(v)) {
                    avoid.add(k);
                }
            }
            const shortest = bfs(width, height, avoid, u, v);
            if (shortest.distance === manhattan(u, v)) {
                adjacency.get(key(u))?.push({ to: key(v), weight: shortest.distance });
                adjacency.get(key(v))?.push({ to: key(u), weight: shortest.distance });
            }
        }
    }

    // A* on the subgoal graph.
    const startKey = key(start);
    const goalKey = key(goal);
    const gScore = new Map<string, number>([[startKey, 0]]);
    const parent = new Map<string, string>();
    const open = new Set<string>([startKey]);
    const closed = new Set<string>();
    let expanded = 0;
    const expansionOrder: Point[] = [];
    while (open.size > 0) {
        let current = "";
        let best = Infinity;
        for (const candidate of open) {
            const g = gScore.get(candidate) ?? Infinity;
            const [x, y] = candidate.split(",").map(Number) as Point;
            const f = g + manhattan([x, y], goal);
            if (f < best) {
                best = f;
                current = candidate;
            }
        }
        if (current === goalKey) {
            break;
        }
        open.delete(current);
        closed.add(current);
        expanded += 1;
        const [cx, cy] = current.split(",").map(Number) as Point;
        expansionOrder.push([cx, cy]);
        for (const next of adjacency.get(current) ?? []) {
            if (closed.has(next.to)) {
                continue;
            }
            const tentative = (gScore.get(current) ?? Infinity) + next.weight;
            if (tentative < (gScore.get(next.to) ?? Infinity)) {
                gScore.set(next.to, tentative);
                parent.set(next.to, current);
                open.add(next.to);
            }
        }
    }

    const distance = gScore.get(goalKey) ?? -1;
    if (distance < 0 || (!parent.has(goalKey) && startKey !== goalKey)) {
        return { distance: -1, path: [], subgoals, expanded, expansionOrder };
    }

    // Recover the node sequence.
    const nodePath: Point[] = [];
    let cursor: string | undefined = goalKey;
    while (cursor) {
        const [x, y] = cursor.split(",").map(Number) as Point;
        nodePath.push([x, y]);
        cursor = parent.get(cursor);
    }
    nodePath.reverse();

    // Expand each edge into a grid path avoiding other nodes.
    const path: Point[] = [];
    if (nodePath.length === 1) {
        path.push(nodePath[0] as Point);
    }
    for (let i = 1; i < nodePath.length; i += 1) {
        const u = nodePath[i - 1] as Point;
        const v = nodePath[i] as Point;
        const avoid = new Set(blocked);
        for (const other of nodes) {
            const k = key(other);
            if (k !== key(u) && k !== key(v)) {
                avoid.add(k);
            }
        }
        const segment = bfs(width, height, avoid, u, v).path;
        for (const point of segment) {
            if (path.length === 0 || key(path[path.length - 1] as Point) !== key(point)) {
                path.push(point);
            }
        }
    }

    return { distance, path, subgoals, expanded, expansionOrder };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SubgoalInput | null) ?? {};
    const width = task.width ?? 9;
    const height = task.height ?? 7;
    const obstacles = task.obstacles ?? [
        [4, 0],
        [4, 1],
        [4, 2],
        [4, 4],
        [4, 5],
        [4, 6],
        [7, 2],
        [7, 3],
        [7, 4],
        [7, 5],
        [7, 6],
    ];
    const start: Point = task.start ?? [0, 0];
    const goal: Point = task.goal ?? [8, 6];
    const blocked = new Set(obstacles.map(key));
    const result = subgoalSearch({ width, height, obstacles, start, goal });
    const nodeKeys = new Set([...result.subgoals.map(key), key(start), key(goal)]);
    const pathKeys = new Set(result.path.map(key));
    let step = 0;

    const cells = (states: Map<string, EntityState> = new Map()): VisualEntity[] => {
        const list: VisualEntity[] = [];
        for (let x = 0; x < width; x += 1) {
            for (let y = 0; y < height; y += 1) {
                const k = `${x},${y}`;
                const isObstacle = blocked.has(k);
                const state: EntityState = states.has(k)
                    ? (states.get(k) as EntityState)
                    : isObstacle
                      ? "error"
                      : k === key(start)
                        ? "active"
                        : k === key(goal)
                          ? "highlight"
                          : pathKeys.has(k)
                            ? "path"
                            : nodeKeys.has(k)
                              ? "pivot"
                              : "unvisited";
                list.push({
                    id: `cell-${x}-${y}`,
                    type: "cell" as const,
                    label: isObstacle ? "#" : "",
                    value: isObstacle ? 1 : 0,
                    state,
                    x: x * 20,
                    y: y * 20,
                    width: 18,
                    height: 18,
                    metadata: { row: y, col: x, blocked: isObstacle },
                });
            }
        }
        return list;
    };

    const edges = (): VisualEdge[] => {
        const list: VisualEdge[] = [];
        for (const [from, neighbors] of adjacencyFor(result.subgoals, start, goal, width, height, blocked)) {
            for (const to of neighbors) {
                if (from < to) {
                    const [ax, ay] = from.split(",").map(Number) as Point;
                    const [bx, by] = to.split(",").map(Number) as Point;
                    list.push({
                        id: `edge-${from}-${to}`,
                        sourceId: `cell-${ax}-${ay}`,
                        targetId: `cell-${bx}-${by}`,
                        label: "",
                        state: "idle",
                        directed: false,
                    });
                }
            }
        }
        return list;
    };

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        graphEdges: VisualEdge[] = [],
    ): VisualFrame => ({
        stepNumber: step,
        entities: cells(states),
        edges: graphEdges,
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            width,
            height,
            distance: result.distance,
            subgoals: result.subgoals.length,
            expanded: result.expanded,
            pathLength: result.path.length,
        },
    });

    // Line 0: grid.
    yield frame(
        `Grid ${width}×${height} with ${obstacles.length} blocked cells, start (${start.join(",")}), goal (${goal.join(",")}).`,
        0,
    );
    step += 1;

    // Line 1: subgoals.
    const subgoalStates = new Map<string, EntityState>();
    for (const point of result.subgoals) {
        subgoalStates.set(key(point), "pivot");
    }
    yield frame(
        `Marked ${result.subgoals.length} boundary cell(s) as subgoals; taut paths can only turn there.`,
        1,
        subgoalStates,
    );
    step += 1;

    // Line 2: add start and goal.
    const nodeStates = new Map(subgoalStates);
    nodeStates.set(key(start), "active");
    nodeStates.set(key(goal), "highlight");
    yield frame(`Added start and goal as temporary subgoals: ${nodeKeys.size} nodes.`, 2, nodeStates);
    step += 1;

    // Line 3: pair checks, one frame per accepted edge (capped).
    const graphEdges = edges();
    const seen = new Map<string, EntityState>();
    let shown = 0;
    for (const edge of graphEdges) {
        seen.set(edge.sourceId.replace("cell-", "").replace("-", ","), "active");
        seen.set(edge.targetId.replace("cell-", "").replace("-", ","), "active");
        const current = graphEdges
            .slice(0, graphEdges.indexOf(edge) + 1)
            .map((e) => ({ ...e, state: "active" as EntityState }));
        yield frame(
            `Edge ${edge.sourceId} – ${edge.targetId}: a shortest grid path avoids every other node.`,
            3,
            new Map(seen),
            current,
        );
        step += 1;
        shown += 1;
        if (shown >= 60) {
            break;
        }
    }
    if (graphEdges.length === 0) {
        yield frame(`No two nodes are directly reachable; the graph has no edges.`, 3, nodeStates);
        step += 1;
    }

    // Line 4: A* on the subgoal graph.
    yield frame(
        `A* runs on ${nodeKeys.size} subgoal nodes and ${graphEdges.length} edges with f = g + Manhattan.`,
        4,
        nodeStates,
        graphEdges,
    );
    step += 1;
    const settled = new Map<string, EntityState>();
    for (let i = 0; i < Math.min(result.expanded, 12); i += 1) {
        const next = result.expansionOrder[i];
        if (!next) {
            break;
        }
        settled.set(key(next), "sorted");
        yield frame(
            `A* expands subgoal (${next.join(",")}) by smallest f = g + Manhattan; ${i + 1} of ${result.expanded} expansions shown.`,
            4,
            new Map([...settled, ...nodeStates]),
            graphEdges,
        );
        step += 1;
    }

    // Line 5: expand the chosen edges into grid paths.
    if (result.path.length === 0) {
        yield frame(`No path to expand; the goal is unreachable.`, 5, nodeStates, graphEdges);
        step += 1;
    }
    for (let i = 0; i < result.path.length; i += 1) {
        const point = result.path[i] as Point;
        const expandedStates = new Map<string, EntityState>();
        for (let j = 0; j <= i; j += 1) {
            expandedStates.set(key(result.path[j] as Point), "path");
        }
        expandedStates.set(key(point), "comparing");
        yield frame(
            `Expanded segment cell ${i + 1}/${result.path.length}: (${point.join(",")}).`,
            5,
            expandedStates,
            graphEdges,
        );
        step += 1;
    }

    // Line 6: answer.
    const finalStates = new Map<string, EntityState>();
    for (const point of result.path) {
        finalStates.set(key(point), "path");
    }
    yield frame(
        result.distance >= 0
            ? `Done: optimal distance ${result.distance} over ${result.path.length} cells, with ${result.expanded} subgoal expansions.`
            : `Done: the goal is unreachable from the start.`,
        6,
        finalStates,
        graphEdges,
    );
}

/** Rebuild the subgoal adjacency exactly as the search does, for display. */
function adjacencyFor(
    subgoals: Point[],
    start: Point,
    goal: Point,
    width: number,
    height: number,
    blocked: Set<string>,
): Map<string, string[]> {
    const nodes: Point[] = [];
    const seen = new Set<string>();
    for (const point of [...subgoals, start, goal]) {
        if (!seen.has(key(point))) {
            seen.add(key(point));
            nodes.push(point);
        }
    }
    const adjacency = new Map<string, string[]>();
    for (const node of nodes) {
        adjacency.set(key(node), []);
    }
    for (let i = 0; i < nodes.length; i += 1) {
        for (let j = i + 1; j < nodes.length; j += 1) {
            const u = nodes[i] as Point;
            const v = nodes[j] as Point;
            const avoid = new Set(blocked);
            for (const other of nodes) {
                const k = key(other);
                if (k !== key(u) && k !== key(v)) {
                    avoid.add(k);
                }
            }
            if (bfs(width, height, avoid, u, v).distance === manhattan(u, v)) {
                adjacency.get(key(u))?.push(key(v));
                adjacency.get(key(v))?.push(key(u));
            }
        }
    }
    return adjacency;
}

/** The Subgoal Graphs module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Most grid cells are irrelevant: a shortest path only needs to make decisions next to obstacles. Keep those boundary cells as an abstract graph, connect any two that can see each other along a shortest path, and search the small graph instead of the full grid.",
        invariants: [
            "Every subgoal graph edge has weight equal to the Manhattan distance between its endpoints.",
            "Every edge corresponds to an actual grid path avoiding other nodes.",
            "The Manhattan heuristic never overestimates a grid distance.",
        ],
        correctness:
            "Any shortest grid path can be split at boundary cells into pieces that avoid other nodes, and each piece is a shortest path, so it is an edge of the subgoal graph. Thus the graph contains a path of the same total length. A* with a consistent heuristic returns the minimum, and expanding each edge reproduces a valid grid path of that length.",
        complexityRationale:
            "There are O(n) subgoal nodes for n grid cells. Testing every pair with a BFS costs O(n) each, for O(n³) preprocessing. A* then runs on k nodes and O(k²) edges, and path expansion is O(n) per segment.",
        uses: [
            "Game and robotics pathfinding on large grids",
            "Map preprocessing for repeated queries",
            "Teaching abstraction and heuristic search together",
        ],
        references: [
            "Uras and Koenig, Subgoal Graphs for Optimal Pathfinding in Eight-Neighbor Grids, ICAPS (2013)",
            "Hart, Nilsson, and Raphael, A Formal Basis for the Heuristic Determination of Minimum Cost Paths (1968)",
        ],
        workedExample:
            "On a 9×7 grid split by a wall at x = 4 with a gap at y = 3, the cells beside the gap are subgoals. A shortest path from (0,0) to (8,6) runs to the gap, passes through it, and continues; the subgoal graph stores that crossing as two edges whose weights sum to the full Manhattan-plus-detour length.",
    },
    id: "subgoal-graphs",
    name: "Subgoal Graphs",
    category: "shortest-path",
    complexity: { time: "O(n³) preprocessing", space: "O(n + k²)" },
    defaultInput: {
        width: 9,
        height: 7,
        obstacles: [
            [4, 0],
            [4, 1],
            [4, 2],
            [4, 4],
            [4, 5],
            [4, 6],
            [7, 2],
            [7, 3],
            [7, 4],
            [7, 5],
            [7, 6],
        ],
        start: [0, 0],
        goal: [8, 6],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the grid, blocked cells, start, and goal",
        "mark clear cells on an obstacle boundary as subgoals",
        "add start and goal to the subgoal node set",
        "connect two nodes when a shortest grid path between them avoids other nodes",
        "run A* on the subgoal graph with the Manhattan heuristic",
        "expand each chosen subgoal edge into its grid path",
        "done: report the optimal distance or that the goal is unreachable",
    ],
};

export default module;
