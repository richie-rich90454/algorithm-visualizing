/**
 * fmt-star.ts – Fast Marching Tree (FMT*)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * FMT* is a sampling-based motion planner. It draws a batch of collision-free
 * samples, connects nearby samples, and grows a tree from the start in order
 * of increasing path cost. When a sample is expanded, every neighbor is
 * connected to the cheapest tree neighbor that has a collision-free edge to
 * it. The result is a lazy version of the probabilistic roadmap: edges are
 * checked only when they can improve a tentative cost.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) for neighbor construction plus O(n^2) tree expansions
 *   Space: O(n^2) for the neighbor lists and O(n) for costs and parents
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Obstacle cells are RED (error).
 *   - Samples in the tree are GREEN (sorted); open samples are BLUE (active).
 *   - The sample being expanded is YELLOW (comparing).
 *   - The final path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every tree edge is collision-free by construction.
 *   - Expanding in cost order makes the tree cost-to-come exact for samples.
 *   - With enough samples the planner finds a path whenever one exists.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Point = [number, number];

interface Task {
    width?: number;
    height?: number;
    obstacles?: Array<[number, number]>;
    start?: [number, number];
    goal?: [number, number];
    samples?: number;
    radius?: number;
}

const DEFAULT_TASK: Required<Task> = {
    width: 12,
    height: 8,
    obstacles: [
        [6, 0],
        [6, 1],
        [6, 2],
        [6, 3],
        [6, 4],
        [6, 5],
    ],
    start: [1, 1],
    goal: [10, 6],
    samples: 40,
    radius: 3.5,
};

function distance(a: Point, b: Point): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Amanatides-Woo grid traversal: true when the segment misses every obstacle cell. */
function segmentClear(a: Point, b: Point, blocked: Set<string>, width: number, height: number): boolean {
    const x0 = a[0];
    const y0 = a[1];
    const x1 = b[0];
    const y1 = b[1];
    const dx = x1 - x0;
    const dy = y1 - y0;
    let cellX = Math.floor(x0);
    let cellY = Math.floor(y0);
    const targetX = Math.floor(x1);
    const targetY = Math.floor(y1);
    const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
    const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
    const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
    const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
    let tMaxX =
        dx !== 0
            ? (stepX > 0 ? cellX + 1 - x0 : x0 - cellX) / Math.abs(dx)
            : Infinity;
    let tMaxY =
        dy !== 0
            ? (stepY > 0 ? cellY + 1 - y0 : y0 - cellY) / Math.abs(dy)
            : Infinity;

    for (let guard = 0; guard < width * height * 4; guard += 1) {
        if (cellX < 0 || cellY < 0 || cellX >= width || cellY >= height) {
            return false;
        }
        if (blocked.has(`${cellX},${cellY}`)) {
            return false;
        }
        if (cellX === targetX && cellY === targetY) {
            return true;
        }
        if (tMaxX < tMaxY) {
            cellX += stepX;
            tMaxX += tDeltaX;
        } else {
            cellY += stepY;
            tMaxY += tDeltaY;
        }
    }
    return false;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const raw = (input as Task | null) ?? {};
    const width = Math.max(2, Math.floor(raw.width ?? DEFAULT_TASK.width));
    const height = Math.max(2, Math.floor(raw.height ?? DEFAULT_TASK.height));
    const obstacleCells = raw.obstacles ?? DEFAULT_TASK.obstacles;
    const blocked = new Set<string>(
        obstacleCells.map(([x, y]) => `${Math.floor(x)},${Math.floor(y)}`),
    );
    const validCell = ([x, y]: [number, number]): boolean =>
        x >= 0 && y >= 0 && x < width && y < height && !blocked.has(`${x},${y}`);

    const startInput = raw.start ?? DEFAULT_TASK.start;
    const goalInput = raw.goal ?? DEFAULT_TASK.goal;
    const startCell: [number, number] = validCell(startInput) ? startInput : [0, 0];
    const goalCell: [number, number] = validCell(goalInput) ? goalInput : [width - 1, height - 1];
    const points: Point[] = [
        [startCell[0] + 0.5, startCell[1] + 0.5],
        [goalCell[0] + 0.5, goalCell[1] + 0.5],
    ];
    const seen = new Set<string>([`${startCell[0]},${startCell[1]}`, `${goalCell[0]},${goalCell[1]}`]);

    let seed = 2027;
    const nextRandom = (): number => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648;
    };
    const wanted = Math.max(0, Math.min(60, Math.floor(raw.samples ?? DEFAULT_TASK.samples)));
    for (let attempts = 0; attempts < wanted * 40 && points.length < wanted + 2; attempts += 1) {
        const x = Math.floor(nextRandom() * width);
        const y = Math.floor(nextRandom() * height);
        const key = `${x},${y}`;
        if (blocked.has(key) || seen.has(key)) {
            continue;
        }
        seen.add(key);
        points.push([x + 0.5, y + 0.5]);
    }

    const n = points.length;
    const radius = Math.max(1, raw.radius ?? DEFAULT_TASK.radius);
    const neighbors: number[][] = Array.from({ length: n }, () => []);
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            const a = points[i] as Point;
            const b = points[j] as Point;
            if (distance(a, b) <= radius && segmentClear(a, b, blocked, width, height)) {
                neighbors[i]?.push(j);
                neighbors[j]?.push(i);
            }
        }
    }
    for (const list of neighbors) {
        list.sort((a, b) => a - b);
    }

    const start = 0;
    const goal = 1;
    const cost = new Array<number>(n).fill(Infinity);
    const parent = new Array<number>(n).fill(-1);
    const inTree = new Array<boolean>(n).fill(false);
    const inOpen = new Array<boolean>(n).fill(false);
    cost[start] = 0;
    inOpen[start] = true;
    const open: number[] = [start];

    const entities: VisualEntity[] = [
        ...obstacleCells.map(([x, y], index) => ({
            id: `obs-${index}`,
            type: "cell" as const,
            label: "#",
            value: 0,
            state: "error" as EntityState,
            x: Math.floor(x),
            y: Math.floor(y),
            width: 1,
            height: 1,
            metadata: { row: Math.floor(y), col: Math.floor(x), obstacle: true },
        })),
        ...points.map(([x, y], index) => ({
            id: `s-${index}`,
            type: "node" as const,
            label: index === start ? "S" : index === goal ? "G" : String(index),
            value: index,
            state: "unvisited" as EntityState,
            x,
            y,
            width: 0,
            height: 0,
            metadata: { index, start: index === start, goal: index === goal },
        })),
    ];

    let step = 0;
    let path: number[] = [];
    const frame = (
        line: number,
        description: string,
        current = -1,
        newEdges: Array<[number, number]> = [],
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const pathEdges = new Set<string>();
        for (let i = 0; i + 1 < path.length; i += 1) {
            pathEdges.add(`${path[i]}-${path[i + 1]}`);
            pathEdges.add(`${path[i + 1]}-${path[i]}`);
        }
        const edges: VisualEdge[] = [];
        for (let child = 0; child < n; child += 1) {
            const p = parent[child];
            if (p < 0) {
                continue;
            }
            const onPath = pathEdges.has(`${p}-${child}`);
            edges.push({
                id: `tree-${p}-${child}`,
                sourceId: `s-${p}`,
                targetId: `s-${child}`,
                label: distance(points[p] as Point, points[child] as Point).toFixed(2),
                state: onPath ? "path" : "sorted",
                directed: false,
            });
        }
        for (const [a, b] of newEdges) {
            edges.push({
                id: `new-${a}-${b}`,
                sourceId: `s-${a}`,
                targetId: `s-${b}`,
                label: "candidate",
                state: "comparing",
                directed: false,
            });
        }
        const pathSet = new Set(path);
        const visible = entities.map((entity) => {
            const index = Number(entity.metadata.index ?? -1);
            if (index < 0) {
                return { ...entity };
            }
            let state: EntityState = "unvisited";
            if (pathSet.has(index)) {
                state = "path";
            } else if (inTree[index]) {
                state = "sorted";
            } else if (inOpen[index]) {
                state = "active";
            }
            if (index === current) {
                state = "comparing";
            }
            if (index === start) {
                state = "highlight";
            }
            if (index === goal) {
                state = pathSet.has(index) ? "path" : "highlight";
            }
            return { ...entity, state };
        });
        return {
            stepNumber: step++,
            entities: visible,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                samples: n,
                treeSize: inTree.filter(Boolean).length,
                openSize: open.length,
                radius,
                cost: Number.isFinite(cost[goal]) ? Number((cost[goal] as number).toFixed(4)) : -1,
                path: path.join(","),
                startIndex: start,
                goalIndex: goal,
                samplesText: points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(";"),
                ...extra,
            },
        };
    };

    yield frame(0, `Grid ${width}x${height} with ${blocked.size} obstacle cells; start S and goal G.`);
    yield frame(1, `${n} samples drawn (including S and G); deterministic pseudo-random sequence.`);
    const edgeCount = neighbors.reduce((sum, list) => sum + list.length, 0) / 2;
    yield frame(2, `Radius ${radius.toFixed(2)} neighbor graph has ${edgeCount} collision-free edges.`);
    yield frame(3, "Put S in the tree with cost 0; the open set holds S.", start);

    let expanded = 0;
    let firstConnection = true;
    while (open.length > 0) {
        let bestPosition = 0;
        for (let index = 1; index < open.length; index += 1) {
            if ((cost[open[index] as number] as number) < (cost[open[bestPosition] as number] as number)) {
                bestPosition = index;
            }
        }
        const z = open.splice(bestPosition, 1)[0] as number;
        if (inTree[z]) {
            continue;
        }
        inTree[z] = true;
        expanded += 1;
        yield frame(4, `Expand sample ${z} with cost ${cost[z]?.toFixed(3)}.`, z);
        if (z === goal) {
            break;
        }

        const newEdges: Array<[number, number]> = [];
        for (const x of neighbors[z] ?? []) {
            if (inTree[x]) {
                continue;
            }
            let bestParent = -1;
            let bestCost = cost[x] as number;
            for (const y of neighbors[x] ?? []) {
                if (!inTree[y]) {
                    continue;
                }
                const candidate = (cost[y] as number) + distance(points[y] as Point, points[x] as Point);
                if (candidate < bestCost) {
                    bestCost = candidate;
                    bestParent = y;
                }
            }
            if (bestParent >= 0) {
                if (!inOpen[x]) {
                    inOpen[x] = true;
                    open.push(x);
                }
                cost[x] = bestCost;
                parent[x] = bestParent;
                newEdges.push([bestParent, x]);
            }
        }

        if (newEdges.length > 0) {
            if (firstConnection) {
                yield frame(
                    5,
                    `For each neighbor of ${z}, scan its tree neighbors and keep the cheapest collision-free parent.`,
                    z,
                    newEdges,
                );
                firstConnection = false;
            }
            yield frame(
                6,
                `Relax ${newEdges.length} sample(s) through ${z}; costs and parents updated.`,
                z,
                newEdges,
                { improved: newEdges.length },
            );
        }
    }

    if (Number.isFinite(cost[goal])) {
        let cursor = goal;
        path = [goal];
        while (cursor !== start && parent[cursor] >= 0) {
            cursor = parent[cursor] as number;
            path.unshift(cursor);
        }
    }
    yield frame(
        7,
        path.length > 0
            ? `Done: path S → G has cost ${cost[goal]?.toFixed(4)} through [${path.join(" → ")}].`
            : `Done: G was not reached by the ${expanded} expanded samples.`,
        -1,
        [],
        { expanded, found: path.length > 0 },
    );
}

const module: AlgorithmModule = {
    id: "fmt-star",
    name: "Fast Marching Tree (FMT*)",
    category: "shortest-path",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: DEFAULT_TASK,
    visualType: "point",
    run,
    pseudocode: [
        "start with the grid, obstacles, start S, and goal G",
        "draw a batch of collision-free samples and add S and G",
        "connect pairs of samples within radius r that have a clear segment",
        "put S in the tree with cost 0 and an open set containing S",
        "pop the open sample with the smallest cost",
        "for each neighbor, try every tree neighbor as a parent",
        "keep the cheapest collision-free connection and update cost",
        "done: reconstruct the path from G or report that it was not reached",
    ],
    education: {
        intuition:
            "Building a full roadmap and then searching it wastes work on edges that are never used. FMT* grows a tree in cost order and only checks an edge when a neighbor could actually improve its cost. It behaves like Dijkstra on an implicitly defined graph of samples, with the expensive collision check deferred until the edge matters.",
        invariants: [
            "Every tree edge is collision-free.",
            "A sample's cost is the best known path cost from S through tree samples.",
            "The expanded sample always has the smallest cost in the open set.",
        ],
        correctness:
            "The open set is a priority queue over tentative costs, and expanding the minimum is Dijkstra's rule. Every relaxation uses a finalized tree sample and a collision-free edge, so it never underestimates a usable path. When G is expanded, its cost is therefore the shortest path in the sample graph, and the parent links reconstruct that path. If the open set empties first, no sample-graph path exists.",
        complexityRationale:
            "Testing all sample pairs for neighbors is O(n^2), each with a grid traversal of O(width+height) in the worst case. Every sample enters the tree once, and each expansion scans its neighbors and their neighbor lists, O(n^2) total. Costs and parents are O(n), while the neighbor lists are O(n^2).",
        uses: [
            "Robot arm and mobile-robot motion planning",
            "High-dimensional configuration spaces",
            "Comparing asymptotically optimal sampling planners",
        ],
        references: [
            "Janson, Schmerling, Clark, and Pavone, Fast Marching Tree: A Fast Marching Sampling-Based Method for Optimal Motion Planning in Many Dimensions, International Journal of Robotics Research, 2015",
            "LaValle, Planning Algorithms, Cambridge University Press, 2006",
        ],
        workedExample:
            "S has cost 0. Expanding S connects its neighbors. The cheapest neighbor is expanded next and connects its own neighbors, some of which may prefer a different tree parent. Repeating this process in cost order reaches G with the smallest possible sum of segment lengths among the sampled points, not necessarily the straight-line distance.",
    },
};

export default module;
