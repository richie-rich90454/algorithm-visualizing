/**
 * state-lattice-planner.ts – A* on a heading-aware state lattice
 *
 * The continuous plane is discretized into cells, and each cell is expanded
 * into one state per heading. Motion primitives are "drive forward" and
 * "turn in place", so a path pays for both distance and the turns needed to
 * line up with a corridor. A* with the Manhattan heuristic searches this
 * lattice instead of the raw grid.
 *
 * Time:  O(S²) for S = rows·cols·4 states with a linear open list
 * Space: O(S)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    rows?: number;
    cols?: number;
    obstacles?: Array<[number, number]>;
    start?: [number, number];
    goal?: [number, number];
}

const ARROWS = ["→", "↓", "←", "↑"];
const DR = [0, 1, 0, -1];
const DC = [1, 0, -1, 0];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rows = Math.max(2, Math.floor(task.rows ?? 5));
    const cols = Math.max(2, Math.floor(task.cols ?? 5));
    const obstacleSpec: Array<[number, number]> = task.obstacles ?? [
        [1, 1],
        [2, 1],
        [3, 1],
    ];
    const obstacles = new Set(
        obstacleSpec
            .filter(([r, c]) => r >= 0 && r < rows && c >= 0 && c < cols)
            .map(([r, c]) => `${r},${c}`),
    );
    const start: [number, number] = task.start ?? [1, 0];
    const goal: [number, number] = task.goal ?? [1, 4];
    const startR = Math.max(0, Math.min(rows - 1, start[0]));
    const startC = Math.max(0, Math.min(cols - 1, start[1]));
    const goalR = Math.max(0, Math.min(rows - 1, goal[0]));
    const goalC = Math.max(0, Math.min(cols - 1, goal[1]));

    const key = (r: number, c: number, d: number): string => `${r},${c},${d}`;
    const parse = (k: string): [number, number, number] => {
        const [r, c, d] = k.split(",").map(Number);
        return [r ?? 0, c ?? 0, d ?? 0];
    };
    const heuristic = (r: number, c: number): number => Math.abs(r - goalR) + Math.abs(c - goalC);

    const gScore = new Map<string, number>();
    const parent = new Map<string, string>();
    const open = new Set<string>();
    const startKey = key(startR, startC, 0);
    gScore.set(startKey, 0);
    open.add(startKey);

    const visitedCells = new Set<string>();
    const headingOf = new Map<string, number>();
    let expanded = 0;
    let blocked = 0;
    let step = 0;

    const pathCells = new Set<string>();
    const cellEntities = (current: string | null, hotHeading: number): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const id = `${r},${c}`;
                const isObstacle = obstacles.has(id);
                const isGoal = r === goalR && c === goalC;
                const isCurrent = current === id;
                const onPath = pathCells.has(id);
                let state: EntityState = "unvisited";
                if (isObstacle) state = "error";
                else if (isCurrent) state = "comparing";
                else if (isGoal) state = "highlight";
                else if (onPath) state = "path";
                else if (visitedCells.has(id)) state = "visited";
                const heading = headingOf.get(id);
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: isObstacle
                        ? "#"
                        : isCurrent
                          ? ARROWS[hotHeading] ?? "?"
                          : heading !== undefined
                            ? ARROWS[heading] ?? ""
                            : isGoal
                              ? "G"
                              : "",
                    value: isObstacle ? -1 : r * cols + c,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c },
                });
            }
        }
        return entities;
    };

    const snap = (
        description: string,
        line: number,
        current: string | null,
        heading: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: cellEntities(current, heading),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid" as const,
            meta: { expanded, blocked, open: open.size, ...extra },
        };
        step += 1;
        return frame;
    };

    const initial = snap(
        `State lattice ${rows}×${cols} with headings ${ARROWS.join(" ")}; start (${startR}, ${startC}) facing → and goal (${goalR}, ${goalC}).`,
        0,
        null,
        0,
    );
    yield initial;

    let goalKey: string | null = null;
    while (open.size > 0) {
        let bestKey: string | null = null;
        let bestF = Infinity;
        for (const candidate of open) {
            const [r, c, d] = parse(candidate);
            const f = (gScore.get(candidate) ?? 0) + heuristic(r, c);
            if (f < bestF || (f === bestF && bestKey !== null && candidate < bestKey)) {
                bestF = f;
                bestKey = candidate;
            }
        }
        if (bestKey === null) break;
        const [r, c, d] = parse(bestKey);
        open.delete(bestKey);
        visitedCells.add(`${r},${c}`);
        headingOf.set(`${r},${c}`, d);
        const g = gScore.get(bestKey) ?? 0;

        yield snap(
            `Pop (${r}, ${c}) heading ${ARROWS[d]} with g ${g}, f ${bestF}; ${open.size} state(s) remain open.`,
            1,
            `${r},${c}`,
            d,
            { g },
        );

        if (r === goalR && c === goalC) {
            goalKey = bestKey;
            break;
        }
        expanded += 1;
        yield snap(
            `Expand heading ${ARROWS[d]} at (${r}, ${c}): try forward, turn left, turn right.`,
            2,
            `${r},${c}`,
            d,
            { g },
        );

        const successors: Array<[number, number, number, number]> = [
            [r + (DR[d] ?? 0), c + (DC[d] ?? 0), d, g + 1],
            [r, c, (d + 3) % 4, g + 1],
            [r, c, (d + 1) % 4, g + 1],
        ];
        for (const [nr, nc, nd, ng] of successors) {
            const forward = nd === d;
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || obstacles.has(`${nr},${nc}`)) {
                if (forward) {
                    blocked += 1;
                    yield snap(
                        `Forward from (${r}, ${c}) heading ${ARROWS[d]} leaves the grid or hits an obstacle: skip.`,
                        3,
                        `${r},${c}`,
                        d,
                        { g },
                    );
                }
                continue;
            }
            const nextKey = key(nr, nc, nd);
            if (ng < (gScore.get(nextKey) ?? Infinity)) {
                gScore.set(nextKey, ng);
                parent.set(nextKey, bestKey);
                open.add(nextKey);
                yield snap(
                    `Relax (${nr}, ${nc}) heading ${ARROWS[nd]} to g ${ng}.`,
                    4,
                    `${nr},${nc}`,
                    nd,
                    { g: ng },
                );
            }
        }
    }

    if (goalKey === null) {
        yield snap(`Open set is empty and the goal was never reached.`, 5, null, 0);
        yield snap(`Done: no path exists from the start to the goal.`, 6, null, 0, { cost: -1 });
        return;
    }

    let cursor: string | undefined = goalKey;
    while (cursor !== undefined) {
        const [r, c] = parse(cursor);
        pathCells.add(`${r},${c}`);
        cursor = parent.get(cursor);
    }
    const cost = gScore.get(goalKey) ?? 0;
    yield snap(`Goal reached with cost ${cost}: reconstruct the path through the parent links.`, 5, `${goalR},${goalC}`, 0, { cost });
    yield snap(
        `Done: cheapest heading-aware path costs ${cost} over ${pathCells.size} cell(s).`,
        6,
        null,
        0,
        { cost },
    );
}

const module: AlgorithmModule = {
    id: "state-lattice-planner",
    name: "State Lattice Planner",
    category: "shortest-path",
    complexity: { time: "O(S²)", space: "O(S)" },
    defaultInput: {
        rows: 5,
        cols: 5,
        obstacles: [
            [1, 1],
            [2, 1],
            [3, 1],
        ],
        start: [1, 0],
        goal: [1, 4],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize: state is (cell, heading); open set holds the start",
        "pop the open state with the smallest f = g + h",
        "expand the motion primitives: move forward or turn in place",
        "skip a successor that hits an obstacle or leaves the grid",
        "relax the successor if the new cost is smaller than its best",
        "repeat until the goal cell is popped or the open set is empty",
        "done: report the cheapest heading for the goal cell",
    ],
    education: {
        intuition:
            "A car cannot move sideways, so a shortest path for something with a heading is not just a shortest path on cells. The state lattice makes the heading part of the state: each cell appears once per direction, and legal moves are forward and turning in place. A* then finds the cheapest sequence of moves, and the parent links reconstruct a path that a vehicle could actually drive.",
        invariants: [
            "Every state in the open set has a g value equal to the cost of some path from the start.",
            "Popped states have the smallest f among the open states, and h never overestimates.",
            "A cell's recorded heading is the heading of the cheapest state popped for that cell.",
        ],
        correctness:
            "The heuristic is the Manhattan distance to the goal, which never exceeds the true cost because each forward move changes the distance by at most one and turns do not change it. With an admissible heuristic, A* pops the goal with the optimal g value: any better path would have left a state on the optimal route with a smaller f in the open set. The parent links therefore reconstruct an optimal heading-aware path, and when the open set empties without reaching the goal, no path exists because A* exhausted every reachable state.",
        complexityRationale:
            "There are S = rows·cols·4 states, each with three successors. The open set is scanned linearly on every pop and each state is popped at most once, so the search costs O(S²) time in the worst case. Distances, parents, and the open set hold O(S) entries.",
        uses: [
            "Parking and lane-change planning for car-like robots",
            "Warehouse robots that must align with aisles",
            "Teaching how heading turns a grid into a state graph",
        ],
        references: [
            "Pivtoraiko, Knepper, and Kelly, Differentially Constrained Mobile Robot Motion Planning in State Lattices, Journal of Field Robotics (2009)",
            "Hart, Nilsson, and Raphael, A Formal Basis for the Heuristic Determination of Minimum Cost Paths (1968)",
        ],
        workedExample:
            "On the 5×5 grid with a wall at column 1 rows 1-3, the start (1,0) faces right into the wall. The first forward move is rejected, so the planner turns and drives around the wall, paying one extra step per turn. The final cost equals the length of the path plus the turns it makes.",
    },
};

export default module;
