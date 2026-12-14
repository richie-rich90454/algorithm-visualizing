/**
 * house-allocation-existing-tenants.ts – House Allocation with Existing Tenants
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Some agents already own a house and some houses are vacant. Every agent
 * ranks all houses. The YRMH-IGYT rule (you request my house, I get your turn)
 * is equivalent to top trading cycles where every vacant house points to the
 * highest-priority remaining agent:
 *
 *   1. Each remaining agent points at its favorite remaining house.
 *   2. Each occupied house points at its owner; each vacant house points at
 *      the highest-priority remaining agent.
 *   3. Execute a cycle: every agent in it receives the house it points at.
 *   4. Remove the matched agents and houses and repeat.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · (n + m + P)) – at most n rounds, each rebuilding pointers
 *   Space: O(n + m + P) for agents, houses, and preference lists
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Agents and houses are alternating nodes.
 *   - Pointer edges of the current round are BLUE (active).
 *   - The cycle being executed is YELLOW (comparing).
 *   - Completed assignments are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The outcome is Pareto efficient and individually rational.
 *   - With no existing tenants the rule is serial dictatorship.
 *   - Existing tenants can only trade into a house they weakly prefer.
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
    houses?: string[];
    owners?: Record<string, string | null>;
    preferences?: Record<string, string[]>;
}

const DEFAULT_AGENTS = ["A", "B", "C", "D"];
const DEFAULT_HOUSES = ["h1", "h2", "h3", "h4"];
const DEFAULT_OWNERS: Record<string, string | null> = {
    h1: "A",
    h2: "B",
    h3: "C",
    h4: null,
};
const DEFAULT_PREFERENCES: Record<string, string[]> = {
    A: ["h1", "h2", "h3", "h4"],
    B: ["h1", "h3", "h2", "h4"],
    C: ["h2", "h1", "h3", "h4"],
    D: ["h2", "h1", "h4", "h3"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const agents = task.agents ?? DEFAULT_AGENTS;
    const houses = task.houses ?? DEFAULT_HOUSES;
    const ownerInput = task.owners ?? DEFAULT_OWNERS;
    const preferenceInput = task.preferences ?? DEFAULT_PREFERENCES;

    const ownerOf = new Map<string, string | null>(
        houses.map((house) => [house, ownerInput[house] ?? null]),
    );
    const preferences = new Map<string, string[]>(
        agents.map((agent) => [
            agent,
            (preferenceInput[agent] ?? [...houses]).filter((house) => houses.includes(house)),
        ]),
    );

    const remainingAgents = new Set<string>(agents);
    const remainingHouses = new Set<string>(houses);
    const assignment = new Map<string, string>();
    let round = 0;
    let step = 0;

    const nodeEntities = (cycle: Set<string>): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        const assignedHouses = new Set(assignment.values());
        for (const agent of agents) {
            const assigned = assignment.has(agent);
            entities.push({
                id: `agent-${agent}`,
                type: "node",
                label: assigned ? `${agent}→${assignment.get(agent)}` : agent,
                value: agent,
                state: assigned
                    ? "sorted"
                    : cycle.has(`a:${agent}`)
                      ? "comparing"
                      : remainingAgents.has(agent)
                        ? "unvisited"
                        : "visited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { role: "agent", assigned: assigned ? (assignment.get(agent) as string) : "" },
            });
        }
        for (const house of houses) {
            entities.push({
                id: `house-${house}`,
                type: "node",
                label: house,
                value: house,
                state: cycle.has(`h:${house}`)
                    ? "comparing"
                    : assignedHouses.has(house)
                      ? "sorted"
                      : ownerOf.get(house) === null
                        ? "highlight"
                        : "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { role: "house", owner: ownerOf.get(house) ?? "vacant" },
            });
        }
        return entities;
    };

    const frame = (
        line: number,
        description: string,
        options: {
            cycle?: Set<string>;
            pointers?: boolean;
            agentTargets?: Map<string, string | null>;
            houseTargets?: Map<string, string | null>;
            roundNo?: number;
            extra?: Record<string, MetaValue>;
        } = {},
    ): VisualFrame => {
        const cycle = options.cycle ?? new Set<string>();
        const edges: VisualEdge[] = [];
        for (const [agent, house] of [...assignment.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
            edges.push({
                id: `assign-${agent}-${house}`,
                sourceId: `agent-${agent}`,
                targetId: `house-${house}`,
                label: "gets",
                state: "sorted",
                directed: true,
            });
        }
        if (options.pointers) {
            for (const agent of agents) {
                if (!remainingAgents.has(agent)) {
                    continue;
                }
                const target = options.agentTargets?.get(agent);
                if (!target) {
                    continue;
                }
                edges.push({
                    id: `ptr-a-${agent}`,
                    sourceId: `agent-${agent}`,
                    targetId: `house-${target}`,
                    label: "wants",
                    state: cycle.has(`a:${agent}`) ? "comparing" : "active",
                    directed: true,
                });
            }
            for (const house of houses) {
                if (!remainingHouses.has(house)) {
                    continue;
                }
                const target = options.houseTargets?.get(house);
                if (!target) {
                    continue;
                }
                edges.push({
                    id: `ptr-h-${house}`,
                    sourceId: `house-${house}`,
                    targetId: `agent-${target}`,
                    label: ownerOf.get(house) === target ? "owner" : "turn",
                    state: cycle.has(`h:${house}`) ? "comparing" : "active",
                    directed: true,
                });
            }
        }
        return {
            stepNumber: step++,
            entities: nodeEntities(cycle),
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                round: options.roundNo ?? round,
                assignment: [...assignment.entries()]
                    .sort((a, b) => a[0].localeCompare(b[0]))
                    .map(([agent, house]) => `${agent}:${house}`)
                    .join(","),
                cycle: [...cycle].join(","),
                remainingAgents: remainingAgents.size,
                remainingHouses: remainingHouses.size,
                ...options.extra,
            },
        };
    };

    yield frame(
        0,
        `Housing market: ${agents.length} agents, ${houses.length} houses, ${houses.filter((house) => ownerOf.get(house) === null).length} vacant.`,
        { roundNo: 0 },
    );

    while (remainingAgents.size > 0 && remainingHouses.size > 0) {
        round += 1;
        const topAgent = agents.find((agent) => remainingAgents.has(agent)) ?? null;

        const agentTargets = new Map<string, string | null>();
        for (const agent of agents) {
            if (!remainingAgents.has(agent)) {
                continue;
            }
            const target = (preferences.get(agent) ?? []).find((house) => remainingHouses.has(house));
            agentTargets.set(agent, target ?? null);
        }

        const houseTargets = new Map<string, string | null>();
        for (const house of houses) {
            if (!remainingHouses.has(house)) {
                continue;
            }
            const owner = ownerOf.get(house);
            houseTargets.set(house, owner && remainingAgents.has(owner) ? owner : topAgent);
        }

        yield frame(
            1,
            `Round ${round}: every remaining agent points at its favorite remaining house.`,
            { pointers: true, agentTargets, houseTargets: new Map(), roundNo: round },
        );
        yield frame(
            2,
            `Round ${round}: occupied houses point at owners; vacant houses point at ${topAgent ?? "nobody"}.`,
            { pointers: true, agentTargets, houseTargets, roundNo: round },
        );

        const nextOf = (node: string): string | null => {
            if (node.startsWith("a:")) {
                const target = agentTargets.get(node.slice(2));
                return target ? `h:${target}` : null;
            }
            const target = houseTargets.get(node.slice(2));
            return target ? `a:${target}` : null;
        };
        const isRemaining = (node: string): boolean =>
            node.startsWith("a:") ? remainingAgents.has(node.slice(2)) : remainingHouses.has(node.slice(2));

        const order = [
            ...agents.map((agent) => `a:${agent}`),
            ...houses.map((house) => `h:${house}`),
        ];
        let cycle: string[] = [];
        for (const start of order) {
            if (!isRemaining(start)) {
                continue;
            }
            const seen = new Map<string, number>();
            let cursor: string | null = start;
            while (cursor && isRemaining(cursor) && !seen.has(cursor)) {
                seen.set(cursor, seen.size);
                cursor = nextOf(cursor);
            }
            if (cursor && seen.has(cursor)) {
                cycle = [...seen.keys()].slice(seen.get(cursor) as number);
                break;
            }
        }

        const cycleSet = new Set(cycle);
        yield frame(3, `Cycle found: ${cycle.join(" → ") || "none"}.`, {
            pointers: true,
            agentTargets,
            houseTargets,
            cycle: cycleSet,
            roundNo: round,
        });

        if (cycle.length === 0) {
            const stuck = agents.find((agent) => remainingAgents.has(agent) && agentTargets.get(agent) === null);
            if (stuck) {
                remainingAgents.delete(stuck);
                yield frame(5, `${stuck} has no remaining house, so the agent leaves unmatched.`, {
                    roundNo: round,
                });
                continue;
            }
            break;
        }

        for (const node of cycle) {
            if (!node.startsWith("a:")) {
                continue;
            }
            const agent = node.slice(2);
            const house = agentTargets.get(agent);
            if (house) {
                assignment.set(agent, house);
                remainingAgents.delete(agent);
                remainingHouses.delete(house);
            }
        }
        yield frame(
            4,
            `Execute the cycle: ${cycle
                .filter((node) => node.startsWith("a:"))
                .map((node) => `${node.slice(2)}←${agentTargets.get(node.slice(2))}`)
                .join(", ")}.`,
            { roundNo: round },
        );
        yield frame(5, `Remove the matched agents and houses; repeat.`, { roundNo: round });
    }

    yield frame(
        6,
        `Done: ${[...assignment.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([agent, house]) => `${agent}:${house}`)
            .join(", ")}.`,
        { extra: { final: true } },
    );
}

const module: AlgorithmModule = {
    id: "house-allocation-existing-tenants",
    name: "House Allocation with Existing Tenants",
    category: "flow",
    complexity: { time: "O(n·(n+m+P))", space: "O(n+m+P)" },
    defaultInput: {
        agents: DEFAULT_AGENTS,
        houses: DEFAULT_HOUSES,
        owners: DEFAULT_OWNERS,
        preferences: DEFAULT_PREFERENCES,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the priority order, the houses, and each house's owner",
        "every agent points to the best house still available",
        "occupied houses point to their owner; vacant houses point to the top-priority agent",
        "follow pointers to find a cycle",
        "give each agent in the cycle the house it points to",
        "remove the matched agents and houses and repeat",
        "done: report the final assignment",
    ],
    education: {
        intuition:
            "A housing market with existing tenants has to respect what people already own while still using vacant houses to create trades. Top trading cycles does exactly that: agents point at what they want, houses point at who controls them, and a cycle is a group that can swap among themselves. Vacant houses point at the top-priority agent, which is why a new applicant can start a chain that ends in a vacant house.",
        invariants: [
            "Each agent is assigned at most one house and each house at most one agent.",
            "Assigned agents and houses never return to the pointer graph.",
            "Every cycle executed is a mutually beneficial trade among its members.",
        ],
        correctness:
            "A cycle is a set of agents and houses where every agent points at a house controlled inside the cycle, so assigning each agent its pointed house is feasible and uses each house once. Removing a cycle cannot hurt the rest, because those agents and houses are gone. Repeating until no agent remains terminates because every round removes at least one agent. The result is individually rational: an existing tenant only gives up a house when the cycle gives back a weakly better one, and Pareto efficient: any agent who could improve would form a blocking cycle, which the algorithm would have executed.",
        complexityRationale:
            "Each round scans the remaining agents, houses, and preference lists to rebuild pointers, O(n+m+P). A round removes at least one agent, so there are at most n rounds, giving O(n(n+m+P)) for this teaching implementation. The pointer maps, assignment, and preference lists use O(n+m+P) space.",
        uses: [
            "School choice with existing students",
            "Dormitory and public housing allocation",
            "Kidney exchange and other barter markets",
        ],
        references: [
            "Abdulkadiroğlu and Sönmez, House Allocation with Existing Tenants, Journal of Economic Theory, 1999",
            "Sönmez and Ünver, House Allocation with Existing Tenants: An Equivalence, Games and Economic Behavior, 2005",
            "Shapley and Scarf, On Cores and Indivisibility, Journal of Mathematical Economics, 1974",
        ],
        workedExample:
            "With A owning h1, B owning h2, C owning h3, and h4 vacant, A points to h1 and immediately keeps it. B points to h3, C points to h2, and h3 and h2 point back to C and B, forming the cycle B-h3-C-h2. B gets h3 and C gets h2. D, who owns nothing, eventually receives vacant h4. No agent receives a house worse than the one they started with.",
    },
};

export default module;
