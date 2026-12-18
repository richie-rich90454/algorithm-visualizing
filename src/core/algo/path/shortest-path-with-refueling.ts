/**
 * shortest-path-with-refueling.ts – Cheapest route with a fuel tank.
 *
 * Each state is (vertex, fuel). Driving an edge is free in money but burns
 * fuel; buying one unit of fuel costs that vertex's price. Dijkstra over the
 * state graph therefore minimizes total fuel cost.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Edge = [string, string, number];
type Parent = { prev: string; label: string; edgeIndex: number | null };

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Edge[];
            prices?: Record<string, number>;
            capacity?: number;
            start?: string;
            target?: string;
            initialFuel?: number;
        } | null) ?? {};
    const edgeList: Edge[] = (
        task.edges ?? [
            ["A", "B", 4],
            ["B", "C", 3],
            ["A", "C", 7],
            ["C", "D", 2],
            ["B", "D", 6],
        ]
    ).map(([a, b, distance]) => [a, b, Math.max(0, distance)]);
    const vertices = task.vertices ?? [...new Set(edgeList.flatMap(([a, b]) => [a, b]))];
    const rawPrices = task.prices ?? { A: 2, B: 5, C: 1, D: 0 };
    const prices: Record<string, number> = Object.fromEntries(
        Object.entries(rawPrices).map(([vertex, value]) => [vertex, Math.max(0, value)]),
    );
    const capacity = Math.max(1, task.capacity ?? 8);
    const start = task.start ?? "A";
    const target = task.target ?? "D";
    const initialFuel = Math.min(capacity, Math.max(0, task.initialFuel ?? 0));

    const adjacency = new Map<string, Array<{ to: string; distance: number; edgeIndex: number }>>(
        vertices.map((vertex) => [vertex, []]),
    );
    edgeList.forEach(([from, to, distance], edgeIndex) => {
        adjacency.get(from)?.push({ to, distance, edgeIndex });
        adjacency.get(to)?.push({ to: from, distance, edgeIndex });
    });

    const visualEdges: VisualFrame["edges"] = edgeList.map(([from, to, distance], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${from}`,
        targetId: `node-${to}`,
        label: String(distance),
        state: "idle",
        directed: false,
    }));

    const stateKey = (vertex: string, fuel: number): string => `${vertex}|${fuel}`;
    const parseState = (key: string): [string, number] => {
        const [vertex, fuel] = key.split("|");
        return [vertex ?? start, Number(fuel)];
    };

    const dist = new Map<string, number>();
    const parent = new Map<string, Parent>();
    const frontier: Array<{ key: string; cost: number }> = [];
    const settled = new Set<string>();
    const settledVertices = new Set<string>();

    let step = 0;
    let currentFuel = initialFuel;
    let currentCost = 0;
    let finalKey: string | null = null;

    const nodes = (active = ""): VisualEntity[] =>
        vertices.map((label) => {
            let state: EntityState = "unvisited";
            if (label === active) {
                state = "comparing";
            } else if (label === start && settledVertices.size === 0) {
                state = "active";
            } else if (settledVertices.has(label)) {
                state = "visited";
            } else if (label === target) {
                state = "pivot";
            }
            return {
                id: `node-${label}`,
                type: "node" as const,
                label,
                value: label,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { label, price: prices[label] ?? 0, settled: settledVertices.has(label) },
            };
        });

    const snap = (
        line: number,
        description: string,
        active = "",
        drivenEdges: Set<number> = new Set(),
        plan = "",
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes(active),
        edges: visualEdges.map((edge, index) => ({
            ...edge,
            state: drivenEdges.has(index) ? "path" : "idle",
        })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            fuel: currentFuel,
            cost: currentCost,
            settled: settled.size,
            frontier: frontier.length,
            plan,
        },
    });

    yield snap(
        0,
        `Graph with ${vertices.length} vertices; tank holds ${capacity}, start ${start}, target ${target}.`,
    );
    dist.set(stateKey(start, initialFuel), 0);
    frontier.push({ key: stateKey(start, initialFuel), cost: 0 });
    yield snap(1, `Initialized (${start}, fuel ${initialFuel}) at cost 0; all other states are ∞.`);

    while (frontier.length > 0) {
        let bestIndex = 0;
        for (let index = 1; index < frontier.length; index += 1) {
            const candidate = frontier[index] as { key: string; cost: number };
            const best = frontier[bestIndex] as { key: string; cost: number };
            if (
                candidate.cost < best.cost ||
                (candidate.cost === best.cost && candidate.key < best.key)
            ) {
                bestIndex = index;
            }
        }
        const popped = frontier.splice(bestIndex, 1)[0] as { key: string; cost: number };
        if (popped.cost > (dist.get(popped.key) ?? Infinity)) {
            continue;
        }
        const [vertex, fuel] = parseState(popped.key);
        currentFuel = fuel;
        currentCost = popped.cost;
        settled.add(popped.key);
        settledVertices.add(vertex);
        yield snap(2, `Settle (${vertex}, fuel ${fuel}) at cost ${popped.cost}.`, vertex);

        if (vertex === target) {
            finalKey = popped.key;
            break;
        }

        if (fuel < capacity) {
            const nextKey = stateKey(vertex, fuel + 1);
            const nextCost = popped.cost + (prices[vertex] ?? 0);
            if (nextCost < (dist.get(nextKey) ?? Infinity)) {
                dist.set(nextKey, nextCost);
                parent.set(nextKey, {
                    prev: popped.key,
                    label: `buy@${vertex}`,
                    edgeIndex: null,
                });
                frontier.push({ key: nextKey, cost: nextCost });
                yield snap(
                    3,
                    `Buy one unit at ${vertex} for ${prices[vertex] ?? 0}; new state fuel ${fuel + 1}, cost ${nextCost}.`,
                    vertex,
                );
            }
        }

        for (const road of adjacency.get(vertex) ?? []) {
            if (fuel < road.distance) {
                continue;
            }
            const nextKey = stateKey(road.to, fuel - road.distance);
            if (popped.cost < (dist.get(nextKey) ?? Infinity)) {
                dist.set(nextKey, popped.cost);
                parent.set(nextKey, {
                    prev: popped.key,
                    label: `drive ${vertex}→${road.to}`,
                    edgeIndex: road.edgeIndex,
                });
                frontier.push({ key: nextKey, cost: popped.cost });
                yield snap(
                    4,
                    `Drive ${vertex}→${road.to} (${road.distance}); fuel ${fuel - road.distance}, cost ${popped.cost}.`,
                    vertex,
                );
            }
        }
    }

    const drivenEdges = new Set<number>();
    const plan: string[] = [];
    if (finalKey !== null) {
        const labels: string[] = [];
        let cursor: string | null = finalKey;
        while (cursor !== null) {
            const link = parent.get(cursor);
            if (!link) {
                break;
            }
            labels.push(link.label);
            if (link.edgeIndex !== null) {
                drivenEdges.add(link.edgeIndex);
            }
            cursor = link.prev;
        }
        labels.reverse();
        let index = 0;
        while (index < labels.length) {
            const label = labels[index] as string;
            if (label.startsWith("buy@")) {
                let count = 1;
                while (labels[index + count] === label) {
                    count += 1;
                }
                plan.push(`buy ${count}@${label.slice(4)}`);
                index += count;
            } else {
                plan.push(label);
                index += 1;
            }
        }
        currentFuel = parseState(finalKey)[1];
        currentCost = dist.get(finalKey) ?? 0;
        yield snap(
            5,
            `Target ${target} settled at cost ${currentCost} with ${currentFuel} fuel left.`,
            target,
            drivenEdges,
            plan.join(" → "),
        );
    } else {
        yield snap(5, `Target ${target} is unreachable with this tank.`);
    }

    yield snap(
        6,
        `Done: cheapest plan costs ${currentCost}: ${plan.join(" → ") || "no plan"}.`,
        target,
        drivenEdges,
        plan.join(" → "),
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Separate money from distance. A state records where the vehicle is and how much fuel it carries; driving burns fuel for free, while buying fuel costs money at the current vertex's price. Finding the cheapest route is then an ordinary shortest-path problem on that expanded state graph.",
        invariants: [
            "Every state's distance is the cheapest known money cost to reach it.",
            "Fuel is always between 0 and the tank capacity.",
            "A settled state has its final minimum cost because all edge costs are nonnegative.",
        ],
        correctness:
            "Any feasible plan is a sequence of buy and drive actions, which is exactly a path in the state graph, and its money cost is the path length. Conversely every state-graph path is a feasible plan. Dijkstra explores these paths in nondecreasing cost, so the first settled target state gives the minimum cost, and its parent chain reconstructs an optimal plan.",
        complexityRationale:
            "There are V·(C + 1) states. Each has one buy transition and at most deg(v) drive transitions, so the work is O((V·C + E·C) log(V·C)) with a heap, and O(V·C) space for distances and parents.",
        uses: [
            "Electric-vehicle and delivery routing with charging costs",
            "Aircraft and fleet fuel planning",
            "Any resource-constrained shortest path with refillable capacity",
        ],
        references: [
            "Khuller, Malekian, and Mestre, To fill or not to fill: the gas station problem, 2011",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, shortest paths",
        ],
        workedExample:
            "With prices A 2, B 5, C 1, D 0, capacity 8, and distances A-B 4, B-C 3, A-C 7, C-D 2, B-D 6, the cheapest route is to buy 7 units at A (14), drive A→C, buy 2 at C (2), and drive C→D. The total is 16, whereas buying at B would cost more per unit.",
    },
    id: "shortest-path-with-refueling",
    name: "Shortest Path with Refueling",
    category: "shortest-path",
    complexity: { time: "O((V·C + E·C) log(V·C))", space: "O(V·C)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        edges: [
            ["A", "B", 4],
            ["B", "C", 3],
            ["A", "C", 7],
            ["C", "D", 2],
            ["B", "D", 6],
        ],
        prices: { A: 2, B: 5, C: 1, D: 0 },
        capacity: 8,
        start: "A",
        target: "D",
        initialFuel: 0,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph, fuel capacity, prices, start, and target",
        "initialize dist[start][initialFuel] = 0 and all other states to ∞",
        "repeatedly settle the cheapest (vertex, fuel) state",
        "buy one unit of fuel here if the tank is not full",
        "drive an edge if the remaining fuel covers its distance",
        "stop when the target is settled and read its minimum cost",
        "done: report the cheapest plan and the fuel left on arrival",
    ],
};

export default module;
