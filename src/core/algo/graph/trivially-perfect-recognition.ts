/**
 * trivially-perfect-recognition.ts - Recognizing Trivially Perfect Graphs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graph is trivially perfect when it is the comparability graph of a forest
 * poset, equivalently when it has no induced path on four vertices and no
 * induced four-cycle. The class has a recursive shape that is easy to test:
 *
 *   - A disconnected graph is trivially perfect exactly when every connected
 *     component is.
 *   - A connected graph is trivially perfect exactly when it has a universal
 *     vertex (one adjacent to all others) and removing that vertex leaves a
 *     trivially perfect graph.
 *
 * So we repeatedly split the active graph into components and, inside each
 * component, strip a universal vertex. If a connected piece ever has none, the
 * graph contains an induced P4 or C4 and we reject it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) - each removal rescans adjacency for the next universal vertex
 *   Space: O(n + m) for the active sets and the adjacency list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices still in play are BLUE (visited).
 *   - The universal vertex under test is YELLOW (comparing).
 *   - Removed vertices are GREEN (sorted); a rejecting component turns RED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Complete graphs, edgeless graphs, and stars are trivially perfect.
 *   - The class is hereditary: every induced subgraph is again trivially perfect.
 *   - Threshold graphs are a proper subclass.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C"],
        C: ["A", "B"],
        D: ["E"],
        E: ["D", "F"],
        F: ["E", "G"],
        G: ["F"],
    };

    const vertices = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(adjacency);

    const neighbors = new Map<string, Set<string>>(
        vertices.map((vertex) => [vertex, new Set<string>()]),
    );
    for (const [u, targets] of Object.entries(adjacency)) {
        for (const v of targets) {
            if (u === v || !neighbors.has(u) || !neighbors.has(v)) continue;
            neighbors.get(u)?.add(v);
            neighbors.get(v)?.add(u);
        }
    }

    const removed = new Set<string>();
    const failed = new Set<string>();
    let accepted = true;
    let step = 0;

    const paint = (component: Set<string>, candidate: string | null, reject: boolean): void => {
        for (const node of nodes) {
            const id = node.id.slice("node-".length);
            if (removed.has(id)) {
                node.state = "sorted";
            } else if (candidate !== null && id === candidate) {
                node.state = "comparing";
            } else if (reject || failed.has(id)) {
                node.state = "error";
            } else if (component.has(id)) {
                node.state = "visited";
            } else {
                node.state = "unvisited";
            }
        }
    };

    const snap = (
        description: string,
        line: number,
        component: Set<string>,
        candidate: string | null,
        reject: boolean,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        paint(component, candidate, reject);
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { active: component.size, universal: candidate ?? "-", ...meta },
        };
    };

    const pending: Set<string>[] = [new Set(vertices)];
    const first = pending[0] as Set<string>;
    yield snap(`Start with all ${vertices.length} vertices active.`, 0, first, null, false, {
        accepted: true,
    });
    while (pending.length > 0) {
        const component = pending.pop() as Set<string>;
        if (component.size === 0) {
            continue;
        }

        // Split the component into connected pieces of the induced subgraph.
        const pieces: Set<string>[] = [];
        const unassigned = new Set(component);
        while (unassigned.size > 0) {
            const start = unassigned.values().next().value as string;
            const piece = new Set<string>([start]);
            unassigned.delete(start);
            const queue: string[] = [start];
            while (queue.length > 0) {
                const current = queue.shift() as string;
                for (const next of neighbors.get(current) ?? []) {
                    if (unassigned.has(next)) {
                        unassigned.delete(next);
                        piece.add(next);
                        queue.push(next);
                    }
                }
            }
            pieces.push(piece);
        }

        if (pieces.length > 1) {
            yield snap(
                `The active graph is disconnected - solve its ${pieces.length} components separately.`,
                1,
                component,
                null,
                false,
                { components: pieces.length },
            );
            for (const piece of pieces) {
                pending.push(piece);
            }
            continue;
        }

        // Connected: look for a universal vertex inside this component.
        let universal: string | null = null;
        for (const vertex of component) {
            let degree = 0;
            for (const other of component) {
                if (other !== vertex && neighbors.get(vertex)?.has(other)) {
                    degree += 1;
                }
            }
            if (degree === component.size - 1) {
                universal = vertex;
                break;
            }
        }

        yield snap(
            universal === null
                ? `No vertex of the ${component.size}-vertex component is universal.`
                : `${universal} is adjacent to every other vertex of the component.`,
            2,
            component,
            universal,
            false,
        );

        if (universal === null) {
            accepted = false;
            for (const vertex of component) {
                failed.add(vertex);
            }
            yield snap(
                "Mark this component as failed: it hides an induced P4 or C4.",
                3,
                component,
                null,
                true,
                { accepted: false },
            );
            continue;
        }

        removed.add(universal);
        const rest = new Set(component);
        rest.delete(universal);
        yield snap(`Remove ${universal} and test what remains.`, 4, rest, null, false, {
            removed: removed.size,
        });
        if (rest.size > 0) {
            pending.push(rest);
        }
    }

    yield snap(
        accepted
            ? "Accept: every component reduced by universal vertices."
            : "Return not trivially perfect: at least one component failed.",
        5,
        new Set(),
        null,
        false,
        { accepted },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Trivially perfect graphs are built from single vertices by repeatedly taking disjoint unions and adding a universal vertex. Recognition therefore mimics the construction: split into components, peel a universal vertex from each connected piece, and fail only if a connected piece has no universal vertex.",
        invariants: [
            "Every removed vertex was adjacent to all vertices of its component at removal time.",
            "The remaining graph is trivially perfect iff the original graph is, because the class is hereditary and the construction is reversible.",
            "A connected component without a universal vertex certifies an induced P4 or C4.",
        ],
        correctness:
            "If the graph is trivially perfect, its component tree has a universal vertex at every connected node, so the algorithm always finds one. Conversely, each removal step rebuilds the graph as a universal vertex joined to the rest, and a disconnected split rebuilds it as a disjoint union, so a run that accepts has exhibited a valid construction. If the run rejects, the connected component with no universal vertex is not a join of smaller graphs; a connected trivially perfect graph must be such a join, so the component contains an induced P4 or C4.",
        complexityRationale:
            "Each vertex is removed once. Testing universality for a component of size k costs O(k^2) in the worst case, and the component sizes shrink, giving O(n^3) overall. Connectivity splitting also scans the adjacency of each active vertex, which is bounded by the same order. Space is linear in the graph plus the pending component sets.",
        uses: [
            "Recognizing graph classes that appear in database and scheduling models",
            "Testing whether a graph is the comparability graph of a forest order",
            "Teaching recursive graph class characterizations",
            "Preprocessing for algorithms that are easy on trivially perfect graphs",
        ],
        references: [
            "M. C. Golumbic, Trivially perfect graphs, Discrete Mathematics 24 (1978)",
            "E. S. Wolk, A note on the comparability graph of a tree, Proceedings of the AMS 16 (1965)",
            "A. Brandstadt, V. B. Le, and J. P. Spinrad, Graph Classes: A Survey, SIAM, 1999",
        ],
        workedExample:
            "Take the star r-a, r-b, r-c and attach d to a. r is universal, so remove it. The remainder has components {a, d}, {b}, {c}. In {a, d}, a is universal and removing it leaves {d}. The singletons have universal vertices too. Everything reduces, so the graph is trivially perfect. A path a-r-b-d, on the other hand, is connected and has no universal vertex, so it is rejected: it is an induced P4.",
    },
    id: "trivially-perfect-recognition",
    name: "Trivially Perfect Recognition",
    category: "graph",
    complexity: { time: "O(n^3)", space: "O(n + m)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "C"],
            C: ["A", "B"],
            D: ["E"],
            E: ["D", "F"],
            F: ["E", "G"],
            G: ["F"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the whole graph active",
        "if the active graph is disconnected, solve each component separately",
        "otherwise look for a vertex adjacent to every other active vertex",
        "if there is none, mark the component as failed",
        "remove the universal vertex and repeat on what remains",
        "return whether every component was fully reduced",
    ],
};

export default module;
