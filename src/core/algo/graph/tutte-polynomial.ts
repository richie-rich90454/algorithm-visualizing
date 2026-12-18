/**
 * tutte-polynomial.ts – Tutte Polynomial by Deletion and Contraction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Tutte polynomial T(G; x, y) is a two-variable polynomial that encodes a
 * surprising amount of a graph's structure. Specializing it recovers the
 * chromatic polynomial, the flow polynomial, the reliability polynomial, and
 * the number of spanning trees, among others.
 *
 * This module evaluates it with the classical deletion-contraction
 * recurrence on a multigraph:
 *
 *   - no edges:            T = 1
 *   - e is a bridge:       T(G) = x · T(G / e)
 *   - e is a loop:         T(G) = y · T(G − e)
 *   - otherwise:           T(G) = T(G − e) + T(G / e)
 *
 * Each subgraph is memoized by its canonical vertex and edge multiset, which
 * keeps the exponential recursion from recomputing identical pieces.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^m) subgraphs in the worst case, far fewer with memoization
 *   Space: O(number of distinct subgraphs) for the memo table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge being deleted, contracted, or peeled is BLUE (active).
 *   - Its endpoints are YELLOW (comparing).
 *   - Parallel edges are drawn once; the caption reports the true multiplicity.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - T of a tree with n vertices is x^(n−1).
 *   - T of a cycle C_n is x + … + x^(n−1) + y.
 *   - T(1, 1) is the number of spanning trees.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Edge = [string, string];
interface MultiGraph {
    vertices: string[];
    edges: Edge[];
}
type Poly = Map<string, number>;

const polyKey = (i: number, j: number): string => `${i},${j}`;
const polyOne = (): Poly => new Map([[polyKey(0, 0), 1]]);

function polyAdd(a: Poly, b: Poly): Poly {
    const result = new Map(a);
    for (const [key, coefficient] of b) {
        result.set(key, (result.get(key) ?? 0) + coefficient);
    }
    return result;
}

function polyMultiply(a: Poly, b: Poly): Poly {
    const result: Poly = new Map();
    for (const [ka, ca] of a) {
        const [ia, ja] = ka.split(",").map(Number) as [number, number];
        for (const [kb, cb] of b) {
            const [ib, jb] = kb.split(",").map(Number) as [number, number];
            const key = polyKey(ia + ib, ja + jb);
            result.set(key, (result.get(key) ?? 0) + ca * cb);
        }
    }
    return result;
}

const polyX = (p: Poly): Poly => polyMultiply(p, new Map([[polyKey(1, 0), 1]]));
const polyY = (p: Poly): Poly => polyMultiply(p, new Map([[polyKey(0, 1), 1]]));

function polyToString(p: Poly): string {
    const terms = [...p.entries()]
        .filter(([, coefficient]) => coefficient !== 0)
        .map(([key, coefficient]) => {
            const [i, j] = key.split(",").map(Number) as [number, number];
            return { i, j, coefficient };
        })
        .sort((a, b) => b.i + b.j - (a.i + a.j) || b.i - a.i || b.j - a.j);
    if (terms.length === 0) {
        return "0";
    }
    return terms
        .map(({ i, j, coefficient }) => {
            const xs = i === 0 ? "" : i === 1 ? "x" : `x^${i}`;
            const ys = j === 0 ? "" : j === 1 ? "y" : `y^${j}`;
            const body = [xs, ys].filter(Boolean).join("·");
            const sign = coefficient < 0 ? "−" : "";
            const magnitude = Math.abs(coefficient);
            const head = magnitude === 1 ? "" : String(magnitude);
            return `${sign}${head}${body}`;
        })
        .join(" + ")
        .replace(/\+ −/g, "− ");
}

const edgeKey = (edge: Edge): string => `${edge[0]}|${edge[1]}`;
const graphKey = (g: MultiGraph): string =>
    `${g.vertices.join(",")}::${g.edges.map(edgeKey).join(",")}`;

function componentCount(g: MultiGraph): number {
    const parent = new Map(g.vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        let root = x;
        while (parent.get(root) !== root) {
            root = parent.get(root) as string;
        }
        return root;
    };
    let components = g.vertices.length;
    for (const [a, b] of g.edges) {
        if (a === b) {
            continue;
        }
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) {
            parent.set(rb, ra);
            components -= 1;
        }
    }
    return components;
}

function removeOne(edges: Edge[], target: Edge): Edge[] {
    const result: Edge[] = [];
    let removed = false;
    for (const edge of edges) {
        if (!removed && edge[0] === target[0] && edge[1] === target[1]) {
            removed = true;
            continue;
        }
        result.push(edge);
    }
    return result;
}

const deleteEdge = (g: MultiGraph, edge: Edge): MultiGraph => ({
    vertices: [...g.vertices],
    edges: removeOne(g.edges, edge),
});

function contractEdge(g: MultiGraph, edge: Edge): MultiGraph {
    const [keep, merge] = edge;
    const vertices = g.vertices.filter((v) => v !== merge);
    const edges: Edge[] = [];
    for (const [a, b] of removeOne(g.edges, edge)) {
        const ca = a === merge ? keep : a;
        const cb = b === merge ? keep : b;
        edges.push(ca <= cb ? [ca, cb] : [cb, ca]);
    }
    edges.sort((p, q) => (p[0] === q[0] ? p[1].localeCompare(q[1]) : p[0].localeCompare(q[0])));
    return { vertices, edges };
}

function isBridge(g: MultiGraph, edge: Edge): boolean {
    if (edge[0] === edge[1]) {
        return false;
    }
    const before = componentCount(g);
    const after = componentCount(deleteEdge(g, edge));
    return after > before;
}

/** Read an adjacency list as an undirected multigraph. */
function readGraph(adjacency: Record<string, string[]>): MultiGraph {
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const pairs = new Map<
        string,
        { a: string; b: string; forward: number; backward: number; loop: number }
    >();
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            if (u === v) {
                const entry = pairs.get(`loop|${u}`) ?? {
                    a: u,
                    b: u,
                    forward: 0,
                    backward: 0,
                    loop: 0,
                };
                entry.loop += 1;
                pairs.set(`loop|${u}`, entry);
                continue;
            }
            const a = u < v ? u : v;
            const b = u < v ? v : u;
            const key = `${a}|${b}`;
            const entry = pairs.get(key) ?? { a, b, forward: 0, backward: 0, loop: 0 };
            if (u === a) {
                entry.forward += 1;
            } else {
                entry.backward += 1;
            }
            pairs.set(key, entry);
        }
    }
    const edges: Edge[] = [];
    for (const entry of pairs.values()) {
        const multiplicity = entry.loop > 0 ? entry.loop : Math.max(entry.forward, entry.backward);
        for (let i = 0; i < multiplicity; i += 1) {
            edges.push([entry.a, entry.b]);
        }
    }
    edges.sort((p, q) => (p[0] === q[0] ? p[1].localeCompare(q[1]) : p[0].localeCompare(q[0])));
    return { vertices, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? {
        A: ["A", "B", "C"],
        B: ["A", "C"],
        C: ["B", "A"],
    };
    const initial = readGraph(adjacency);
    const memo = new Map<string, Poly>();
    let step = 0;

    const render = (
        g: MultiGraph,
        current: Edge | null,
    ): {
        entities: ReturnType<typeof makeGraphNodes>;
        edges: ReturnType<typeof makeGraphEdges>;
    } => {
        const adjacencyView: Record<string, string[]> = {};
        for (const vertex of g.vertices) {
            adjacencyView[vertex] = [];
        }
        const seen = new Set<string>();
        for (const [a, b] of g.edges) {
            if (a === b) {
                continue;
            }
            const key = `${a}|${b}`;
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            adjacencyView[a]?.push(b);
            adjacencyView[b]?.push(a);
        }
        const entities = makeGraphNodes(g.vertices);
        const edges = makeGraphEdges(adjacencyView);
        if (current) {
            for (const edge of edges) {
                const touches =
                    (edge.sourceId === `node-${current[0]}` &&
                        edge.targetId === `node-${current[1]}`) ||
                    (edge.sourceId === `node-${current[1]}` &&
                        edge.targetId === `node-${current[0]}`);
                if (touches) {
                    edge.state = "active";
                }
            }
            for (const node of entities) {
                if (node.label === current[0] || node.label === current[1]) {
                    node.state = "comparing";
                }
            }
        }
        return { entities, edges };
    };

    const snap = (
        description: string,
        line: number,
        g: MultiGraph,
        current: Edge | null,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const view = render(g, current);
        return {
            stepNumber: step++,
            entities: view.entities,
            edges: view.edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                vertices: g.vertices.length,
                edges: g.edges.length,
                loops: g.edges.filter((edge) => edge[0] === edge[1]).length,
                ...meta,
            },
        };
    };

    const solve = function* (g: MultiGraph): Generator<VisualFrame, Poly, unknown> {
        const key = graphKey(g);
        const cached = memo.get(key);
        if (cached) {
            return new Map(cached);
        }
        if (g.edges.length === 0) {
            yield snap("No edges remain – the base polynomial is 1.", 1, g, null);
            const base = polyOne();
            memo.set(key, base);
            return new Map(base);
        }
        const edge = g.edges[0] as Edge;
        if (edge[0] === edge[1]) {
            yield snap(
                `Edge ${edge[0]}–${edge[0]} is a loop: multiply by y and delete it.`,
                3,
                g,
                edge,
            );
            const inner = yield* solve(deleteEdge(g, edge));
            const result = polyY(inner);
            memo.set(key, result);
            return result;
        }
        if (isBridge(g, edge)) {
            yield snap(
                `Edge ${edge[0]}–${edge[1]} is a bridge: multiply by x and contract it.`,
                2,
                g,
                edge,
            );
            const inner = yield* solve(contractEdge(g, edge));
            const result = polyX(inner);
            memo.set(key, result);
            return result;
        }
        yield snap(`Branch on ${edge[0]}–${edge[1]}: T = T(G − e) + T(G / e).`, 4, g, edge);
        const left = yield* solve(deleteEdge(g, edge));
        const right = yield* solve(contractEdge(g, edge));
        const result = polyAdd(left, right);
        yield snap(`Add the two branch polynomials: ${polyToString(result)}.`, 5, g, edge, {
            polynomial: polyToString(result),
        });
        memo.set(key, result);
        return result;
    };

    yield snap(
        `Read the graph as a multigraph with ${initial.vertices.length} vertices and ${initial.edges.length} edges.`,
        0,
        initial,
        null,
    );

    // shortcut: deletion-contraction is exponential in the edge count.
    if (initial.edges.length > 16) {
        yield snap(
            `Too many edges (${initial.edges.length}) for exact deletion-contraction; the cap is 16.`,
            6,
            initial,
            null,
            { capped: true },
        );
        return;
    }

    const result = yield* solve(initial);
    const terms = [...result.entries()].map(([key, coefficient]) => {
        const [i, j] = key.split(",").map(Number) as [number, number];
        return [i, j, coefficient];
    });
    yield snap(`Done – T(x, y) = ${polyToString(result)}.`, 6, initial, null, {
        polynomial: polyToString(result),
        terms,
        distinctSubgraphs: memo.size,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The Tutte polynomial packages many graph invariants into one expression. Deleting an edge and contracting it are the two ways to simplify a graph, and the recurrence records whether an edge was a bridge (factor x), a loop (factor y), or an ordinary edge that splits into both cases. Memoizing each simplified graph makes the recursion share work between branches.",
        invariants: [
            "The polynomial depends only on the isomorphism class of the graph.",
            "Bridges always contribute a factor x and loops a factor y.",
            "For a graph with m edges the total degree is at most m.",
        ],
        correctness:
            "The deletion-contraction recurrence is the defining axiom of the Tutte polynomial, together with the multiplicative rule for disjoint unions and the base value 1 for edgeless graphs. Each recursive call strictly reduces the number of edges or vertices, so the recursion terminates, and memoization returns the same value for isomorphic subgraphs. The base cases match the axioms, so the computed polynomial equals the Tutte polynomial.",
        complexityRationale:
            "Without sharing, deletion-contraction can branch twice per edge, giving 2^m leaves. Memoization collapses subgraphs that are isomorphic as labeled multisets, which is often far fewer, though the worst-case space and time remain exponential in the number of edges.",
        uses: [
            "Deriving the chromatic and flow polynomials",
            "Counting spanning trees and acyclic orientations",
            "Reliability analysis of networks",
            "Potts and Ising partition functions in statistical physics",
        ],
        references: [
            "W. T. Tutte, A contribution to the theory of chromatic polynomials, 1954",
            "T. Brylawski and J. Oxley, The Tutte polynomial and its applications, 1992",
            "D. J. A. Welsh, Complexity: Knots, Colourings and Counting, 1993",
        ],
        workedExample:
            "For the triangle, choose edge A-B. It is not a bridge, so T = T(path A-C-B) + T(two parallel edges). The path has two bridges, giving x². Two parallel edges give x + y. Hence T = x² + x + y. Setting x = 1 - k and y = 0 recovers the chromatic polynomial k(k-1)(k-2).",
    },
    id: "tutte-polynomial",
    name: "Tutte Polynomial",
    category: "graph",
    complexity: { time: "O(2^m) worst case", space: "O(2^m) worst case" },
    defaultInput: {
        graph: { A: ["A", "B", "C"], B: ["A", "C"], C: ["B", "A"] },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph as a multigraph and canonicalize its edges",
        "if there are no edges left, return the polynomial 1",
        "if edge e is a bridge: T ← x · T(G / e)",
        "if edge e is a loop: T ← y · T(G − e)",
        "otherwise branch: T ← T(G − e) + T(G / e)",
        "add the two branch polynomials together",
        "done: report the Tutte polynomial T(x, y)",
    ],
};

export default module;
