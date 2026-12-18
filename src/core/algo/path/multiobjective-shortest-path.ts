/**
 * multiobjective-shortest-path.ts – Biobjective Shortest Path
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * With two costs per edge there is usually no single shortest path. A path is
 * Pareto optimal if no other path is at least as good in both costs and
 * strictly better in one. The algorithm is label setting: each vertex keeps
 * its current Pareto frontier, and a priority queue holds candidate labels
 * ordered by the first cost. When a label is popped, it relaxes every outgoing
 * edge; a new label is kept only if no frontier label dominates it, and any
 * frontier label it dominates is removed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L · E · log L) for L generated labels
 *   Space: O(V + E + L) for the frontiers and the queue
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Node labels show each vertex's current Pareto frontier as (c1, c2).
 *   - The edge being relaxed is YELLOW (comparing).
 *   - Settled frontiers are GREEN (sorted); pruned labels disappear.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every kept label is nondominated at its vertex.
 *   - Removing dominated labels never discards an optimal path.
 *   - At termination each frontier is the complete Pareto set for its vertex.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

interface Label {
    vertex: string;
    c1: number;
    c2: number;
    path: string[];
}

function dominates(a: Label, b: Label): boolean {
    return a.c1 <= b.c1 && a.c2 <= b.c2 && (a.c1 < b.c1 || a.c2 < b.c2);
}

function sameCost(a: Label, b: Label): boolean {
    return a.c1 === b.c1 && a.c2 === b.c2;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, Array<[string, number, number]>>;
            start?: string;
            target?: string;
        } | null) ?? {};
    const graph: Record<string, Array<[string, number, number]>> = task.graph ?? {
        A: [
            ["B", 1, 1],
            ["C", 1, 1],
        ],
        B: [
            ["D", 2, 1],
            ["E", 4, 2],
        ],
        C: [
            ["B", 2, 2],
            ["D", 1, 3],
        ],
        D: [["E", 1, 1]],
        E: [],
    };
    const start = task.start ?? "A";
    const target = task.target ?? "E";

    const vertices = [
        ...new Set([
            start,
            target,
            ...Object.keys(graph),
            ...Object.values(graph).flatMap((list) => list.map(([v]) => v)),
        ]),
    ];
    const nodes = makeGraphNodes(vertices);
    const nodeByName = new Map(nodes.map((node) => [node.id.replace("node-", ""), node]));
    const edges: VisualEdge[] = [];
    for (const [u, list] of Object.entries(graph)) {
        for (const [v, w1, w2] of list) {
            edges.push({
                id: `edge-${u}-${v}`,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: `${w1},${w2}`,
                state: "idle",
                directed: true,
            });
        }
    }

    const frontier = new Map<string, Label[]>(vertices.map((vertex) => [vertex, []]));
    const startLabel: Label = { vertex: start, c1: 0, c2: 0, path: [start] };
    frontier.set(start, [startLabel]);
    const queue: Label[] = [startLabel];
    let hotEdge: string | null = null;
    let current: Label | null = null;
    let step = 0;
    let pops = 0;
    let pruned = 0;
    let budget = 80;

    const render = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const name = node.id.replace("node-", "");
            const labels = frontier.get(name) ?? [];
            node.label = `${name}:${labels.length === 0 ? "∅" : labels.map((label) => `(${label.c1},${label.c2})`).join("")}`;
            node.state = (
                current?.vertex === name ? "pivot" : labels.length > 0 ? "sorted" : "unvisited"
            ) as EntityState;
        }
        for (const edge of edges) {
            edge.state = edge.id === hotEdge ? "comparing" : "idle";
        }
        const frontierState: Record<string, number[][]> = {};
        for (const [vertex, labels] of frontier) {
            frontierState[vertex] = labels.map((label) => [label.c1, label.c2]);
        }
        const targetLabels = [...(frontier.get(target) ?? [])].sort((a, b) =>
            a.c1 !== b.c1 ? a.c1 - b.c1 : a.c2 - b.c2,
        );
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                pops,
                pruned,
                queueSize: queue.length,
                frontier: frontierState,
                targetFrontier: targetLabels.map((label) => [label.c1, label.c2]),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    const keep = (candidate: Label): { kept: boolean; removed: Label[] } => {
        const labels = frontier.get(candidate.vertex) ?? [];
        if (labels.some((label) => dominates(label, candidate) || sameCost(label, candidate))) {
            return { kept: false, removed: [] };
        }
        const removed = labels.filter((label) => dominates(candidate, label));
        const survivors = labels.filter((label) => !dominates(candidate, label));
        survivors.push(candidate);
        frontier.set(candidate.vertex, survivors);
        return { kept: true, removed };
    };

    yield render(
        `Biobjective shortest paths from ${start} to ${target} – every vertex starts with an empty Pareto frontier.`,
        0,
    );

    while (queue.length > 0 && budget > 0) {
        queue.sort((a, b) => (a.c1 !== b.c1 ? a.c1 - b.c1 : a.c2 - b.c2));
        const label = queue.shift();
        if (label === undefined) {
            break;
        }
        current = label;
        pops += 1;
        budget -= 1;

        yield render(`Pop the smallest label (${label.c1}, ${label.c2}) at ${label.vertex}.`, 1);

        const labelsHere = frontier.get(label.vertex) ?? [];
        if (!labelsHere.some((existing) => sameCost(existing, label))) {
            yield render(
                `(${label.c1}, ${label.c2}) was already dominated at ${label.vertex} – discard it.`,
                2,
            );
            continue;
        }
        yield render(
            `No frontier label at ${label.vertex} dominates (${label.c1}, ${label.c2}) – expand it.`,
            2,
        );

        for (const [neighbor, w1, w2] of graph[label.vertex] ?? []) {
            hotEdge = `edge-${label.vertex}-${neighbor}`;
            const candidate: Label = {
                vertex: neighbor,
                c1: label.c1 + w1,
                c2: label.c2 + w2,
                path: [...label.path, neighbor],
            };
            yield render(
                `Relax ${label.vertex} → ${neighbor} (+${w1}, +${w2}) gives (${candidate.c1}, ${candidate.c2}).`,
                3,
            );

            const outcome = keep(candidate);
            if (outcome.kept) {
                queue.push(candidate);
                yield render(
                    `Insert (${candidate.c1}, ${candidate.c2}) into the frontier of ${neighbor}.`,
                    4,
                );
            }
            if (outcome.removed.length > 0) {
                pruned += outcome.removed.length;
                yield render(
                    `Prune ${outcome.removed.map((removed) => `(${removed.c1},${removed.c2})`).join(" ")} at ${neighbor} – dominated by (${candidate.c1}, ${candidate.c2}).`,
                    5,
                );
            }
            if (!outcome.kept) {
                yield render(
                    `(${candidate.c1}, ${candidate.c2}) is dominated at ${neighbor} – drop it.`,
                    5,
                );
            }
            if (neighbor === target) {
                yield render(
                    `Target ${target} now has frontier ${(frontier.get(target) ?? []).map((entry) => `(${entry.c1},${entry.c2})`).join(" ")}.`,
                    6,
                );
            }
        }
        hotEdge = null;
    }

    yield render(
        queue.length === 0
            ? `The queue of candidate labels is empty; stop the search.`
            : `The label budget of ${pops} pops is exhausted with ${queue.length} label(s) still queued.`,
        7,
    );

    current = null;
    const finalFrontier = [...(frontier.get(target) ?? [])].sort((a, b) =>
        a.c1 !== b.c1 ? a.c1 - b.c1 : a.c2 - b.c2,
    );
    yield render(
        `Done: the Pareto frontier at ${target} is ${finalFrontier.map((label) => `(${label.c1},${label.c2})`).join(" ")}.`,
        8,
        { paretoSize: finalFrontier.length },
    );
}

/** The Biobjective Shortest Path module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two costs mean two ways to be better, so keep every path that is not beaten in both. Each vertex owns a Pareto frontier. A candidate label enters the frontier only if nothing there dominates it, and it evicts anything it dominates. A priority queue by the first cost decides what to expand next.",
        invariants: [
            "No label in a frontier dominates another label in the same frontier.",
            "Every queued label was nondominated when it was inserted.",
            "Removing a dominated label never removes a Pareto-optimal path.",
        ],
        correctness:
            "Suppose a Pareto-optimal path to v is missing at termination. Take the first vertex on it whose label was discarded. It was discarded because another label dominated it, and extending that dominating label along the rest of the path gives a label that dominates the original, contradicting Pareto optimality. Hence no optimal label is lost, and since the queue empties after all relaxations, every nondominated label is generated.",
        complexityRationale:
            "Each popped label scans its outgoing edges, and each relaxation may insert one label, so the work is proportional to the number of labels times the average degree, with a log factor for the queue ordering. Frontiers and the queue together store O(L) labels, and the graph itself is O(V + E).",
        uses: [
            "Route planning trading travel time against fuel or tolls",
            "Network design trading latency against bandwidth cost",
            "Scheduling trading makespan against energy",
        ],
        references: [
            "M. Ehrgott, Multicriteria Optimization, Springer, 2005",
            "P. Sanders, D. Muller, and M. Kettner, Multiobjective shortest path, Algorithmica 2008",
        ],
        workedExample:
            "From A with two costs per edge, the path A-B-D-E costs (4, 3) while A-C-D-E costs (3, 5). Neither dominates the other, so both stay in the frontier of E; a third path A-B-E costing (5, 3) is dominated by (4, 3) and is pruned.",
    },
    id: "multiobjective-shortest-path",
    name: "Biobjective Shortest Path",
    category: "shortest-path",
    complexity: { time: "O(L·E·log L)", space: "O(V + E + L)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 1, 1],
                ["C", 1, 1],
            ],
            B: [
                ["D", 2, 1],
                ["E", 4, 2],
            ],
            C: [
                ["B", 2, 2],
                ["D", 1, 3],
            ],
            D: [["E", 1, 1]],
            E: [],
        },
        start: "A",
        target: "E",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize the frontier of every vertex as empty",
        "pop the queued label with the smallest first cost",
        "if a frontier label dominates it, discard it",
        "for each outgoing edge, form the extended label",
        "insert it into the neighbor's frontier if nondominated",
        "remove every frontier label that it dominates",
        "record the target's frontier whenever it changes",
        "repeat until the queue of candidate labels is empty",
        "done: each frontier is the complete Pareto set for its vertex",
    ],
};

export default module;
