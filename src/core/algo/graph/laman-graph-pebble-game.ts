/**
 * laman-graph-pebble-game.ts - Laman Sparsity by the Pebble Game
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graph is minimally rigid in the plane exactly when it is Laman: it has
 * m = 2n - 3 edges and every vertex subset S spans at most 2|S| - 3 edges.
 * The pebble game decides this incrementally with a beautiful physical model.
 *
 * Give every vertex two pebbles. An accepted edge is covered by one pebble
 * from one of its endpoints, and the edge is directed away from that endpoint.
 * To insert an edge u-v, repeatedly look for a free pebble reachable from u by
 * following directed edges, and slide it back to u by reversing the path.
 * Do the same from v while treating u as pinned. The edge is independent
 * exactly when u and v together hold four pebbles, that is, two each.
 *
 * The number of accepted edges is the rank of the graph in the two-dimensional
 * rigidity matroid. When it reaches 2n - 3 the graph is Laman and generically
 * rigid; a rejected edge is a redundant constraint.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * m) - each insertion searches O(n) vertices and there are m edges
 *   Space: O(n + m) for the pebble counts and the directed accepted edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The endpoints of the current edge are YELLOW (comparing).
 *   - Accepted edges are BLUE (path); a rejected edge turns RED (error).
 *   - Vertices are BLUE (visited) while they still hold pebbles.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every forest is Laman-sparse, and a tree on n vertices is under-constrained.
 *   - K4 is the smallest over-constrained graph: the fourth edge of a triangle is rejected.
 *   - The rigidity matroid rank is independent of the edge order.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C", "D"],
        B: ["A", "C", "D"],
        C: ["A", "B", "D"],
        D: ["A", "B", "C"],
    };

    const vertices = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const nodes = makeGraphNodes(vertices);

    const edgeList: Array<[string, string]> = [];
    const seenEdge = new Set<string>();
    for (const [from, targets] of Object.entries(adjacency)) {
        for (const to of targets) {
            if (from === to) {
                continue;
            }
            const key = from < to ? `${from}|${to}` : `${to}|${from}`;
            if (seenEdge.has(key)) {
                continue;
            }
            seenEdge.add(key);
            edgeList.push(from < to ? [from, to] : [to, from]);
        }
    }

    const pebbles = new Map<string, number>(vertices.map((vertex) => [vertex, 2]));
    const out = new Map<string, string[]>(vertices.map((vertex) => [vertex, []]));
    const accepted = new Set<string>();
    const rejected = new Set<string>();
    const keyOf = (u: string, v: string): string => (u < v ? `${u}|${v}` : `${v}|${u}`);

    const direction = (u: string, v: string): [string, string] => {
        if ((out.get(u) ?? []).includes(v)) {
            return [u, v];
        }
        return [v, u];
    };

    const buildEdges = (current: string | null): VisualEdge[] =>
        edgeList.map(([u, v]) => {
            const key = keyOf(u, v);
            const id = `edge-${u}-${v}`;
            if (accepted.has(key)) {
                const [tail, head] = direction(u, v);
                return {
                    id,
                    sourceId: `node-${tail}`,
                    targetId: `node-${head}`,
                    label: "",
                    state: current === key ? "active" : "path",
                    directed: true,
                };
            }
            if (rejected.has(key)) {
                return {
                    id,
                    sourceId: `node-${u}`,
                    targetId: `node-${v}`,
                    label: "",
                    state: "error",
                    directed: false,
                };
            }
            return {
                id,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: "",
                state: current === key ? "comparing" : "idle",
                directed: false,
            };
        });

    let step = 0;
    const snap = (
        description: string,
        line: number,
        highlight: { vertices?: string[]; edgeKey?: string; rejectEdge?: string } = {},
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const id = node.id.slice("node-".length);
            const held = pebbles.get(id) ?? 0;
            node.metadata = { ...node.metadata, pebbles: held };
            if (highlight.vertices?.includes(id)) {
                node.state = "comparing";
            } else if (held > 0) {
                node.state = "visited";
            } else {
                node.state = "idle";
            }
        }
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: buildEdges(highlight.edgeKey ?? highlight.rejectEdge ?? null),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                accepted: accepted.size,
                pebbles: [...pebbles.values()].reduce((sum, count) => sum + count, 0),
                ...meta,
            },
        };
    };

    yield snap("Give every vertex two pebbles - the two planar degrees of freedom.", 0, {
        vertices,
    });

    /**
     * Bring one free pebble to `root`, never entering `held`, by reversing a
     * directed path. Returns the reversed path for the caption, or null.
     */
    const fetchPebble = (root: string, held: string): string[] | null => {
        const parent = new Map<string, string | null>([[root, null]]);
        const visited = new Set<string>([root, held]);
        const stack: string[] = [root];
        let found: string | null = null;

        while (stack.length > 0 && found === null) {
            const x = stack.pop() as string;
            for (const y of out.get(x) ?? []) {
                if (visited.has(y)) {
                    continue;
                }
                visited.add(y);
                parent.set(y, x);
                if ((pebbles.get(y) ?? 0) > 0) {
                    found = y;
                    break;
                }
                stack.push(y);
            }
        }

        if (found === null) {
            return null;
        }

        const path: string[] = [];
        let cursor: string | null = found;
        while (cursor !== null) {
            path.push(cursor);
            cursor = parent.get(cursor) ?? null;
        }
        path.reverse();

        for (let i = 0; i < path.length - 1; i += 1) {
            const x = path[i] as string;
            const y = path[i + 1] as string;
            const list = out.get(x) as string[];
            const index = list.indexOf(y);
            if (index >= 0) {
                list.splice(index, 1);
                (out.get(y) as string[]).push(x);
            }
        }

        pebbles.set(found, (pebbles.get(found) ?? 0) - 1);
        pebbles.set(root, (pebbles.get(root) ?? 0) + 1);
        return path;
    };

    for (const [u, v] of edgeList) {
        const key = keyOf(u, v);
        yield snap(`Consider edge ${u}-${v}.`, 1, { edgeKey: key, vertices: [u, v] });

        while ((pebbles.get(u) ?? 0) < 2) {
            const path = fetchPebble(u, v);
            if (path === null) {
                break;
            }
            yield snap(`Slide a pebble to ${u} along ${path.join(" -> ")}.`, 2, {
                edgeKey: key,
                vertices: [u, path[0] as string],
            });
        }

        while ((pebbles.get(v) ?? 0) < 2) {
            const path = fetchPebble(v, u);
            if (path === null) {
                break;
            }
            yield snap(`Slide a pebble to ${v} along ${path.join(" -> ")}.`, 3, {
                edgeKey: key,
                vertices: [v, path[0] as string],
            });
        }

        const available = (pebbles.get(u) ?? 0) + (pebbles.get(v) ?? 0);
        if (available < 4) {
            rejected.add(key);
            yield snap(
                `${u} and ${v} hold only ${available} pebble(s) together - reject ${u}-${v}.`,
                4,
                { rejectEdge: key, vertices: [u, v] },
            );
            continue;
        }

        pebbles.set(u, (pebbles.get(u) ?? 0) - 1);
        (out.get(u) as string[]).push(v);
        accepted.add(key);
        yield snap(`Cover ${u}-${v} with a pebble from ${u} and direct ${u} -> ${v}.`, 4, {
            edgeKey: key,
            vertices: [u, v],
        });
    }

    const rigid = accepted.size === Math.max(0, 2 * vertices.length - 3);
    const minimal = rigid && edgeList.length === Math.max(0, 2 * vertices.length - 3);
    for (const node of nodes) {
        node.state = "sorted";
    }
    yield snap(
        `Done: ${accepted.size} independent edge(s); the graph is ${
            rigid ? (minimal ? "minimally rigid (Laman)" : "generically rigid") : "not rigid"
        }.`,
        5,
        {},
        { rigid },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Two pebbles per vertex stand for the two ways a point can move in the plane. An accepted bar is covered by one pebble, which pins that distance. Rearranging pebbles along directed edges is just re-deciding which bar each pebble covers. An edge is independent exactly when a pebble can be spared on both of its endpoints.",
        invariants: [
            "Every accepted edge is covered by exactly one pebble from one endpoint and is directed away from that endpoint.",
            "The number of free pebbles in a component of accepted edges is 2|V|-|E|.",
            "A maximal independent set of edges has 2n-3 elements exactly when the graph is Laman.",
        ],
        correctness:
            "The pebble covering of a set of edges exists exactly when every vertex subset spans at most twice its size in edges, which is the (2,3)-sparsity condition. Sliding a pebble along a directed path reverses the covering choices without changing the number of covered edges, so the search finds a free pebble whenever one is reachable. Requiring four pebbles on the two endpoints means both ends can spare one; consuming a pebble then keeps the covering valid for the enlarged set. The greedy matroid algorithm accepts a maximum independent set, so the final count is the rigidity rank and the Laman test is exact.",
        complexityRationale:
            "A pebble search visits each vertex and each accepted edge at most once, so it costs O(n). Each of the m edges triggers at most a constant number of searches, and the pebble counts and directed lists are linear in the graph size.",
        uses: [
            "Testing generic rigidity of bar-and-joint frameworks",
            "Analyzing flexibility in mechanical linkages and protein structures",
            "Teaching matroid greedy algorithms on a concrete example",
            "Checking (2,3)-sparsity in graph drawing and sensor networks",
        ],
        references: [
            "B. Hendrickson and D. Jacobs, An algorithm for two-dimensional rigidity percolation: the pebble game, Journal of Computational Physics 137 (1997)",
            "A. Lee and I. Streinu, Pebble game algorithms and sparse graphs, Discrete Mathematics 308 (2008)",
            "J. Graver, B. Servatius, and H. Servatius, Combinatorial Rigidity, AMS, 1993",
        ],
        workedExample:
            "On a square A-B-C-D-A every edge is accepted and each vertex ends with one free pebble. Adding the diagonal A-C: a pebble slides from B to A and another from D to C, so A and C hold four together and the diagonal is accepted. Now no edge can be added: the diamond is Laman with 5 = 2*4 - 3 edges. Adding both diagonals would reject the second one.",
    },
    id: "laman-graph-pebble-game",
    name: "Laman Pebble Game",
    category: "graph",
    complexity: { time: "O(nm)", space: "O(n + m)" },
    defaultInput: {
        graph: {
            A: ["B", "C", "D"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D"],
            D: ["A", "B", "C"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "give every vertex two pebbles",
        "for each edge u-v:",
        "  slide a free pebble toward u, avoiding v, reversing the path",
        "  slide a free pebble toward v, avoiding u, reversing the path",
        "  if u and v hold fewer than four pebbles together reject the edge, otherwise cover u-v with a pebble from u and direct u -> v",
        "return accepted edges: Laman when the count is 2n - 3",
    ],
};

export default module;
