/**
 * profile-search-timetable.ts – Pareto Profile Search on a Timetable
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A profile query asks for every useful (departure, arrival) pair from a source
 * stop to a target stop: leaving later and arriving no later makes an earlier
 * pair useless. This module runs a multi-label search over connections sorted
 * by departure time. A label (d, a) means "left the source at d and reached
 * this stop at a". Riding a connection keeps d and replaces a with the arrival
 * time, while a frontier at each stop discards dominated labels. The final
 * frontier at the target is the Pareto profile.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C · L) for C connections and L labels per stop
 *   Space: O(S · L + C)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Stops are nodes; connections are directed edges labeled departure→arrival.
 *   - The connection being processed is BLUE (active).
 *   - Stops that gained a label are YELLOW (comparing); pruned labels are RED
 *     (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Waiting is free, so a label with arrival a can board any departure ≥ a.
 *   - Dominance is (later departure, no later arrival), which is the only
 *     comparison that matters for a departure-arrival profile.
 *   - Processing connections in departure order is valid because time never
 *     decreases.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

interface Label {
    departure: number;
    arrival: number;
}

function formatTime(value: number): string {
    const hours = Math.floor(value / 60);
    const minutes = Math.abs(value % 60);
    return `${hours}:${String(minutes).padStart(2, "0")}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            stops?: string[];
            connections?: Array<[string, string, number, number]>;
            source?: string;
            target?: string;
        } | null) ?? {};
    const stops = task.stops ?? ["A", "B", "C", "D"];
    const connections: Array<[string, string, number, number]> = task.connections ?? [
        ["A", "B", 480, 490],
        ["A", "C", 485, 510],
        ["B", "D", 495, 535],
        ["B", "C", 500, 515],
        ["C", "D", 520, 530],
        ["A", "B", 510, 520],
        ["B", "C", 525, 540],
        ["C", "D", 545, 555],
    ];
    const source = task.source ?? "A";
    const target = task.target ?? "D";

    const nodes = makeGraphNodes(stops);
    const edges: VisualEdge[] = connections.map(([from, to, departure, arrival], index) => ({
        id: `conn-${index}`,
        sourceId: `node-${from}`,
        targetId: `node-${to}`,
        label: `${formatTime(departure)}→${formatTime(arrival)}`,
        state: "idle",
        directed: true,
    }));

    const frontier = new Map<string, Label[]>(stops.map((stop) => [stop, []]));
    const sorted = connections
        .map((_, index) => index)
        .sort((a, b) => (connections[a]?.[2] ?? 0) - (connections[b]?.[2] ?? 0) || a - b);

    let step = 0;

    const profile = (): string =>
        [...(frontier.get(target) ?? [])]
            .sort((a, b) => a.departure - b.departure || a.arrival - b.arrival)
            .map((label) => `${label.departure}:${label.arrival}`)
            .join(",");

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
        edgeStates: Map<number, EntityState> = new Map(),
        nodeStates: Map<string, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({
            ...node,
            state: nodeStates.get(node.id.replace("node-", "")) ?? "unvisited",
            metadata: {
                ...node.metadata,
                frontier: (frontier.get(node.id.replace("node-", "")) ?? [])
                    .map((label) => `${label.departure}:${label.arrival}`)
                    .join(" "),
            },
        })),
        edges: edges.map((edge, index) => {
            const override = edgeStates.get(index);
            return { ...edge, state: override ?? "idle" };
        }),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            source,
            target,
            labels: [...frontier.values()].reduce((sum, list) => sum + list.length, 0),
            profile: profile(),
            ...extra,
        },
    });

    const addLabel = (
        stop: string,
        departure: number,
        arrival: number,
    ): { inserted: boolean; removed: Label[] } => {
        const list = frontier.get(stop) ?? [];
        if (list.some((label) => label.departure >= departure && label.arrival <= arrival)) {
            return { inserted: false, removed: [] };
        }
        const removed = list.filter(
            (label) => departure >= label.departure && arrival <= label.arrival,
        );
        const kept = list.filter(
            (label) => !(departure >= label.departure && arrival <= label.arrival),
        );
        kept.push({ departure, arrival });
        kept.sort((a, b) => a.departure - b.departure || a.arrival - b.arrival);
        frontier.set(stop, kept);
        return { inserted: true, removed };
    };

    // Starting labels: one per distinct departure time of a connection from the source.
    const starts = new Set<number>();
    for (const [from, , departure] of connections) {
        if (from === source) {
            starts.add(departure);
        }
    }
    if (source === target) {
        starts.add(0);
    }
    for (const departure of [...starts].sort((a, b) => a - b)) {
        addLabel(source, departure, departure);
    }

    yield frame(0, `Seeded ${starts.size} start label(s) at ${source}.`);

    yield frame(1, `Sorted ${connections.length} connections by departure time.`, {
        order: sorted.join(","),
    });

    for (const index of sorted) {
        const connection = connections[index];
        if (!connection) {
            continue;
        }
        const [from, to, departure, arrival] = connection;
        const boardable = (frontier.get(from) ?? []).filter((label) => label.arrival <= departure);
        if (boardable.length === 0) {
            continue;
        }
        yield frame(
            2,
            `${from}→${to} departing ${formatTime(departure)}: ${boardable.length} label(s) can board.`,
            { connection: index },
            new Map([[index, "active"]]),
            new Map([[from, "comparing"], [to, "comparing"]]),
        );

        let insertedAny = false;
        let prunedAny = false;
        for (const label of boardable) {
            const result = addLabel(to, label.departure, arrival);
            if (result.inserted) {
                insertedAny = true;
            }
            if (result.removed.length > 0) {
                prunedAny = true;
            }
        }
        if (insertedAny) {
            yield frame(
                3,
                `Inserted arrival labels at ${to}; frontier now ${(frontier.get(to) ?? [])
                    .map((label) => `${label.departure}:${label.arrival}`)
                    .join(" ")}.`,
                { connection: index },
                new Map([[index, "path"]]),
                new Map([[to, "sorted"]]),
            );
        }
        if (prunedAny) {
            yield frame(
                4,
                `Discarded dominated labels at ${to}.`,
                { connection: index },
                new Map([[index, "swapped"]]),
                new Map([[to, "swapped"]]),
            );
        }
    }

    yield frame(5, `All connections processed; the target frontier is final.`);

    yield frame(
        6,
        `Done: profile at ${target} is ${profile() || "empty"}.`,
        { profile: profile() },
    );
}

const module: AlgorithmModule = {
    id: "profile-search-timetable",
    name: "Timetable Profile Search",
    category: "shortest-path",
    complexity: { time: "O(C · L)", space: "O(S · L + C)" },
    defaultInput: {
        stops: ["A", "B", "C", "D"],
        connections: [
            ["A", "B", 480, 490],
            ["A", "C", 485, 510],
            ["B", "D", 495, 535],
            ["B", "C", 500, 515],
            ["C", "D", 520, 530],
            ["A", "B", 510, 520],
            ["B", "C", 525, 540],
            ["C", "D", 545, 555],
        ],
        source: "A",
        target: "D",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "collect start labels at the source from connection departure times",
        "sort connections by departure time",
        "for each connection, take every label at its origin that can board",
        "create the arrival label at the destination with the same start time",
        "discard a label when another leaves no earlier and arrives no later",
        "continue until every connection has been processed",
        "done: the frontier at the target is the departure-arrival profile",
    ],
    education: {
        intuition:
            "Instead of answering one departure at a time, keep every non-dominated way of reaching each stop. A label records when the journey left the source and when it reached the stop. A later departure with an earlier arrival is strictly better, so dominated labels can be thrown away. Riding a connection only changes the arrival time, which keeps the frontier small.",
        invariants: [
            "Every frontier is Pareto optimal: no label dominates another.",
            "A label at a stop records a realizable journey from the source.",
            "Connections are processed in nondecreasing departure order, so no boardable label is missed.",
        ],
        correctness:
            "Waiting is allowed, so a label arriving at time a can board every connection departing at or after a. Processing connections in departure order means every label that could board a connection already exists when it is handled. Insertion keeps only labels that are not dominated, and dominance corresponds exactly to a journey that is at least as good for every departure time. The target frontier therefore contains exactly the useful departure-arrival pairs.",
        complexityRationale:
            "There are C connections, and each one scans and updates the labels at its origin and destination. If each stop keeps at most L nondominated labels, the total work is O(C·L). The frontiers need O(S·L) space and the connection list O(C).",
        uses: [
            "Multi-criteria journey planning in public transit",
            "Computing all useful trade-offs between departure and arrival",
            "Timetable queries that must answer many departure times at once",
        ],
        references: [
            "Delling, Pajor, and Wagner, Public Transit Labeling, 2015",
            "Pyrga, Schulz, Wagner, and Zaroliagis, Efficient Models for Timetable Information in Public Transportation Systems, 2007",
        ],
        workedExample:
            "From A at 8:00 a journey reaches D at 8:50; leaving A at 8:05 reaches D at 8:50 too, so 8:00 is dominated. Leaving A at 8:30 reaches D at 9:15, which is not dominated because the later departure buys a later but unavoidable arrival.",
    },
};

export default module;
