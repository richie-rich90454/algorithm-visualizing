/**
 * top-trading-cycles.ts - Top Trading Cycles
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Top trading cycles reallocates indivisible objects (houses) among agents who
 * each own one and have strict preferences. Every remaining agent points at
 * the owner of their favorite remaining house, and every house points at its
 * owner. The functional graph always contains a cycle; each agent in a cycle
 * receives the house she points to and leaves with it. Removing a cycle never
 * hurts the rest, and repeating the process terminates with an allocation that
 * is Pareto efficient, individually rational, and strategy-proof: the core of
 * the housing market.
 *
 * The demo takes strict preference lists over houses. Ties are not modeled;
 * malformed lists are completed by appending the missing houses in order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) pointer scans across at most n rounds
 *   Space: O(n) for preferences, owners, and the assignment
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Agents sit on a circle; a directed edge runs from each agent to the
 *     owner of her favorite remaining house.
 *   - Edges inside the cycle being traded are highlighted.
 *   - Agents that already traded are green and carry their assigned house.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_PREFERENCES: number[][] = [
    [1, 0, 2, 3],
    [0, 1, 2, 3],
    [3, 2, 1, 0],
    [2, 3, 0, 1],
];

function normalizeRow(row: unknown, n: number): number[] {
    const seen = new Set<number>();
    const out: number[] = [];
    if (Array.isArray(row)) {
        for (const value of row) {
            const house = Math.floor(Number(value));
            if (house >= 0 && house < n && !seen.has(house)) {
                seen.add(house);
                out.push(house);
            }
        }
    }
    for (let house = 0; house < n; house += 1) {
        if (!seen.has(house)) out.push(house);
    }
    return out;
}

function normalizePreferences(raw: unknown, n: number): number[][] {
    const rows = Array.isArray(raw) ? raw : [];
    return Array.from({ length: n }, (_, i) => normalizeRow(rows[i], n));
}

function position(i: number, n: number): [number, number] {
    const angle = (2 * Math.PI * i) / n - Math.PI / 2;
    return [Math.round(220 * Math.cos(angle)), Math.round(220 * Math.sin(angle))];
}

function makeNodes(n: number, assigned: number[], remaining: Set<number>): VisualEntity[] {
    return Array.from({ length: n }, (_, i) => {
        const [x, y] = position(i, n);
        let state: EntityState = "unvisited";
        if (!remaining.has(i)) state = "sorted";
        else state = "idle";
        return {
            id: `agent-${i}`,
            type: "node" as const,
            label:
                assigned[i] !== undefined && assigned[i] >= 0 ? `P${i}:H${assigned[i]}` : `P${i}`,
            value: assigned[i] !== undefined && assigned[i] >= 0 ? assigned[i] : i,
            state,
            x,
            y,
            width: 0,
            height: 0,
            metadata: {
                agent: i,
                assigned: assigned[i] ?? -1,
                remaining: remaining.has(i),
            },
        };
    });
}

function makeEdges(pointer: number[], cycleNodes: Set<number>, ownedHouse: number[]): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (let i = 0; i < pointer.length; i += 1) {
        const target = pointer[i] ?? -1;
        if (target < 0) continue;
        const house = ownedHouse[target] ?? -1;
        edges.push({
            id: `edge-${i}-${target}`,
            sourceId: `agent-${i}`,
            targetId: `agent-${target}`,
            label: `wants H${house}`,
            state: cycleNodes.has(i) ? "active" : "idle",
            directed: true,
        });
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { preferences?: unknown; agents?: number } | null) ?? {};
    const raw = task.preferences;
    const n = Math.max(
        2,
        Math.min(
            7,
            Math.floor(
                Number(
                    task.agents ?? (Array.isArray(raw) ? raw.length : DEFAULT_PREFERENCES.length),
                ),
            ) || 4,
        ),
    );
    const preferences = normalizePreferences(
        raw ?? DEFAULT_PREFERENCES.map((row) => row.slice(0, n)),
        n,
    );

    const ownedHouse = Array.from({ length: n }, (_, i) => i);
    const owner = Array.from({ length: n }, (_, i) => i);
    const assigned = new Array<number>(n).fill(-1);
    const remaining = new Set<number>(Array.from({ length: n }, (_, i) => i));
    const pointer = new Array<number>(n).fill(-1);
    let iteration = 0;
    let step = 0;

    const emit = (description: string, codeLine: number, cycleNodes: Set<number>): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeNodes(n, assigned, remaining),
            edges: makeEdges(pointer, cycleNodes, ownedHouse),
            description,
            codeLineNumber: codeLine,
            layout: "graph",
            meta: {
                agents: n,
                iteration,
                remaining: [...remaining],
                pointers: [...pointer],
                assignment: [...assigned],
                preferences: preferences.map((row) => row.slice()),
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Housing market with ${n} agents, each owning one house; every agent ranks all houses.`,
        0,
        new Set(),
    );

    while (remaining.size > 0) {
        iteration += 1;
        for (const i of remaining) {
            const top = (preferences[i] as number[]).find((house) =>
                remaining.has(owner[house] as number),
            ) as number;
            pointer[i] = owner[top] as number;
        }
        for (let i = 0; i < n; i += 1) if (!remaining.has(i)) pointer[i] = -1;

        yield emit(
            `Round ${iteration}: each remaining agent points at the owner of her favorite remaining house.`,
            1,
            new Set(),
        );

        const visited = new Set<number>();
        const cycles: number[][] = [];
        for (const start of remaining) {
            if (visited.has(start)) continue;
            const path: number[] = [];
            const seenAt = new Map<number, number>();
            let current = start;
            while (!visited.has(current) && !seenAt.has(current)) {
                seenAt.set(current, path.length);
                path.push(current);
                current = pointer[current] as number;
            }
            if (seenAt.has(current)) {
                cycles.push(path.slice(seenAt.get(current) as number));
            }
            for (const node of path) visited.add(node);
        }

        for (const cycle of cycles) {
            const cycleSet = new Set(cycle);
            const trades = cycle.map(
                (agent) => `P${agent} gets H${ownedHouse[pointer[agent] as number]}`,
            );
            yield emit(
                `Cycle found: ${cycle.map((agent) => `P${agent}`).join(" -> ")} -> P${cycle[0]}. ${trades.join(", ")}.`,
                2,
                cycleSet,
            );
            for (const agent of cycle) {
                assigned[agent] = ownedHouse[pointer[agent] as number] as number;
                remaining.delete(agent);
            }
            yield emit(
                `Traded houses along the cycle; ${remaining.size} agent(s) remain.`,
                3,
                cycleSet,
            );
        }
    }

    yield emit(
        `All agents traded. Final assignment ${assigned.map((house, agent) => `P${agent}:H${house}`).join(", ")}.`,
        4,
        new Set(),
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "In a housing swap nobody can gain by pointing to a house that is already taken, so let everyone point at the owner of their favorite remaining house. Following the arrows must eventually loop, and everyone in that loop can simultaneously get exactly what they pointed at. Hand those houses out, remove the satisfied agents, and repeat. Greedy cycles never block a better trade later because each agent already received her top choice among what was left.",
        invariants: [
            "Every remaining agent points at exactly one remaining house owner.",
            "A cycle in the pointer graph is disjoint from every other cycle.",
            "Assigned agents and their houses leave the market permanently.",
        ],
        correctness:
            "A functional graph on a finite nonempty set has at least one directed cycle. Trading inside a cycle gives every member her favorite remaining house, so no coalition of remaining agents can make a cycle member better off without taking her house. Removing the cycle leaves the preferences of the rest unchanged, and induction over rounds shows the final allocation is in the core: no coalition can deviate and make all its members weakly better and one strictly better. Each agent also gets a house at least as good as her own because her own house remains available until she trades.",
        complexityRationale:
            "Each round scans every remaining agent's preference list to find the top available house, which costs O(n) per agent and O(n^2) per round; at most n rounds occur because each round removes a nonempty cycle, giving O(n^3) in the worst case for naive scans (O(n^2) when the top choice is maintained incrementally). Storage is the preference matrix plus O(n) bookkeeping.",
        uses: [
            "Assigning school seats, dormitory rooms, or public housing",
            "Kidney exchange and other organ paired-donation matching",
            "Mechanism-design demonstrations of strategy-proof allocation",
        ],
        references: [
            "Shapley and Scarf, On Cores and Indivisibility, 1974",
            "Roth, The Economics of Matching: Stability and Incentives, 1982",
        ],
        workedExample:
            "Four agents own H0..H3 and rank as given. In round one P0 points at P1 and P1 at P0, a cycle: P0 gets H1 and P1 gets H0. Round two leaves P2 and P3, who point at each other, so P2 gets H3 and P3 gets H2. The result [1, 0, 3, 2] is a permutation of the houses, Pareto efficient, and no agent is worse than with her own house.",
    },
    id: "top-trading-cycles",
    name: "Top Trading Cycles",
    category: "game",
    complexity: { time: "O(n^3) naive", space: "O(n^2)" },
    defaultInput: { preferences: DEFAULT_PREFERENCES, agents: 4 },
    visualType: "graph",
    run,
    pseudocode: [
        "each agent owns one house and ranks every house",
        "while any agent remains, point each agent at the owner of her favorite remaining house",
        "follow pointers to find a cycle in the functional graph",
        "give every agent in the cycle the house she pointed at and remove them",
        "done: report the final assignment, which lies in the core",
    ],
};

export default module;
