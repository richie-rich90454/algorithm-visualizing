/**
 * pibt-mapf.ts - PIBT Multi-Agent Path Finding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Priority Inheritance with Backtracking (PIBT) routes many agents on a grid
 * in one time step. Agents are planned in priority order, where priority is
 * higher for agents closer to their goal. An agent tries the neighbor that
 * most reduces its distance to the goal. If that cell is occupied, it asks the
 * occupant to move first, passing its priority down; the occupant yields only
 * when the request is stronger. Target cells are reserved so two agents never
 * enter the same cell, and swaps are refused. The result is a fast,
 * decentralized one-step planner that is the low-level component of LaCAM.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k × a) per time step for k agents and a attempted moves
 *   Space: O(k + grid size)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid cells show blocked cells and agent positions.
 *   - The agent being planned is YELLOW (comparing).
 *   - Agents standing on their goals are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Reservations make vertex collisions impossible.
 *   - Priorities are inherited during a recursive move request.
 *   - PIBT is not complete by itself, but it is fast and deadlock-aware.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type Cell = [number, number];
interface AgentInput {
    start: Cell;
    goal: Cell;
}

/**
 * The PIBT generator.
 *
 * @param input `{ width, height, blocked, agents, maxSteps }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            width?: number;
            height?: number;
            blocked?: Cell[];
            agents?: AgentInput[];
            maxSteps?: number;
        } | null) ?? {};
    const width = task.width ?? 5;
    const height = task.height ?? 5;
    const blocked: Cell[] = task.blocked ?? [];
    const agentInputs: AgentInput[] = task.agents ?? [
        { start: [0, 0], goal: [4, 0] },
        { start: [4, 4], goal: [0, 4] },
        { start: [2, 2], goal: [2, 4] },
    ];
    const maxSteps = task.maxSteps ?? 40;

    const key = ([x, y]: Cell): string => `${x},${y}`;
    const blockedSet = new Set(blocked.map(key));
    const pos: Cell[] = agentInputs.map((agent) => [...agent.start] as Cell);
    const goal: Cell[] = agentInputs.map((agent) => [...agent.goal] as Cell);
    const names = agentInputs.map((_, index) => String.fromCharCode(65 + index));

    const h = (agent: number, cell: Cell): number =>
        Math.abs(cell[0] - (goal[agent]?.[0] ?? 0)) + Math.abs(cell[1] - (goal[agent]?.[1] ?? 0));
    const rank = (agent: number): number => -h(agent, pos[agent] as Cell);

    let time = 0;
    let step = 0;
    let activeAgent: number | null = null;
    let solved = false;

    const frame = (
        line: number,
        description: string,
        options: { applied?: boolean } = {},
    ): VisualFrame => {
        const owner = new Map<string, number>();
        pos.forEach((cell, agent) => owner.set(key(cell), agent));
        const entities: VisualEntity[] = [];
        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
                const cell: Cell = [x, y];
                const k = key(cell);
                const agent = owner.get(k);
                const isBlocked = blockedSet.has(k);
                const atGoal = agent !== undefined && h(agent, cell) === 0;
                entities.push({
                    id: `c-${x}-${y}`,
                    type: "cell" as const,
                    label: isBlocked ? "#" : agent === undefined ? "" : (names[agent] as string),
                    value: isBlocked ? "#" : agent === undefined ? "." : (names[agent] as string),
                    state: isBlocked
                        ? ("error" as const)
                        : agent === activeAgent
                          ? ("comparing" as const)
                          : agent !== undefined
                            ? atGoal
                                ? ("sorted" as const)
                                : ("active" as const)
                            : ("unvisited" as const),
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: y, col: x, blocked: isBlocked },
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
                time,
                applied: options.applied ?? false,
                solved,
                positions: pos.map((cell) => key(cell)).join("|"),
            },
        };
    };

    yield frame(0, `${names.length} agents on a ${width}x${height} grid - priorities come from distance to goal.`);
    step += 1;

    while (time < maxSteps) {
        time += 1;
        yield frame(1, `Time step ${time}: plan moves in priority order.`);
        step += 1;

        const occ = new Map<string, number>();
        pos.forEach((cell, agent) => occ.set(key(cell), agent));
        const next = new Map<number, string>();
        const nextOwner = new Map<string, number>();
        const events: Array<{ line: number; text: string }> = [];

        const assign = (agent: number, cell: Cell): void => {
            next.set(agent, key(cell));
            nextOwner.set(key(cell), agent);
            events.push({ line: 5, text: `${names[agent]} reserves ${key(cell)}.` });
        };

        const plan = (agent: number, inherited: number, visiting: Set<number>): boolean => {
            if (next.has(agent)) {
                return true;
            }
            if (visiting.has(agent)) {
                return false;
            }
            visiting.add(agent);
            const cur = pos[agent] as Cell;
            events.push({
                line: 2,
                text: `${names[agent]} looks for a move from ${key(cur)} (h = ${h(agent, cur)}).`,
            });

            const candidates: Cell[] = [cur];
            for (const [dx, dy] of [
                [0, -1],
                [1, 0],
                [0, 1],
                [-1, 0],
            ] as Cell[]) {
                const cell: Cell = [cur[0] + dx, cur[1] + dy];
                if (cell[0] < 0 || cell[0] >= width || cell[1] < 0 || cell[1] >= height) {
                    continue;
                }
                if (blockedSet.has(key(cell))) {
                    continue;
                }
                candidates.push(cell);
            }
            candidates.sort((p, q) => {
                const hp = h(agent, p);
                const hq = h(agent, q);
                if (hp !== hq) {
                    return hp - hq;
                }
                const stayP = p[0] === cur[0] && p[1] === cur[1] ? 1 : 0;
                const stayQ = q[0] === cur[0] && q[1] === cur[1] ? 1 : 0;
                if (stayP !== stayQ) {
                    return stayP - stayQ;
                }
                return p[1] - q[1] || p[0] - q[0];
            });

            const myKey = key(cur);
            for (const cell of candidates) {
                const k = key(cell);
                const owner = occ.get(k);
                if (owner === undefined) {
                    if (!nextOwner.has(k)) {
                        assign(agent, cell);
                        return true;
                    }
                    continue;
                }
                if (owner === agent) {
                    if (!nextOwner.has(k)) {
                        assign(agent, cell);
                        return true;
                    }
                    continue;
                }
                if (next.has(owner)) {
                    if (next.get(owner) !== myKey && !nextOwner.has(k)) {
                        assign(agent, cell);
                        return true;
                    }
                    continue;
                }
                if (inherited > rank(owner)) {
                    events.push({
                        line: 3,
                        text: `${names[agent]} asks ${names[owner]} to leave ${k}.`,
                    });
                    if (plan(owner, inherited, visiting)) {
                        events.push({
                            line: 4,
                            text: `${names[owner]} yields and plans a move.`,
                        });
                        if (next.get(owner) !== myKey && !nextOwner.has(k)) {
                            assign(agent, cell);
                            return true;
                        }
                    } else {
                        events.push({
                            line: 4,
                            text: `${names[owner]} cannot yield from ${k}.`,
                        });
                    }
                } else {
                    events.push({
                        line: 3,
                        text: `${names[agent]} would need ${k}, but ${names[owner]} has higher priority.`,
                    });
                    events.push({
                        line: 4,
                        text: `${names[owner]} keeps ${k}; ${names[agent]} tries another cell.`,
                    });
                }
            }

            if (!nextOwner.has(myKey)) {
                assign(agent, cur);
                return true;
            }
            return false;
        };

        const order = agentInputs
            .map((_, agent) => agent)
            .sort((a, b) => rank(b) - rank(a) || a - b);
        for (const agent of order) {
            activeAgent = agent;
            plan(agent, rank(agent), new Set<number>());
            for (const event of events.splice(0)) {
                yield frame(event.line, event.text);
                step += 1;
            }
        }
        activeAgent = null;

        // Apply the reserved moves. Reservations make targets unique and the
        // swap check inside plan keeps agents from crossing edges.
        const targets: Cell[] = agentInputs.map((_, agent) => {
            const target = next.get(agent) ?? key(pos[agent] as Cell);
            const [x, y] = target.split(",").map(Number);
            return [x ?? 0, y ?? 0];
        });
        for (let agent = 0; agent < targets.length; agent += 1) {
            pos[agent] = targets[agent] as Cell;
        }

        solved = pos.every((cell, agent) => key(cell) === key(goal[agent] as Cell));
        yield frame(6, `Apply ${names.length} move(s); positions ${pos.map((cell) => key(cell)).join(" ")}.`, {
            applied: true,
        });
        step += 1;

        if (solved) {
            break;
        }
    }

    yield frame(
        7,
        solved
            ? `Every agent reached its goal after ${time} time step(s).`
            : `Stopped after ${time} time step(s) without a complete solution.`,
    );
}

/** The PIBT module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Plan all agents for one time step, one at a time, in priority order. An agent heads for the neighbor that shortens its distance to the goal. If that cell is taken, it recursively asks the occupant to move first, passing its priority along. The occupant cooperates only when the request is stronger. Reserving target cells prevents two agents from choosing the same cell.",
        invariants: [
            "Every reserved target cell belongs to exactly one agent.",
            "An agent's planned cell is adjacent to its current cell or is its current cell.",
            "A request is passed only to an occupant of lower priority.",
            "No two agents swap cells in the same time step.",
        ],
        correctness:
            "Reservations are checked before every assignment, so the simultaneous moves have distinct targets. The swap check refuses the case where two agents would exchange cells. Each recursive request descends to a lower-priority agent or stops at a visited one, so planning terminates. The resulting step is collision-free; PIBT repeats until all agents sit on their goals or the step limit is reached.",
        complexityRationale:
            "Each agent is planned at most once per time step, and a recursive request can only visit an agent once, so planning is O(k) calls with a constant number of neighbor attempts. The grid rendering and the position arrays use O(k + grid size) space.",
        uses: [
            "Crowd and warehouse robot coordination",
            "The low-level planner inside LaCAM",
            "Fast feasible MAPF solutions before optimal search",
        ],
        references: [
            "Okumura, Machida, D\u00e9fago, and Tamura, \"Priority Inheritance with Backtracking for Iterative Multi-agent Path Finding\", IJCAI 2019",
            "Okumura, \"LaCAM: Search-Based Algorithm for Quick Multi-Agent Pathfinding\", AAAI 2023",
        ],
        workedExample:
            "Agents A at (0,0) heading to (0,2), B at (0,1) heading to (3,1), and C at (4,4) heading to (0,4). A is closest to its goal and plans first. Its best cell is B's (0,1), so it asks B to move. B sidesteps to (1,1), A takes (0,1), and C advances left along the top row. Every reserved cell is distinct, so all moves apply at once.",
    },
    id: "pibt-mapf",
    name: "PIBT Multi-Agent Path Finding",
    category: "shortest-path",
    complexity: { time: "O(k) per step", space: "O(k + grid)" },
    defaultInput: {
        width: 5,
        height: 5,
        blocked: [],
        agents: [
            { start: [0, 0], goal: [0, 2] },
            { start: [0, 1], goal: [3, 1] },
            { start: [4, 4], goal: [0, 4] },
        ],
        maxSteps: 40,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize each agent's position and priority",
        "for each time step, plan moves in priority order",
        "an agent prefers the neighbor closest to its goal",
        "if the target is occupied, ask the occupant to move first",
        "the occupant yields only when the request has higher priority",
        "reserve target cells to prevent vertex collisions",
        "apply all reserved moves at once and advance time",
        "done: stop when every agent reaches its goal",
    ],
};

export default module;
