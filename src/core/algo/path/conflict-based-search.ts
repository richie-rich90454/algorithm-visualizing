/**
 * conflict-based-search.ts – Conflict-Based Search (Multi-Agent Path Finding)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * CBS finds optimal collision-free paths for several agents at once by
 * splitting the problem in two levels:
 *
 *   - *Low level*: for one agent under a set of constraints, run space-time
 *     A* over (x, y, time), allowing waits.
 *   - *High level*: search a constraint tree. Each node holds one path per
 *     agent. If the paths collide, branch by forbidding the conflicting
 *     vertex or edge for one of the two agents and re-planning only that
 *     agent.
 *
 * The first goal node popped has the smallest sum of path costs, so CBS is
 * optimal for the sum-of-costs objective. Vertex conflicts (same cell at the
 * same time) and edge conflicts (swapping cells in one step) are both handled.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the number of agents in the worst case
 *   Space: O(agents · path length) per constraint-tree node
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Agent 0's route is CYAN (path), agent 1's route is ORANGE (visited).
 *   - A conflict cell is YELLOW (comparing).
 *   - Cells with no agent are blank grid nodes.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Optimal for sum of costs when the low level is optimal.
 *   - Complete: the constraint tree eventually separates every conflict.
 *   - Low-level A* is exact on the time-expanded graph of one agent.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

type Pos = [number, number];

interface Agent {
    start: Pos;
    goal: Pos;
}

interface Constraints {
    vertex: Set<string>;
    edge: Set<string>;
}

interface CtNode {
    constraints: Constraints[];
    paths: string[][];
    cost: number;
}

interface Conflict {
    agentA: number;
    agentB: number;
    time: number;
    kind: "vertex" | "edge";
    positionA: Pos;
    positionB: Pos;
    fromA: Pos;
    fromB: Pos;
}

const posKey = (p: Pos, t: number): string => `${p[0]},${p[1]},${t}`;
const edgeKey = (from: Pos, to: Pos, t: number): string =>
    `${from[0]},${from[1]}>${to[0]},${to[1]},${t}`;

function parsePos(text: string): Pos {
    const [x, y] = text.split(",").map(Number);
    return [x ?? 0, y ?? 0];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            size?: number;
            obstacles?: Array<[number, number]>;
            agents?: Agent[];
            maxNodes?: number;
            horizon?: number;
        } | null) ?? {};
    const size = Math.max(1, Math.min(10, Math.floor(task.size ?? 4)));
    const obstacles = task.obstacles ?? [];
    const agents: Agent[] = task.agents ?? [
        { start: [0, 0], goal: [3, 3] },
        { start: [3, 0], goal: [0, 3] },
    ];
    const maxNodes = task.maxNodes ?? 300;
    const horizon = task.horizon ?? 24;

    const blocked = new Set(obstacles.map(([x, y]) => `${x},${y}`));
    const free = (x: number, y: number): boolean =>
        x >= 0 && y >= 0 && x < size && y < size && !blocked.has(`${x},${y}`);
    const cells: string[] = [];
    for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
            if (free(x, y)) cells.push(`${x},${y}`);
        }
    }
    const nodes: VisualEntity[] = makeGraphNodes(cells);

    const directions: Array<[number, number]> = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [0, 0],
    ];

    const manhattan = (a: Pos, b: Pos): number => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

    /** Space-time A* for one agent under its constraints. */
    const lowLevel = (agent: Agent, constraints: Constraints): string[] | null => {
        const startKey = posKey(agent.start, 0);
        const g = new Map<string, number>([[startKey, 0]]);
        const parent = new Map<string, string | null>([[startKey, null]]);
        const statePos = new Map<string, { pos: Pos; t: number }>([
            [startKey, { pos: agent.start, t: 0 }],
        ]);
        const open: string[] = [startKey];
        const closed = new Set<string>();
        while (open.length > 0) {
            // Pop the smallest f = t + manhattan.
            let bestIndex = 0;
            let bestF = Infinity;
            open.forEach((key, index) => {
                const info = statePos.get(key);
                if (!info) return;
                const f = info.t + manhattan(info.pos, agent.goal);
                if (f < bestF) {
                    bestF = f;
                    bestIndex = index;
                }
            });
            const key = open.splice(bestIndex, 1)[0] as string;
            if (closed.has(key)) continue;
            closed.add(key);
            const info = statePos.get(key) as { pos: Pos; t: number };
            const { pos, t } = info;
            if (pos[0] === agent.goal[0] && pos[1] === agent.goal[1]) {
                const path: string[] = [];
                let cursor: string | null = key;
                while (cursor !== null) {
                    const p = statePos.get(cursor);
                    if (!p) break;
                    path.push(`${p.pos[0]},${p.pos[1]}`);
                    cursor = parent.get(cursor) ?? null;
                }
                return path.reverse();
            }
            if (t >= horizon) continue;
            for (const [dx, dy] of directions) {
                const next: Pos = [pos[0] + dx, pos[1] + dy];
                if (!free(next[0], next[1])) continue;
                if (constraints.vertex.has(posKey(next, t + 1))) continue;
                if (constraints.edge.has(edgeKey(pos, next, t))) continue;
                const nk = posKey(next, t + 1);
                const ng = t + 1;
                if (ng < (g.get(nk) ?? Infinity)) {
                    g.set(nk, ng);
                    parent.set(nk, key);
                    statePos.set(nk, { pos: next, t: t + 1 });
                    open.push(nk);
                }
            }
        }
        return null;
    };

    const at = (path: string[], t: number): Pos =>
        parsePos(path[Math.min(t, path.length - 1)] as string);

    const findConflict = (paths: string[][]): Conflict | null => {
        const length = Math.max(...paths.map((p) => p.length));
        for (let t = 0; t < length; t += 1) {
            for (let a = 0; a < paths.length; a += 1) {
                for (let b = a + 1; b < paths.length; b += 1) {
                    const pa = at(paths[a] as string[], t);
                    const pb = at(paths[b] as string[], t);
                    if (pa[0] === pb[0] && pa[1] === pb[1]) {
                        return {
                            agentA: a,
                            agentB: b,
                            time: t,
                            kind: "vertex",
                            positionA: pa,
                            positionB: pb,
                            fromA: pa,
                            fromB: pb,
                        };
                    }
                    const na = at(paths[a] as string[], t + 1);
                    const nb = at(paths[b] as string[], t + 1);
                    const aMoves = pa[0] !== na[0] || pa[1] !== na[1];
                    const bMoves = pb[0] !== nb[0] || pb[1] !== nb[1];
                    if (
                        aMoves &&
                        bMoves &&
                        pa[0] === nb[0] &&
                        pa[1] === nb[1] &&
                        na[0] === pb[0] &&
                        na[1] === pb[1]
                    ) {
                        return {
                            agentA: a,
                            agentB: b,
                            time: t,
                            kind: "edge",
                            positionA: na,
                            positionB: nb,
                            fromA: pa,
                            fromB: pb,
                        };
                    }
                }
            }
        }
        return null;
    };

    const emptyConstraints = (): Constraints => ({ vertex: new Set(), edge: new Set() });
    const cloneConstraints = (source: Constraints[]): Constraints[] =>
        source.map((c) => ({ vertex: new Set(c.vertex), edge: new Set(c.edge) }));

    const rootConstraints = agents.map(() => emptyConstraints());
    const rootPaths = agents.map((agent, index) => {
        const path = lowLevel(agent, rootConstraints[index] as Constraints);
        return path ?? [`${agent.start[0]},${agent.start[1]}`];
    });

    let step = 0;
    const snap = (
        description: string,
        line: number,
        paths: string[][],
        extra: Record<string, number | string | boolean> = {},
        conflict: Conflict | null = null,
    ): VisualFrame => {
        entities: {
            const copy: VisualEntity[] = nodes.map((n) => ({ ...n }));
            const conflictCell = conflict
                ? `${conflict.positionA[0]},${conflict.positionA[1]}`
                : "";
            for (const entity of copy) {
                const cell = entity.id.slice("node-".length);
                if (cell === conflictCell) {
                    entity.state = "comparing";
                    continue;
                }
                if (paths[0]?.includes(cell)) entity.state = "path";
                else if (paths[1]?.includes(cell)) entity.state = "visited";
                else entity.state = "unvisited";
            }
            const edges: VisualEdge[] = [];
            paths.forEach((path, agentIndex) => {
                for (let t = 0; t + 1 < path.length; t += 1) {
                    if (path[t] === path[t + 1]) continue;
                    edges.push({
                        id: `path-${agentIndex}-${t}`,
                        sourceId: `node-${path[t]}`,
                        targetId: `node-${path[t + 1]}`,
                        label: String(agentIndex),
                        state: agentIndex === 0 ? "path" : "active",
                        directed: true,
                    });
                }
            });
            const frame: VisualFrame = {
                stepNumber: step,
                entities: copy,
                edges,
                description,
                codeLineNumber: line,
                layout: "graph",
                meta: {
                    cost: paths.reduce((sum, p) => sum + Math.max(0, p.length - 1), 0),
                    agents: paths.length,
                    ...extra,
                },
            };
            step += 1;
            return frame;
        }
    };

    yield snap(
        `CBS with ${agents.length} agents on a ${size}×${size} grid: the root has no constraints.`,
        0,
        rootPaths,
    );

    const open: CtNode[] = [
        {
            constraints: rootConstraints,
            paths: rootPaths,
            cost: rootPaths.reduce((s, p) => s + Math.max(0, p.length - 1), 0),
        },
    ];
    let expanded = 0;
    let solution: CtNode | null = null;

    while (open.length > 0 && expanded < maxNodes && solution === null) {
        open.sort((a, b) => a.cost - b.cost);
        const node = open.shift() as CtNode;
        expanded += 1;
        yield snap(
            `Pop constraint-tree node with cost ${node.cost} (${expanded} expanded).`,
            1,
            node.paths,
            { expanded, frontier: open.length },
        );

        const conflict = findConflict(node.paths);
        if (!conflict) {
            solution = node;
            yield snap(
                `No vertex or edge conflict remains – this is the optimal plan.`,
                2,
                node.paths,
                {
                    expanded,
                },
            );
            break;
        }

        yield snap(
            conflict.kind === "vertex"
                ? `Earliest conflict: agents ${conflict.agentA} and ${conflict.agentB} share (${conflict.positionA[0]},${conflict.positionA[1]}) at t = ${conflict.time}.`
                : `Earliest edge conflict: agents ${conflict.agentA} and ${conflict.agentB} swap cells at t = ${conflict.time}.`,
            3,
            node.paths,
            { expanded, frontier: open.length },
            conflict,
        );

        for (const agentIndex of [conflict.agentA, conflict.agentB]) {
            const nextConstraints = cloneConstraints(node.constraints);
            const own = nextConstraints[agentIndex] as Constraints;
            if (conflict.kind === "vertex") {
                own.vertex.add(posKey(conflict.positionA, conflict.time));
            } else if (agentIndex === conflict.agentA) {
                own.edge.add(edgeKey(conflict.fromA, conflict.positionA, conflict.time));
            } else {
                own.edge.add(edgeKey(conflict.fromB, conflict.positionB, conflict.time));
            }
            yield snap(
                `Branch: forbid agent ${agentIndex} the ${conflict.kind === "vertex" ? `cell at t = ${conflict.time}` : `edge at t = ${conflict.time}`}.`,
                4,
                node.paths,
                { expanded, frontier: open.length },
            );

            const path = lowLevel(agents[agentIndex] as Agent, own);
            if (!path) {
                continue;
            }
            const paths = node.paths.map((p, index) => (index === agentIndex ? path : p));
            yield snap(
                `Low-level A* for agent ${agentIndex} found a ${path.length - 1}-step path under the new constraint.`,
                5,
                paths,
                { expanded, frontier: open.length },
            );

            const cost = paths.reduce((sum, p) => sum + Math.max(0, p.length - 1), 0);
            open.push({ constraints: nextConstraints, paths, cost });
            yield snap(`Child with cost ${cost} inserted into the constraint tree.`, 6, paths, {
                expanded,
                frontier: open.length,
            });
        }
    }

    if (solution) {
        yield snap(
            `Done: optimal sum-of-costs plan with cost ${solution.cost} after ${expanded} node expansions.`,
            7,
            solution.paths,
            {
                expanded,
                optimal: true,
                paths: solution.paths.map((p) => p.join(">")).join(";"),
            },
        );
    } else {
        yield snap(
            `Done: no conflict-free plan within the node limit (${expanded} expanded).`,
            7,
            [],
            { expanded, optimal: false },
        );
    }
}

const module: AlgorithmModule = {
    id: "conflict-based-search",
    name: "Conflict-Based Search",
    category: "shortest-path",
    complexity: { time: "O(agents · CT nodes · low-level)", space: "O(agents · path)" },
    defaultInput: {
        size: 4,
        obstacles: [],
        agents: [
            { start: [0, 0], goal: [3, 3] },
            { start: [3, 0], goal: [0, 3] },
        ],
        maxNodes: 300,
        horizon: 24,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build a constraint tree whose root has no constraints",
        "pop the lowest-cost node and run space-time A* for each agent",
        "if the padded paths have no vertex or edge conflict, return them",
        "otherwise take the earliest conflict between agents i and j",
        "branch: add the vertex or edge constraint to one agent",
        "re-run the low-level search for the constrained agent",
        "insert the child with its new cost into the constraint tree",
        "done: report the optimal conflict-free plan and total cost",
    ],
    education: {
        intuition:
            "Plan each agent as if it were alone, then repair collisions one at a time. A collision between two agents is resolved by forbidding the shared cell or edge to one of them and replanning only that agent, which yields a constraint-tree search that is both complete and optimal.",
        invariants: [
            "Every constraint-tree node's paths respect that node's constraints.",
            "The root cost is a lower bound on the optimum.",
            "Children never have lower cost than their parent.",
        ],
        correctness:
            "The low level returns an optimal single-agent path for its constraints, so a node's cost is a lower bound on any solution below it. When a node has no conflict it is feasible, and because the tree is explored best-first the first feasible node is globally optimal for sum of costs. Every conflict is eventually resolved because each branch adds a constraint that the conflicting pair cannot both violate.",
        complexityRationale:
            "The high level can grow exponentially with the number of agents, since each conflict branches at most twice. Each node stores one path per agent and runs one low-level A* per child, which costs O(path length · V) on the time-expanded grid.",
        uses: [
            "Warehouse robot coordination",
            "Drone and game-unit formation movement",
            "Benchmarking for bounded-suboptimal MAPF variants",
        ],
        references: [
            "Sharon, Stern, Felner, and Sturtevant, Conflict-Based Search for Optimal Multi-Agent Pathfinding, AIJ 2015",
            "Standley and Korf, Complete Algorithms for Cooperative Pathfinding Problems, IJCAI 2011",
        ],
        workedExample:
            "Two agents cross at a single cell. CBS plans both shortest paths, sees the shared cell at t = 2, and branches: one child forbids agent 0 that cell at t = 2, the other forbids agent 1. Replanning one agent with a short detour removes the collision at the cost of one extra step.",
    },
};

export default module;
