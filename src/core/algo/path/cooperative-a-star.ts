/**
 * cooperative-a-star.ts - Cooperative A* for Multi-Agent Path Finding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cooperative A* plans agents one at a time and treats earlier plans as moving
 * obstacles. For each agent it searches the space-time graph (row, column,
 * time) with A*, allowing a wait action and forbidding cells and directed
 * moves already reserved by another agent. The result is a complete, collision-
 * free joint plan, though not necessarily the cheapest one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(A * T * V * log(T * V)) for A agents and time horizon T
 *   Space: O(T * V) for the reservation tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Blocked cells are RED (error); reserved cells are PURPLE (visited).
 *   - The currently expanded state is YELLOW (comparing).
 *   - The reconstructed agent path is CYAN (path); goals are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Decoupled and fast, but the agent order changes the result.
 *   - A failed agent means this order cannot route everyone, not that no plan
 *     exists.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface Agent {
    id?: string;
    start: [number, number];
    goal: [number, number];
}

interface Task {
    rows?: number;
    cols?: number;
    blocked?: Array<[number, number]>;
    agents?: Agent[];
    maxTime?: number;
}

interface SearchNode {
    r: number;
    c: number;
    t: number;
    g: number;
    h: number;
    key: string;
    parent: string | null;
}

const MOVES: Array<[number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
];

/**
 * The cooperative A* generator.
 *
 * @param input `{ rows, cols, blocked, agents, maxTime }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rows = Math.max(1, Math.floor(task.rows ?? 5));
    const cols = Math.max(1, Math.floor(task.cols ?? 5));
    const blocked = new Set(
        (
            task.blocked ?? [
                [2, 1],
                [2, 2],
                [2, 3],
            ]
        ).map(([r, c]) => `${r},${c}`),
    );
    const agents: Agent[] = task.agents ?? [
        { id: "a1", start: [0, 0], goal: [4, 4] },
        { id: "a2", start: [4, 0], goal: [0, 4] },
    ];
    const maxTime = Math.max(1, Math.floor(task.maxTime ?? 40));

    const reservations = new Map<string, string>();
    const edgeReservations = new Map<string, string>();
    const paths: Array<Array<[number, number]>> = [];
    const costs: number[] = [];

    let step = 0;
    let currentAgent = "";
    let currentTime = 0;
    let expanded = 0;
    let activePath: Array<[number, number]> = [];
    let totalCost = 0;
    let success = true;

    const frame = (description: string, line: number): VisualFrame => {
        const reservedCells = new Set<string>();
        for (const key of reservations.keys()) {
            const cell = key.split("|")[1];
            if (cell) {
                reservedCells.add(cell);
            }
        }
        const pathCells = new Set(activePath.map(([r, c]) => `${r},${c}`));
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const key = `${r},${c}`;
                const isBlocked = blocked.has(key);
                const isPath = pathCells.has(key);
                const agent = agents.find((item) => item.id === currentAgent);
                const isGoal = agent ? agent.goal[0] === r && agent.goal[1] === c : false;
                const isStart = agent ? agent.start[0] === r && agent.start[1] === c : false;
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: isBlocked ? "#" : isPath ? "•" : "",
                    value: isBlocked ? 1 : 0,
                    state: isBlocked
                        ? "error"
                        : isPath
                          ? "path"
                          : reservedCells.has(key)
                            ? "visited"
                            : isGoal
                              ? "sorted"
                              : isStart
                                ? "highlight"
                                : "unvisited",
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
            meta: {
                rows,
                cols,
                time: currentTime,
                agent: currentAgent,
                expanded,
                totalCost,
            },
        };
    };

    yield frame("Reservation tables are empty; no agent has been planned yet.", 0);
    step += 1;

    for (let index = 0; index < agents.length && success; index += 1) {
        const agent = agents[index];
        if (!agent) {
            continue;
        }
        currentAgent = agent.id ?? `a${index + 1}`;
        expanded = 0;
        activePath = [];

        yield frame(
            `Plan ${currentAgent} from (${agent.start.join(",")}) to (${agent.goal.join(",")}).`,
            1,
        );
        step += 1;

        yield frame(`Run space-time A* for ${currentAgent}, respecting the reservation tables.`, 2);
        step += 1;

        const [sr, sc] = agent.start;
        const [gr, gc] = agent.goal;
        const heuristic = (r: number, c: number): number => Math.abs(r - gr) + Math.abs(c - gc);

        const startNode: SearchNode = {
            r: sr,
            c: sc,
            t: 0,
            g: 0,
            h: heuristic(sr, sc),
            key: `0|${sr},${sc}`,
            parent: null,
        };
        const open: SearchNode[] = [startNode];
        const nodes = new Map<string, SearchNode>([[startNode.key, startNode]]);
        const bestG = new Map<string, number>([[startNode.key, 0]]);
        const closed = new Set<string>();
        let goalKey: string | null = null;

        while (open.length > 0) {
            let bestIndex = 0;
            for (let i = 1; i < open.length; i += 1) {
                const a = open[i];
                const b = open[bestIndex];
                if (a && b && a.g + a.h < b.g + b.h) {
                    bestIndex = i;
                }
            }
            const node = open.splice(bestIndex, 1)[0];
            if (!node || closed.has(node.key)) {
                continue;
            }
            closed.add(node.key);
            currentTime = node.t;
            expanded += 1;

            if (node.r === gr && node.c === gc) {
                goalKey = node.key;
                yield frame(`${currentAgent} reached its goal at time ${node.t}.`, 4);
                step += 1;
                break;
            }

            yield frame(
                `Expand ${currentAgent} at (${node.r},${node.c}) time ${node.t}: g=${node.g}, h=${node.h}.`,
                3,
            );
            step += 1;

            const successors: Array<[number, number]> = [
                [node.r, node.c],
                ...MOVES.map(([dr, dc]) => [node.r + dr, node.c + dc] as [number, number]),
            ];
            for (const [nr, nc] of successors) {
                if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || blocked.has(`${nr},${nc}`)) {
                    continue;
                }
                const nt = node.t + 1;
                if (nt > maxTime) {
                    continue;
                }
                const isWait = nr === node.r && nc === node.c;
                if (
                    reservations.get(`${nt}|${nr},${nc}`) &&
                    reservations.get(`${nt}|${nr},${nc}`) !== currentAgent
                ) {
                    continue;
                }
                if (!isWait) {
                    const forward = edgeReservations.get(
                        `${node.t}|${node.r},${node.c}|${nr},${nc}`,
                    );
                    const backward = edgeReservations.get(
                        `${node.t}|${nr},${nc}|${node.r},${node.c}`,
                    );
                    if (
                        (forward && forward !== currentAgent) ||
                        (backward && backward !== currentAgent)
                    ) {
                        continue;
                    }
                }
                const key = `${nt}|${nr},${nc}`;
                if (closed.has(key)) {
                    continue;
                }
                const g = nt;
                if (g >= (bestG.get(key) ?? Infinity)) {
                    continue;
                }
                bestG.set(key, g);
                const next: SearchNode = {
                    r: nr,
                    c: nc,
                    t: nt,
                    g,
                    h: heuristic(nr, nc),
                    key,
                    parent: node.key,
                };
                nodes.set(key, next);
                open.push(next);
            }
        }

        if (!goalKey) {
            success = false;
            yield frame(`${currentAgent} cannot be routed through the current reservations.`, 7);
            step += 1;
            break;
        }

        const path: Array<[number, number]> = [];
        let cursor: string | null = goalKey;
        while (cursor !== null) {
            const node = nodes.get(cursor);
            if (!node) {
                break;
            }
            path.push([node.r, node.c]);
            cursor = node.parent;
        }
        path.reverse();
        activePath = path;
        paths.push(path);
        const cost = path.length - 1;
        costs.push(cost);

        yield frame(`Reserve ${currentAgent}'s path for times 0..${cost}.`, 5);
        step += 1;

        for (let t = 0; t < path.length; t += 1) {
            const [r, c] = path[t] as [number, number];
            reservations.set(`${t}|${r},${c}`, currentAgent);
        }
        // An agent parks at its goal, so hold that cell for every later time too.
        const [goalR, goalC] = path[path.length - 1] as [number, number];
        for (let t = path.length - 1; t <= maxTime; t += 1) {
            if (!reservations.has(`${t}|${goalR},${goalC}`)) {
                reservations.set(`${t}|${goalR},${goalC}`, currentAgent);
            }
        }
        for (let t = 0; t < path.length - 1; t += 1) {
            const [r, c] = path[t] as [number, number];
            const [nr, nc] = path[t + 1] as [number, number];
            if (r !== nr || c !== nc) {
                edgeReservations.set(`${t}|${r},${c}|${nr},${nc}`, currentAgent);
            }
        }
        totalCost += cost;

        yield frame(`${currentAgent} planned with ${cost} step(s); total cost ${totalCost}.`, 6);
        step += 1;
    }

    yield {
        ...frame(
            success
                ? `Done: all ${agents.length} agents routed with makespan ${Math.max(0, ...costs)}.`
                : "Done: planning stopped because an agent could not be routed.",
            7,
        ),
        meta: {
            rows,
            cols,
            time: currentTime,
            agent: currentAgent,
            expanded,
            totalCost,
            success,
            paths: paths.map((path) => path.map(([r, c]) => `${r},${c}`).join(">")),
            costs,
        },
    };
}

/** The cooperative A* module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Plan agents one by one in a space-time graph. Time is a third coordinate, so waiting is a legal move and a cell occupied at time five is free at time six. Earlier agents leave reservations behind, and later agents treat them as moving walls. This decoupling turns a joint search into a sequence of ordinary A* searches.",
        invariants: [
            "At most one agent is reserved in a cell at any time.",
            "No two agents traverse the same directed edge in opposite directions during the same step.",
            "Every reserved agent path starts at its start and ends at its goal.",
        ],
        correctness:
            "Each agent's A* returns a shortest path in the space-time graph that avoids all existing reservations. Adding its path to the tables keeps the joint plan conflict-free by construction. If the search exhausts the horizon, no path exists for that agent given the earlier plans, so this agent order fails; another order might still succeed.",
        complexityRationale:
            "The space-time graph has at most T * V states and five successors each. With a linear-scan frontier the per-agent search is O((T V)^2) worst case, or O(T V log(T V)) with a heap, and the reservation tables hold O(T V) entries.",
        uses: [
            "Warehouse and game unit routing",
            "Drone deconfliction with altitude-time layers",
            "A fast baseline before optimal multi-agent planners",
        ],
        references: [
            "Silver, Cooperative Pathfinding, AIIDE 2005",
            "Hart, Nilsson, and Raphael, A Formal Basis for the Heuristic Determination of Minimum Cost Paths, 1968",
        ],
        workedExample:
            "On a 5x5 grid with a wall across the middle and two agents swapping corners, the first agent reserves a shortest path. The second agent sees those cells at specific times, waits or detours around the wall, and completes a collision-free plan. The joint makespan may exceed the optimal joint plan because the order was fixed.",
    },
    id: "cooperative-a-star",
    name: "Cooperative A*",
    category: "shortest-path",
    complexity: { time: "O(A·T·V·log(T·V))", space: "O(T·V)" },
    defaultInput: {
        rows: 5,
        cols: 5,
        blocked: [
            [2, 1],
            [2, 2],
            [2, 3],
        ],
        agents: [
            { id: "a1", start: [0, 0], goal: [4, 4] },
            { id: "a2", start: [4, 0], goal: [0, 4] },
        ],
        maxTime: 40,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize empty cell and edge reservation tables",
        "for each agent in the chosen order:",
        "  run space-time A* from its start to its goal",
        "  expand the lowest f state, adding wait and move successors",
        "  when the goal is popped, reconstruct the agent path",
        "  reserve every cell and directed move on the path for its time",
        "  add the path cost to the total",
        "done: report the joint plan, or the first agent that cannot be routed",
    ],
};

export default module;
