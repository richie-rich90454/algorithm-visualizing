/**
 * raptor-transit-routing.ts - RAPTOR (Round-Based Public Transit Routing)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RAPTOR computes earliest arrival times in a transit network by rounds, where
 * round k allows at most k rides. Within a round it scans every route once: it
 * finds the earliest stop where the previous round's labels let a passenger
 * board, then rides forward updating each stop with cumulative travel time.
 * Because a round only reads the previous round's labels, each round is a
 * clean transfer count, and the labels converge to the true earliest arrival.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R * S) for R rounds and S route-stop scans
 *   Space: O(S + R) for labels and predecessors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The stop being boarded is YELLOW (active).
 *   - Stops improved in the current round are ORANGE (comparing).
 *   - The final route is CYAN (path).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

interface RouteInput {
    id?: string;
    stops: string[];
    offsets: number[];
}

interface Task {
    stops?: string[];
    routes?: RouteInput[];
    source?: string;
    target?: string;
    departure?: number;
    transferTime?: number;
}

const DEFAULT_STOPS = ["A", "B", "C", "D", "E", "F"];
const DEFAULT_ROUTES: RouteInput[] = [
    { id: "R0", stops: ["A", "B", "C"], offsets: [0, 3, 7] },
    { id: "R1", stops: ["A", "D", "E"], offsets: [0, 5, 9] },
    { id: "R2", stops: ["B", "D", "F"], offsets: [0, 2, 8] },
    { id: "R3", stops: ["C", "E", "F"], offsets: [0, 4, 6] },
];
const MAX_ROUNDS = 12;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const stops = Array.isArray(task.stops) && task.stops.length > 0 ? task.stops : DEFAULT_STOPS;
    const stopSet = new Set(stops);
    const rawRoutes =
        Array.isArray(task.routes) && task.routes.length > 0 ? task.routes : DEFAULT_ROUTES;
    const routes = rawRoutes
        .map((route) => {
            const routeStops: string[] = [];
            const offsets: number[] = [];
            route.stops.forEach((stop, i) => {
                const offset = Number(route.offsets?.[i] ?? i);
                if (!stopSet.has(stop) || !Number.isFinite(offset)) return;
                if (routeStops.length > 0 && offset <= (offsets[offsets.length - 1] as number))
                    return;
                routeStops.push(stop);
                offsets.push(offset);
            });
            return { stops: routeStops, offsets };
        })
        .filter((route) => route.stops.length >= 2);

    const source = task.source && stopSet.has(task.source) ? task.source : (stops[0] as string);
    const target =
        task.target && stopSet.has(task.target) ? task.target : (stops[stops.length - 1] as string);
    const departure = Number.isFinite(task.departure) ? (task.departure as number) : 0;
    const transferTime = Number.isFinite(task.transferTime)
        ? Math.max(0, task.transferTime as number)
        : 2;

    const nodes: VisualEntity[] = makeGraphNodes(stops);
    const edges: VisualEdge[] = [];
    routes.forEach((route, ri) => {
        for (let i = 0; i + 1 < route.stops.length; i += 1) {
            edges.push({
                id: `route-${ri}-${i}`,
                sourceId: `node-${route.stops[i]}`,
                targetId: `node-${route.stops[i + 1]}`,
                label: String((route.offsets[i + 1] as number) - (route.offsets[i] as number)),
                state: "idle",
                directed: true,
            });
        }
    });

    const arrival = new Map<string, number>(stops.map((stop) => [stop, Infinity]));
    arrival.set(source, departure);
    const parent = new Map<string, { stop: string; route: number }>();
    const nodeState = new Map<string, EntityState>();
    const edgeState = new Map<string, EntityState>();
    let currentRound = 0;
    let improvements = 0;
    let step = 0;

    const snap = (description: string, codeLineNumber: number, final = false): VisualFrame => {
        const pathStops = new Set<string>();
        if (final) {
            let cursor: string | undefined = target;
            for (let guard = 0; cursor !== undefined && guard <= stops.length + 1; guard += 1) {
                pathStops.add(cursor);
                cursor = parent.get(cursor)?.stop;
            }
        }
        const entities = nodes.map((node) => {
            const label = node.id.replace("node-", "");
            const time = arrival.get(label) ?? Infinity;
            let state: EntityState = nodeState.get(label) ?? "unvisited";
            if (pathStops.has(label)) state = "path";
            return {
                ...node,
                label: `${label} t=${time === Infinity ? "∞" : time}`,
                state,
                metadata: { ...node.metadata, time: time === Infinity ? -1 : time },
            };
        });
        const visualEdges = edges.map((edge) => ({
            ...edge,
            state: edgeState.get(edge.id) ?? "idle",
        }));
        const stepNumber = step;
        step += 1;
        return {
            stepNumber,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                round: currentRound,
                improvements,
                arrival: arrival.get(target) ?? Infinity,
                transfers: currentRound,
            },
        };
    };

    yield snap(
        `RAPTOR from ${source} at time ${departure} to ${target} over ${routes.length} route(s); transfer time ${transferTime}.`,
        0,
    );

    let prev = new Map<string, number>(arrival);
    for (
        let round = 0;
        round <= Math.min(MAX_ROUNDS, routes.length + stops.length + 1);
        round += 1
    ) {
        currentRound = round;
        yield snap(`Round ${round}: at most ${round} ride(s) are allowed.`, 1);
        yield snap(
            `Boarding labels come from round ${Math.max(0, round - 1)}; transfers add ${transferTime}.`,
            2,
        );

        let improvedThisRound = false;
        const improvedStops: string[] = [];

        for (let ri = 0; ri < routes.length; ri += 1) {
            const route = routes[ri] as { stops: string[]; offsets: number[] };
            for (const key of edgeState.keys()) edgeState.set(key, "idle");
            for (let i = 0; i + 1 < route.stops.length; i += 1)
                edgeState.set(`route-${ri}-${i}`, "active");
            for (const key of nodeState.keys()) nodeState.set(key, "unvisited");
            yield snap(`Scan route ${ri}: ${route.stops.join(" → ")}.`, 3);

            let boardIndex = -1;
            let boardTime = Infinity;
            for (let i = 0; i < route.stops.length; i += 1) {
                const stop = route.stops[i] as string;
                const ready = (prev.get(stop) ?? Infinity) + (round > 0 ? transferTime : 0);
                if (ready <= boardTime) {
                    boardTime = ready;
                    boardIndex = i;
                }
            }
            if (boardIndex < 0 || boardTime === Infinity) continue;

            nodeState.set(route.stops[boardIndex] as string, "active");
            yield snap(`Board route ${ri} at ${route.stops[boardIndex]} at time ${boardTime}.`, 4);

            for (let i = boardIndex + 1; i < route.stops.length; i += 1) {
                const stop = route.stops[i] as string;
                const candidate =
                    boardTime +
                    ((route.offsets[i] as number) - (route.offsets[boardIndex] as number));
                if (candidate < (arrival.get(stop) ?? Infinity)) {
                    arrival.set(stop, candidate);
                    parent.set(stop, { stop: route.stops[boardIndex] as string, route: ri });
                    improvedThisRound = true;
                    improvedStops.push(stop);
                    nodeState.set(stop, "comparing");
                    yield snap(`Relax ${stop} to ${candidate} along route ${ri}.`, 5);
                }
            }
        }

        improvements += improvedStops.length;
        if (improvedThisRound) {
            yield snap(`Predecessors recorded for ${improvedStops.join(", ")}.`, 6);
        }
        prev = new Map(arrival);
        if (!improvedThisRound) break;
    }

    const finalTime = arrival.get(target) ?? Infinity;
    let cursor: string | undefined = target;
    for (let guard = 0; cursor !== undefined && guard <= stops.length + 1; guard += 1) {
        const link = parent.get(cursor);
        if (!link) break;
        const routeStops = routes[link.route]?.stops ?? [];
        const from = routeStops.indexOf(link.stop);
        const to = routeStops.indexOf(cursor);
        if (from >= 0 && to > from) {
            for (let k = from; k < to; k += 1) edgeState.set(`route-${link.route}-${k}`, "path");
        }
        cursor = link.stop;
    }
    yield snap(
        finalTime === Infinity
            ? `Done: ${target} is unreachable from ${source}.`
            : `Done: earliest arrival at ${target} is ${finalTime} after ${currentRound} ride round(s).`,
        7,
        true,
    );
}

const module: AlgorithmModule = {
    id: "raptor-transit-routing",
    name: "RAPTOR Transit Routing",
    category: "shortest-path",
    complexity: { time: "O(R * S)", space: "O(S + R)" },
    defaultInput: {
        stops: DEFAULT_STOPS,
        routes: DEFAULT_ROUTES,
        source: "A",
        target: "F",
        departure: 0,
        transferTime: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize arrival[source] ← departure and every other stop ← ∞",
        "for round k = 0, 1, 2, ... until a round improves nothing",
        "use the previous round's arrivals as the boarding labels",
        "for each route in the network",
        "find the earliest stop where boarding the route is possible",
        "ride forward, relaxing each stop with cumulative travel time",
        "record the route and predecessor for every improvement",
        "done: arrival[target] is the earliest time with any number of transfers",
    ],
    education: {
        intuition:
            "Transit routing is easier when you think in rides instead of edges. Round k keeps the earliest arrival at every stop using at most k rides. To go from round k-1 to k, scan each route once: board wherever the previous labels are earliest, then ride the whole route forward. A round that changes nothing means no additional ride can help, so the labels are final.",
        invariants: [
            "After round k, arrival[s] is the earliest time to reach s with at most k rides.",
            "A route is scanned at most once per round.",
            "Boarding always uses the previous round's labels, so each round adds at most one ride.",
        ],
        correctness:
            "Any journey with k rides has a last ride along some route. Before that ride the passenger is at the boarding stop with at most k-1 rides, which the previous round's labels bound from below. The route scan considers boarding there and riding forward, so it finds an arrival no later than the journey. By induction over rounds the labels are exact for each ride budget, and the first round with no improvement has no better journey left.",
        complexityRationale:
            "Each round scans every route's stop sequence once, so O(S) work per round for S route-stop entries, and at most R rounds run before convergence, O(R * S). Labels, predecessors, and the route structures use O(S + R) space.",
        uses: [
            "Public transit journey planning",
            "Multi-modal routing with a transfer penalty",
            "Teaching round-based label setting on structured networks",
        ],
        references: [
            "D. Delling, T. Pajor, and R. F. Werneck, Round-Based Public Transit Routing, 2012",
            "H. Bast et al., Route Planning in Transportation Networks, 2016",
        ],
        workedExample:
            "From A at time 0, round 0 boards R0 at A and reaches B at 3 and C at 7, and boards R1 at A to reach D at 5 and E at 9. Round 1 uses those labels: R2 boards B at 3 to reach F at 11, while R3 boards C at 7 to reach F at 13. The earliest arrival at F is 11.",
    },
};

export default module;
