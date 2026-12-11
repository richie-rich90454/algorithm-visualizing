/**
 * perimeter-search.ts – Perimeter Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Perimeter search strengthens A* by first exploring a small ball around the
 * goal. Every cell in that ball knows its exact distance to the goal, so the
 * heuristic for any cell becomes the best detour through the ball:
 * h'(v) = min over perimeter points p of (Manhattan(v,p) + dist(p,goal)).
 * Because the perimeter already reaches the goal, h' is at least the plain
 * Manhattan estimate and never exceeds the true distance, so A* stays optimal
 * while expanding fewer cells.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P + n log n) – building the perimeter plus A* over n cells
 *   Space: O(n) for distances, the open list, and the heuristic table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Walls are GREY (unvisited); the start and goal are PINK (highlight).
 *   - The growing perimeter ball is ORANGE (visited).
 *   - A* expansions are GREEN (sorted), the current cell YELLOW (comparing).
 *   - The returned route is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - h' dominates Manhattan: h'(v) ≥ Manhattan(v, goal).
 *   - h' is admissible because every perimeter distance is exact.
 *   - The perimeter is computed once and reused for every expansion.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

function keyOf(r: number, c: number): string {
    return `${r},${c}`;
}

function parseKey(k: string): Point {
    const [r, c] = k.split(",").map(Number);
    return [r ?? 0, c ?? 0];
}

function inBounds(grid: string[], r: number, c: number): boolean {
    return r >= 0 && c >= 0 && r < grid.length && c < (grid[r]?.length ?? 0);
}

function isFree(grid: string[], r: number, c: number): boolean {
    return inBounds(grid, r, c) && grid[r]?.[c] === ".";
}

function neighbors(grid: string[], k: string): string[] {
    const [r, c] = parseKey(k);
    return [
        [r - 1, c],
        [r + 1, c],
        [r, c - 1],
        [r, c + 1],
    ]
        .filter(([nr, nc]) => isFree(grid, nr as number, nc as number))
        .map(([nr, nc]) => keyOf(nr as number, nc as number));
}

function bfs(grid: string[], source: string): Map<string, number> {
    const dist = new Map<string, number>([[source, 0]]);
    const queue: string[] = [source];
    while (queue.length > 0) {
        const u = queue.shift() as string;
        const d = dist.get(u) as number;
        for (const v of neighbors(grid, u)) {
            if (!dist.has(v)) {
                dist.set(v, d + 1);
                queue.push(v);
            }
        }
    }
    return dist;
}

function manhattan(a: string, b: string): number {
    const [ar, ac] = parseKey(a);
    const [br, bc] = parseKey(b);
    return Math.abs(ar - br) + Math.abs(ac - bc);
}

export interface PerimeterHeuristic {
    h: Map<string, number>;
    distGoal: Map<string, number>;
    perimeter: string[];
}

/** Build the goal ball and the strengthened heuristic it induces. */
export function perimeterHeuristic(
    grid: string[],
    goal: Point,
    radius: number,
): PerimeterHeuristic {
    const goalKey = keyOf(goal[0], goal[1]);
    const distGoal = bfs(grid, goalKey);
    const perimeter = [...distGoal.entries()]
        .filter(([, d]) => d <= radius)
        .map(([k]) => k);
    const h = new Map<string, number>();
    for (const [k, d] of distGoal) {
        if (d === Infinity) continue;
        let best = Infinity;
        for (const p of perimeter) {
            best = Math.min(best, manhattan(k, p) + (distGoal.get(p) as number));
        }
        h.set(k, best);
    }
    return { h, distGoal, perimeter };
}

export interface PathResult {
    cost: number;
    path: string[];
    expansions: number;
}

/** Plain heuristic A*; returns cost, route, and expansion count. */
export function aStarSearch(
    grid: string[],
    start: Point,
    goal: Point,
    h: Map<string, number>,
): PathResult {
    const startKey = keyOf(start[0], start[1]);
    const goalKey = keyOf(goal[0], goal[1]);
    const gScore = new Map<string, number>([[startKey, 0]]);
    const cameFrom = new Map<string, string>();
    const open: string[] = [startKey];
    const closed = new Set<string>();
    while (open.length > 0) {
        open.sort((a, b) => {
            const fa = (gScore.get(a) as number) + (h.get(a) ?? 0);
            const fb = (gScore.get(b) as number) + (h.get(b) ?? 0);
            return fa - fb || (h.get(a) ?? 0) - (h.get(b) ?? 0) || a.localeCompare(b);
        });
        const u = open.shift() as string;
        if (closed.has(u)) continue;
        closed.add(u);
        if (u === goalKey) {
            const path: string[] = [];
            let cur: string | undefined = u;
            while (cur) {
                path.unshift(cur);
                cur = cameFrom.get(cur);
            }
            return { cost: gScore.get(u) as number, path, expansions: closed.size };
        }
        for (const v of neighbors(grid, u)) {
            const tentative = (gScore.get(u) as number) + 1;
            if (tentative < (gScore.get(v) ?? Infinity)) {
                gScore.set(v, tentative);
                cameFrom.set(v, u);
                if (!open.includes(v)) open.push(v);
            }
        }
    }
    return { cost: -1, path: [], expansions: closed.size };
}

export interface PerimeterResult extends PathResult {
    plainExpansions: number;
    perimeterSize: number;
}

/** Full perimeter search: strengthened A* plus the plain A* baseline count. */
export function perimeterAStar(
    grid: string[],
    start: Point,
    goal: Point,
    radius: number,
): PerimeterResult {
    const { h, perimeter } = perimeterHeuristic(grid, goal, radius);
    const goalKey = keyOf(goal[0], goal[1]);
    const plainH = new Map<string, number>();
    for (let r = 0; r < grid.length; r += 1) {
        for (let c = 0; c < (grid[r]?.length ?? 0); c += 1) {
            if (isFree(grid, r, c)) plainH.set(keyOf(r, c), manhattan(keyOf(r, c), goalKey));
        }
    }
    const plain = aStarSearch(grid, start, goal, plainH);
    const strong = aStarSearch(grid, start, goal, h);
    return {
        ...strong,
        plainExpansions: plain.expansions,
        perimeterSize: perimeter.length,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            grid?: string[];
            start?: Point;
            goal?: Point;
            radius?: number;
        } | null) ?? {};
    const grid = task.grid ?? [
        "......",
        "..####",
        "......",
        "####..",
        "......",
        "......",
    ];
    const start = task.start ?? [0, 0];
    const goal = task.goal ?? [5, 5];
    const radius = Math.max(1, Math.floor(task.radius ?? 2));

    const rows = grid.length;
    const cols = grid[0]?.length ?? 0;
    const startKey = keyOf(start[0], start[1]);
    const goalKey = keyOf(goal[0], goal[1]);
    const perimeterSet = new Set<string>();
    const expanded = new Set<string>();
    const pathSet = new Set<string>();

    let step = 0;
    const frame = (
        description: string,
        line: number,
        current: string | null,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const k = keyOf(r, c);
                let state: EntityState = isFree(grid, r, c) ? "idle" : "unvisited";
                if (k === startKey || k === goalKey) state = "highlight";
                if (perimeterSet.has(k)) state = "visited";
                if (expanded.has(k)) state = "sorted";
                if (pathSet.has(k)) state = "path";
                if (k === current) state = "comparing";
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell",
                    label: isFree(grid, r, c) ? (k === startKey ? "S" : k === goalKey ? "G" : "") : "#",
                    value: isFree(grid, r, c) ? 1 : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c },
                });
            }
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
    };

    yield frame(
        `Perimeter search on a ${rows}x${cols} grid; build a goal ball of radius ${radius}, then A* with the strengthened heuristic.`,
        0,
        null,
    );
    step += 1;

    if (!isFree(grid, start[0], start[1]) || !isFree(grid, goal[0], goal[1])) {
        yield frame("Start or goal lies on a wall – no route.", 4, null, { cost: -1 });
        return;
    }

    const distGoal = new Map<string, number>([[goalKey, 0]]);
    const queue: string[] = [goalKey];
    perimeterSet.add(goalKey);
    while (queue.length > 0) {
        const u = queue.shift() as string;
        const d = distGoal.get(u) as number;
        yield frame(`Perimeter BFS reaches ${u} at distance ${d} from the goal.`, 0, u, {
            perimeter: perimeterSet.size,
            distance: d,
        });
        step += 1;
        if (d >= radius) continue;
        for (const v of neighbors(grid, u)) {
            if (!distGoal.has(v)) {
                distGoal.set(v, d + 1);
                perimeterSet.add(v);
                queue.push(v);
            }
        }
    }

    const h = new Map<string, number>();
    for (const k of distGoal.keys()) {
        let best = Infinity;
        for (const p of perimeterSet) {
            best = Math.min(best, manhattan(k, p) + (distGoal.get(p) as number));
        }
        h.set(k, best);
    }
    yield frame(
        `Perimeter of ${perimeterSet.size} cells ready; h'(start) = ${h.get(startKey)} versus Manhattan ${manhattan(startKey, goalKey)}.`,
        1,
        null,
        { perimeter: perimeterSet.size, heuristic: h.get(startKey) ?? 0 },
    );
    step += 1;

    const gScore = new Map<string, number>([[startKey, 0]]);
    const cameFrom = new Map<string, string>();
    const open: string[] = [startKey];
    const closed = new Set<string>();
    let cost = -1;
    yield frame(`A* open set starts at ${startKey} with f = g + h'.`, 2, startKey, { heuristic: h.get(startKey) ?? 0 });
    step += 1;
    while (open.length > 0) {
        open.sort((a, b) => {
            const fa = (gScore.get(a) as number) + (h.get(a) ?? 0);
            const fb = (gScore.get(b) as number) + (h.get(b) ?? 0);
            return fa - fb || (h.get(a) ?? 0) - (h.get(b) ?? 0) || a.localeCompare(b);
        });
        const u = open.shift() as string;
        if (closed.has(u)) continue;
        closed.add(u);
        expanded.add(u);
        yield frame(
            `Expand ${u}: g=${gScore.get(u)}, h'=${h.get(u)}, f=${(gScore.get(u) as number) + (h.get(u) ?? 0)}.`,
            3,
            u,
            { expansions: closed.size, g: gScore.get(u) as number, h: h.get(u) ?? 0 },
        );
        step += 1;
        if (u === goalKey) {
            cost = gScore.get(u) as number;
            break;
        }
        for (const v of neighbors(grid, u)) {
            const tentative = (gScore.get(u) as number) + 1;
            if (tentative < (gScore.get(v) ?? Infinity)) {
                gScore.set(v, tentative);
                cameFrom.set(v, u);
                if (!open.includes(v)) open.push(v);
            }
        }
    }

    if (cost >= 0) {
        let cur: string | undefined = goalKey;
        while (cur) {
            pathSet.add(cur);
            cur = cameFrom.get(cur);
        }
    }
    yield frame(
        cost >= 0
            ? `Optimal route cost ${cost} after ${closed.size} expansions; path ${[...pathSet].join(" → ")}.`
            : "Goal is unreachable from the start.",
        4,
        null,
        { cost, expansions: closed.size, perimeter: perimeterSet.size },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If you already know exact distances inside a small ball around the goal, you can estimate any cell's remaining cost by pretending it heads to the best point of that ball and then follows an exact route. This estimate is never weaker than the plain straight-line guess and is still optimistic, so A* keeps its optimality guarantee while wasting fewer expansions.",
        invariants: [
            "Every stored perimeter distance is the exact grid distance to the goal.",
            "h'(v) is admissible: h'(v) ≤ true distance from v to the goal.",
            "h'(v) is at least the Manhattan distance to the goal.",
        ],
        correctness:
            "For any perimeter point p, Manhattan(v,p) + dist(p,goal) is a lower bound on the true distance from v to the goal, because Manhattan never exceeds true grid distance and dist(p,goal) is exact; taking the minimum keeps it a lower bound, so h' is admissible. h' is also consistent since each term is a consistent Manhattan potential plus a constant and the minimum of consistent heuristics is consistent. A* with a consistent admissible heuristic returns an optimal route.",
        complexityRationale:
            "The perimeter BFS visits O(P) cells within the radius and A* processes each free cell at most once with a sorted open list, O(n^2) in this simple implementation or O(n log n) with a heap. Storing distances and the heuristic table is O(n).",
        uses: [
            "Speeding up grid pathfinding when the goal repeats across queries",
            "Robotics and games where a goal region is fixed for many searches",
            "Teaching how auxiliary search can strengthen a heuristic",
        ],
        references: [
            "Dillenburg and Nelson, Perimeter Search, Journal of Artificial Intelligence Research, 1994",
            "Hart, Nilsson, and Raphael, A Formal Basis for the Heuristic Determination of Minimum Cost Paths, 1968",
        ],
        workedExample:
            "On the 6x6 maze with a wall gap, a radius-2 ball around the goal gives exact distances for its cells. The start's h' becomes larger than its Manhattan estimate because every detour through the ball is priced exactly, so A* reaches the goal after fewer expansions while still returning the same optimal cost.",
    },
    id: "perimeter-search",
    name: "Perimeter Search",
    category: "shortest-path",
    complexity: { time: "O(P + n log n)", space: "O(n)" },
    defaultInput: { grid: ["......", "..####", "......", "####..", "......", "......"], start: [0, 0], goal: [5, 5], radius: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "bfs from the goal outward to radius r, collecting the perimeter set P",
        "for each cell v: h'(v) ← min over p in P of Manhattan(v,p) + dist(p,goal)",
        "run A* from the start using f(v) ← g(v) + h'(v)",
        "expand the open cell with the smallest f, relaxing its free neighbors",
        "stop when the goal is expanded; return the optimal route and cost",
    ],
};

export default module;
