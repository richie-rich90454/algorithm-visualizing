/**
 * ptolemaic-recognition.ts - Recognizing Ptolemaic Graphs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A connected graph is Ptolemaic when its shortest-path metric satisfies the
 * Ptolemy inequality
 *
 *   d(a,b) * d(c,d) <= d(a,c) * d(b,d) + d(a,d) * d(b,c)
 *
 * for every four vertices and every way of pairing them. This module computes
 * all-pairs distances with BFS, then checks each four-vertex tuple and each of
 * the three pairings, reporting whether every inequality holds.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V * (V + E) + V^4) for BFS plus the quadruple scan
 *   Space: O(V^2) for the distance table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The four vertices under test are highlighted together.
 *   - Endpoints of the current pairing are marked active.
 *   - At the end every node is green when the graph is Ptolemaic, red otherwise.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Trees and block graphs are Ptolemaic; every cycle of length at least
 *     four is not.
 *   - The class is hereditary: every induced subgraph of a Ptolemaic graph is
 *     Ptolemaic.
 *   - It sits strictly between chordal and distance-hereditary graphs.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const MAX_VERTICES = 20;

/** Breadth-first distances from one source, restricted to known vertices. */
function bfsDistances(
    adjacency: Record<string, string[]>,
    known: Set<string>,
    start: string,
): Map<string, number> {
    const distance = new Map<string, number>([[start, 0]]);
    const queue: string[] = [start];
    while (queue.length > 0) {
        const current = queue.shift();
        if (current === undefined) {
            continue;
        }
        for (const raw of adjacency[current] ?? []) {
            const neighbor = String(raw);
            if (!known.has(neighbor) || distance.has(neighbor)) {
                continue;
            }
            distance.set(neighbor, (distance.get(current) ?? 0) + 1);
            queue.push(neighbor);
        }
    }
    return distance;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { adjacency?: Record<string, string[]> } | null) ?? {};
    const raw: Record<string, string[]> = task.adjacency ?? {
        A: ["B", "C"],
        B: ["A", "C"],
        C: ["A", "B", "D"],
        D: ["C", "E"],
        E: ["D"],
    };

    const vertices = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])].sort();
    const adjacency: Record<string, string[]> = {};
    for (const vertex of vertices) adjacency[vertex] = [];
    for (const [u, targets] of Object.entries(raw)) {
        for (const v of targets) {
            if (u === v || !adjacency[u] || !adjacency[v]) continue;
            if (!adjacency[u].includes(v)) adjacency[u].push(v);
            if (!adjacency[v].includes(u)) adjacency[v].push(u);
        }
    }
    const known = new Set(vertices);
    const nodes = makeGraphNodes(vertices);

    let step = 0;
    let ptolemaic = true;

    const snapshot = (
        line: number,
        description: string,
        highlighted: Set<string> = new Set(),
        active: Set<string> = new Set(),
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const label = String(node.value);
            if (line === 7) {
                node.state = ptolemaic ? "sorted" : "error";
            } else if (active.has(label)) {
                node.state = "active";
            } else if (highlighted.has(label)) {
                node.state = "comparing";
            } else {
                node.state = "unvisited";
            }
        }
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { ptolemaic, ...meta },
        };
    };

    yield snapshot(0, `Recognizing a Ptolemaic graph on ${vertices.length} vertices.`);

    if (vertices.length > MAX_VERTICES) {
        yield snapshot(
            7,
            `Input has ${vertices.length} vertices; the exact quadruple scan is capped at ${MAX_VERTICES}, so the verdict is undecided.`,
            new Set(),
            new Set(),
            { ptolemaic: "undecided", capped: true },
        );
        return;
    }

    const distance = new Map<string, Map<string, number>>();
    for (const vertex of vertices) {
        distance.set(vertex, bfsDistances(adjacency, known, vertex));
    }
    yield snapshot(
        1,
        "Computed all-pairs shortest-path distances with BFS from every vertex.",
        new Set(),
        new Set(),
        { pairs: vertices.reduce((acc, v) => acc + (distance.get(v)?.size ?? 0), 0) },
    );

    const dist = (a: string, b: string): number =>
        distance.get(a)?.get(b) ?? Number.POSITIVE_INFINITY;

    const pairings: Array<[number, number, number, number]> = [
        [0, 1, 2, 3],
        [0, 2, 1, 3],
        [0, 3, 1, 2],
    ];

    outer: for (let a = 0; a < vertices.length; a += 1) {
        for (let b = a + 1; b < vertices.length; b += 1) {
            for (let c = b + 1; c < vertices.length; c += 1) {
                for (let d = c + 1; d < vertices.length; d += 1) {
                    const quadruple = [vertices[a]!, vertices[b]!, vertices[c]!, vertices[d]!];
                    const highlight = new Set(quadruple);
                    const allFinite = quadruple.every((u) =>
                        quadruple.every((v) => Number.isFinite(dist(u, v))),
                    );
                    if (!allFinite) {
                        yield snapshot(
                            2,
                            `Skipping {${quadruple.join(", ")}}: some vertices lie in different components.`,
                            highlight,
                        );
                        continue;
                    }
                    yield snapshot(
                        2,
                        `Testing the four vertices {${quadruple.join(", ")}}.`,
                        highlight,
                    );

                    for (const [p, q, r, s] of pairings) {
                        const x = quadruple[p]!;
                        const y = quadruple[q]!;
                        const u = quadruple[r]!;
                        const v = quadruple[s]!;
                        const active = new Set([x, y, u, v]);

                        yield snapshot(
                            3,
                            `Pairing (${x},${y}) against (${u},${v}).`,
                            highlight,
                            active,
                        );

                        const left = dist(x, y) * dist(u, v);
                        const rightA = dist(x, u) * dist(y, v);
                        const rightB = dist(x, v) * dist(y, u);
                        const right = rightA + rightB;

                        yield snapshot(
                            4,
                            `Left ${left} versus right ${rightA} + ${rightB} = ${right}.`,
                            highlight,
                            active,
                            { left, right },
                        );

                        const satisfied = left <= right + 1e-12;
                        yield snapshot(
                            5,
                            `Inequality ${satisfied ? "holds" : "fails"} for this pairing.`,
                            highlight,
                            active,
                            { satisfied },
                        );

                        ptolemaic = ptolemaic && satisfied;
                        yield snapshot(
                            6,
                            `Ptolemaic flag is now ${ptolemaic ? "true" : "false"}.`,
                            highlight,
                            active,
                        );

                        if (!ptolemaic) {
                            break outer;
                        }
                    }
                }
            }
        }
    }

    yield snapshot(
        7,
        ptolemaic
            ? "Every checked quadruple satisfies the Ptolemy inequality: the graph is Ptolemaic."
            : "A quadruple violates the Ptolemy inequality: the graph is not Ptolemaic.",
        new Set(vertices),
    );
}

const module: AlgorithmModule = {
    id: "ptolemaic-recognition",
    name: "Ptolemaic Graph Recognition",
    category: "graph",
    complexity: { time: "O(V * (V + E) + V^4)", space: "O(V^2)" },
    defaultInput: {
        adjacency: {
            A: ["B", "C"],
            B: ["A", "C"],
            C: ["A", "B", "D"],
            D: ["C", "E"],
            E: ["D"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "compute shortest-path distances with BFS from every vertex",
        "set ptolemaic <- true",
        "for every four vertices a < b < c < d",
        "  for each of the three pairings of the four vertices",
        "    left <- product of the paired distances; right <- sum of the other two products",
        "    satisfied <- left <= right",
        "    ptolemaic <- ptolemaic and satisfied",
        "report whether every checked inequality held",
    ],
    education: {
        intuition:
            "The Ptolemy inequality is a four-point condition that Euclidean distances satisfy automatically. On a graph's shortest-path metric it fails exactly when the graph contains a chordless cycle or a gem-like obstruction. Checking every quadruple is therefore a direct, definition-level recognition test.",
        invariants: [
            "The ptolemaic flag only ever changes from true to false.",
            "Each quadruple is checked with all three pairings unless a violation is found.",
            "Distances are exact BFS hop counts within a connected component.",
        ],
        correctness:
            "By definition a graph is Ptolemaic when its distance metric satisfies the Ptolemy inequality for every quadruple of vertices. The module enumerates every quadruple and every pairing, so it reports true exactly when no counterexample exists. Quadruples spanning two components are skipped, which is sound because each component is tested independently and a disjoint union is Ptolemaic precisely when its components are.",
        complexityRationale:
            "One BFS per vertex costs O(V(V+E)). There are O(V^4) quadruples and a constant number of pairings per quadruple, so the scan costs O(V^4). The distance table has V rows of at most V entries, giving O(V^2) space.",
        uses: [
            "Recognizing graph classes in structural graph theory",
            "Validating metric properties of network embeddings",
            "Teaching the four-point characterization of tree-like metrics",
        ],
        references: [
            "Howorka, A characterization of Ptolemaic graphs, Journal of Graph Theory 1981",
            "Brandstadt, Le and Spinrad, Graph Classes: A Survey, SIAM 1999",
        ],
        workedExample:
            "On a path A-B-C-D, take the four vertices A, B, C, D. Pairing (A,B) with (C,D) gives left 1 * 1 = 1, while the right side is 1 * 2 + 3 * 1 = 5, so the inequality holds. On a four-cycle A-B-C-D-A, pairing (A,C) with (B,D) gives left 2 * 2 = 4 while the right side is 1 * 1 + 1 * 1 = 2, which fails.",
    },
};

export default module;
