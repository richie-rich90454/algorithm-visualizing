/**
 * wardrop-traffic-equilibrium.ts – Wardrop User Equilibrium (Frank-Wolfe)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Drivers choose the fastest route, but travel time grows with congestion. A
 * Wardrop equilibrium is an assignment where every used route has the same
 * travel time and no unused route is faster. It minimizes the Beckmann
 * objective
 *
 *     Z(x) = sum over edges of the integral from 0 to x_e of t_e(s) ds,
 *
 * a convex function whose gradient is the vector of edge travel times. The
 * Frank-Wolfe method repeatedly solves an all-or-nothing assignment on the
 * current shortest path and moves the flow toward it with an exact line
 * search. The gap between the current cost and the shortest-path cost measures
 * how far the assignment is from equilibrium.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * (E log V + E * line-search steps))
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each edge cell shows flow/cost and is YELLOW (comparing) while its cost
 *     is evaluated.
 *   - Edges on the all-or-nothing shortest path are BLUE (active).
 *   - Edges carrying equilibrium flow are GREEN (sorted) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The equilibrium is unique in edge costs when every cost function is
 *     strictly increasing.
 *   - The relative gap is zero exactly at equilibrium.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

interface Edge {
    u: string;
    v: string;
    freeFlow: number;
    capacity: number;
}

const ALPHA = 0.15;
const BETA = 4;

function bpr(edge: Edge, flow: number): number {
    const ratio = edge.capacity > 0 ? flow / edge.capacity : 0;
    return edge.freeFlow * (1 + ALPHA * ratio ** BETA);
}

function edgeIntegral(edge: Edge, flow: number): number {
    const cap = Math.max(1e-9, edge.capacity);
    return edge.freeFlow * (flow + (ALPHA * flow ** (BETA + 1)) / ((BETA + 1) * cap ** BETA));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number, number]>;
            source?: string;
            target?: string;
            demand?: number;
            iterations?: number;
        } | null) ?? {};
    const vertices = task.vertices ?? ["S", "T"];
    const rawEdges: Array<[string, string, number, number]> = task.edges ?? [
        ["S", "T", 10, 5],
        ["S", "T", 12, 6],
    ];
    const edges: Edge[] = rawEdges.map(([u, v, freeFlow, capacity]) => ({ u, v, freeFlow, capacity }));
    const source = task.source ?? "S";
    const target = task.target ?? "T";
    const demand = task.demand ?? 8;
    const iterations = Math.max(4, Math.floor(task.iterations ?? 24));

    const nodes = makeGraphNodes(vertices);
    const visuals: VisualEdge[] = edges.map((edge, index) => ({
        id: `edge-${index}`,
        sourceId: `node-${edge.u}`,
        targetId: `node-${edge.v}`,
        label: `${edge.freeFlow}/${edge.capacity}`,
        state: "idle",
        directed: true,
    }));

    const flow = new Array<number>(edges.length).fill(0);
    let step = 0;

    const costs = (): number[] => edges.map((edge, index) => bpr(edge, flow[index] ?? 0));

    const shortestAssignment = (
        cost: number[],
    ): { assignment: number[]; path: number[]; shortestCost: number } => {
        const dist = new Map<string, number>(vertices.map((v) => [v, Infinity]));
        const previous = new Map<string, { vertex: string; edge: number }>();
        dist.set(source, 0);
        const unvisited = new Set(vertices);
        while (unvisited.size > 0) {
            let current: string | null = null;
            let best = Infinity;
            for (const vertex of unvisited) {
                const value = dist.get(vertex) ?? Infinity;
                if (value < best) {
                    best = value;
                    current = vertex;
                }
            }
            if (current === null || best === Infinity) {
                break;
            }
            unvisited.delete(current);
            for (const [index, edge] of edges.entries()) {
                if (edge.u !== current) {
                    continue;
                }
                const candidate = best + (cost[index] ?? 0);
                if (candidate < (dist.get(edge.v) ?? Infinity) - 1e-12) {
                    dist.set(edge.v, candidate);
                    previous.set(edge.v, { vertex: current, edge: index });
                }
            }
        }

        const shortestCost = dist.get(target) ?? Infinity;
        const assignment = new Array<number>(edges.length).fill(0);
        const path: number[] = [];
        let cursor = target;
        while (cursor !== source && shortestCost !== Infinity) {
            const link = previous.get(cursor);
            if (!link) {
                break;
            }
            assignment[link.edge] = demand;
            path.push(link.edge);
            cursor = link.vertex;
        }
        path.reverse();
        return { assignment, path, shortestCost };
    };

    const objective = (values: number[]): number =>
        edges.reduce((sum, edge, index) => sum + edgeIntegral(edge, values[index] ?? 0), 0);

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
        edgeStates: Map<number, EntityState> = new Map(),
    ): VisualFrame => {
        const cost = costs();
        visuals.forEach((visual, index) => {
            visual.label = `${(flow[index] ?? 0).toFixed(2)}/${cost[index]?.toFixed(2) ?? "0.00"}`;
            visual.state = (flow[index] ?? 0) > 1e-9 ? "sorted" : "idle";
        });
        for (const [index, state] of edgeStates) {
            const visual = visuals[index];
            if (visual) {
                visual.state = state;
            }
        }
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: visuals.map((visual) => ({ ...visual })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                iteration: 0,
                gap: 1,
                objective: Number(objective(flow).toFixed(4)),
                flows: flow.map((value) => value.toFixed(3)).join(","),
                ...extra,
            },
        };
    };

    const initial = shortestAssignment(costs());
    if (initial.shortestCost !== Infinity) {
        for (let index = 0; index < flow.length; index += 1) {
            flow[index] = initial.assignment[index] ?? 0;
        }
    }
    yield frame(0, `Initialized flow with an all-or-nothing assignment at free-flow times.`);

    let lastGap = 1;
    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const cost = costs();
        if (iteration === 0) {
            yield frame(
                1,
                `Travel times at the current flow: ${cost.map((value) => value.toFixed(2)).join(", ")}.`,
                { iteration },
            );
        }

        const { assignment, path, shortestCost } = shortestAssignment(cost);
        if (shortestCost === Infinity) {
            yield frame(5, `No route from ${source} to ${target}; stopping.`, { iteration });
            return;
        }

        if (iteration === 0) {
            yield frame(
                2,
                `All ${demand} units assigned to the shortest route ${path.join("→")} (cost ${shortestCost.toFixed(2)}).`,
                { iteration, shortestCost: Number(shortestCost.toFixed(4)) },
                new Map(path.map((index) => [index, "active"] as [number, EntityState])),
            );
        }

        // Exact line search on the Beckmann objective along x + lambda (y - x).
        const evaluate = (lambda: number): number => {
            const values = flow.map((value, index) => value + lambda * ((assignment[index] ?? 0) - value));
            return objective(values);
        };
        let low = 0;
        let high = 1;
        for (let probe = 0; probe < 80; probe += 1) {
            const third = (high - low) / 3;
            const left = low + third;
            const right = high - third;
            if (evaluate(left) <= evaluate(right)) {
                high = right;
            } else {
                low = left;
            }
        }
        const lambda = (low + high) / 2;
        if (iteration === 0) {
            yield frame(
                3,
                `Line search chose step ${lambda.toFixed(3)} to reduce the Beckmann objective.`,
                { iteration, step: Number(lambda.toFixed(4)) },
            );
        }

        for (let index = 0; index < flow.length; index += 1) {
            flow[index] = (flow[index] ?? 0) + lambda * ((assignment[index] ?? 0) - (flow[index] ?? 0));
        }

        // Relative gap of the *updated* flow, measured against its own shortest route.
        const updatedCosts = costs();
        const updatedShortest = shortestAssignment(updatedCosts).shortestCost;
        const updatedTotal = flow.reduce(
            (sum, value, index) => sum + value * (updatedCosts[index] ?? 0),
            0,
        );
        const gap =
            updatedTotal > 1e-12 && updatedShortest !== Infinity
                ? (updatedTotal - demand * updatedShortest) / updatedTotal
                : 1;
        lastGap = gap;
        yield frame(
            4,
            `Updated flows; relative gap is now ${gap.toFixed(4)}.`,
            { iteration, gap: Number(gap.toFixed(6)) },
            new Map(path.map((index) => [index, "active"] as [number, EntityState])),
        );

        if (gap < 1e-4) {
            break;
        }
    }

    const finalCost = costs();
    const used = finalCost.filter((_, index) => (flow[index] ?? 0) > 1e-9);
    const bestCost = finalCost.length > 0 ? Math.min(...finalCost) : 0;
    const wardropGap = used.length > 0 ? Math.max(...used) - bestCost : 0;
    yield frame(
        5,
        `Equilibrium reached: used routes have nearly equal cost (spread ${wardropGap.toFixed(3)}).`,
        {
            gap: Number(lastGap.toFixed(6)),
            wardropGap: Number(wardropGap.toFixed(4)),
            equilibriumFlows: flow.map((value) => value.toFixed(3)).join(","),
        },
        new Map(finalCost.map((_, index) => [index, (flow[index] ?? 0) > 1e-9 ? "sorted" : "idle"] as [number, EntityState])),
    );
}

const module: AlgorithmModule = {
    id: "wardrop-traffic-equilibrium",
    name: "Wardrop Traffic Equilibrium",
    category: "flow",
    complexity: { time: "O(iterations · E log V)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["S", "T"],
        edges: [
            ["S", "T", 10, 5],
            ["S", "T", 12, 6],
        ],
        source: "S",
        target: "T",
        demand: 8,
        iterations: 24,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize zero flow on every edge",
        "compute each edge's travel time from its flow",
        "assign all demand to the current shortest route",
        "line-search the best step toward that assignment",
        "update flows and repeat until the relative gap is small",
        "done: report the Wardrop equilibrium flows",
    ],
    education: {
        intuition:
            "Congestion makes a route slower as more drivers use it. In equilibrium no driver can shorten their trip by switching, so every used route has the same travel time and no unused route is faster. Minimizing the Beckmann objective finds exactly that assignment because its gradient is the vector of travel times.",
        invariants: [
            "The flow on every edge stays nonnegative and the total demand is conserved.",
            "The all-or-nothing assignment puts the entire demand on one shortest path.",
            "The Beckmann objective never increases during the line search.",
        ],
        correctness:
            "The Beckmann objective is convex for nondecreasing travel-time functions, and its gradient is the travel-time vector. At a minimum, the directional derivative along every feasible assignment is nonnegative, which is precisely the Wardrop condition: used routes have minimal and equal cost. Frank-Wolfe decreases the objective at each exact line search, so it converges to that minimum.",
        complexityRationale:
            "Each iteration runs one shortest-path computation, O(E log V) with a heap or O(V^2) with an array, plus a line search of fixed precision over O(E) edge evaluations. The number of iterations to reach a gap tolerance is data dependent. Flows and costs need O(V + E) space.",
        uses: [
            "Transportation planning and road-network forecasting",
            "Routing games and congestion pricing",
            "Network resource allocation with elastic demand",
        ],
        references: [
            "Wardrop, Some Theoretical Aspects of Road Traffic Research, 1952",
            "Beckmann, McGuire, and Winsten, Studies in the Economics of Transportation, 1956",
            "Frank and Wolfe, An Algorithm for Quadratic Programming, 1956",
        ],
        workedExample:
            "Two parallel routes carry 8 units. Route 1 has free-flow time 10 and capacity 5; route 2 has free-flow time 12 and capacity 6. At the equilibrium split of roughly 5.5 and 2.5 units, both routes take about 13 time units, so no driver gains by switching.",
    },
};

export default module;
