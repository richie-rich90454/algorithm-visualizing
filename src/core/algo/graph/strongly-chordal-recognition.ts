/**
 * strongly-chordal-recognition.ts – Strongly Chordal Recognition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graph is strongly chordal when it is chordal and contains no induced sun.
 * Farber characterized these graphs by a simple-vertex elimination: a vertex v
 * is simple when its closed neighborhood N[v] is totally ordered by inclusion,
 * that is, for any two vertices u, w in N[v] either N[u] is inside N[w] or the
 * other way around. A graph is strongly chordal exactly when repeatedly
 * deleting simple vertices empties it. This module performs that elimination
 * and records the resulting strong elimination order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^4) – V rounds, V candidates each, O(V^2) pair checks
 *   Space: O(V^2) for the closed-neighborhood bitmasks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The candidate vertex is YELLOW (comparing).
 *   - Its closed neighborhood is ORANGE (visited).
 *   - An eliminated vertex turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every tree is strongly chordal.
 *   - The 3-sun is chordal but not strongly chordal, and the test catches it.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const DEFAULT_GRAPH: Adjacency = {
    A: ["B"],
    B: ["A", "C"],
    C: ["B", "D", "E"],
    D: ["C"],
    E: ["C", "F"],
    F: ["E"],
};

function normalize(input: unknown): Adjacency {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            const sv = sets.get(v);
            if (!sv || v === u) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Adjacency = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    if (n === 0) {
        yield snap("Empty graph – strongly chordal by convention.", 6, { stronglyChordal: true });
        return;
    }

    const adjMask = new Array<number>(n).fill(0);
    for (let u = 0; u < n; u += 1) {
        for (let v = 0; v < n; v += 1) {
            if (adjacency[labels[u]].includes(labels[v])) adjMask[u] |= 1 << v;
        }
    }

    const alive = new Array<boolean>(n).fill(true);
    const order: string[] = [];
    let eliminated = 0;

    const closedMask = (v: number): number => {
        let mask = 1 << v;
        for (let u = 0; u < n; u += 1) {
            if (alive[u] && (adjMask[v] >> u) & 1) mask |= 1 << u;
        }
        return mask;
    };

    for (const node of nodes) node.state = "unvisited";
    yield snap("Start from the whole graph with an empty strong elimination order.", 0, {
        remaining: n,
    });
    step += 1;

    let stuck = false;
    while (eliminated < n) {
        let found = -1;
        for (let v = 0; v < n; v += 1) {
            if (!alive[v]) continue;
            for (const node of nodes) node.state = "unvisited";
            for (const edge of edges) edge.state = "idle";
            const closed = closedMask(v);
            const members: number[] = [];
            for (let u = 0; u < n; u += 1) if ((closed >> u) & 1) members.push(u);
            const candidate = nodes[v];
            candidate.state = "comparing";
            for (const u of members) {
                if (u !== v) nodes[u].state = "visited";
            }
            yield snap(
                `Test ${labels[v]}: closed neighborhood has ${members.length} vertices.`,
                1,
                { candidate: labels[v] },
            );
            step += 1;

            let simple = true;
            let failPair = "";
            let firstPair = "";
            for (let i = 0; i < members.length && simple; i += 1) {
                for (let j = i + 1; j < members.length; j += 1) {
                    const a = members[i];
                    const b = members[j];
                    const pair = `${labels[a]}~${labels[b]}`;
                    const nested =
                        (closedMask(a) & ~closedMask(b)) === 0 ||
                        (closedMask(b) & ~closedMask(a)) === 0;
                    if (firstPair === "") {
                        firstPair = pair;
                        yield snap(
                            `Compare N[${labels[a]}] and N[${labels[b]}]: nested? ${nested}.`,
                            2,
                            { pair, nested },
                        );
                        step += 1;
                    }
                    if (!nested) {
                        simple = false;
                        failPair = pair;
                        break;
                    }
                }
            }

            if (simple) {
                found = v;
                break;
            }
            yield snap(`Not simple: ${failPair} is incomparable, so ${labels[v]} stays.`, 4, {
                candidate: labels[v],
                pair: failPair,
            });
            step += 1;
        }

        if (found < 0) {
            stuck = true;
            break;
        }

        alive[found] = false;
        order.push(labels[found]);
        eliminated += 1;
        nodes[found].state = "sorted";
        yield snap(
            `${labels[found]} is simple – place it at position ${order.length - 1} and delete it.`,
            3,
            { position: order.length - 1, remaining: n - eliminated },
        );
        step += 1;

        yield snap(
            eliminated < n ? "Repeat on the remaining graph." : "Every vertex was eliminated.",
            5,
            { remaining: n - eliminated },
        );
        step += 1;
    }

    if (stuck) {
        for (let v = 0; v < n; v += 1) {
            if (alive[v]) nodes[v].state = "error";
        }
        yield snap(
            `No simple vertex remains among ${n - eliminated} vertices – the graph contains a sun.`,
            6,
            { stronglyChordal: false, order: order.join(",") },
        );
        return;
    }

    for (const node of nodes) node.state = "sorted";
    yield snap(`Strong elimination order ${order.join("→")} exists: strongly chordal.`, 6, {
        stronglyChordal: true,
        order: order.join(","),
    });
}

const module: AlgorithmModule = {
    id: "strongly-chordal-recognition",
    name: "Strongly Chordal Recognition",
    category: "graph",
    complexity: { time: "O(V^4)", space: "O(V^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the whole graph and an empty order",
        "test a candidate v: is its closed neighborhood N[v] totally ordered by inclusion?",
        "compare every pair u, w in N[v]: N[u] ⊆ N[w] or N[w] ⊆ N[u]",
        "if v is simple, append v to the order and delete it",
        "otherwise move on to the next candidate",
        "repeat until no simple vertex remains",
        "done: strongly chordal iff every vertex was eliminated",
    ],
    education: {
        intuition:
            "Chordal graphs can be peeled apart by simplicial vertices, whose neighbors form a clique. Strongly chordal graphs need a sharper notion: a simple vertex, whose closed neighborhood is a chain of nested neighborhoods. Peeling simple vertices is exactly what distinguishes graphs that hide an induced sun from those that do not.",
        invariants: [
            "The order only ever contains deleted vertices, each deleted while simple in the remaining graph.",
            "The remaining graph is always induced from the original, so any obstruction survives deletion.",
            "Every pair test compares neighborhoods restricted to the remaining vertices.",
        ],
        correctness:
            "Farber proved that a graph is strongly chordal iff it is chordal and every induced subgraph has a simple vertex, which is equivalent to the existence of a strong elimination ordering. The algorithm searches for a simple vertex in the current induced subgraph and deletes it, so a completed run produces exactly such an ordering. If it gets stuck, the remaining induced subgraph has no simple vertex, which characterizes a non-strongly-chordal graph. Hence the boolean verdict is exact.",
        complexityRationale:
            "There are at most V deletions. Each round may test V candidates, and each test builds the closed neighborhood in O(V) and compares O(V^2) pairs of neighborhoods, each comparison O(1) with bitmasks. That gives O(V^4) time and O(V^2) space for the adjacency bitmasks.",
        uses: [
            "Recognizing graphs where greedy algorithms for domination are optimal",
            "Testing whether a clique matrix is totally balanced",
            "Structuring databases whose intersection graphs are strongly chordal",
        ],
        references: [
            "Farber, Characterizations of strongly chordal graphs (1983)",
            "Lubiw, Doubly lexical orderings of matrices (1987)",
            "Brandstädt, Le, and Spinrad, Graph Classes: A Survey (1999)",
        ],
        workedExample:
            "On a path every vertex is simple, so the elimination removes them one by one and the graph is strongly chordal. On the 3-sun, the three pendant vertices are simple and get removed first, but the remaining triangle has no simple vertex, so the algorithm stops with three vertices left and reports that the graph is not strongly chordal.",
    },
};

export default module;
