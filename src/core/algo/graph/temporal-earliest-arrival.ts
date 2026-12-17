/**
 * temporal-earliest-arrival.ts – Temporal Earliest Arrival
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In a temporal graph every edge carries the time it can be traversed, and a
 * journey may only use edges with strictly increasing timestamps (waiting at a
 * vertex is allowed). The earliest-arrival problem asks for the smallest time
 * at which a target can be reached from a source starting at a given time.
 *
 * This module scans the temporal edges in time order and relaxes arrival
 * labels until a full pass makes no change, which is a time-ordered variant of
 * Bellman-Ford.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P * E) for P passes over E temporal edges, P <= V in practice
 *   Space: O(V + E) for labels and the sorted edge list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices with a finite arrival time are highlighted; the source is green.
 *   - The edge being scanned is yellow; an edge that improves a label is blue.
 *   - The final frame marks the target and reports its earliest arrival.
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type TemporalEdge = [string, string, number];

type TemporalInput = {
    edges?: TemporalEdge[];
    source?: string;
    target?: string;
    startTime?: number;
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TemporalInput | null) ?? {};
    const rawEdges: TemporalEdge[] = task.edges ?? [
        ["A", "B", 1],
        ["B", "C", 2],
        ["A", "D", 2],
        ["D", "E", 3],
        ["D", "C", 4],
        ["C", "E", 5],
        ["B", "E", 6],
    ];
    const source = task.source ?? "A";
    const target = task.target ?? "E";
    const startTime = task.startTime ?? 0;

    const vertices = [...new Set([...rawEdges.flatMap(([u, v]) => [u, v]), source, target])].sort();
    const nodes = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    const edges: VisualEdge[] = rawEdges.map(([u, v, t], index) => ({
        id: `edge-${index}-${u}-${v}-${t}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(t),
        state: "idle",
        directed: true,
    }));

    const arrival = new Map<string, number>(vertices.map((v) => [v, Number.POSITIVE_INFINITY]));
    arrival.set(source, startTime);
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n, metadata: { ...n.metadata } })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const arrivalLabel = (v: string): string => {
        const value = arrival.get(v) ?? Number.POSITIVE_INFINITY;
        return Number.isFinite(value) ? String(value) : "inf";
    };

    const paint = (current: number, improved: number): void => {
        for (const node of nodes) {
            const value = arrival.get(String(node.value)) ?? Number.POSITIVE_INFINITY;
            node.state = Number.isFinite(value)
                ? String(node.value) === source
                    ? "sorted"
                    : "visited"
                : "unvisited";
        }
        for (const edge of edges) edge.state = "idle";
        if (current >= 0) {
            const edge = edges[current];
            if (edge) edge.state = "comparing";
        }
        if (improved >= 0) {
            const edge = edges[improved];
            if (edge) edge.state = "active";
        }
    };

    paint(-1, -1);
    yield snap(`Start at ${source} at time ${startTime}; every other arrival is infinite.`, 0, {
        source,
        target,
        startTime,
        arrival: vertices.map((v) => `${v}:${arrivalLabel(v)}`),
    });
    step += 1;

    const ordered = rawEdges
        .map((edge, index) => ({ edge, index }))
        .sort(
            (a, b) =>
                a.edge[2] - b.edge[2] ||
                a.edge[0].localeCompare(b.edge[0]) ||
                a.edge[1].localeCompare(b.edge[1]),
        );
    yield snap(`Sort the ${ordered.length} temporal edge(s) by timestamp.`, 1, {
        order: ordered.map(({ edge }) => `${edge[0]}->${edge[1]}@${edge[2]}`),
    });
    step += 1;

    let changed = true;
    let passes = 0;
    while (changed) {
        changed = false;
        passes += 1;
        yield snap(`Pass ${passes}: relax edges in time order until nothing changes.`, 2, {
            pass: passes,
        });
        step += 1;

        for (const { edge, index } of ordered) {
            const [u, v, t] = edge;
            const au = arrival.get(u) ?? Number.POSITIVE_INFINITY;
            const av = arrival.get(v) ?? Number.POSITIVE_INFINITY;
            paint(index, -1);
            yield snap(
                `Scan ${u}->${v} at time ${t}: arrival(${u}) = ${arrivalLabel(u)}, arrival(${v}) = ${arrivalLabel(v)}.`,
                3,
                { edge: `${u}->${v}@${t}`, from: u, to: v, time: t },
            );
            step += 1;

            if (au < t && t < av) {
                yield snap(`Edge ${u}->${v} at ${t} is usable and improves ${v}.`, 4, {
                    from: u,
                    to: v,
                    time: t,
                    previousArrival: av,
                });
                step += 1;
                arrival.set(v, t);
                changed = true;
                paint(index, index);
                yield snap(`arrival(${v}) <- ${t}.`, 5, {
                    vertex: v,
                    arrival: t,
                    labels: vertices.map((x) => `${x}:${arrivalLabel(x)}`),
                });
                step += 1;
            }
        }

        yield snap(
            `End of pass ${passes}: ${changed ? "labels changed, run another pass" : "no changes, labels are final"}.`,
            6,
            {
                pass: passes,
                changed,
                labels: vertices.map((v) => `${v}:${arrivalLabel(v)}`),
            },
        );
        step += 1;
    }

    const targetArrival = arrival.get(target) ?? Number.POSITIVE_INFINITY;
    const reachable = Number.isFinite(targetArrival);
    const targetNode = nodes.find((n) => n.id === `node-${target}`);
    if (targetNode) targetNode.state = reachable ? "sorted" : "error";
    yield snap(
        reachable
            ? `Done: earliest arrival at ${target} is ${targetArrival}.`
            : `Done: ${target} is unreachable from ${source}.`,
        7,
        {
            target,
            targetArrival: reachable ? targetArrival : -1,
            reachable,
            labels: vertices.map((v) => `${v}:${arrivalLabel(v)}`),
        },
    );
}

const module: AlgorithmModule = {
    id: "temporal-earliest-arrival",
    name: "Temporal Earliest Arrival",
    category: "graph",
    complexity: { time: "O(P * E)", space: "O(V + E)" },
    defaultInput: {
        edges: [
            ["A", "B", 1],
            ["B", "C", 2],
            ["A", "D", 2],
            ["D", "E", 3],
            ["D", "C", 4],
            ["C", "E", 5],
            ["B", "E", 6],
        ] as TemporalEdge[],
        source: "A",
        target: "E",
        startTime: 0,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "arrival(source) <- startTime; arrival(v) <- infinity for other v",
        "sort temporal edges by timestamp",
        "repeat until no arrival changes:",
        "  for each edge (u, v, t) in time order:",
        "    if arrival(u) < t < arrival(v):",
        "      arrival(v) <- t",
        "  end for (next time step)",
        "done: report arrival(target), or unreachable",
    ],
    education: {
        intuition:
            "A temporal journey must use edges in increasing time order, so processing edges by timestamp lets a label propagate along every usable journey. Repeating passes catches labels that become reachable later in the same pass after an earlier edge has been relaxed.",
        invariants: [
            "arrival(v) is always the time of some valid temporal path from the source.",
            "Labels never increase.",
            "An edge at time t can only improve v when u is reached strictly before t.",
        ],
        correctness:
            "Every relaxation corresponds to extending a valid journey by an edge with a later timestamp, so labels are always achievable. Conversely, take any earliest journey: its edges appear in increasing time order, and induction on the number of edges shows each prefix label is set no later than the journey's time for that vertex. When a pass makes no change, no journey can improve any label, so the target label is optimal.",
        complexityRationale:
            "Each pass scans E edges in O(E) time. At most V-1 passes can improve a label because each improvement follows a strictly longer temporal path, so the total is O(V * E) in the worst case, written O(P * E). The arrival map and sorted edge list use O(V + E) space.",
        uses: [
            "Contact-tracing and epidemic arrival times",
            "Public-transit and multimodal routing",
            "Scheduling in communication and supply networks with time windows",
        ],
        references: [
            "Kempe, Kleinberg, and Kumar, Connectivity and inference problems for temporal networks, Journal of Computer and System Sciences, 2002",
            "Xuan, Ferreira, and Jarry, Computing shortest, fastest, and foremost journeys in dynamic networks, International Journal of Foundations of Computer Science, 2003",
            "Holme and Saramaki, Temporal networks, Physics Reports, 2012",
        ],
        workedExample:
            "Starting at A at time 0 with edges A-B@1, A-D@2, B-C@2, D-E@3, D-C@4, C-E@5: A-D@2 reaches D, then D-E@3 reaches E at time 3, which beats the A-B-C-E route arriving at 5.",
    },
};

export default module;
