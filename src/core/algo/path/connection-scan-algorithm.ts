/**
 * connection-scan-algorithm.ts - Connection Scan Algorithm (CSA)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A timetable is a list of connections, each leaving one stop at a departure
 * time and reaching another at an arrival time. CSA sorts every connection by
 * departure time and scans the list exactly once, keeping the earliest arrival
 * at each stop. A connection can be caught when the passenger is ready at its
 * departure stop, and it improves a stop when it arrives earlier than the best
 * known time. Because departures only increase, one pass is enough.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C log C) to sort plus O(C) to scan C connections
 *   Space: O(S + C) for the labels and the sorted timetable
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The connection being scanned is YELLOW (comparing).
 *   - A caught connection that improves a stop is GREEN (sorted).
 *   - Connections on the final journey are CYAN (path).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    stops?: string[];
    connections?: Array<[string, string, number, number]>;
    source?: string;
    target?: string;
    departure?: number;
    transferTime?: number;
}

const DEFAULT_STOPS = ["A", "B", "C", "D", "E"];
const DEFAULT_CONNECTIONS: Array<[string, string, number, number]> = [
    ["A", "B", 0, 5],
    ["A", "C", 2, 6],
    ["B", "C", 6, 8],
    ["C", "D", 9, 12],
    ["B", "D", 7, 15],
    ["C", "E", 13, 20],
    ["D", "E", 15, 18],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const stops = Array.isArray(task.stops) && task.stops.length > 0 ? task.stops : DEFAULT_STOPS;
    const stopSet = new Set(stops);
    const raw = Array.isArray(task.connections) ? task.connections : DEFAULT_CONNECTIONS;
    const connections = raw
        .map(([from, to, departure, arrival]) => [
            String(from),
            String(to),
            Number(departure),
            Number(arrival),
        ] as [string, string, number, number])
        .filter(
            ([from, to, departure, arrival]) =>
                stopSet.has(from) &&
                stopSet.has(to) &&
                from !== to &&
                Number.isFinite(departure) &&
                Number.isFinite(arrival) &&
                arrival >= departure,
        );
    const source = task.source && stopSet.has(task.source) ? task.source : (stops[0] as string);
    const target = task.target && stopSet.has(task.target) ? task.target : (stops[stops.length - 1] as string);
    const departure = Number.isFinite(task.departure) ? (task.departure as number) : 0;
    const transferTime = Number.isFinite(task.transferTime) ? Math.max(0, task.transferTime as number) : 2;

    const earliest = new Map<string, number>(stops.map((stop) => [stop, Infinity]));
    const ready = new Map<string, number>(stops.map((stop) => [stop, Infinity]));
    earliest.set(source, departure);
    ready.set(source, departure);
    const parent = new Map<string, number>();
    const nodeState = new Map<string, EntityState>();
    const edgeState = new Map<number, EntityState>();
    let checked = 0;
    let updates = 0;
    let step = 0;

    const edges: VisualEdge[] = connections.map(([from, to, dep, arr], index) => ({
        id: `conn-${index}`,
        sourceId: `node-${from}`,
        targetId: `node-${to}`,
        label: `${dep}-${arr}`,
        state: "idle",
        directed: true,
    }));

    const snap = (description: string, codeLineNumber: number, final = false): VisualFrame => {
        const pathStops = new Set<string>();
        const pathEdges = new Set<number>();
        if (final) {
            let cursor: string | undefined = target;
            for (let guard = 0; cursor !== undefined && guard <= connections.length + 1; guard += 1) {
                pathStops.add(cursor);
                const index = parent.get(cursor);
                if (index === undefined) break;
                pathEdges.add(index);
                cursor = connections[index]?.[0];
            }
        }
        const entities: VisualEntity[] = stops.map((stop) => {
            const time = earliest.get(stop) ?? Infinity;
            let state: EntityState = nodeState.get(stop) ?? "unvisited";
            if (pathStops.has(stop)) state = "path";
            return {
                id: `node-${stop}`,
                type: "node" as const,
                label: `${stop} t=${time === Infinity ? "∞" : time}`,
                value: stop,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { label: stop, time: time === Infinity ? -1 : time },
            };
        });
        const visualEdges = edges.map((edge, index) => ({
            ...edge,
            state: pathEdges.has(index) ? "path" : (edgeState.get(index) ?? "idle"),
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
                arrival: earliest.get(target) ?? Infinity,
                checked,
                updates,
                path: parent.size,
            },
        };
    };

    yield snap(
        `Timetable with ${connections.length} connection(s) from ${source} at time ${departure} to ${target}; transfer time ${transferTime}.`,
        0,
    );

    const order = connections
        .map((connection, index) => ({ connection, index }))
        .sort((a, b) => a.connection[2] - b.connection[2] || a.index - b.index);
    yield snap(`Connections sorted by departure time: ${order.map((o) => `${o.connection[0]}-${o.connection[1]}@${o.connection[2]}`).join(", ")}.`, 1);

    for (const { connection, index } of order) {
        const [from, to, dep, arr] = connection;
        checked += 1;
        for (const key of nodeState.keys()) nodeState.set(key, "unvisited");
        nodeState.set(from, "active");
        edgeState.set(index, "comparing");
        yield snap(`Scan connection ${from}-${to} departing ${dep} and arriving ${arr}.`, 2);

        const readyAt = ready.get(from) ?? Infinity;
        const catchable = readyAt <= dep;
        yield snap(
            catchable
                ? `Ready at ${from} by ${readyAt}, so the ${dep} departure can be caught.`
                : `Cannot catch it: ready at ${from} only by ${readyAt}, after ${dep}.`,
            3,
        );
        if (!catchable) {
            edgeState.set(index, "idle");
            continue;
        }

        if (arr < (earliest.get(to) ?? Infinity)) {
            earliest.set(to, arr);
            ready.set(to, Math.min(ready.get(to) ?? Infinity, arr + transferTime));
            parent.set(to, index);
            updates += 1;
            edgeState.set(index, "sorted");
            nodeState.set(to, "sorted");
            yield snap(`Improve ${to} to arrival ${arr}.`, 4);
            yield snap(`Remember connection ${from}-${to} as the predecessor of ${to}.`, 5);
        } else {
            edgeState.set(index, "idle");
            nodeState.set(to, "visited");
        }
    }

    yield snap(
        `Scan complete after ${checked} connection(s); later connections depart no earlier, so no improvement can be missed.`,
        6,
    );
    const finalTime = earliest.get(target) ?? Infinity;
    yield snap(
        finalTime === Infinity
            ? `Done: ${target} is unreachable from ${source} in this timetable.`
            : `Done: earliest arrival at ${target} is ${finalTime} after ${updates} improvement(s).`,
        7,
        true,
    );
}

const module: AlgorithmModule = {
    id: "connection-scan-algorithm",
    name: "Connection Scan Algorithm",
    category: "shortest-path",
    complexity: { time: "O(C log C)", space: "O(S + C)" },
    defaultInput: {
        stops: DEFAULT_STOPS,
        connections: DEFAULT_CONNECTIONS,
        source: "A",
        target: "E",
        departure: 0,
        transferTime: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize earliest[source] ← departure, ready[source] ← departure, others ∞",
        "sort all connections by departure time",
        "for each connection (u, v, departure, arrival) in that order",
        "if ready[u] ≤ departure the connection can be caught",
        "if arrival < earliest[v]: set earliest[v] ← arrival",
        "set ready[v] ← arrival + transfer and remember the connection",
        "continue scanning; every later connection departs no earlier",
        "done: earliest[target] is the best arrival time",
    ],
    education: {
        intuition:
            "A timetable is just a sorted list of departures. If you sweep that list once in departure order, by the time a connection appears you already know the earliest time you could be standing at its departure stop, and that time can only improve before later departures. So a single pass settles every stop, with a transfer buffer added when you step off a vehicle.",
        invariants: [
            "earliest[s] is the best arrival time found so far at stop s.",
            "ready[s] is earliest[s] plus the transfer time, or the departure time at the source.",
            "Connections are processed in nondecreasing departure order.",
        ],
        correctness:
            "Consider the optimal journey and its connections in departure order. By induction each of its connections is caught: before it departs, the passenger has arrived at its departure stop no later than the optimal journey does, because all earlier connections of that journey were already scanned and set the labels. The scan therefore reaches the target no later than the optimum, and it can never be earlier than a real journey, so the label is exact.",
        complexityRationale:
            "Sorting C connections costs O(C log C) and the single pass touches each connection once, O(C). Labels and predecessor maps use O(S) and the timetable O(C), for O(S + C) space.",
        uses: [
            "Fast timetable queries in public transit systems",
            "Multi-criteria extensions for arrival time and transfers",
            "A streaming-friendly alternative to round-based transit search",
        ],
        references: [
            "J. Dibbelt, T. Pajor, B. Strasser, and D. Wagner, Intriguingly Simple and Fast Transit Routing, 2013",
            "H. Bast et al., Route Planning in Transportation Networks, 2016",
        ],
        workedExample:
            "From A at time 0, the scan catches A-B (0-5) and A-C (2-6), setting B ready at 7 and C at 8. B-C departs at 6 and is missed, but B-D at 7 is caught, and later C-D at 9 arrives at 12, improving D. The final D-E departure at 15 is caught because D is ready by 14, giving arrival 18 at E.",
    },
};

export default module;
