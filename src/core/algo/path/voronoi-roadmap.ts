/**
 * voronoi-roadmap.ts – Generalized Voronoi Roadmap (Grid Approximation)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Voronoi roadmap plans a path by staying on the medial axis: the set of
 * points equidistant from two or more obstacles. On a grid this axis is
 * approximated by the ridge cells of the distance-to-obstacle field. The
 * algorithm runs a multi-source breadth-first search from every obstacle,
 * marks cells that are local maxima of that distance, links neighboring ridge
 * cells into a roadmap, attaches the start and goal to the roadmap, and runs
 * Dijkstra over it. The result is a deterministic, sampling-free planner that
 * keeps good clearance from obstacles.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R·C + K log K) for a grid with K ridge cells
 *   Space: O(R·C) for the distance field and roadmap
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Obstacle cells are RED (error).
 *   - The BFS frontier is YELLOW (comparing); settled cells are BLUE (visited).
 *   - Ridge cells are PURPLE (highlight).
 *   - The final roadmap path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The distance field is the exact grid distance to the nearest obstacle.
 *   - Every roadmap edge lies in free space.
 *   - The approximation can miss narrow passages; it is a roadmap heuristic.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Cell = [number, number];

interface Task {
    width?: number;
    height?: number;
    obstacles?: Array<[number, number]>;
    start?: [number, number];
    goal?: [number, number];
}

const DEFAULT_TASK: Required<Task> = {
    width: 10,
    height: 7,
    obstacles: [
        [4, 0],
        [4, 1],
        [4, 2],
        [4, 3],
        [4, 4],
    ],
    start: [1, 1],
    goal: [8, 5],
};

const key = (x: number, y: number): string => `${x},${y}`;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const raw = (input as Task | null) ?? {};
    const width = Math.max(3, Math.min(40, Math.floor(raw.width ?? DEFAULT_TASK.width)));
    const height = Math.max(3, Math.min(40, Math.floor(raw.height ?? DEFAULT_TASK.height)));
    const obstacleCells = raw.obstacles ?? DEFAULT_TASK.obstacles;
    const blocked = new Set<string>(
        obstacleCells
            .filter(([x, y]) => x >= 0 && y >= 0 && x < width && y < height)
            .map(([x, y]) => key(Math.floor(x), Math.floor(y))),
    );

    const inBounds = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < width && y < height;
    const free = (x: number, y: number): boolean => inBounds(x, y) && !blocked.has(key(x, y));
    const firstFree = (cell: [number, number]): Cell => {
        if (free(cell[0], cell[1])) {
            return [Math.floor(cell[0]), Math.floor(cell[1])];
        }
        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
                if (free(x, y)) {
                    return [x, y];
                }
            }
        }
        return [0, 0];
    };
    const start = firstFree(raw.start ?? DEFAULT_TASK.start);
    const goal = firstFree(raw.goal ?? DEFAULT_TASK.goal);

    const distance: number[][] = Array.from({ length: height }, () =>
        new Array<number>(width).fill(Infinity),
    );
    const queue: Cell[] = [];
    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            if (blocked.has(key(x, y))) {
                distance[y]![x] = 0;
                queue.push([x, y]);
            }
        }
    }

    const ridgeSet = new Set<string>();
    const roadmapEdges: Array<[Cell, Cell]> = [];

    let step = 0;
    const frame = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        labels: Map<string, string> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
                const id = key(x, y);
                const obstacle = blocked.has(id);
                const d = distance[y]![x] as number;
                let state: EntityState = obstacle ? "error" : "unvisited";
                if (states.has(id)) {
                    state = states.get(id) as EntityState;
                }
                const label =
                    labels.get(id) ?? (obstacle ? "#" : Number.isFinite(d) ? String(d) : "·");
                entities.push({
                    id: `c-${x}-${y}`,
                    type: "cell",
                    label,
                    value: obstacle ? 0 : Number.isFinite(d) ? d : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: y, col: x, obstacle },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                width,
                height,
                ridgeCount: ridgeSet.size,
                roadmapEdges: roadmapEdges.length,
                ...extra,
            },
        };
    };

    const obstacleStates = new Map<string, EntityState>();
    for (const cell of blocked) {
        obstacleStates.set(cell, "error");
    }
    yield frame(
        0,
        `Grid ${width}x${height} with ${blocked.size} obstacle cells; S and G are marked.`,
        obstacleStates,
        new Map(),
        {
            start: start.join(","),
            goal: goal.join(","),
        },
    );

    yield frame(
        1,
        "Seed the breadth-first search with every obstacle cell at distance 0.",
        obstacleStates,
    );

    const settled = new Set<string>();
    let layer = 0;
    while (queue.length > 0) {
        layer += 1;
        const layerSize = queue.length;
        const frontier: Cell[] = [];
        for (let index = 0; index < layerSize; index += 1) {
            const [x, y] = queue.shift() as Cell;
            frontier.push([x, y]);
            settled.add(key(x, y));
            for (const [dx, dy] of [
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1],
            ] as Array<[number, number]>) {
                const nx = x + dx;
                const ny = y + dy;
                if (!inBounds(nx, ny) || blocked.has(key(nx, ny))) {
                    continue;
                }
                if ((distance[ny]![nx] as number) > (distance[y]![x] as number) + 1) {
                    distance[ny]![nx] = (distance[y]![x] as number) + 1;
                    queue.push([nx, ny]);
                }
            }
        }
        const states = new Map<string, EntityState>();
        for (const id of settled) {
            states.set(id, "visited");
        }
        for (const [x, y] of frontier) {
            states.set(key(x, y), "comparing");
        }
        yield frame(
            2,
            `BFS layer ${layer}: ${frontier.length} cell(s) settle at distance ${layer - 1}.`,
            states,
        );
    }

    const getDistance = (x: number, y: number): number =>
        inBounds(x, y) ? (distance[y]![x] as number) : 0;

    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            if (!free(x, y)) {
                continue;
            }
            const d = distance[y]![x] as number;
            if (!Number.isFinite(d) || d < 1) {
                continue;
            }
            const left = getDistance(x - 1, y);
            const right = getDistance(x + 1, y);
            const up = getDistance(x, y - 1);
            const down = getDistance(x, y + 1);
            const horizontal = d >= left && d >= right && (d > left || d > right);
            const vertical = d >= up && d >= down && (d > up || d > down);
            if (horizontal || vertical) {
                ridgeSet.add(key(x, y));
            }
        }
    }

    const ridgeStates = new Map<string, EntityState>([...ridgeSet].map((id) => [id, "highlight"]));
    yield frame(3, `${ridgeSet.size} ridge cell(s) form the approximate medial axis.`, ridgeStates);

    for (const id of ridgeSet) {
        const [x, y] = id.split(",").map(Number) as [number, number];
        for (const [dx, dy] of [
            [1, 0],
            [0, 1],
            [1, 1],
            [1, -1],
        ] as Array<[number, number]>) {
            const nx = x + dx;
            const ny = y + dy;
            if (!ridgeSet.has(key(nx, ny))) {
                continue;
            }
            if (dx !== 0 && dy !== 0 && (!free(x + dx, y) || !free(x, y + dy))) {
                continue;
            }
            roadmapEdges.push([
                [x, y],
                [nx, ny],
            ]);
        }
    }
    yield frame(
        4,
        `Connect neighboring ridge cells: ${roadmapEdges.length} roadmap edge(s).`,
        new Map([...ridgeSet].map((id) => [id, "sorted" as EntityState])),
    );

    const bfsToRidge = (source: Cell): { target: Cell | null; path: Cell[] } => {
        const previous = new Map<string, string | null>();
        const startKey = key(source[0], source[1]);
        previous.set(startKey, null);
        const search: Cell[] = [source];
        let target: Cell | null = null;
        while (search.length > 0) {
            const [x, y] = search.shift() as Cell;
            if (ridgeSet.has(key(x, y))) {
                target = [x, y];
                break;
            }
            for (const [dx, dy] of [
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1],
            ] as Array<[number, number]>) {
                const nx = x + dx;
                const ny = y + dy;
                if (!free(nx, ny) || previous.has(key(nx, ny))) {
                    continue;
                }
                previous.set(key(nx, ny), key(x, y));
                search.push([nx, ny]);
            }
        }
        if (!target) {
            return { target: null, path: [] };
        }
        const path: Cell[] = [];
        let cursor: string | null = key(target[0], target[1]);
        while (cursor !== null) {
            const [x, y] = cursor.split(",").map(Number) as [number, number];
            path.push([x, y]);
            cursor = previous.get(cursor) ?? null;
        }
        path.reverse();
        return { target, path };
    };

    const startAttach = bfsToRidge(start);
    const goalAttach = bfsToRidge(goal);
    const attachStates = new Map<string, EntityState>();
    for (const [x, y] of startAttach.path) {
        attachStates.set(key(x, y), "active");
    }
    for (const [x, y] of goalAttach.path) {
        attachStates.set(key(x, y), "active");
    }
    yield frame(
        5,
        `Attach S to ${startAttach.target?.join(",") ?? "no ridge"} and G to ${goalAttach.target?.join(",") ?? "no ridge"}.`,
        attachStates,
    );

    // Dijkstra over ridge cells plus S and G.
    const graph = new Map<string, Array<{ to: string; weight: number }>>();
    const addEdge = (a: string, b: string, weight: number): void => {
        graph.set(a, [...(graph.get(a) ?? []), { to: b, weight }]);
        graph.set(b, [...(graph.get(b) ?? []), { to: a, weight }]);
    };
    for (const [a, b] of roadmapEdges) {
        addEdge(`r:${a[0]},${a[1]}`, `r:${b[0]},${b[1]}`, Math.hypot(a[0] - b[0], a[1] - b[1]));
    }
    if (startAttach.target) {
        addEdge(
            "S",
            `r:${startAttach.target[0]},${startAttach.target[1]}`,
            Math.hypot(start[0] - startAttach.target[0], start[1] - startAttach.target[1]),
        );
    }
    if (goalAttach.target) {
        addEdge(
            "G",
            `r:${goalAttach.target[0]},${goalAttach.target[1]}`,
            Math.hypot(goal[0] - goalAttach.target[0], goal[1] - goalAttach.target[1]),
        );
    }

    const best = new Map<string, number>([["S", 0]]);
    const previous = new Map<string, string>();
    const visited = new Set<string>();
    while (visited.size < graph.size || visited.size === 0) {
        let current: string | null = null;
        for (const [node, value] of best) {
            if (!visited.has(node) && (current === null || value < (best.get(current) as number))) {
                current = node;
            }
        }
        if (current === null) {
            break;
        }
        visited.add(current);
        if (current === "G") {
            break;
        }
        for (const edge of graph.get(current) ?? []) {
            const candidate = (best.get(current) as number) + edge.weight;
            if (candidate < (best.get(edge.to) ?? Infinity)) {
                best.set(edge.to, candidate);
                previous.set(edge.to, current);
            }
        }
    }

    const nodePath: string[] = [];
    if (best.has("G")) {
        let cursor: string | undefined = "G";
        while (cursor) {
            nodePath.unshift(cursor);
            cursor = previous.get(cursor);
        }
    }

    const ridgePath: Cell[] = nodePath
        .filter((node) => node.startsWith("r:"))
        .map((node) => node.slice(2).split(",").map(Number) as [number, number]);
    const fullPath: Cell[] = [];
    if (best.has("G") && ridgePath.length > 0) {
        fullPath.push(...startAttach.path);
        for (const cell of ridgePath.slice(1)) {
            fullPath.push(cell);
        }
        const reversedGoal = [...goalAttach.path].reverse();
        fullPath.push(...reversedGoal.slice(1));
    }
    const clearances = fullPath.map(([x, y]) => distance[y]![x] as number);
    const minClearance = clearances.length > 0 ? Math.min(...clearances) : 0;
    const pathLength = fullPath.reduce((sum, cell, index) => {
        const next = fullPath[index + 1];
        return next ? sum + Math.hypot(next[0] - cell[0], next[1] - cell[1]) : sum;
    }, 0);

    const finalStates = new Map<string, EntityState>();
    for (const [x, y] of fullPath) {
        finalStates.set(key(x, y), "path");
    }
    yield frame(
        6,
        nodePath.length > 0
            ? `Dijkstra connects S to G with roadmap distance ${(best.get("G") as number).toFixed(2)}.`
            : "Dijkstra finds no roadmap connection between S and G.",
        finalStates,
        new Map(fullPath.map(([x, y]) => [key(x, y), String(distance[y]![x])])),
        { connected: nodePath.length > 0, pathLength: Number(pathLength.toFixed(2)) },
    );

    yield frame(
        7,
        fullPath.length > 0
            ? `Done: path of ${fullPath.length} cells, length ${pathLength.toFixed(2)}, minimum clearance ${minClearance}.`
            : "Done: no path found by the grid Voronoi roadmap.",
        finalStates,
        new Map(),
        {
            final: true,
            found: fullPath.length > 0,
            minClearance,
            path: fullPath.map(([x, y]) => `${x},${y}`).join(";"),
        },
    );
}

const module: AlgorithmModule = {
    id: "voronoi-roadmap",
    name: "Voronoi Roadmap",
    category: "shortest-path",
    complexity: { time: "O(R·C + K log K)", space: "O(R·C)" },
    defaultInput: DEFAULT_TASK,
    visualType: "grid",
    run,
    pseudocode: [
        "mark obstacle cells and free cells on the grid",
        "run a breadth-first search from every obstacle cell",
        "record the distance from each free cell to the nearest obstacle",
        "a ridge cell is a local maximum of that distance in some direction",
        "connect neighboring ridge cells into a roadmap",
        "attach the start and goal to their nearest roadmap cells",
        "run Dijkstra over the roadmap to connect start and goal",
        "done: report the roadmap path and its clearance profile",
    ],
    education: {
        intuition:
            "The safest place to travel between obstacles is halfway between them. The set of all such points is the Voronoi diagram, and its edges form a natural roadmap. On a grid we approximate it with the ridge of the distance-to-obstacle field: cells that are as far from obstacles as their neighbors in some direction. Following those ridges keeps the robot away from walls while still reaching around them.",
        invariants: [
            "The BFS distance of a free cell is its grid distance to the nearest obstacle.",
            "Every roadmap edge joins two ridge cells and stays in free space.",
            "The start and goal attachment paths are collision-free grid paths.",
        ],
        correctness:
            "The multi-source BFS is ordinary breadth-first search, so its labels are exact shortest-path distances to the obstacle set. A ridge cell has a neighbor in every direction with no larger distance, which is the discrete local-maximum condition for the medial axis. Roadmap edges only join ridge cells with free intermediate cells, and attachment paths come from BFS through free cells, so every reported path is feasible. The approximation can disconnect a narrow passage that the true Voronoi diagram would cross, so completeness is not guaranteed; Dijkstra returns a path exactly when the roadmap connects the endpoints.",
        complexityRationale:
            "Each grid cell enters the BFS queue once, O(R·C). Ridge detection scans the grid once, and roadmap construction touches each ridge cell and its constant number of neighbors. Dijkstra over K ridge nodes plus two endpoints costs O(K log K) with a heap, and the distance field and roadmap use O(R·C) space.",
        uses: [
            "Mobile-robot navigation around polygonal obstacles",
            "Skeleton extraction from occupancy grids",
            "Motion planning in sensor networks and medical images",
        ],
        references: [
            "Choset, Lynch, Hutchinson, Kantor, Burgard, Kavraki, and Thrun, Principles of Robot Motion, MIT Press, 2005",
            "Latombe, Robot Motion Planning, Kluwer, 1991",
            "Ogniewicz and Kunt, Hierarchic Voronoi Skeletons, Pattern Recognition, 1995",
        ],
        workedExample:
            "On a grid with a vertical wall and a gap near the bottom, the distance field grows away from the wall and from the border. The ridge runs down the middle of each open corridor, bends around the bottom tip of the wall, and passes through the gap. Attaching S on the left and G on the right to that ridge gives a path that keeps at least one cell of clearance from every obstacle.",
    },
};

export default module;
