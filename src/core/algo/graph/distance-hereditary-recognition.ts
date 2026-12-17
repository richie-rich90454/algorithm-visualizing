/**
 * distance-hereditary-recognition.ts – Distance–Hereditary Recognition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graph is distance–hereditary when every connected induced subgraph keeps
 * the distances of the original graph. Such graphs are exactly the graphs that
 * can be built from one vertex by adding pendant vertices, true twins, or false
 * twins. Recognition therefore repeats one safe step: find such a vertex or
 * pair, delete one vertex, and continue until a single vertex remains.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^3) with a direct scan for a pendant vertex or twin pair
 *   Space: O(V + E) for the working adjacency sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being examined is ORANGE (comparing).
 *   - Its twin or pendant neighbor is PINK (highlight).
 *   - Deleted vertices fade to gray (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The class is hereditary: every induced subgraph is again distance–hereditary.
 *   - It contains all trees, all complete graphs, and all complete bipartite graphs.
 *   - It is characterized by excluding the house, hole, domino, and gem graphs.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C", "D"],
    B: ["A", "C", "D"],
    C: ["A", "B", "E", "F"],
    D: ["A", "B", "E", "F"],
    E: ["C", "D"],
    F: ["C", "D"],
};

type Rule = "pendant" | "true-twin" | "false-twin";

interface Finding {
    rule: Rule;
    u: number;
    v: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const n = labels.length;
    const nodes: VisualEntity[] = makeGraphNodes(n > 0 ? labels : ["A"]);
    let step = 0;

    if (n === 0) {
        yield {
            stepNumber: 0,
            entities: nodes,
            edges: [],
            description: "Empty graph – distance–hereditary by convention.",
            codeLineNumber: 5,
            layout: "graph",
            meta: { distanceHereditary: true },
        };
        return;
    }

    const index = new Map(labels.map((label, i) => [label, i]));
    const adjacencySets: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
    for (const [source, neighbors] of Object.entries(adjacency)) {
        const u = index.get(source);
        if (u === undefined) continue;
        for (const target of neighbors) {
            const v = index.get(target);
            if (v === undefined || u === v) continue;
            adjacencySets[u].add(v);
            adjacencySets[v].add(u);
        }
    }

    const alive = new Array<boolean>(n).fill(true);
    let aliveCount = n;

    const currentEdges = (): Array<[number, number]> => {
        const result: Array<[number, number]> = [];
        for (let i = 0; i < n; i += 1) {
            if (!alive[i]) continue;
            for (const j of adjacencySets[i]) {
                if (j > i && alive[j]) result.push([i, j]);
            }
        }
        result.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        return result;
    };

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        current = -1,
        partner = -1,
    ): VisualFrame => {
        const edges: VisualEdge[] = currentEdges().map(([u, v]) => {
            const touches = (u === current && v === partner) || (u === partner && v === current);
            const incident =
                current >= 0 && (u === current || v === current || u === partner || v === partner);
            return {
                id: `edge-${labels[u]}-${labels[v]}`,
                sourceId: `node-${labels[u]}`,
                targetId: `node-${labels[v]}`,
                label: "",
                state: touches ? "path" : incident ? "highlight" : "idle",
                directed: false,
            };
        });
        const entities = nodes.map((node, i) => ({
            ...node,
            state: !alive[i]
                ? ("unvisited" as const)
                : i === current
                  ? ("comparing" as const)
                  : i === partner
                    ? ("highlight" as const)
                    : ("active" as const),
        }));
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    const findRule = (): Finding | null => {
        for (let i = 0; i < n; i += 1) {
            if (alive[i] && adjacencySets[i].size === 1) {
                return { rule: "pendant", u: i, v: [...adjacencySets[i]][0] };
            }
        }
        for (let u = 0; u < n; u += 1) {
            if (!alive[u]) continue;
            for (let v = u + 1; v < n; v += 1) {
                if (!alive[v]) continue;
                let same = true;
                for (let w = 0; w < n && same; w += 1) {
                    if (w === u || w === v || !alive[w]) continue;
                    if (adjacencySets[u].has(w) !== adjacencySets[v].has(w)) same = false;
                }
                if (!same) continue;
                return { rule: adjacencySets[u].has(v) ? "true-twin" : "false-twin", u, v };
            }
        }
        return null;
    };

    yield snap("Start with the input graph.", 0, { vertices: n, edges: currentEdges().length });
    step += 1;
    yield snap("Reduce while more than one vertex remains.", 1, { alive: aliveCount });
    step += 1;

    let hereditary = true;
    while (aliveCount > 1) {
        const finding = findRule();
        if (!finding) {
            yield snap("No pendant vertex or twin pair exists.", 2, { alive: aliveCount });
            step += 1;
            yield snap("Stop – the graph is not distance–hereditary.", 3, {
                distanceHereditary: false,
            });
            step += 1;
            hereditary = false;
            break;
        }

        const { rule, u, v } = finding;
        yield snap(
            `Found a ${rule === "pendant" ? "pendant vertex" : `${rule} pair`}: ${labels[u]}${rule === "pendant" ? "" : ` and ${labels[v]}`}.`,
            2,
            { rule, u: labels[u], v: labels[v], alive: aliveCount },
            u,
            v,
        );
        step += 1;

        yield snap(
            `Apply the deletion rule for a ${rule}.`,
            3,
            {
                rule,
                delete: labels[rule === "pendant" ? u : v],
            },
            u,
            v,
        );
        step += 1;

        const removed = rule === "pendant" ? u : v;
        for (const neighbor of adjacencySets[removed]) adjacencySets[neighbor].delete(removed);
        adjacencySets[removed].clear();
        alive[removed] = false;
        aliveCount -= 1;

        yield snap(`Delete vertex ${labels[removed]}.`, 4, {
            removed: labels[removed],
            alive: aliveCount,
        });
        step += 1;
    }

    yield snap(
        hereditary
            ? "One vertex remains – the graph is distance–hereditary."
            : "The reduction stalled – the graph is not distance–hereditary.",
        5,
        { distanceHereditary: hereditary },
    );
}

const module: AlgorithmModule = {
    id: "distance-hereditary-recognition",
    name: "Distance–Hereditary Recognition",
    category: "graph",
    complexity: { time: "O(V^3)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the input graph",
        "while more than one vertex remains",
        "look for a pendant vertex or a true or false twin pair",
        "if a rule exists choose it, otherwise stop – not distance–hereditary",
        "delete the pendant vertex, or one vertex of the twin pair",
        "done: one vertex left means distance–hereditary",
    ],
    education: {
        intuition:
            "Distance–hereditary graphs are built by three operations: hang a new leaf on a vertex, duplicate a vertex as an adjacent twin, or duplicate it as a nonadjacent twin. Running those operations backwards is recognition. If the graph can be peeled down to one vertex, it was built this way; if it gets stuck, it has a forbidden induced subgraph such as a house or a domino.",
        invariants: [
            "Every deletion is one of the three allowed inverse operations, so it preserves the distance–hereditary property in both directions.",
            "The alive counter tracks the number of vertices still present.",
            "True twins have equal closed neighborhoods; false twins have equal open neighborhoods.",
        ],
        correctness:
            "Bandelt and Mulder proved that distance–hereditary graphs are exactly the graphs generated by pendant additions and true or false twin extensions. Removing a pendant vertex or one member of a twin pair is the inverse of such an extension, so a graph that reduces to one vertex is distance–hereditary. Conversely, every distance–hereditary graph with at least two vertices has one of these three structures, so the process cannot stall on a graph in the class.",
        complexityRationale:
            "Each successful iteration removes one vertex, so there are at most V iterations. The scan for a pendant vertex or twin pair examines O(V^2) pairs and compares neighborhoods in O(V), giving O(V^3) total; adjacency sets occupy O(V + E) space.",
        uses: [
            "Testing graph classes that appear in phylogenetics and metric spaces",
            "Basis for efficient algorithms on bounded-distance-hereditary graphs",
            "Teaching graph decomposition by twins and pendant vertices",
        ],
        references: [
            "Bandelt and Mulder, Distance-hereditary graphs (1986)",
            "Hammer and Maffray, Completely separable graphs (1990)",
            "Golumbic, Algorithmic Graph Theory and Perfect Graphs (2004)",
        ],
        workedExample:
            "In a four-cycle A–B–C–D–A, vertices A and C are false twins (both adjacent to B and D). Deleting C leaves a path A–B–D. B and D are false twins there, so delete D, then A is pendant and is deleted. One vertex remains, confirming that the four-cycle is distance–hereditary; every induced subgraph keeps its distances.",
    },
};

export default module;
