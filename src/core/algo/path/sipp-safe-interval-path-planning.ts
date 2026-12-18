/**
 * sipp-safe-interval-path-planning.ts – SIPP for Moving Obstacles
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Safe Interval Path Planning (SIPP) is A* on a grid whose cells are blocked
 * only during certain time windows. Instead of a state per (cell, time), which
 * explodes with the time horizon, SIPP compresses each cell into maximal
 * *safe intervals*: time ranges during which the cell is free. A search state
 * is (cell, safe interval), and its cost is the earliest arrival time inside
 * that interval. Arriving earlier within the same interval always dominates,
 * so the state space stays small even for long horizons.
 *
 * Waiting is allowed. A move takes one time step; if the neighbor's next safe
 * interval opens later, the agent waits in its current cell, which is legal
 * only while the current safe interval has not ended.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S log S) with S the number of (cell, interval) states, plus H
 *          steps of interval construction
 *   Space: O(S)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Blocked cells are RED (error).
 *   - The expanded state is YELLOW (comparing); its frontier is PURPLE (visited).
 *   - Closed cells are GREEN (sorted); the final path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Optimal for earliest arrival when the heuristic is admissible.
 *   - The interval representation is what makes long horizons affordable.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Obstacle {
    r: number;
    c: number;
    from: number;
    to: number;
}

interface SiState {
    r: number;
    c: number;
    interval: number;
    t: number;
}

/**
 * The SIPP generator.
 *
 * @param input `{ rows, cols, start, goal, obstacles }` with inclusive blocked
 *        time windows.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            rows?: number;
            cols?: number;
            start?: [number, number];
            goal?: [number, number];
            obstacles?: Obstacle[];
        } | null) ?? {};
    const pairOf = (value: unknown, fallback: [number, number]): [number, number] => {
        if (!Array.isArray(value)) return fallback;
        const r = Number(value[0]);
        const c = Number(value[1]);
        return [Number.isFinite(r) ? r : fallback[0], Number.isFinite(c) ? c : fallback[1]];
    };
    const rows = Math.max(0, Math.floor(task.rows ?? 4));
    const cols = Math.max(0, Math.floor(task.cols ?? 4));
    const start: [number, number] = pairOf(task.start, [0, 0]);
    const goal: [number, number] = pairOf(task.goal, [3, 3]);
    const obstacles: Obstacle[] = task.obstacles ?? [
        { r: 1, c: 1, from: 1, to: 3 },
        { r: 1, c: 2, from: 0, to: 1 },
        { r: 2, c: 2, from: 2, to: 4 },
        { r: 2, c: 1, from: 3, to: 5 },
    ];

    const key = (r: number, c: number): string => `${r},${c}`;
    const blocked = new Map<string, Array<[number, number]>>();
    for (const obstacle of obstacles) {
        const list = blocked.get(key(obstacle.r, obstacle.c)) ?? [];
        list.push([obstacle.from, obstacle.to]);
        blocked.set(key(obstacle.r, obstacle.c), list);
    }

    const safeIntervals = new Map<string, Array<[number, number]>>();
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const windows = [...(blocked.get(key(r, c)) ?? [])].sort((a, b) => a[0] - b[0]);
            const result: Array<[number, number]> = [];
            let cursor = 0;
            for (const [from, to] of windows) {
                if (from > cursor) {
                    result.push([cursor, from - 1]);
                }
                cursor = Math.max(cursor, to + 1);
            }
            result.push([cursor, Infinity]);
            safeIntervals.set(key(r, c), result);
        }
    }

    const intervalText = (r: number, c: number): string =>
        (safeIntervals.get(key(r, c)) ?? [])
            .map(([from, to]) => `${from}-${to === Infinity ? "∞" : to}`)
            .join(" | ");

    const heuristic = (r: number, c: number): number =>
        Math.abs(r - goal[0]) + Math.abs(c - goal[1]);

    const closed = new Set<string>();
    const gScore = new Map<string, number>();
    const parent = new Map<string, string | null>();
    const stateOf = new Map<string, SiState>();
    const open: string[] = [];
    const priority = new Map<string, number>();

    const intervalIndexAt = (r: number, c: number, time: number): number => {
        const list = safeIntervals.get(key(r, c)) ?? [];
        for (let i = 0; i < list.length; i += 1) {
            const [from, to] = list[i] as [number, number];
            if (time >= from && time <= to) {
                return i;
            }
        }
        return -1;
    };

    const startInterval = intervalIndexAt(start[0], start[1], 0);
    const startKey = `${start[0]},${start[1]},${startInterval}`;
    gScore.set(startKey, 0);
    parent.set(startKey, null);
    stateOf.set(startKey, { r: start[0], c: start[1], interval: startInterval, t: 0 });
    open.push(startKey);
    priority.set(startKey, heuristic(start[0], start[1]));

    let step = 0;
    const makeCells = (
        current: string | null,
        reachedGoal: boolean,
        pathCells: Set<string>,
    ): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const id = key(r, c);
                const isBlocked = (blocked.get(id)?.length ?? 0) > 0;
                let state: EntityState = "unvisited";
                if (isBlocked) {
                    state = "error";
                }
                if (
                    open.some(
                        (openKey) => stateOf.get(openKey)?.r === r && stateOf.get(openKey)?.c === c,
                    )
                ) {
                    state = "visited";
                }
                if (
                    closed.has(id) ||
                    [...closed].some((closedKey) => closedKey.startsWith(`${r},${c},`))
                ) {
                    state = "sorted";
                }
                if (pathCells.has(id)) {
                    state = "path";
                }
                if (reachedGoal && r === goal[0] && c === goal[1]) {
                    state = "path";
                }
                if (
                    current !== null &&
                    stateOf.get(current)?.r === r &&
                    stateOf.get(current)?.c === c
                ) {
                    state = "comparing";
                }
                if (r === start[0] && c === start[1]) {
                    state = state === "unvisited" ? "active" : state;
                }
                cells.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: `${r},${c}`,
                    value: isBlocked ? "blocked" : "free",
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c, safe: intervalText(r, c) },
                });
            }
        }
        return cells;
    };

    const frame = (
        line: number,
        description: string,
        current: string | null,
        meta: Record<string, number | string | boolean>,
        reachedGoal = false,
        pathCells = new Set<string>(),
    ): VisualFrame => {
        const snapshot: VisualFrame = {
            stepNumber: step,
            entities: makeCells(current, reachedGoal, pathCells),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
        step += 1;
        return snapshot;
    };

    yield frame(
        0,
        `SIPP on a ${rows}×${cols} grid from (${start[0]},${start[1]}) to (${goal[0]},${goal[1]}) – ${obstacles.length} moving obstacle window(s).`,
        null,
        { rows, cols, obstacles: obstacles.length },
    );

    yield frame(
        1,
        `Pushed the start state (${start[0]},${start[1]}) in interval ${intervalText(start[0], start[1])} at time 0 with f = ${heuristic(start[0], start[1])}.`,
        startKey,
        { g: 0, h: heuristic(start[0], start[1]), open: open.length },
    );

    const directions: Array<[number, number]> = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
    ];

    let arrived = false;
    let goalKey: string | null = null;

    while (open.length > 0) {
        open.sort((a, b) => {
            const fa = (gScore.get(a) ?? 0) + (priority.get(a) ?? 0);
            const fb = (gScore.get(b) ?? 0) + (priority.get(b) ?? 0);
            if (fa !== fb) {
                return fa - fb;
            }
            if ((gScore.get(a) ?? 0) !== (gScore.get(b) ?? 0)) {
                return (gScore.get(b) ?? 0) - (gScore.get(a) ?? 0);
            }
            return a.localeCompare(b);
        });
        const currentKey = open.shift() as string;
        if (closed.has(currentKey)) {
            continue;
        }
        closed.add(currentKey);
        const current = stateOf.get(currentKey) as SiState;
        yield frame(
            2,
            `Expanded (${current.r},${current.c}) interval ${current.interval} at time ${current.t} – f = ${current.t + heuristic(current.r, current.c)}.`,
            currentKey,
            { g: current.t, h: heuristic(current.r, current.c), open: open.length },
        );

        if (current.r === goal[0] && current.c === goal[1]) {
            arrived = true;
            goalKey = currentKey;
            const pathCells = new Set<string>();
            let cursor: string | null = currentKey;
            const timeline: string[] = [];
            while (cursor !== null) {
                const state = stateOf.get(cursor);
                if (state) {
                    pathCells.add(key(state.r, state.c));
                    timeline.push(`${state.r},${state.c}@${state.t}`);
                }
                cursor = parent.get(cursor) ?? null;
            }
            timeline.reverse();
            yield frame(
                3,
                `Reached the goal at time ${current.t} – reconstruct the path.`,
                currentKey,
                { arrival: current.t, timeline: timeline.join(" → ") },
                true,
                pathCells,
            );
            break;
        }

        yield frame(
            4,
            `Examining neighbors of (${current.r},${current.c}) for the earliest reachable safe interval after time ${current.t}.`,
            currentKey,
            { g: current.t, open: open.length },
        );

        for (const [dr, dc] of directions) {
            const nr = current.r + dr;
            const nc = current.c + dc;
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) {
                continue;
            }
            const list = safeIntervals.get(key(nr, nc)) ?? [];
            let chosen: { index: number; arrival: number } | null = null;
            for (let i = 0; i < list.length; i += 1) {
                const [from, to] = list[i] as [number, number];
                const earliest = current.t + 1;
                const arrival = Math.max(earliest, from);
                if (
                    arrival - 1 <=
                        (safeIntervals.get(key(current.r, current.c))?.[current.interval]?.[1] ??
                            Infinity) &&
                    arrival <= to
                ) {
                    chosen = { index: i, arrival };
                    break;
                }
            }

            if (!chosen) {
                yield frame(
                    5,
                    `Neighbor (${nr},${nc}) has no safe interval reachable from time ${current.t} – skipped.`,
                    currentKey,
                    { neighbor: `${nr},${nc}`, arrival: "none" },
                );
                continue;
            }

            const neighborKey = `${nr},${nc},${chosen.index}`;
            const previous = gScore.get(neighborKey) ?? Infinity;
            yield frame(
                5,
                `Neighbor (${nr},${nc}) interval ${chosen.index}: arrival ${chosen.arrival}${chosen.arrival > current.t + 1 ? " (waited for the interval to open)" : ""}.`,
                currentKey,
                {
                    neighbor: `${nr},${nc}`,
                    arrival: chosen.arrival,
                    previous: previous === Infinity ? "∞" : previous,
                },
            );

            if (chosen.arrival < previous) {
                gScore.set(neighborKey, chosen.arrival);
                parent.set(neighborKey, currentKey);
                stateOf.set(neighborKey, {
                    r: nr,
                    c: nc,
                    interval: chosen.index,
                    t: chosen.arrival,
                });
                priority.set(neighborKey, heuristic(nr, nc));
                open.push(neighborKey);
                yield frame(
                    6,
                    `Improved (${nr},${nc}) to arrival ${chosen.arrival} with f = ${chosen.arrival + heuristic(nr, nc)} – pushed.`,
                    currentKey,
                    { neighbor: `${nr},${nc}`, g: chosen.arrival, open: open.length },
                );
            }
        }
    }

    if (arrived && goalKey !== null) {
        const goalState = stateOf.get(goalKey) as SiState;
        yield frame(
            7,
            `Done – earliest arrival at the goal is ${goalState.t} time step(s).`,
            goalKey,
            { arrival: goalState.t },
            true,
        );
    } else {
        yield frame(7, "Done – the goal is unreachable within the safe intervals.", null, {
            arrival: "none",
        });
    }
}

/** The SIPP module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "With moving obstacles, a cell is not simply free or blocked: it is free during time intervals. Collapse each cell into its maximal free intervals and search over (cell, interval) states. Arriving earlier inside the same interval is always better, so one earliest arrival per state is enough.",
        invariants: [
            "Each safe interval is maximal: the cell is free for every time inside it.",
            "The recorded arrival for a state is the earliest known time in that interval.",
            "The priority of a state is arrival + Manhattan distance, an admissible estimate.",
        ],
        correctness:
            "Any collision-free trajectory can be shifted to one that moves or waits and whose cell-time pairs stay inside safe intervals. Mapping each visit to its interval gives a path in the state graph whose cost equals the arrival time. A* with an admissible heuristic explores states in nondecreasing f, so the first goal state popped has the minimum arrival time.",
        complexityRationale:
            "There are at most one state per (cell, interval) pair, so the search touches S states with a heap-like selection cost O(S log S). Building the intervals scans the obstacle windows once. The horizon never appears in the state count, which is SIPP's advantage over time-expanded search.",
        uses: [
            "Robot navigation among moving people or vehicles",
            "Multi-agent path finding with dynamic obstacles",
            "Game AI for units with scheduled hazards",
        ],
        references: [
            'Phillips and Likhachev, "SIPP: Safe Interval Path Planning for Dynamic Environments", ICRA 2011',
            'Narayanan, Phillips, Likhachev, "Anytime Safe Interval Path Planning for Dynamic Environments", IROS 2012',
        ],
        workedExample:
            "If cell (1,1) is blocked during times 1–3, its safe intervals are [0,0] and [4,∞). An agent arriving at time 2 waits until time 4 and enters the second interval, instead of storing one state per arrival time.",
    },
    id: "sipp-safe-interval-path-planning",
    name: "SIPP (Safe Interval Path Planning)",
    category: "shortest-path",
    complexity: { time: "O(S log S)", space: "O(S)" },
    defaultInput: {
        rows: 4,
        cols: 4,
        start: [0, 0],
        goal: [3, 3],
        obstacles: [
            { r: 1, c: 1, from: 1, to: 3 },
            { r: 1, c: 2, from: 0, to: 1 },
            { r: 2, c: 2, from: 2, to: 4 },
            { r: 2, c: 1, from: 3, to: 5 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "build maximal safe time intervals for every cell",
        "push the start state (cell, interval, arrival 0) into the open list",
        "while open is not empty: pop the state with smallest f = g + h",
        "if the cell is the goal: reconstruct and report the arrival time",
        "for each neighbor: scan its safe intervals in time order",
        "arrival ← max(g + 1, interval start); skip if past interval end",
        "if arrival improves the neighbor state: update and push it",
        "done: the earliest arrival at the goal is optimal",
    ],
};

export default module;
