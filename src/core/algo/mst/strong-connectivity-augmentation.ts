/**
 * strong-connectivity-augmentation.ts – Make a digraph strongly connected.
 *
 * Contract every strongly connected component into the condensation DAG.
 * A DAG with p sources and q sinks needs exactly max(p, q) new edges, added as
 * a cycle from sinks back to sources. The result is strongly connected.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { vertices?: string[]; edges?: Array<[string, string]> } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: Array<[string, string]> = task.edges ?? [
        ["A", "B"],
        ["B", "A"],
        ["A", "C"],
        ["C", "D"],
        ["E", "D"],
    ];

    const adjacency = new Map<string, string[]>(vertices.map((vertex) => [vertex, []]));
    const reverse = new Map<string, string[]>(vertices.map((vertex) => [vertex, []]));
    for (const [from, to] of edgeList) {
        adjacency.get(from)?.push(to);
        reverse.get(to)?.push(from);
    }

    let step = 0;

    const component = new Map<string, number>();
    const representatives: string[] = [];
    let addedEdges: Array<[string, string]> = [];
    let sourceList: number[] = [];
    let sinkList: number[] = [];
    let stronglyConnected = false;

    const nodes = (): VisualEntity[] => {
        const sourceSet = new Set(sourceList);
        const sinkSet = new Set(sinkList);
        return vertices.map((label) => {
            const id = component.get(label);
            let state: EntityState = "unvisited";
            if (id !== undefined) {
                state = "visited";
                if (sourceSet.has(id) && sinkSet.has(id)) {
                    state = "comparing";
                } else if (sourceSet.has(id)) {
                    state = "highlight";
                } else if (sinkSet.has(id)) {
                    state = "pivot";
                }
            }
            return {
                id: `node-${label}`,
                type: "node" as const,
                label: id === undefined ? label : `${label}·C${id}`,
                value: label,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { label, component: id ?? -1 },
            };
        });
    };

    const edges = (): VisualFrame["edges"] => [
        ...edgeList.map(([from, to], index) => ({
            id: `edge-${index}`,
            sourceId: `node-${from}`,
            targetId: `node-${to}`,
            label: "",
            state: "idle" as EntityState,
            directed: true,
        })),
        ...addedEdges.map(([from, to], index) => ({
            id: `added-${index}`,
            sourceId: `node-${from}`,
            targetId: `node-${to}`,
            label: "new",
            state: "path" as EntityState,
            directed: true,
        })),
    ];

    const snap = (line: number, description: string): VisualFrame => ({
        stepNumber: step++,
        entities: nodes(),
        edges: edges(),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            components: new Set(component.values()).size,
            sources: sourceList.length,
            sinks: sinkList.length,
            added: addedEdges.length,
            stronglyConnected,
        },
    });

    yield snap(0, `Directed graph on ${vertices.length} vertices with ${edgeList.length} edge(s).`);

    const seen = new Set<string>();
    const finishOrder: string[] = [];
    const visit = (vertex: string): void => {
        seen.add(vertex);
        for (const next of adjacency.get(vertex) ?? []) {
            if (!seen.has(next)) {
                visit(next);
            }
        }
        finishOrder.push(vertex);
    };
    for (const vertex of vertices) {
        if (!seen.has(vertex)) {
            visit(vertex);
        }
    }

    const assign = (vertex: string, id: number): void => {
        component.set(vertex, id);
        for (const next of reverse.get(vertex) ?? []) {
            if (!component.has(next)) {
                assign(next, id);
            }
        }
    };
    let componentCount = 0;
    for (let index = finishOrder.length - 1; index >= 0; index -= 1) {
        const vertex = finishOrder[index] as string;
        if (!component.has(vertex)) {
            assign(vertex, componentCount);
            componentCount += 1;
        }
    }
    for (let id = 0; id < componentCount; id += 1) {
        const member = vertices.find((vertex) => component.get(vertex) === id);
        if (member) {
            representatives.push(member);
        }
    }
    yield snap(1, `Found ${componentCount} strongly connected component(s) with Kosaraju's two passes.`);

    const outgoing = new Set<number>();
    const incoming = new Set<number>();
    for (const [from, to] of edgeList) {
        const a = component.get(from);
        const b = component.get(to);
        if (a !== undefined && b !== undefined && a !== b) {
            outgoing.add(a);
            incoming.add(b);
        }
    }
    yield snap(2, `Condensation DAG has ${componentCount} node(s) after contracting components.`);

    sourceList = [];
    sinkList = [];
    for (let id = 0; id < componentCount; id += 1) {
        if (!incoming.has(id)) {
            sourceList.push(id);
        }
        if (!outgoing.has(id)) {
            sinkList.push(id);
        }
    }
    yield snap(
        3,
        `Sources (no incoming edge): ${sourceList.length}; sinks (no outgoing edge): ${sinkList.length}.`,
    );

    if (componentCount > 1) {
        const required = Math.max(sourceList.length, sinkList.length);
        for (let index = 0; index < required; index += 1) {
            const sink = sinkList[index % sinkList.length] as number;
            const source = sourceList[(index + 1) % sourceList.length] as number;
            const from = representatives[sink] as string;
            const to = representatives[source] as string;
            addedEdges.push([from, to]);
            yield snap(4, `Added ${from}→${to} to close the cycle from a sink back to a source.`);
        }
    } else {
        yield snap(4, "One component already: no edges need to be added.");
    }

    const augmented = new Map<string, string[]>(vertices.map((vertex) => [vertex, []]));
    for (const [from, to] of [...edgeList, ...addedEdges]) {
        augmented.get(from)?.push(to);
    }
    const reachesAll = (start: string): boolean => {
        const visited = new Set<string>([start]);
        const queue = [start];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const next of augmented.get(current) ?? []) {
                if (!visited.has(next)) {
                    visited.add(next);
                    queue.push(next);
                }
            }
        }
        return visited.size === vertices.length;
    };
    stronglyConnected = vertices.every(reachesAll);
    yield snap(
        5,
        stronglyConnected
            ? "Reachability check passes: every vertex reaches every other vertex."
            : "Reachability check fails: more edges would be needed.",
    );

    yield snap(
        6,
        `Done: ${addedEdges.length} edge(s) added, matching max(sources, sinks) = ${Math.max(sourceList.length, sinkList.length)}.`,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Inside a strongly connected component every vertex already reaches every other, so only the condensation DAG matters. A DAG can be made strongly connected by giving every source an incoming edge and every sink an outgoing edge. Threading sinks back to sources in one cycle uses max(sources, sinks) edges, which is also a lower bound.",
        invariants: [
            "Every vertex belongs to exactly one component.",
            "The condensation is a DAG with one node per component.",
            "A component with no incoming edge is a source; one with no outgoing edge is a sink.",
        ],
        correctness:
            "Any strongly connected supergraph needs at least one new edge entering each source and one leaving each sink, so at least max(p, q) edges are necessary. Adding a cycle through all sources and sinks makes every component mutually reachable: each node lies on a path from a source to a sink, and the cycle connects every source and sink. Hence max(p, q) edges suffice and are optimal.",
        complexityRationale:
            "Kosaraju's two passes are O(V + E), building the condensation is O(V + E), and the final reachability check is O(V·(V + E)). Space is O(V + E) for the graph, reverse graph, and component map.",
        uses: [
            "Making a road or communication network strongly connected",
            "Repairing reachability after directed link failures",
            "A preprocessing step for strongly connected spanning subgraphs",
        ],
        references: [
            "Eswaran and Tarjan, Augmentation problems, 1976",
            "Kosaraju, Strongly connected components, 1978",
        ],
        workedExample:
            "Components X (A,B), Y (C), Z (D), W (E) with condensation edges X→Y, Y→Z, W→Z. Sources are X and W, the only sink is Z, so two edges are needed. Adding Z→X and Z→W closes a cycle through every source and sink and makes the graph strongly connected.",
    },
    id: "strong-connectivity-augmentation",
    name: "Strong Connectivity Augmentation",
    category: "mst",
    complexity: { time: "O(V·(V + E))", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B"],
            ["B", "A"],
            ["A", "C"],
            ["C", "D"],
            ["E", "D"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the directed graph",
        "compute strongly connected components",
        "contract each component to build the condensation DAG",
        "count components with no incoming edge (sources) and no outgoing edge (sinks)",
        "add edges from sinks back to sources in a cycle",
        "verify that every vertex reaches every other vertex",
        "done: max(sources, sinks) edges make the graph strongly connected",
    ],
};

export default module;
