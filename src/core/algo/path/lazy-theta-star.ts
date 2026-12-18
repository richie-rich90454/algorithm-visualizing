/**
 * lazy-theta-star.ts – Lazy Theta* (Any-Angle Search)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Theta* lets a node's parent be any visible node, not just a grid neighbor,
 * so paths are not forced to zigzag along grid directions. Lazy Theta* makes
 * one change: it assumes the parent link is visible when a neighbor is
 * generated, and verifies the line of sight only when the node is expanded.
 * Most checks disappear, and the search still explores any-angle shortcuts.
 *
 *   1. Pop the node with the smallest f = g + h.
 *   2. If its parent is not visible, reparent it to the best visible neighbor.
 *   3. Relax the eight grid neighbors with Euclidean edge costs.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V log V · (cheap LOS)) in practice; the line-of-sight test is the cost
 *   Space: O(V) for g, parents, and the open list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Blocked cells are RED; the expanded cell is YELLOW.
 *   - Closed cells are GREEN, and the final route is CYAN.
 *   - A cell label shows its current g value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_GRID: number[][] = [
    [0, 0, 0, 0, 0],
    [0, 1, 1, 1, 0],
    [0, 0, 0, 1, 0],
    [1, 1, 0, 0, 0],
    [0, 0, 0, 0, 0],
];

type Point = [number, number];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { grid?: number[][]; start?: Point; goal?: Point } | null) ?? {};
    const grid = task.grid ?? DEFAULT_GRID;
    const rows = grid.length;
    const cols = rows > 0 ? (grid[0]?.length ?? 0) : 0;
    const clamp = (point: Point | undefined, fallback: Point): Point => {
        const x = Math.min(cols - 1, Math.max(0, Math.floor(point?.[0] ?? fallback[0])));
        const y = Math.min(rows - 1, Math.max(0, Math.floor(point?.[1] ?? fallback[1])));
        return [x, y];
    };
    const start = clamp(task.start, [0, 0]);
    const goal = clamp(task.goal, [4, 4]);

    const free = (x: number, y: number): boolean =>
        x >= 0 && y >= 0 && x < cols && y < rows && grid[y]?.[x] === 0;
    const key = (x: number, y: number): string => `${x},${y}`;
    const parse = (k: string): Point => {
        const [x, y] = k.split(",").map(Number);
        return [x ?? 0, y ?? 0];
    };
    const distance = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const heuristic = (p: Point): number => {
        const dx = Math.abs(p[0] - goal[0]);
        const dy = Math.abs(p[1] - goal[1]);
        return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
    };
    const visible = (a: Point, b: Point): boolean => {
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.05));
        for (let i = 0; i <= steps; i += 1) {
            const x = Math.round(a[0] + (dx * i) / steps);
            const y = Math.round(a[1] + (dy * i) / steps);
            if (!free(x, y)) {
                return false;
            }
        }
        return true;
    };

    const g = new Map<string, number>();
    const parent = new Map<string, string>();
    const open: string[] = [key(start[0], start[1])];
    g.set(key(start[0], start[1]), 0);
    parent.set(key(start[0], start[1]), key(start[0], start[1]));

    const states = new Map<string, EntityState>();
    let expanded = 0;
    let goalCost = -1;

    const entities = (): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let y = 0; y < rows; y += 1) {
            for (let x = 0; x < cols; x += 1) {
                const blocked = !free(x, y);
                const k = key(x, y);
                const value = g.get(k);
                const state: EntityState = blocked
                    ? "error"
                    : (states.get(k) ??
                      (x === start[0] && y === start[1]
                          ? "highlight"
                          : x === goal[0] && y === goal[1]
                            ? "pivot"
                            : "idle"));
                out.push({
                    id: `cell-${y}-${x}`,
                    type: "cell",
                    label: blocked
                        ? "■"
                        : x === start[0] && y === start[1]
                          ? "S"
                          : x === goal[0] && y === goal[1]
                            ? "G"
                            : value !== undefined && Number.isFinite(value)
                              ? value.toFixed(1)
                              : "",
                    value: blocked ? -1 : (value ?? 0),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: y, col: x, blocked },
                });
            }
        }
        return out;
    };

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { expanded, goalCost, ...meta },
        };
        step += 1;
        return frame;
    };

    if (rows === 0 || cols === 0) {
        yield snap("Empty grid – nothing to search.", 0);
        return;
    }
    if (!free(start[0], start[1]) || !free(goal[0], goal[1])) {
        yield snap("Start or goal cell is blocked – no path.", 0);
        return;
    }

    yield snap(
        `Lazy Theta* from S (${start[0]},${start[1]}) to G (${goal[0]},${goal[1]}) – line of sight is checked when a node is expanded.`,
        0,
    );

    const maxExpansions = rows * cols * 8;
    while (open.length > 0 && expanded < maxExpansions) {
        let bestIndex = 0;
        for (let i = 1; i < open.length; i += 1) {
            const a = open[i] as string;
            const b = open[bestIndex] as string;
            const fa = (g.get(a) ?? Infinity) + heuristic(parse(a));
            const fb = (g.get(b) ?? Infinity) + heuristic(parse(b));
            if (fa < fb) {
                bestIndex = i;
            }
        }
        const uKey = open.splice(bestIndex, 1)[0] as string;
        const u = parse(uKey);
        states.set(uKey, "comparing");
        yield snap(`Expand (${u[0]},${u[1]}) with g=${(g.get(uKey) ?? 0).toFixed(2)}.`, 1);

        const parentKey = parent.get(uKey) ?? uKey;
        const parentPoint = parse(parentKey);
        const canSee = parentKey === uKey || visible(parentPoint, u);
        yield snap(
            `Line of sight from parent (${parentPoint[0]},${parentPoint[1]}) to (${u[0]},${u[1]}): ${canSee ? "clear" : "blocked"}.`,
            2,
        );

        if (!canSee) {
            let bestParent: string | null = null;
            let bestValue = Infinity;
            for (let dy = -1; dy <= 1; dy += 1) {
                for (let dx = -1; dx <= 1; dx += 1) {
                    if (dx === 0 && dy === 0) {
                        continue;
                    }
                    const nx = u[0] + dx;
                    const ny = u[1] + dy;
                    if (!free(nx, ny)) {
                        continue;
                    }
                    const nk = key(nx, ny);
                    const ng = g.get(nk);
                    if (ng === undefined || !visible([nx, ny], u)) {
                        continue;
                    }
                    const value = ng + distance([nx, ny], u);
                    if (value < bestValue) {
                        bestValue = value;
                        bestParent = nk;
                    }
                }
            }
            if (bestParent) {
                parent.set(uKey, bestParent);
                g.set(uKey, bestValue);
                states.set(bestParent, "highlight");
                yield snap(
                    `Reparent (${u[0]},${u[1]}) to the visible neighbor (${parse(bestParent).join(",")}) with g=${bestValue.toFixed(2)}.`,
                    3,
                );
            }
        }

        if (u[0] === goal[0] && u[1] === goal[1]) {
            goalCost = g.get(uKey) ?? 0;
            break;
        }

        for (let dy = -1; dy <= 1; dy += 1) {
            for (let dx = -1; dx <= 1; dx += 1) {
                if (dx === 0 && dy === 0) {
                    continue;
                }
                const nx = u[0] + dx;
                const ny = u[1] + dy;
                if (!free(nx, ny)) {
                    continue;
                }
                const nk = key(nx, ny);
                const pKey = parent.get(uKey) ?? uKey;
                const pPoint = parse(pKey);
                const tentative = (g.get(pKey) ?? Infinity) + distance(pPoint, [nx, ny]);
                yield snap(
                    `Neighbor (${nx},${ny}): assume (${pPoint[0]},${pPoint[1]}) is visible, tentative g=${tentative.toFixed(2)}.`,
                    3,
                );
                if (tentative < (g.get(nk) ?? Infinity)) {
                    g.set(nk, tentative);
                    parent.set(nk, pKey);
                    if (!open.includes(nk)) {
                        open.push(nk);
                    }
                    states.set(nk, "visited");
                    yield snap(
                        `Relax (${nx},${ny}): g=${tentative.toFixed(2)} via (${pPoint[0]},${pPoint[1]}).`,
                        4,
                    );
                }
            }
        }
        expanded += 1;
        states.set(uKey, "sorted");
    }

    const route: string[] = [];
    if (goalCost >= 0) {
        let cursor: string | undefined = key(goal[0], goal[1]);
        const seen = new Set<string>();
        while (cursor && !seen.has(cursor)) {
            seen.add(cursor);
            route.push(cursor);
            states.set(cursor, "path");
            const next = parent.get(cursor);
            if (!next || next === cursor) {
                break;
            }
            cursor = next;
        }
    }

    yield snap(
        goalCost >= 0
            ? `Done – any-angle path costs ${goalCost.toFixed(2)} after ${expanded} expansions.`
            : `Done – no path from S to G exists.`,
        5,
        { reached: goalCost >= 0, route: route.slice().reverse().join("→") },
    );
}

const module: AlgorithmModule = {
    id: "lazy-theta-star",
    name: "Lazy Theta*",
    category: "shortest-path",
    complexity: { time: "O(V log V) per expansion", space: "O(V)" },
    defaultInput: { grid: DEFAULT_GRID, start: [0, 0], goal: [4, 4] },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize: g[s] ← 0, parent[s] ← s, open ← {s}",
        "pop the node u with the smallest f = g + h",
        "if parent[u] is not visible from u: choose the best visible neighbor as parent",
        "for each neighbor v of u: tentative ← g[parent[u]] + cost(parent[u], v)",
        "if tentative < g[v]: update g[v], parent[v] ← parent[u], insert v",
        "done: follow parents from the goal to the start",
    ],
    education: {
        intuition:
            "Grid A* can only move along grid edges, so its path often hugs obstacle corners with needless turns. Theta* lets a node point straight at any ancestor it can see, turning the path into a sequence of taut segments. Checking visibility for every generated neighbor is wasteful, so Lazy Theta* postpones the check until the node is actually expanded: if the assumed segment turns out to be blocked, the node is reparented to its best visible neighbor.",
        invariants: [
            "Parent links always point to free cells, and every finalized link is visible.",
            "g[v] is the best known path cost to v under the any-angle edge set.",
            "The heuristic is the octile distance, which is admissible and consistent.",
        ],
        correctness:
            "The any-angle graph contains every grid edge plus every visible shortcut, and the octile distance never overestimates a straight-line segment, so A* with reopening is complete for that graph. The lazy check repairs exactly the links that were assumed visible but are not, restoring the invariant before expansion. The returned path therefore consists of visible segments from the goal back to the start, and its cost is the g value recorded at the goal. Like Theta*, the method is not guaranteed to be optimal, because a suboptimal parent may close a node before a better route appears.",
        complexityRationale:
            "Each cell enters the open list a bounded number of times when g improves, and each expansion scans eight neighbors. The dominant cost is the line-of-sight test, which samples O(length) cells. Memory is O(V) for distances, parents, and the open and closed sets.",
        uses: [
            "Game and robotics path planning on occupancy grids",
            "Any-angle navigation where straight legs are preferable to zigzags",
            "A faster variant of Theta* when visibility checks dominate",
        ],
        references: [
            "Nash, Koenig, and Tovey, Lazy Theta*: Any-Angle Path Planning and Path Length Analysis in 3D, AAAI 2010",
            "Daniel, Nash, Koenig, and Felner, Theta*: Any-Angle Path Planning on Grids, JAIR 2010",
        ],
        workedExample:
            "On the demo grid the agent starts at the top-left corner and must pass below the middle wall. Early expansions assume a diagonal parent link, but the wall blocks that segment, so the node is reparented before it expands. The final route is a short sequence of visible straight segments around the wall whose cost is no greater than the 8-connected grid optimum.",
    },
};

export default module;
