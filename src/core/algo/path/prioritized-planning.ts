/**
 * prioritized-planning.ts – Prioritized Multi-Agent Path Finding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Prioritized planning assigns a priority order to agents and plans them one
 * at a time. Each agent runs A* in a space-time graph while treating the paths
 * of already planned agents as moving obstacles: a cell is blocked at a time
 * step if a higher-priority agent occupies it, and an edge is blocked if the
 * two agents would swap endpoints in the same step. Committed paths are then
 * reserved for the agents planned later.
 *
 * The method is fast and complete for one agent, but not complete for the
 * whole team: a poor priority order can reserve a corridor and make a later
 * agent fail even though a joint solution exists.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k · |space-time| log |space-time|) for k agents
 *   Space: O(|space-time| + total path length)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid cells show obstacles (#), starts (S), and goals (G).
 *   - The path just committed is CYAN (path); earlier paths are GREEN (sorted).
 *   - The agent being planned is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every committed path is collision-free with all higher-priority paths.
 *   - Lower-priority agents can wait, so reservations extend past a path's end
 *     at its goal.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Cell = [number, number];

interface Agent {
    start: Cell;
    goal: Cell;
}

interface QueueItem {
    r: number;
    c: number;
    t: number;
    f: number;
    h: number;
}

function keyOf(r: number, c: number, t: number): string {
    return `${r},${c},${t}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            width?: number;
            height?: number;
            obstacles?: Cell[];
            agents?: Agent[];
        } | null) ?? {};
    const width = task.width ?? 5;
    const height = task.height ?? 5;
    const obstacles: Cell[] = task.obstacles ?? [
        [1, 1],
        [1, 2],
        [3, 3],
    ];
    const agents: Agent[] = task.agents ?? [
        { start: [0, 0], goal: [4, 4] },
        { start: [0, 4], goal: [4, 0] },
    ];
    const blocked = new Set(obstacles.map(([r, c]) => `${r},${c}`));
    const horizon = width * height * (agents.length + 1) * 2;

    const reservedCells = new Set<string>();
    const reservedMoves = new Set<string>();
    const paths: Cell[][] = [];
    const moves: Array<[number, number]> = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
        [0, 0],
    ];

    let step = 0;

    const gridEntities = (activeAgent: number, activePath: Cell[] | null): VisualEntity[] => {
        const onPath = new Map<string, EntityState>();
        paths.forEach((path, agent) => {
            path.forEach(([r, c]) => {
                onPath.set(`${r},${c}`, agent === paths.length - 1 ? "path" : "sorted");
            });
        });
        if (activePath) {
            for (const [r, c] of activePath) {
                onPath.set(`${r},${c}`, "path");
            }
        }
        const entities: VisualEntity[] = [];
        for (let r = 0; r < height; r += 1) {
            for (let c = 0; c < width; c += 1) {
                const agentStart = agents.findIndex((agent) => agent.start[0] === r && agent.start[1] === c);
                const agentGoal = agents.findIndex((agent) => agent.goal[0] === r && agent.goal[1] === c);
                let label = "";
                let state: EntityState = "unvisited";
                if (blocked.has(`${r},${c}`)) {
                    label = "#";
                    state = "error";
                } else if (agentStart >= 0) {
                    label = `S${agentStart}`;
                    state = agentStart === activeAgent ? "comparing" : "active";
                } else if (agentGoal >= 0) {
                    label = `G${agentGoal}`;
                    state = "sorted";
                }
                const pathState = onPath.get(`${r},${c}`);
                if (pathState && !blocked.has(`${r},${c}`) && agentStart < 0 && agentGoal < 0) {
                    state = pathState;
                }
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell",
                    label,
                    value: blocked.has(`${r},${c}`) ? 1 : 0,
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

    const pathEdges = (activeAgent: number): VisualEdge[] => {
        const edges: VisualEdge[] = [];
        paths.forEach((path, agent) => {
            for (let time = 0; time < path.length - 1; time += 1) {
                const [r, c] = path[time] as Cell;
                const [nr, nc] = path[time + 1] as Cell;
                edges.push({
                    id: `path-${agent}-${time}`,
                    sourceId: `cell-${r}-${c}`,
                    targetId: `cell-${nr}-${nc}`,
                    label: String(agent),
                    state: agent === activeAgent ? "path" : "sorted",
                    directed: true,
                });
            }
        });
        return edges;
    };

    const frame = (
        line: number,
        description: string,
        activeAgent = -1,
        activePath: Cell[] | null = null,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: gridEntities(activeAgent, activePath),
        edges: pathEdges(activeAgent),
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            agents: agents.length,
            planned: paths.length,
            makespan: paths.reduce((best, path) => Math.max(best, path.length - 1), 0),
            paths: paths
                .map((path, agent) => `${agent}:${path.map(([r, c]) => `${r},${c}`).join(" ")}`)
                .join(" | "),
            ...extra,
        },
    });

    yield frame(0, `Grid ${width}×${height} with ${obstacles.length} obstacles and ${agents.length} agents.`);

    const reserve = (path: Cell[], agent: number): void => {
        const goal = agents[agent]?.goal ?? [0, 0];
        path.forEach(([r, c], time) => {
            reservedCells.add(keyOf(r, c, time));
        });
        for (let time = path.length - 1; time <= horizon; time += 1) {
            reservedCells.add(keyOf(goal[0], goal[1], time));
        }
        for (let time = 0; time < path.length - 1; time += 1) {
            const [r, c] = path[time] as Cell;
            const [nr, nc] = path[time + 1] as Cell;
            reservedMoves.add(`${r},${c},${nr},${nc},${time}`);
        }
    };

    const planAgent = (agentIndex: number): Cell[] | null => {
        const agent = agents[agentIndex];
        if (!agent) {
            return null;
        }
        const [startR, startC] = agent.start;
        const [goalR, goalC] = agent.goal;
        const heap: QueueItem[] = [];
        const less = (a: QueueItem, b: QueueItem): boolean =>
            a.f < b.f ||
            (a.f === b.f &&
                (a.h < b.h ||
                    (a.h === b.h && keyOf(a.r, a.c, a.t) < keyOf(b.r, b.c, b.t))));
        const push = (item: QueueItem): void => {
            heap.push(item);
            let index = heap.length - 1;
            while (index > 0) {
                const parent = Math.floor((index - 1) / 2);
                const current = heap[index];
                const above = heap[parent];
                if (!current || !above || !less(current, above)) {
                    break;
                }
                heap[index] = above;
                heap[parent] = current;
                index = parent;
            }
        };
        const pop = (): QueueItem | undefined => {
            const top = heap[0];
            const last = heap.pop();
            if (last && heap.length > 0) {
                heap[0] = last;
                let index = 0;
                for (;;) {
                    const left = 2 * index + 1;
                    const right = 2 * index + 2;
                    let smallest = index;
                    const leftItem = heap[left];
                    const rightItem = heap[right];
                    const current = heap[index];
                    if (leftItem && current && less(leftItem, current)) {
                        smallest = left;
                    }
                    const smallestItem = heap[smallest];
                    if (rightItem && smallestItem && less(rightItem, smallestItem)) {
                        smallest = right;
                    }
                    if (smallest === index) {
                        break;
                    }
                    const a = heap[index];
                    const b = heap[smallest];
                    if (a && b) {
                        heap[index] = b;
                        heap[smallest] = a;
                    }
                    index = smallest;
                }
            }
            return top;
        };

        if (reservedCells.has(keyOf(startR, startC, 0))) {
            return null;
        }
        const startKey = keyOf(startR, startC, 0);
        const closed = new Set<string>();
        const parent = new Map<string, string>();
        const heuristic = Math.abs(startR - goalR) + Math.abs(startC - goalC);
        push({ r: startR, c: startC, t: 0, f: heuristic, h: heuristic });

        while (heap.length > 0) {
            const item = pop();
            if (!item) {
                break;
            }
            const key = keyOf(item.r, item.c, item.t);
            if (closed.has(key)) {
                continue;
            }
            closed.add(key);
            if (item.r === goalR && item.c === goalC) {
                const path: Cell[] = [];
                let cursor = key;
                for (;;) {
                    const [r = 0, c = 0] = cursor.split(",").map(Number);
                    path.push([r, c]);
                    const previous = parent.get(cursor);
                    if (!previous) {
                        break;
                    }
                    cursor = previous;
                }
                path.reverse();
                return path;
            }
            for (const [dr, dc] of moves) {
                const nr = item.r + dr;
                const nc = item.c + dc;
                const nt = item.t + 1;
                if (nr < 0 || nr >= height || nc < 0 || nc >= width) {
                    continue;
                }
                if (blocked.has(`${nr},${nc}`) || nt > horizon) {
                    continue;
                }
                if (reservedCells.has(keyOf(nr, nc, nt))) {
                    continue;
                }
                if (reservedMoves.has(`${nr},${nc},${item.r},${item.c},${item.t}`)) {
                    continue;
                }
                const nextKey = keyOf(nr, nc, nt);
                if (closed.has(nextKey)) {
                    continue;
                }
                parent.set(nextKey, key);
                const h = Math.abs(nr - goalR) + Math.abs(nc - goalC);
                push({ r: nr, c: nc, t: nt, f: nt + h, h });
            }
        }
        return null;
    };

    for (let agentIndex = 0; agentIndex < agents.length; agentIndex += 1) {
        yield frame(1, `Planning agent ${agentIndex} at priority ${agentIndex}.`, agentIndex);
        const path = planAgent(agentIndex);
        yield frame(
            2,
            `A* finished for agent ${agentIndex}: ${path ? `path of ${path.length - 1} step(s)` : "no path"}.`,
            agentIndex,
            path,
        );
        if (!path) {
            yield frame(3, `Agent ${agentIndex} has no collision-free path; stopping.`, agentIndex, null, {
                failed: agentIndex,
            });
            return;
        }
        yield frame(3, `Agent ${agentIndex} has a path; keeping it.`, agentIndex, path);
        paths.push(path);
        reserve(path, agentIndex);
        yield frame(4, `Committed agent ${agentIndex}'s path and reserved it for lower priorities.`, agentIndex, path);
    }

    yield frame(5, `All ${agents.length} agents planned; makespan ${paths.reduce((best, path) => Math.max(best, path.length - 1), 0)}.`);
}

const module: AlgorithmModule = {
    id: "prioritized-planning",
    name: "Prioritized Planning",
    category: "shortest-path",
    complexity: { time: "O(k · |space-time| log |space-time|)", space: "O(|space-time| + paths)" },
    defaultInput: {
        width: 5,
        height: 5,
        obstacles: [
            [1, 1],
            [1, 2],
            [3, 3],
        ],
        agents: [
            { start: [0, 0], goal: [4, 4] },
            { start: [0, 4], goal: [4, 0] },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "lay out the grid, obstacles, and agent start-goal pairs",
        "take agents in priority order",
        "plan the next agent with A*, avoiding reserved cells and edges",
        "if a path was found keep it, otherwise stop with a failure",
        "commit the path and reserve it for lower-priority agents",
        "done: every agent has a collision-free path",
    ],
    education: {
        intuition:
            "Planning agents together explodes the joint state space. Prioritized planning avoids that by fixing an order and letting each agent plan around the paths already committed. The result is fast and often good, but the order matters because an early agent can hog a narrow corridor.",
        invariants: [
            "Every committed path is free of vertex and edge conflicts with earlier paths.",
            "Reservations cover a path's cells at each time and its goal for all later times.",
            "A* explores each space-time state at most once because its heuristic is consistent.",
        ],
        correctness:
            "For a single agent, A* with the admissible Manhattan heuristic returns a shortest collision-free path in the space-time graph. By construction that path avoids every reserved cell and every reserved directed edge, so it does not collide with any higher-priority agent. Committing paths one at a time therefore yields a valid joint plan whenever every agent succeeds. The procedure may fail even when a joint plan exists, which is why it is called incomplete.",
        complexityRationale:
            "The space-time graph has at most W·H·T states for a horizon T, and A* expands each state once with O(1) neighbor checks, giving O(W·H·T log(W·H·T)) per agent. Reservations store O(total path length) entries. The horizon grows with the grid and the number of agents, so the bound is polynomial for a fixed team.",
        uses: [
            "Multi-robot coordination in warehouses and games",
            "Fast baselines before running optimal MAPF solvers",
            "Traffic simulation with right-of-way priorities",
        ],
        references: [
            "Erdmann and Lozano-Pérez, On Multiple Moving Objects, 1987",
            "Silver, Cooperative Pathfinding, AIIDE 2005",
            "Hart, Nilsson, and Raphael, A Formal Basis for the Heuristic Determination of Minimum Cost Paths, 1968",
        ],
        workedExample:
            "On a 5×5 grid, agent 0 travels from the top-left to the bottom-right and agent 1 from the top-right to the bottom-left. After agent 0's path is reserved, agent 1's A* treats those cells as blocked at the corresponding times and detours around them. The makespan is the longest committed path.",
    },
};

export default module;
