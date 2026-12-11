/**
 * serial-dictatorship-allocation.ts – Serial Dictatorship
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Serial dictatorship assigns indivisible items to agents one at a time in a
 * fixed priority order. On their turn an agent takes the most preferred item
 * still available. Ties in the priority order are broken by the given list, so
 * the mechanism is deterministic.
 *
 * It is the simplest mechanism with three desirable properties: the outcome
 * is Pareto efficient, the mechanism is strategyproof (no agent benefits from
 * lying), and every agent gets at most one item.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(A·P) – each agent scans a preference list of length P
 *   Space: O(A + I + E) for agents, items, and preference edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The agent whose turn it is is YELLOW (active).
 *   - Available items are PINK (highlight).
 *   - The chosen item and its assignment edge are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Strategyproof: an agent's best response is to report true preferences.
 *   - Pareto efficient: no agent can be made better off without hurting one
 *     with higher priority.
 *   - Not envy-free in general; the priority order decides who wins ties.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Task {
    agents?: string[];
    items?: string[];
    preferences?: Record<string, string[]>;
    priority?: string[];
}

/** Build node entities for agents and items with state overrides. */
function makeNodes(
    labels: string[],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    return labels.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label,
        value: label,
        state: states.get(label) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
}

/** Build the preference edges, with state overrides keyed by `agent|item`. */
function makeEdges(
    preferences: Record<string, string[]>,
    states: Map<string, EntityState> = new Map(),
): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (const [agent, items] of Object.entries(preferences)) {
        for (const item of items) {
            edges.push({
                id: `pref-${agent}-${item}`,
                sourceId: `node-${agent}`,
                targetId: `node-${item}`,
                label: "prefers",
                state: states.get(`${agent}|${item}`) ?? "idle",
                directed: true,
            });
        }
    }
    return edges;
}

/** Generator entry point. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const agents = task.agents ?? ["Ana", "Ben", "Cleo"];
    const items = task.items ?? ["X", "Y", "Z"];
    const preferences = task.preferences ?? {
        Ana: ["X", "Y", "Z"],
        Ben: ["Y", "X", "Z"],
        Cleo: ["X", "Z", "Y"],
    };
    const priority = (task.priority ?? ["Ben", "Ana", "Cleo"]).filter((a) =>
        agents.includes(a),
    );

    const labels = [...agents, ...items];
    const assigned = new Map<string, string>();
    const pool = new Set(items);

    let step = 0;

    const snap = (
        description: string,
        line: number,
        options: {
            nodeStates?: Map<string, EntityState>;
            edgeStates?: Map<string, EntityState>;
            meta?: Record<string, MetaValue>;
        } = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeNodes(labels, options.nodeStates),
        edges: makeEdges(preferences, options.edgeStates),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            agents: agents.length,
            items: items.length,
            assigned: assigned.size,
            allocation: [...assigned].map(([agent, item]) => `${agent}→${item}`).join(", "),
            ...options.meta,
        },
    });

    yield snap("Agents, items, and preference lists are ready.", 0);
    step += 1;

    yield snap(`Priority order: ${priority.join(" > ")}.`, 1, {
        nodeStates: new Map<string, EntityState>(
            priority.map((agent, index) => [agent, index === 0 ? "active" : "highlight"]),
        ),
    });
    step += 1;

    for (const agent of priority) {
        const remaining = (preferences[agent] ?? []).filter((item) => pool.has(item));
        const nodeStates = new Map<string, EntityState>();
        for (const item of pool) {
            nodeStates.set(item, "highlight");
        }
        nodeStates.set(agent, "active");

        yield snap(
            `${agent}'s turn with ${pool.size} item(s) left: ${[...pool].join(", ") || "none"}.`,
            2,
            { nodeStates },
        );
        step += 1;

        const choice = remaining[0];
        if (choice === undefined) {
            yield snap(`${agent} has no acceptable item left and receives nothing.`, 3, {
                nodeStates: new Map<string, EntityState>([[agent, "visited"]]),
            });
            step += 1;
            continue;
        }

        assigned.set(agent, choice);
        pool.delete(choice);
        yield snap(`${agent} takes their favorite available item ${choice}.`, 3, {
            nodeStates: new Map<string, EntityState>([
                [agent, "sorted"],
                [choice, "sorted"],
            ]),
            edgeStates: new Map<string, EntityState>([[`${agent}|${choice}`, "sorted"]]),
        });
        step += 1;
    }

    yield snap(
        `Every agent has been considered; ${assigned.size} item(s) assigned and ${pool.size} left over.`,
        4,
        {
            nodeStates: new Map<string, EntityState>(
                agents.map((agent) => [agent, assigned.has(agent) ? "sorted" : "visited"]),
            ),
        },
    );
    step += 1;

    yield snap(
        `Final allocation: ${[...assigned].map(([agent, item]) => `${agent}→${item}`).join(", ") || "empty"}.`,
        5,
        {
            nodeStates: new Map<string, EntityState>([
                ...agents.map((agent) => [agent, "sorted"] as [string, EntityState]),
                ...items.map(
                    (item) =>
                        [item, [...assigned.values()].includes(item) ? "sorted" : "idle"] as [
                            string,
                            EntityState,
                        ],
                ),
            ]),
            edgeStates: new Map<string, EntityState>(
                [...assigned].map(([agent, item]) => [`${agent}|${item}`, "sorted"]),
            ),
            meta: { done: true },
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Line the agents up by priority. Each one, on their turn, simply grabs whatever they like most from what is still on the table. Because nobody can take an item already taken, the process always ends with a feasible allocation, and no agent ever regrets their choice given the order.",
        invariants: [
            "After each turn the assigned items and the pool are disjoint and together cover all items.",
            "Each agent is assigned at most one item, and each item at most one agent.",
            "An agent's assigned item is their top choice among the items available at their turn.",
        ],
        correctness:
            "The loop assigns every item at most once because it is removed from the pool on assignment. An agent can never improve by misreporting: whatever the reports, the items available at their turn are fixed by earlier agents, and taking their true favorite is optimal. Pareto efficiency follows because an agent can only be made better off by an item taken earlier by a higher-priority agent, which would hurt that agent.",
        complexityRationale:
            "Each agent scans a preference list of length at most P and the pool operations take O(1) with a set, giving O(A·P) time. The graph has A agents, I items, and E preference edges, all stored in O(A + I + E) space.",
        uses: [
            "Course or dormitory assignment with a fixed lottery order",
            "Allocating public housing or parking permits",
            "Simple fair-division mechanisms where strategyproofness matters",
        ],
        references: [
            "Abdulkadiroglu and Sönmez, Random Serial Dictatorship and the Core from Random Endowments (1998)",
            "Svensson, Strategy-proof allocation of indivisible goods (1999)",
            "Mas-Colell, Whinston, and Green, Microeconomic Theory, matching chapters",
        ],
        workedExample:
            "With priority Ben > Ana > Cleo and preferences Ben: Y, X, Z; Ana: X, Y, Z; Cleo: X, Z, Y, Ben takes Y, then Ana takes X, then Cleo takes Z. Every agent gets their first choice, so the allocation is clearly optimal.",
    },
    id: "serial-dictatorship-allocation",
    name: "Serial Dictatorship",
    category: "flow",
    complexity: { time: "O(A·P)", space: "O(A + I + E)" },
    defaultInput: {
        agents: ["Ana", "Ben", "Cleo"],
        items: ["X", "Y", "Z"],
        preferences: {
            Ana: ["X", "Y", "Z"],
            Ben: ["Y", "X", "Z"],
            Cleo: ["X", "Z", "Y"],
        },
        priority: ["Ben", "Ana", "Cleo"],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize the set of agents, the item pool, and each agent's preference list",
        "order the agents by the fixed priority sequence",
        "for each agent in priority order, scan their preference list",
        "assign the most preferred item still in the pool, then remove it",
        "repeat until every agent is considered or the pool is empty",
        "return the allocation: Pareto efficient and strategyproof",
    ],
};

export default module;
