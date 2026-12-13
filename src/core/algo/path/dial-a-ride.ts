/**
 * dial-a-ride.ts - Dial-a-Ride Insertion Heuristic
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A single vehicle at a depot must serve pickup and dropoff requests, each
 * with a release time at the pickup and a deadline at the dropoff, without
 * carrying more riders than its capacity. Requests are handled one at a time:
 * every way of inserting the pickup and the dropoff into the current route is
 * simulated, the feasible ones are priced, and the cheapest is kept. If no
 * insertion is feasible the request is rejected.
 *
 * Time:  O(requests · route² · route)
 * Space: O(requests + route)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Entry {
    node: number;
    request: number;
    kind: "pickup" | "dropoff";
}

interface Task {
    nodes?: string[];
    travel?: number[][];
    requests?: Array<[number, number, number, number]>;
    capacity?: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const nodes = task.nodes ?? ["Depot", "P1", "D1", "P2", "D2"];
    const travel = task.travel ?? [
        [0, 2, 5, 4, 7],
        [2, 0, 3, 2, 5],
        [5, 3, 0, 3, 2],
        [4, 2, 3, 0, 3],
        [7, 5, 2, 3, 0],
    ];
    const requests = task.requests ?? [
        [1, 2, 0, 10],
        [3, 4, 2, 12],
    ];
    const capacity = Math.max(1, task.capacity ?? 2);

    const route: Entry[] = [];
    const accepted: number[] = [];
    const rejected: number[] = [];
    let step = 0;
    const states = new Map<string, EntityState>();

    const simulate = (candidate: Entry[]): { feasible: boolean; cost: number; time: number } => {
        let time = 0;
        let load = 0;
        let cost = 0;
        let previous = 0;
        for (const entry of candidate) {
            const leg = travel[previous]?.[entry.node] ?? Infinity;
            cost += leg;
            time += leg;
            const request = requests[entry.request] as [number, number, number, number];
            if (entry.kind === "pickup") {
                time = Math.max(time, request[2]);
                if (time > request[3]) {
                    return { feasible: false, cost, time };
                }
                load += 1;
                if (load > capacity) {
                    return { feasible: false, cost, time };
                }
            } else {
                load -= 1;
                if (time > request[3]) {
                    return { feasible: false, cost, time };
                }
            }
            previous = entry.node;
        }
        return { feasible: true, cost, time };
    };

    const entities = (): VisualEntity[] => {
        const out: VisualEntity[] = route.map((entry, index) => ({
            id: `stop-${index}`,
            type: "cell",
            label: `${index + 1}. ${nodes[entry.node] ?? entry.node} (${entry.kind === "pickup" ? "pick" : "drop"} r${entry.request})`,
            value: entry.node,
            state: states.get(`stop-${index}`) ?? "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, node: entry.node },
        }));
        out.push({
            id: "depot",
            type: "cell",
            label: nodes[0] ?? "Depot",
            value: 0,
            state: "highlight",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: 0, node: 0 },
        });
        return out;
    };

    const snap = (
        message: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const current = simulate(route);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: message,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                cost: current.cost,
                feasible: current.feasible,
                accepted: [...accepted],
                rejected: [...rejected],
                route: route.map((entry) => entry.node),
                ...extra,
            },
        };
        step += 1;
        states.clear();
        return frame;
    };

    yield snap("Initialize: the vehicle waits at the depot with an empty route.", 0);

    for (const [requestIndex, request] of requests.entries()) {
        const [pickup, dropoff, earliest, latest] = request;
        yield snap(
            `Request ${requestIndex}: pickup ${nodes[pickup]} (from ${earliest}), dropoff ${nodes[dropoff]} (by ${latest}).`,
            1,
        );
        yield snap(`Enumerate every insertion pair i < j for request ${requestIndex}.`, 2);
        let bestCost = Infinity;
        let bestRoute: Entry[] | null = null;
        for (let i = 0; i <= route.length; i += 1) {
            for (let j = i + 1; j <= route.length + 1; j += 1) {
                const candidate = [...route];
                candidate.splice(i, 0, { node: pickup, request: requestIndex, kind: "pickup" });
                candidate.splice(j, 0, { node: dropoff, request: requestIndex, kind: "dropoff" });
                const result = simulate(candidate);
                yield snap(
                    `Insert pickup at ${i} and dropoff at ${j}: ${result.feasible ? "feasible" : "infeasible"} with cost ${result.cost} and clock ${result.time}.`,
                    3,
                    { insertion: [i, j], candidateCost: result.cost },
                );
                if (result.feasible && result.cost < bestCost) {
                    bestCost = result.cost;
                    bestRoute = candidate;
                    yield snap(`New cheapest feasible insertion at cost ${bestCost}.`, 4, {
                        insertion: [i, j],
                        best: bestCost,
                    });
                }
            }
        }
        if (bestRoute === null) {
            rejected.push(requestIndex);
            yield snap(`No feasible insertion for request ${requestIndex}: reject it.`, 5);
        } else {
            route.splice(0, route.length, ...bestRoute);
            accepted.push(requestIndex);
            yield snap(
                `Accept request ${requestIndex} with the cheapest insertion, cost ${bestCost}.`,
                5,
            );
        }
    }

    const final = simulate(route);
    yield snap(
        `Done: route [Depot, ${route.map((entry) => nodes[entry.node]).join(", ")}], cost ${final.cost}, accepted [${accepted.join(", ")}], rejected [${rejected.join(", ")}].`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "dial-a-ride",
    name: "Dial-a-Ride Insertion",
    category: "shortest-path",
    complexity: { time: "O(requests · route³)", space: "O(requests + route)" },
    defaultInput: {
        nodes: ["Depot", "P1", "D1", "P2", "D2"],
        travel: [
            [0, 2, 5, 4, 7],
            [2, 0, 3, 2, 5],
            [5, 3, 0, 3, 2],
            [4, 2, 3, 0, 3],
            [7, 5, 2, 3, 0],
        ],
        requests: [
            [1, 2, 0, 10],
            [3, 4, 2, 12],
        ],
        capacity: 2,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize: route ← [depot], load ← 0, clock ← 0",
        "for each request (pickup, dropoff, earliest, latest):",
        "    enumerate every pair of positions i < j for pickup and dropoff:",
        "        simulate: add travel times, wait for earliest, check capacity and latest",
        "        if the simulation is feasible, record the insertion cost",
        "    keep the cheapest feasible insertion; if none exists, reject the request",
        "done: report the route, its cost, and the accepted requests",
    ],
    education: {
        intuition:
            "Building a ride route request by request is cheap to compute and easy to repair. For one request, trying both stop positions in every gap is a small search, and the simulation rejects any plan that breaks precedence, capacity, or a deadline before it is priced. Keeping the cheapest feasible plan greedily grows a route that always stays valid.",
        invariants: [
            "Every dropoff appears after its pickup in the route.",
            "The number of riders on board never exceeds the capacity.",
            "No stop is visited after its latest time, given waiting at pickups.",
        ],
        correctness:
            "The simulation replays the candidate route exactly, so it accepts precisely the routes that satisfy precedence, capacity, and time windows. The greedy keeps a feasible route after every request, which proves by induction that the final route is feasible. It is not optimal: a locally cheap insertion can block a later request, so the exact optimum may be smaller.",
        complexityRationale:
            "A route of length r has O(r²) insertion pairs, and each simulation walks r stops, so one request costs O(r³). Over all requests that is O(requests · route³), and the stored route is O(requests).",
        uses: [
            "Paratransit and shuttle dispatch",
            "Last-mile delivery with pickup and delivery",
            "Teaching feasibility checks inside a greedy search",
        ],
        references: [
            "Savelsbergh and Sol, 'The General Pickup and Delivery Problem', Transportation Science, 1995",
            "Cordeau and Laporte, 'The Dial-a-Ride Problem: Models and Algorithms', Annals of Operations Research, 2007",
        ],
        workedExample:
            "With P1 and D1 three time units apart and a deadline of 10, the first request is inserted as Depot → P1 → D1 at cost 5. The second request must share the vehicle; the cheapest feasible interleaving keeps at most two riders on board and still reaches D2 by 12.",
    },
};

export default module;
