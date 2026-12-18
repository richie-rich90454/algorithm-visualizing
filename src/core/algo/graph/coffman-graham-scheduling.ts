/**
 * coffman-graham-scheduling.ts – Coffman-Graham List Scheduling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a directed acyclic graph of precedence constraints and a bound W on
 * how many tasks may run at once, Coffman-Graham builds a priority list and
 * then list-schedules the tasks. The priority list comes from labeling the
 * DAG backwards: a vertex is eligible once all of its successors are labeled,
 * and among eligible vertices the one with the lexicographically largest
 * successor-label list receives the largest remaining label. Scheduling then
 * fills each time layer with the highest-priority ready vertices, at most W
 * per layer.
 *
 * The algorithm is a (2 − 2/W)-approximation for minimizing the makespan, and
 * it is optimal when W = 2.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^2 + E) for labeling and list scheduling on a small DAG
 *   Space: O(V + E) for the graph, labels, and layers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex currently being labeled is YELLOW (comparing).
 *   - Labeled vertices are ORANGE (visited); sources wait as IDLE (unvisited).
 *   - Vertices in the layer being filled are BLUE (active); the final
 *     schedule is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every edge goes from an earlier layer to a later layer.
 *   - No layer holds more than W vertices.
 *   - For W = 2 the makespan is exactly optimal.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["D"],
    B: ["D", "E"],
    C: ["E"],
    D: ["F", "G"],
    E: ["F", "G"],
    F: [],
    G: [],
};

const DEFAULT_WIDTH = 2;

/** Lexicographic comparison of successor-label lists; a longer list wins ties. */
function compareKeys(a: number[], b: number[]): number {
    const limit = Math.min(a.length, b.length);
    for (let i = 0; i < limit; i += 1) {
        if (a[i] !== b[i]) return a[i] - b[i];
    }
    return a.length - b.length;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]>; width?: number } | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const width = Math.max(1, Math.floor(task.width ?? DEFAULT_WIDTH));
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const nodes = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    const byId = new Map(nodes.map((node) => [node.id, node]));

    const successors = new Map<string, string[]>();
    const predecessors = new Map<string, string[]>();
    for (const vertex of vertices) {
        successors.set(vertex, []);
        predecessors.set(vertex, []);
    }
    for (const [source, neighbors] of Object.entries(adjacency)) {
        if (!successors.has(source)) continue;
        for (const raw of neighbors) {
            const target = String(raw);
            if (!successors.has(target) || source === target) continue;
            if (!successors.get(source)?.includes(target)) successors.get(source)?.push(target);
            if (!predecessors.get(target)?.includes(source)) predecessors.get(target)?.push(source);
        }
    }

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        highlight: string[] = [],
        activeLayer: string[] = [],
        finished = false,
    ): VisualFrame => {
        for (const node of nodes) {
            if (finished) node.state = "sorted";
            else if (activeLayer.includes(node.label)) node.state = "active";
            else if (highlight.includes(node.label)) node.state = "comparing";
            else if (layersPlaced.has(node.label)) node.state = "visited";
            else node.state = "unvisited";
        }
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: vertices.flatMap((source) =>
                (successors.get(source) ?? []).map((target) => ({
                    id: `edge-${source}-${target}`,
                    sourceId: `node-${source}`,
                    targetId: `node-${target}`,
                    label: "",
                    state: "idle" as const,
                    directed: true,
                })),
            ),
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    const label = new Map<string, number>();
    const layersPlaced = new Set<string>();
    yield snap("Read the DAG and the processor bound W.", 0, { width, vertices: vertices.length });
    step += 1;

    for (let value = vertices.length; value >= 1; value -= 1) {
        const ready = vertices.filter(
            (vertex) =>
                !label.has(vertex) &&
                (successors.get(vertex) ?? []).every((successor) => label.has(successor)),
        );
        if (ready.length === 0) break;
        yield snap(
            `Eligible vertices (all successors labeled): [${ready.join(", ")}].`,
            1,
            { eligible: ready.join(","), nextLabel: value },
            ready,
        );
        step += 1;

        let chosen = ready[0];
        let bestKey: number[] = (successors.get(chosen) ?? [])
            .map((successor) => label.get(successor) ?? 0)
            .sort((a, b) => b - a);
        for (let index = 1; index < ready.length; index += 1) {
            const vertex = ready[index];
            const key = (successors.get(vertex) ?? [])
                .map((successor) => label.get(successor) ?? 0)
                .sort((a, b) => b - a);
            const comparison = compareKeys(key, bestKey);
            if (comparison > 0 || (comparison === 0 && vertex < chosen)) {
                chosen = vertex;
                bestKey = key;
            }
        }
        label.set(chosen, value);
        yield snap(
            `Give label ${value} to ${chosen}, whose successor-label list is [${bestKey.join(", ")}].`,
            2,
            { chosen, label: value },
            [chosen],
        );
        step += 1;
    }

    const order = [...vertices].sort(
        (a, b) => (label.get(a) ?? 0) - (label.get(b) ?? 0) || a.localeCompare(b),
    );
    yield snap(`Priority order by increasing label: [${order.join(", ")}].`, 3, {
        order: order.join(","),
    });
    step += 1;

    const layers: string[][] = [];
    const layerOf = new Map<string, number>();
    const remaining = new Set(vertices);
    while (remaining.size > 0) {
        const ready = [...remaining].filter((vertex) =>
            (predecessors.get(vertex) ?? []).every((predecessor) => layerOf.has(predecessor)),
        );
        if (ready.length === 0) {
            // A cycle in the precedence graph leaves every remaining vertex blocked.
            yield snap(
                `No vertex is ready, so the precedence graph has a cycle: no schedule exists.`,
                5,
                { cyclic: true },
            );
            step += 1;
            return;
        }
        ready.sort((a, b) => (label.get(a) ?? 0) - (label.get(b) ?? 0) || a.localeCompare(b));
        const chosen = ready.slice(0, width);
        for (const vertex of chosen) {
            layerOf.set(vertex, layers.length);
            layersPlaced.add(vertex);
            remaining.delete(vertex);
        }
        layers.push(chosen);
        yield snap(
            `Layer ${layers.length - 1}: run [${chosen.join(", ")}] (ready: [${ready.join(", ")}], W = ${width}).`,
            4,
            { layer: layers.length - 1, tasks: chosen.join(",") },
            ready,
            chosen,
        );
        step += 1;
        if (remaining.size > 0) {
            yield snap(`The layer is settled; open layer ${layers.length}.`, 5, {
                layer: layers.length,
            });
            step += 1;
        }
    }

    for (const node of nodes) node.state = "sorted";
    yield snap(
        `Done: ${layers.length} layers form a valid width-${width} schedule.`,
        6,
        {
            layers: layers.map((layer) => [...layer]),
            makespan: layers.length,
            width,
            order: order.join(","),
        },
        [],
        [],
        true,
    );
}

const module: AlgorithmModule = {
    id: "coffman-graham-scheduling",
    name: "Coffman-Graham Scheduling",
    category: "graph",
    complexity: { time: "O(V^2 + E)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH, width: DEFAULT_WIDTH },
    visualType: "graph",
    run,
    pseudocode: [
        "read the DAG and the width bound W",
        "repeatedly pick an unlabeled vertex whose successors are all labeled",
        "give it the next label, preferring the largest successor-label list",
        "list-schedule the DAG using increasing labels as priority",
        "at each time step, fill the layer with the highest-priority ready vertices",
        "open a new layer when no ready vertex fits",
        "done: layers are a valid width-W schedule",
    ],
    education: {
        intuition:
            "Scheduling tasks with precedence constraints and limited machines is hard in general, but a good priority list goes a long way. Coffman-Graham builds that list from the sinks upward: a task that leads to many high-priority successors should itself be scheduled early, so it receives a small label. List scheduling then repeatedly takes the smallest-label ready tasks, which keeps critical chains moving without ever running more than W tasks at once.",
        invariants: [
            "When a vertex receives label t, all of its successors already have labels greater than t.",
            "A vertex enters a layer only after every predecessor lies in a strictly earlier layer.",
            "Every layer contains at most W vertices, and every vertex appears in exactly one layer.",
        ],
        correctness:
            "The labeling loop always has an eligible vertex while unlabeled vertices remain, because a DAG has a sink among them. Scheduling processes all remaining vertices and always has a ready vertex, because the predecessor-closed set is nonempty in a DAG. Precedence is respected by construction, and the layer cap enforces the machine bound. For two machines the priority rule is known to be optimal; for W machines the makespan is within a factor 2 − 2/W of optimal.",
        complexityRationale:
            "There are V labeling rounds. Each round scans V vertices and compares successor lists of total length O(E), so labeling is O(V^2 + E). Scheduling removes each vertex once and sorts the ready set per layer, for O(V^2) in the worst case. Storage is O(V + E) for the DAG plus O(V) for labels and layers.",
        uses: [
            "Compiler instruction scheduling with limited functional units",
            "Project planning with precedence constraints and a fixed crew size",
            "Parallel task dispatch where the critical path matters more than packing",
        ],
        references: [
            "Coffman and Graham, 'Optimal Scheduling for Two-Processor Systems', Acta Informatica (1972)",
            "Graham, 'Bounds on Multiprocessing Timing Anomalies', SIAM Journal on Applied Mathematics (1969)",
            "Leighton, Introduction to Parallel Algorithms and Architectures (1992)",
        ],
        workedExample:
            "For the diamond A→D, B→D, B→E, C→E, D→F, E→G with W = 2, labeling from the sinks gives the priority order C, A, B, E, D, G, F. Layer 0 takes C and A, layer 1 takes B, layer 2 takes E and D, and layer 3 takes G and F: four layers, which is optimal because seven tasks on two machines need at least four layers and two chains force depth three.",
    },
};

export default module;
