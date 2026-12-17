/**
 * threshold-graph-recognition.ts – Threshold Graph Recognition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graph is a threshold graph when its vertices can be built one at a time,
 * each new vertex being either isolated or universal with respect to the
 * vertices already present. Equivalently, repeatedly deleting an isolated or
 * a universal vertex empties the graph. The deletion order records a binary
 * "creation sequence" that reconstructs the graph.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^2) – scanning degrees after every deletion
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The isolated vertex is shown in yellow, the universal one in cyan.
 *   - Deleted vertices fade to gray; the final verdict is in meta.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame, VisualEntity } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface GraphTask {
    adjacency?: Record<string, string[]>;
}

/** I is isolated, U is universal once I is gone, and A-B-C-D-A is a C4. */
const DEFAULT_ADJACENCY: Record<string, string[]> = {
    A: ["B", "D", "U"],
    B: ["A", "C", "U"],
    C: ["B", "D", "U"],
    D: ["A", "C", "U"],
    I: [],
    U: ["A", "B", "C", "D"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GraphTask | null) ?? {};
    const raw = task.adjacency ?? DEFAULT_ADJACENCY;
    const vertices = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])].sort();
    const adjacency = new Map<string, string[]>(vertices.map((v) => [v, []]));
    const visualEdges: VisualEdge[] = [];
    const seen = new Set<string>();
    for (const [a, list] of Object.entries(raw)) {
        for (const b of list) {
            if (!adjacency.has(a) || !adjacency.has(b) || a === b) continue;
            if (!adjacency.get(a)?.includes(b)) adjacency.get(a)?.push(b);
            if (!adjacency.get(b)?.includes(a)) adjacency.get(b)?.push(a);
            const key = a < b ? `${a}-${b}` : `${b}-${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            visualEdges.push({
                id: `edge-${key}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }
    for (const v of vertices) adjacency.get(v)?.sort();

    const nodes: VisualEntity[] = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const remaining = new Set(vertices);
    const removed = new Set<string>();
    const sequence: number[] = [];
    let threshold = true;
    let step = 0;

    const degreeIn = (v: string): number =>
        (adjacency.get(v) ?? []).filter((u) => remaining.has(u)).length;

    const snap = (
        description: string,
        line: number,
        states: Record<string, EntityState>,
        meta: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const id = String(node.value);
            node.state = removed.has(id) ? "unvisited" : (states[id] ?? "idle");
        }
        return {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: visualEdges.map((e) => ({
                ...e,
                state:
                    remaining.has(e.sourceId.replace("node-", "")) &&
                    remaining.has(e.targetId.replace("node-", ""))
                        ? e.state
                        : "idle",
            })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                threshold,
                creationSequence: [...sequence],
                remaining: remaining.size,
                ...meta,
            },
        };
    };

    yield snap(
        "Threshold graph recognition: peel isolated or universal vertices until nothing is left.",
        0,
        {},
    );
    step += 1;

    while (remaining.size > 0) {
        const isolated = [...remaining].filter((v) => degreeIn(v) === 0).sort();
        if (isolated.length > 0) {
            const chosen = isolated[0] as string;
            yield snap(
                `Isolated vertices {${isolated.join(", ")}} exist – ${chosen} can be peeled next.`,
                1,
                Object.fromEntries(isolated.map((v) => [v, "comparing" as EntityState])),
            );
            step += 1;
            remaining.delete(chosen);
            removed.add(chosen);
            sequence.push(0);
            yield snap(`Append 0 and remove isolated ${chosen}.`, 2, { [chosen]: "active" });
            step += 1;
            continue;
        }

        const universal = [...remaining].filter((v) => degreeIn(v) === remaining.size - 1).sort();
        if (universal.length > 0) {
            const chosen = universal[0] as string;
            yield snap(
                `No isolated vertex; universal vertices {${universal.join(", ")}} exist – ${chosen} is next.`,
                3,
                Object.fromEntries(universal.map((v) => [v, "highlight" as EntityState])),
            );
            step += 1;
            remaining.delete(chosen);
            removed.add(chosen);
            sequence.push(1);
            yield snap(`Append 1 and remove universal ${chosen}.`, 4, { [chosen]: "active" });
            step += 1;
            continue;
        }

        threshold = false;
        const stuck = [...remaining].sort();
        yield snap(
            `Neither isolated nor universal: {${stuck.join(", ")}} is stuck – not a threshold graph.`,
            5,
            Object.fromEntries(stuck.map((v) => [v, "error" as EntityState])),
            { stuck: stuck.join(",") },
        );
        step += 1;
        break;
    }

    for (const node of nodes) {
        const id = String(node.value);
        node.state = removed.has(id) ? "sorted" : "error";
    }
    yield snap(
        threshold
            ? `Every vertex was peeled: threshold graph with creation sequence [${sequence.join(", ")}].`
            : `Recognition failed after the partial sequence [${sequence.join(", ")}].`,
        6,
        {},
        { threshold },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Threshold graphs are exactly the graphs you can dismantle by always finding either a vertex joined to nothing or a vertex joined to everything. Recording which kind you removed gives a short binary code for the graph.",
        invariants: [
            "Deleted vertices cannot influence later degrees.",
            "A 0 records an isolated removal and a 1 records a universal removal.",
            "If neither kind exists, the graph is not threshold.",
        ],
        correctness:
            "If the graph is threshold, a construction order exists, and reversing it always exposes an isolated or universal vertex, so the procedure cannot get stuck. Conversely, reversing any successful deletion sequence rebuilds the graph by adding isolated or universal vertices, which is the definition of a threshold graph. Hence the procedure succeeds exactly on threshold graphs, and the recorded sequence reconstructs the input.",
        complexityRationale:
            "There are V deletions and each scans the remaining adjacency to recompute degrees, costing O(V^2 + E) overall, with adjacency and bookkeeping using O(V + E) space.",
        uses: [
            "Recognizing graphs that admit simple weighted threshold representations",
            "Testing whether a preference or dominance relation is representable by weights",
            "Classifying instances for algorithms that are easier on threshold graphs",
        ],
        references: [
            "Chvátal and Hammer, Aggregation of inequalities in integer programming, 1977",
            "Mahadev and Peled, Threshold Graphs and Related Topics",
        ],
        workedExample:
            "On a star the center is universal: remove it (1), then every leaf is isolated (0 each). On a 4-cycle no vertex is isolated or universal, so recognition fails immediately.",
    },

    id: "threshold-graph-recognition",
    name: "Threshold Graph Recognition",
    category: "graph",
    complexity: { time: "O(V^2)", space: "O(V + E)" },
    defaultInput: { adjacency: DEFAULT_ADJACENCY },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize the remaining vertex set and an empty creation sequence",
        "look for an isolated vertex in the remaining graph",
        "if found, remove it and append 0 to the sequence",
        "otherwise look for a universal vertex in the remaining graph",
        "if found, remove it and append 1 to the sequence",
        "if neither exists, the graph is not a threshold graph",
        "report the creation sequence and the threshold verdict",
    ],
};

export default module;
