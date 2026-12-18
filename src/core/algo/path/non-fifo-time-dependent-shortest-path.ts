/**
 * non-fifo-time-dependent-shortest-path.ts - Non-FIFO Time-Dependent Shortest Path
 *
 * In a time-dependent network an edge's travel time depends on the departure
 * time. When the FIFO property holds, arriving earlier is always at least as
 * good, so one earliest-arrival label per vertex suffices. Without FIFO a later
 * arrival can catch a much faster service, so the earliest label is not
 * dominant. The safe state is the pair (vertex, time): explore every reachable
 * arrival time up to a finite horizon. Waiting is not allowed, which is exactly
 * the setting where non-FIFO behavior matters.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Segment = [number, number, number]; // [departFrom, departTo, duration]
type EdgeSpec = [string, string, Segment[]];

function makeNodes(
    vertices: string[],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    return vertices.map((label) => ({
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

function makeEdges(edges: EdgeSpec[], states: Map<number, EntityState> = new Map()): VisualEdge[] {
    return edges.map(([a, b, segments], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: segments.map(([lo, hi, d]) => `${lo}-${hi}:+${d}`).join(" "),
        state: states.get(index) ?? "idle",
        directed: true,
    }));
}

const arrival = (segments: Segment[], time: number): number | null => {
    for (const [lo, hi, duration] of segments) {
        if (time >= lo && time < hi) {
            return time + duration;
        }
    }
    return null;
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: EdgeSpec[];
            start?: string;
            target?: string;
            horizon?: number;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D"];
    const edges: EdgeSpec[] = task.edges ?? [
        [
            "A",
            "B",
            [
                [0, 5, 5],
                [5, 10, 1],
            ],
        ],
        ["A", "D", [[0, 10, 6]]],
        ["D", "B", [[0, 10, 0]]],
        [
            "B",
            "C",
            [
                [0, 6, 9],
                [6, 10, 1],
            ],
        ],
        ["A", "C", [[0, 10, 8]]],
        ["C", "A", [[0, 3, 1]]],
    ];
    const start = task.start ?? "A";
    const target = task.target ?? "C";
    const horizon = Math.max(
        0,
        Math.min(
            10000,
            task.horizon ??
                Math.max(
                    0,
                    ...edges.flatMap(([, , segments]) => segments.map(([, hi, d]) => hi + d)),
                ) + 2,
        ),
    );

    const seen = new Map<string, Set<number>>(vertices.map((v) => [v, new Set<number>()]));
    const seenOf = (v: string): Set<number> => {
        let set = seen.get(v);
        if (!set) {
            set = new Set<number>();
            seen.set(v, set);
        }
        return set;
    };
    const queue: Array<[string, number]> = [[start, 0]];
    seenOf(start).add(0);

    let step = 0;
    let labels = 1;
    let evaluations = 0;
    const outgoing = (u: string): Array<[number, EdgeSpec]> =>
        edges
            .map((edge, index) => [index, edge] as [number, EdgeSpec])
            .filter(([, edge]) => edge[0] === u);

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        edgeStates: Map<number, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeNodes(vertices, states),
        edges: makeEdges(edges, edgeStates),
        description,
        codeLineNumber,
        layout: "graph",
        meta: { labels, evaluations, queued: queue.length, ...meta },
    });

    yield frame(
        `Time-dependent network from ${start} to ${target}; no waiting, horizon ${horizon}.`,
        0,
    );
    step += 1;

    while (queue.length > 0) {
        const [u, time] = queue.shift() as [string, number];
        yield frame(`Pop the label (${u}, t=${time}).`, 1, new Map([[u, "comparing"]]));
        step += 1;

        for (const [index, [a, b, segments]] of outgoing(u)) {
            evaluations += 1;
            const nt = arrival(segments, time);
            yield frame(
                `Edge ${a}→${b} departing at ${time}: ${nt === null ? "no service" : `arrives at ${nt}`}.`,
                2,
                new Map([
                    [a, "active"],
                    [b, "active"],
                ]),
                new Map([[index, "comparing"]]),
            );
            step += 1;

            if (nt === null || nt > horizon || seenOf(b).has(nt)) {
                yield frame(
                    nt === null
                        ? `Discard: no departure window contains t=${time}.`
                        : nt > horizon
                          ? `Discard: arrival ${nt} exceeds the horizon ${horizon}.`
                          : `Discard: (${b}, ${nt}) was already reached.`,
                    4,
                    new Map([[b, "unvisited"]]),
                    new Map([[index, "swapped"]]),
                );
                step += 1;
                continue;
            }

            seenOf(b).add(nt);
            queue.push([b, nt]);
            labels += 1;
            yield frame(
                `New label (${b}, t=${nt}) – enqueue it for exploration.`,
                3,
                new Map([[b, "sorted"]]),
                new Map([[index, "path"]]),
                { newTime: nt },
            );
            step += 1;
        }
    }

    yield frame(`Queue is empty – every reachable (vertex, time) pair has been explored.`, 5);
    step += 1;

    const times = [...seenOf(target)].sort((a, b) => a - b);
    const answer = times.length > 0 ? (times[0] as number) : -1;
    yield frame(
        answer === -1
            ? `Done: ${target} is unreachable within the horizon.`
            : `Done: earliest arrival at ${target} is t=${answer}; all reached times are ${times.join(", ")}.`,
        6,
        new Map([[target, answer === -1 ? "swapped" : "path"]]),
        new Map(),
        { answer },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Travel times that depend on the clock break the usual assumption that arriving earlier is always better. A road that is congested now may clear in a minute, so reaching a junction later can get you onward sooner. The only safe summary is the exact time you arrive, so the search keeps one state per (vertex, time) pair and explores all of them up to a horizon, like breadth-first search on a time-expanded graph.",
        invariants: [
            "Every queued pair (v, t) is reachable from the start by a legal path departing at the recorded times.",
            "No pair is enqueued twice, because arrival times are bounded by the horizon.",
            "The queue processes pairs in nondecreasing discovery order, so every reachable time is eventually examined.",
        ],
        correctness:
            "A state (v, t) means there is a path from the start ending at v at time t. For each outgoing edge the algorithm computes the exact arrival from t and enqueues it if it is new and inside the horizon. By induction every reachable pair is generated, since any path's states are generated one after another. Therefore the smallest recorded arrival at the target is the earliest possible arrival, and the finite horizon makes the state space finite and the loop terminate.",
        complexityRationale:
            "There are at most (V times the horizon) states, and each state scans its outgoing edges once. Time is O((V + E) H) where H is the horizon, and space is O(V H) for the reached sets plus the queue.",
        uses: [
            "Routing in road networks with time-varying congestion when waiting is not allowed",
            "Scheduling trains or deliveries against timetables with departure windows",
            "Detecting why Dijkstra fails on non-FIFO temporal graphs",
        ],
        references: [
            "S. Pallottino and M. G. Scutella, 'Shortest Paths in Graphs with Time-Dependent Costs', Networks, 1998",
            "A. Orda and R. Rom, 'Shortest-Path and Minimum-Delay Algorithms in Networks with Time-Dependent Edge-Length', JACM, 1990",
        ],
        workedExample:
            "From A at t=0, edge A→B takes 5, so B is reached at 5. A→D takes 6 and D→B takes 0, so B is also reached at 6. At B the service B→C takes 9 before t=6 and only 1 from t=6 on: departing at 5 arrives at 14, while departing at 6 arrives at 7. Keeping only the earliest B label would miss 7, but the (vertex, time) search keeps both and reports C at t=7.",
    },
    id: "non-fifo-time-dependent-shortest-path",
    name: "Non-FIFO Time-Dependent Shortest Path",
    category: "shortest-path",
    complexity: { time: "O((V + E) H)", space: "O(V H)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        edges: [
            [
                "A",
                "B",
                [
                    [0, 5, 5],
                    [5, 10, 1],
                ],
            ],
            ["A", "D", [[0, 10, 6]]],
            ["D", "B", [[0, 10, 0]]],
            [
                "B",
                "C",
                [
                    [0, 6, 9],
                    [6, 10, 1],
                ],
            ],
            ["A", "C", [[0, 10, 8]]],
            ["C", "A", [[0, 3, 1]]],
        ],
        start: "A",
        target: "C",
        horizon: 20,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the time-dependent edges, start time, and horizon",
        "pop a reached (vertex, time) label from the queue",
        "for each outgoing edge, evaluate its arrival time at this departure",
        "if the arrival is new for the neighbor, record and enqueue it",
        "discard departures with no service or arrivals beyond the horizon or already seen",
        "repeat until no labels remain",
        "done: the smallest arrival time at the target is the answer",
    ],
};

export default module;
