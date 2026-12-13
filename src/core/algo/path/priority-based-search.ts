/**
 * priority-based-search.ts – Priority-Based Search for multi-agent paths
 *
 * Prioritized planning is fast but can deadlock: the order in which agents are
 * planned decides the outcome. PBS keeps a tree of priority orders. It plans
 * the agents in one order, finds the first conflict between two planned
 * paths, and branches by putting either agent first. Orders that repeat are
 * discarded, and the cheapest conflict-free plan found is returned.
 *
 * Time:  O(branch^depth · (A·V·H)) with a bounded number of expansions
 * Space: O(A·H + orders)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Agent {
    start: [number, number];
    goal: [number, number];
}

interface Task {
    rows?: number;
    cols?: number;
    obstacles?: Array<[number, number]>;
    agents?: Agent[];
    horizon?: number;
}

type Cell = [number, number];
type Path = Cell[];

interface Conflict {
    a: number;
    b: number;
    time: number;
    kind: "vertex" | "edge";
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rows = Math.max(2, Math.floor(task.rows ?? 4));
    const cols = Math.max(2, Math.floor(task.cols ?? 4));
    const obstacleSpec: Array<[number, number]> = task.obstacles ?? [];
    const obstacles = new Set(
        obstacleSpec
            .filter(([r, c]) => r >= 0 && r < rows && c >= 0 && c < cols)
            .map(([r, c]) => `${r},${c}`),
    );
    const agents: Agent[] =
        task.agents && task.agents.length > 0
            ? task.agents.map((agent) => ({ start: agent.start, goal: agent.goal }))
            : [
                  { start: [0, 0], goal: [0, 2] },
                  { start: [0, 2], goal: [0, 0] },
              ];
    const horizon = Math.max(4, Math.floor(task.horizon ?? 12));
    const agentCount = agents.length;

    const inside = (r: number, c: number): boolean =>
        r >= 0 && r < rows && c >= 0 && c < cols && !obstacles.has(`${r},${c}`);
    const at = (path: Path, time: number): Cell => path[Math.min(time, path.length - 1)] as Cell;

    const plan = (agentIndex: number, higher: Map<number, Path>): Path | null => {
        const agent = agents[agentIndex] as Agent;
        const occupied = (time: number): Set<string> => {
            const set = new Set<string>();
            for (const path of higher.values()) {
                const [r, c] = at(path, time);
                set.add(`${r},${c}`);
            }
            return set;
        };
        const [sr, sc] = agent.start;
        const [gr, gc] = agent.goal;
        if (!inside(sr, sc) || !inside(gr, gc) || occupied(0).has(`${sr},${sc}`)) return null;
        const parent = new Map<string, string | null>();
        const startKey = `${sr},${sc},0`;
        parent.set(startKey, null);
        const queue: Array<[number, number, number]> = [[sr, sc, 0]];
        while (queue.length > 0) {
            const [r, c, time] = queue.shift() as [number, number, number];
            if (r === gr && c === gc) {
                const path: Path = [];
                let cursor: string | null = `${r},${c},${time}`;
                while (cursor !== null) {
                    const [rr, cc] = cursor.split(",").map(Number) as [number, number];
                    path.unshift([rr, cc]);
                    cursor = parent.get(cursor) ?? null;
                }
                return path;
            }
            if (time >= horizon) continue;
            const blockedNext = occupied(time + 1);
            for (const [nr, nc] of [
                [r, c],
                [r + 1, c],
                [r - 1, c],
                [r, c + 1],
                [r, c - 1],
            ] as Cell[]) {
                if (!inside(nr, nc) || blockedNext.has(`${nr},${nc}`)) continue;
                const key = `${nr},${nc},${time + 1}`;
                if (parent.has(key)) continue;
                parent.set(key, `${r},${c},${time}`);
                queue.push([nr, nc, time + 1]);
            }
        }
        return null;
    };

    const firstConflict = (paths: Path[]): Conflict | null => {
        const longest = Math.max(0, ...paths.map((path) => path.length));
        for (let time = 0; time < longest; time += 1) {
            for (let a = 0; a < paths.length; a += 1) {
                for (let b = a + 1; b < paths.length; b += 1) {
                    const pa = at(paths[a] as Path, time);
                    const pb = at(paths[b] as Path, time);
                    if (pa[0] === pb[0] && pa[1] === pb[1]) {
                        return { a, b, time, kind: "vertex" };
                    }
                }
            }
            for (let a = 0; a < paths.length; a += 1) {
                for (let b = a + 1; b < paths.length; b += 1) {
                    const a0 = at(paths[a] as Path, time);
                    const a1 = at(paths[a] as Path, time + 1);
                    const b0 = at(paths[b] as Path, time);
                    const b1 = at(paths[b] as Path, time + 1);
                    if (a0[0] === b1[0] && a0[1] === b1[1] && a1[0] === b0[0] && a1[1] === b0[1]) {
                        return { a, b, time, kind: "edge" };
                    }
                }
            }
        }
        return null;
    };

    const stack: number[][] = [Array.from({ length: agentCount }, (_, index) => index)];
    const seen = new Set<string>([stack[0]?.join(",") ?? ""]);
    let best: { cost: number; paths: Path[] } | null = null;
    let expansions = 0;
    let step = 0;
    const limit = 40;

    const tableCells = (
        paths: Array<Path | null>,
        conflict: Conflict | null,
        currentAgent: number,
        order: number[],
    ): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        const longest = Math.max(1, ...paths.map((path) => path?.length ?? 0));
        paths.forEach((path, agentIndex) => {
            if (!path) return;
            for (let time = 0; time < longest; time += 1) {
                const [r, c] = at(path, time);
                const inConflict =
                    conflict !== null &&
                    time === conflict.time &&
                    (agentIndex === conflict.a || agentIndex === conflict.b);
                let state: EntityState = "path";
                if (inConflict) state = "error";
                else if (agentIndex === currentAgent) state = "comparing";
                else if (time >= path.length - 1) state = "sorted";
                entities.push({
                    id: `agent-${agentIndex}-time-${time}`,
                    type: "cell" as const,
                    label: `${r},${c}`,
                    value: r * cols + c,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: agentIndex, col: time, agent: agentIndex, time },
                });
            }
        });
        entities.push({
            id: "priority-order",
            type: "cell" as const,
            label: `order ${order.join(" < ")}`,
            value: order.join(","),
            state: "highlight" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: agentCount, col: 0 },
        });
        return entities;
    };

    const snap = (
        description: string,
        line: number,
        paths: Array<Path | null>,
        conflict: Conflict | null,
        currentAgent: number,
        order: number[],
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: tableCells(paths, conflict, currentAgent, order),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid" as const,
            meta: {
                expansions,
                order: order.join(","),
                cost: best?.cost ?? -1,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    const initialOrder = stack[0] as number[];
    yield snap(
        `Priority-Based Search on ${rows}×${cols} with ${agentCount} agent(s); start with order ${initialOrder.join(" < ")}.`,
        0,
        [],
        null,
        -1,
        initialOrder,
    );

    while (stack.length > 0 && expansions < limit) {
        const order = stack.pop() as number[];
        expansions += 1;
        const orderFrame = snap(
            `Pop priority order ${order.join(" < ")} (expansion ${expansions}).`,
            1,
            [],
            null,
            -1,
            order,
        );
        yield orderFrame;

        const paths: Array<Path | null> = new Array(agentCount).fill(null);
        const higher = new Map<number, Path>();
        let failed = false;
        for (const agentIndex of order) {
            const path = plan(agentIndex, higher);
            paths[agentIndex] = path;
            const planned = snap(
                path
                    ? `Agent ${agentIndex} plans ${path.map(([r, c]) => `(${r},${c})`).join(" → ")} around higher-priority agents.`
                    : `Agent ${agentIndex} has no path that avoids the higher-priority agents.`,
                2,
                paths,
                null,
                agentIndex,
                order,
            );
            yield planned;
            if (!path) {
                failed = true;
                break;
            }
            higher.set(agentIndex, path);
        }
        if (failed) continue;

        const full = paths as Path[];
        const cost = full.reduce((sum, path) => sum + path.length - 1, 0);
        const conflict = firstConflict(full);
        if (conflict === null) {
            const improvement = best === null || cost < best.cost;
            if (improvement) best = { cost, paths: full };
            const success = snap(
                `No conflict: order ${order.join(" < ")} yields cost ${cost}${improvement ? " (new best)" : ""}.`,
                4,
                paths,
                null,
                -1,
                order,
                { solutionCost: cost },
            );
            yield success;
            continue;
        }

        const conflictFrame = snap(
            `First conflict is an ${conflict.kind} conflict between agents ${conflict.a} and ${conflict.b} at time ${conflict.time}.`,
            3,
            paths,
            conflict,
            -1,
            order,
        );
        yield conflictFrame;

        for (const [first, second] of [
            [conflict.a, conflict.b],
            [conflict.b, conflict.a],
        ] as Array<[number, number]>) {
            const position = Math.min(order.indexOf(first), order.indexOf(second));
            const nextOrder = order.filter((entry) => entry !== first && entry !== second);
            nextOrder.splice(position < 0 ? 0 : position, 0, first, second);
            const key = nextOrder.join(",");
            if (seen.has(key)) {
                yield snap(
                    `Order ${nextOrder.join(" < ")} was already explored: discard it.`,
                    6,
                    paths,
                    null,
                    -1,
                    order,
                );
                continue;
            }
            seen.add(key);
            stack.push(nextOrder);
            yield snap(
                `Branch: push order ${nextOrder.join(" < ")} so ${first} is planned before ${second}.`,
                5,
                paths,
                null,
                -1,
                order,
            );
        }
    }

    yield snap(
        `Priority tree exhausted after ${expansions} expansion(s).`,
        7,
        best?.paths ?? [],
        null,
        -1,
        stack[stack.length - 1] ?? [],
    );
    yield snap(
        best
            ? `Done: best conflict-free plan costs ${best.cost}.`
            : "Done: no conflict-free plan was found within the expansion limit.",
        8,
        best?.paths ?? [],
        null,
        -1,
        [],
        { bestCost: best?.cost ?? -1, solutionCost: best?.cost ?? -1, pathLengths: best?.paths.map((path) => path.length - 1).join(",") ?? "" },
    );
}

const module: AlgorithmModule = {
    id: "priority-based-search",
    name: "Priority-Based Search (Multi-Agent)",
    category: "shortest-path",
    complexity: { time: "O(branch^depth · A·V·H)", space: "O(A·H)" },
    defaultInput: {
        rows: 4,
        cols: 4,
        obstacles: [],
        agents: [
            { start: [0, 3], goal: [2, 0] },
            { start: [2, 3], goal: [1, 3] },
        ],
        horizon: 12,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the priority order and the best solution",
        "pop a priority order from the priority tree",
        "plan each agent in priority order, avoiding higher-priority paths",
        "check the planned paths for the first vertex or edge conflict",
        "if there is no conflict, record the solution cost and continue",
        "otherwise branch: put one agent before the other in two new orders",
        "discard an order that is already explored",
        "repeat while the priority tree has unexplored orders",
        "done: return the best conflict-free plan",
    ],
    education: {
        intuition:
            "Prioritized planning fixes an order and lets each agent dodge the ones planned before it. A bad order can leave a later agent trapped, so PBS treats the order itself as the search space: plan, look at the first conflict, and try both ways of ordering the two agents involved. The priority tree remembers which orders have been tried.",
        invariants: [
            "Every agent planned so far avoids the cells of all higher-priority agents at every time step.",
            "Each order appears in the priority tree at most once.",
            "The best cost only decreases when a conflict-free plan is recorded.",
        ],
        correctness:
            "The low-level planner returns a shortest space-time path that avoids all higher-priority paths, or reports failure. When no conflict remains, the concatenated paths are a valid solution, so the recorded cost is an achievable upper bound. Branching on a conflict is complete for the two-agent case: any conflict-free solution must order one of the two agents before the other, and both orders are pushed. With a bounded expansion limit the search may stop early; the returned plan is still the best valid one found, which the validity test checks.",
        complexityRationale:
            "A priority order is planned with A agents, each running a breadth-first search over V cells and H time steps, so one order costs O(A·V·H). The priority tree can hold up to O(2^A) distinct orders in the worst case, giving the exponential bound, and the expansion limit keeps the demo finite. Paths and the order stack use O(A·H) and O(2^A) space respectively.",
        uses: [
            "Coordinating warehouse robots and drone swarms",
            "Teaching conflict-driven search over priorities",
            "Fast anytime multi-agent planning where optimality is optional",
        ],
        references: [
            "Ma, Harabor, Stuckey, Li, and Koenig, Searching with Consistent Prioritization for Multi-Agent Path Finding (AAAI 2019)",
            "Silver, Cooperative Pathfinding (AIIDE 2005)",
            "Sharon, Stern, Felner, and Sturtevant, Conflict-Based Search for Optimal Multi-Agent Pathfinding (Artificial Intelligence 2015)",
        ],
        workedExample:
            "Agent 0 goes from (0,3) to (2,0) and agent 1 from (2,3) to (1,3) on a 4×4 grid. With order 0 < 1, agent 1 must dodge agent 0's route and the two paths still cross, so PBS branches. With order 1 < 0, agent 1 takes its single step to (1,3) first and agent 0 routes around that cell, giving a total cost of 6.",
    },
};

export default module;
