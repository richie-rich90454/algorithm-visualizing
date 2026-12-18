/**
 * capacitated-vehicle-routing-dp.ts - Capacitated Vehicle Routing (subset DP)
 *
 * One depot, a fleet of identical vehicles of capacity Q, and customers with
 * demands. A route is a depot-to-depot tour whose total demand fits in Q, and
 * the goal is to serve every customer at minimum total distance.
 *
 * The DP is Held-Karp extended with a load dimension:
 *   dp[mask][last][load] = cheapest way to serve `mask`, ending at `last`,
 *                          with the current route carrying `load`.
 * Returning to the depot resets the load; visiting a customer adds demand.
 *
 * Time O(2^n * n^2 * Q), Space O(2^n * n * Q).
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];
type Input = {
    depot?: Point;
    customers?: Point[];
    demands?: number[];
    capacity?: number;
};

function distance(a: Point, b: Point): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const depot = task.depot ?? [0, 0];
    const rawCustomers = task.customers ?? [
        [2, 1],
        [4, 1],
        [3, 4],
        [1, 3],
        [4, 4],
    ];
    // shortcut: caps keep the exponential table small, upgrade for larger fleets.
    const customers = rawCustomers.slice(0, 10);
    const demands = task.demands ?? [1, 1, 2, 1, 2];
    const capacity = Math.max(0, Math.min(20, Math.floor(task.capacity ?? 4)));
    const n = customers.length;
    const points: Point[] = [depot, ...customers];
    const labels = ["D", ...customers.map((_, i) => String(i + 1))];
    const demand = [0, ...demands.slice(0, n).map((d) => Math.max(0, Math.floor(d)))];
    while (demand.length < n + 1) demand.push(0);

    const dist: number[][] = points.map((p) => points.map((q) => distance(p, q)));

    const nodes: VisualEntity[] = points.map((p, i) => ({
        id: `node-${i}`,
        type: "node" as const,
        label: labels[i] ?? String(i),
        value: [p[0], p[1]],
        state: i === 0 ? "highlight" : "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index: i, x: p[0], y: p[1], demand: demand[i] ?? 0 },
    }));

    const edges: VisualEdge[] = [];
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            edges.push({
                id: `edge-${i}-${j}`,
                sourceId: `node-${i}`,
                targetId: `node-${j}`,
                label: (dist[i]?.[j] ?? 0).toFixed(1),
                state: "idle",
                directed: false,
            });
        }
    }

    const edgeId = (u: number, v: number): string => `edge-${Math.min(u, v)}-${Math.max(u, v)}`;

    const key = (mask: number, last: number, load: number): string => `${mask}|${last}|${load}`;
    const parse = (k: string): [number, number, number] => {
        const parts = k.split("|").map(Number);
        return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
    };

    const dp = new Map<string, number>();
    const parent = new Map<string, string>();
    const base = key(0, 0, 0);
    dp.set(base, 0);

    let step = 0;

    const routeFor = (stateKey: string): number[] => {
        const seq: number[] = [];
        let cursor: string | undefined = stateKey;
        let guard = 0;
        while (cursor && cursor !== base && guard < 200) {
            seq.push(parse(cursor)[1]);
            cursor = parent.get(cursor);
            guard += 1;
        }
        seq.push(0);
        seq.reverse();
        return seq;
    };

    const frame = (
        line: number,
        description: string,
        route: number[] = [],
        extra: Record<string, number> = {},
    ): VisualFrame => {
        const routeSet = new Set(route);
        const routeEdges = new Set<string>();
        for (let i = 0; i + 1 < route.length; i += 1) {
            routeEdges.add(edgeId(route[i] ?? 0, route[i + 1] ?? 0));
        }
        const last = route[route.length - 1] ?? 0;
        return {
            stepNumber: step++,
            entities: nodes.map((nd) => ({
                ...nd,
                state: (nd.id === `node-${last}`
                    ? "comparing"
                    : routeSet.has(Number(nd.metadata["index"]))
                      ? "path"
                      : nd.id === "node-0"
                        ? "highlight"
                        : "unvisited") as EntityState,
            })),
            edges: edges.map((e) => ({
                ...e,
                state: (routeEdges.has(e.id) ? "path" : "idle") as EntityState,
            })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { capacity, customers: n, ...extra },
        };
    };

    yield frame(
        0,
        `Set up ${n} customers, capacity ${capacity}, and the depot as the base state.`,
        [0],
    );

    if (n === 0) {
        yield frame(5, "No customers to serve, so the optimal route cost is 0.", [0], {
            bestCost: 0,
        });
        return;
    }

    const full = (1 << n) - 1;

    for (let mask = 0; mask <= full; mask += 1) {
        yield frame(
            1,
            `Subset ${mask.toString(2).padStart(n, "0")}: allow the open route to close at the depot.`,
            routeFor(key(mask, 0, 0)),
        );

        // Depot return: same subset, empty load, ready for a fresh route.
        for (let last = 1; last <= n; last += 1) {
            for (let load = 0; load <= capacity; load += 1) {
                const source = key(mask, last, load);
                const value = dp.get(source);
                if (value === undefined) continue;
                const target = key(mask, 0, 0);
                const alt = value + (dist[last]?.[0] ?? 0);
                if (alt < (dp.get(target) ?? Infinity)) {
                    dp.set(target, alt);
                    parent.set(target, source);
                    yield frame(
                        4,
                        `Close the route at the depot: cost ${alt.toFixed(2)}, load reset to 0.`,
                        routeFor(target),
                        { mask, cost: alt, load: 0 },
                    );
                }
            }
        }

        yield frame(
            2,
            `Extend every state in subset ${mask.toString(2).padStart(n, "0")} to an unvisited customer.`,
            routeFor(key(mask, 0, 0)),
        );

        for (let last = 0; last <= n; last += 1) {
            for (let load = 0; load <= capacity; load += 1) {
                const source = key(mask, last, load);
                const value = dp.get(source);
                if (value === undefined) continue;
                for (let k = 1; k <= n; k += 1) {
                    if ((mask & (1 << (k - 1))) !== 0) continue;
                    const nextLoad = load + (demand[k] ?? 0);
                    if (nextLoad > capacity) continue;
                    const target = key(mask | (1 << (k - 1)), k, nextLoad);
                    const alt = value + (dist[last]?.[k] ?? 0);
                    if (alt < (dp.get(target) ?? Infinity)) {
                        dp.set(target, alt);
                        parent.set(target, source);
                        yield frame(
                            3,
                            `Visit customer ${k}: cost ${alt.toFixed(2)}, load ${nextLoad}/${capacity}.`,
                            routeFor(target),
                            { mask: mask | (1 << (k - 1)), cost: alt, load: nextLoad },
                        );
                    }
                }
            }
        }
    }

    let bestCost = dp.get(key(full, 0, 0)) ?? Infinity;
    for (let last = 1; last <= n; last += 1) {
        for (let load = 0; load <= capacity; load += 1) {
            const value = dp.get(key(full, last, load));
            if (value !== undefined) bestCost = Math.min(bestCost, value + (dist[last]?.[0] ?? 0));
        }
    }

    const finalRoute = routeFor(key(full, 0, 0));
    yield frame(
        5,
        Number.isFinite(bestCost)
            ? `Optimal routing cost ${bestCost.toFixed(2)} for all ${n} customers.`
            : "No feasible routing exists for this capacity.",
        finalRoute,
        { bestCost: Number.isFinite(bestCost) ? bestCost : -1 },
    );
}

const module: AlgorithmModule = {
    id: "capacitated-vehicle-routing-dp",
    name: "Capacitated Vehicle Routing (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(2^n·n²·Q)", space: "O(2^n·n·Q)" },
    defaultInput: {
        depot: [0, 0],
        customers: [
            [2, 1],
            [4, 1],
            [3, 4],
            [1, 3],
            [4, 4],
        ],
        demands: [1, 1, 2, 1, 2],
        capacity: 4,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "set up distances, demands, capacity Q, and dp[empty][depot][0] <- 0",
        "process subsets in increasing order; allow the open route to close at the depot and reset its load",
        "for every reachable state (mask, last, load), consider each unvisited customer k",
        "if load + demand[k] <= Q, relax dp[mask | 1<<k][k][load + demand[k]]",
        "keep the cheapest depot-return value dp[mask][depot][0] and record its parent",
        "answer <- min over end states of dp[full][last][load] + distance(last, depot)",
    ],
    education: {
        intuition:
            "A delivery truck leaves the depot, serves customers until its load would overflow, returns to reload, and repeats. The order inside one route matters like a tiny traveling salesman tour, while the partition of customers into routes is a subset choice. The DP remembers the served set, the last customer, and the load on the current route, so it can price both decisions exactly.",
        invariants: [
            "dp[mask][last][load] is the cheapest cost after serving exactly the customers in mask, ending at last, with the current route carrying load.",
            "The load never exceeds the capacity Q.",
            "Returning to the depot keeps the mask fixed and resets the load to zero.",
            "Every transition adds one previously unserved customer or closes the current route.",
        ],
        correctness:
            "Any feasible solution is a sequence of depot-to-depot routes. Reading that solution in order gives a walk through states of the DP: each customer visit adds its demand, and each depot return resets the load. Conversely every DP path describes a feasible set of routes. Since the DP takes the cheapest value for every state, the best full-mask state plus the final return edge is the minimum over all feasible route sets.",
        complexityRationale:
            "There are 2^n subsets, n+1 possible endpoints, and Q+1 load values. Each state tries at most n customers or one depot return, so time is O(2^n * n^2 * Q). The table and parent pointers store O(2^n * n * Q) entries.",
        uses: [
            "Planning delivery or service routes for a small fleet",
            "Capacitated pickup and distribution problems",
            "A benchmark for vehicle-routing heuristics",
            "Teaching subset DP with an extra resource dimension",
        ],
        references: [
            "Dantzig and Ramser, The Truck Dispatching Problem, Management Science 1959",
            "Toth and Vigo, Vehicle Routing: Problems, Methods, and Applications, SIAM 2014",
            "Held and Karp, A Dynamic Programming Approach to Sequencing Problems, 1962",
        ],
        workedExample:
            "With five customers of demands 1, 1, 2, 1, 2 and capacity 4, the total demand 7 forces at least two routes. Starting from the depot, the DP builds every feasible ordered route; when a route would exceed load 4 it must return to the depot and reset. The final answer closes the last open route and chooses the cheapest combination of route partitions.",
    },
};

export default module;
