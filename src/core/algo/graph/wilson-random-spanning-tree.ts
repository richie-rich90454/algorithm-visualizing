/**
 * wilson-random-spanning-tree.ts - Wilson's Uniform Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Wilson's algorithm samples a spanning tree uniformly at random. Root the
 * tree at any vertex. For each vertex outside the tree, start a random walk
 * and erase every loop the walk closes, keeping only the last visit of each
 * vertex. When the walk first touches the tree, splice the loop-erased path
 * into it. Repeating until every vertex is covered produces each spanning
 * tree with equal probability, no matter in which order the vertices are
 * processed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(tau) expected, where tau is the cover time of the graph
 *   Space: O(V + E) for the graph, the tree, and the walk
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices already in the spanning tree are GREEN (sorted).
 *   - The current random walk is CYAN (path).
 *   - The vertex just stepped to is YELLOW (comparing).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Task = { adjacency?: Record<string, string[]>; root?: string; seed?: number };

const DEFAULT_ADJACENCY: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "D", "E"],
    C: ["A", "E"],
    D: ["B", "F"],
    E: ["B", "C", "F"],
    F: ["D", "E"],
};

/** Read an undirected connected graph, dropping self-loops and duplicates. */
function normalize(raw: unknown): { vertices: string[]; adjacency: Record<string, string[]> } {
    const source =
        raw && typeof raw === "object" ? (raw as Record<string, string[]>) : DEFAULT_ADJACENCY;
    const neighbors = new Map<string, Set<string>>();
    for (const [a, list] of Object.entries(source)) {
        if (!neighbors.has(a)) neighbors.set(a, new Set());
        for (const rawNeighbor of list ?? []) {
            const b = String(rawNeighbor);
            if (a === b) continue;
            if (!neighbors.has(b)) neighbors.set(b, new Set());
            neighbors.get(a)?.add(b);
            neighbors.get(b)?.add(a);
        }
    }
    const vertices = [...neighbors.keys()].sort();
    const adjacency: Record<string, string[]> = {};
    for (const vertex of vertices) {
        adjacency[vertex] = [...(neighbors.get(vertex) ?? [])].sort();
    }
    return { vertices, adjacency };
}

/** A tiny deterministic linear congruential generator. */
function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const { vertices, adjacency } = normalize(task.adjacency);
    const root = vertices.includes(task.root ?? "") ? (task.root as string) : (vertices[0] ?? "A");
    const seed = typeof task.seed === "number" ? task.seed : 12345;
    const random = makeRandom(seed);

    const nodes = makeGraphNodes(vertices);
    const edges: VisualEdge[] = makeGraphEdges(adjacency);
    for (const edge of edges) edge.directed = false;

    let step = 0;
    const treeVertices = new Set<string>();
    const treeEdges: Array<[string, string]> = [];

    const snapshot = (
        walk: string[],
        current: string,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        const walkSet = new Set(walk);
        const treeEdgeKeys = new Set(
            treeEdges.map(([a, b]) => (a < b ? `${a}|${b}` : `${b}|${a}`)),
        );
        for (const node of nodes) {
            const label = node.id.slice("node-".length);
            if (treeVertices.has(label)) node.state = "sorted";
            else if (label === current) node.state = "comparing";
            else if (walkSet.has(label)) node.state = "path";
            else node.state = "unvisited";
        }
        for (const edge of edges) {
            const a = edge.sourceId.slice("node-".length);
            const b = edge.targetId.slice("node-".length);
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (treeEdgeKeys.has(key)) edge.state = "path";
            else if (walkSet.has(a) && walkSet.has(b)) edge.state = "active";
            else edge.state = "idle";
        }
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                treeSize: treeVertices.size,
                treeEdges: treeEdges.map(([a, b]) => `${a}-${b}`),
                walkLength: walk.length,
                seed,
                ...extra,
            },
        };
    };

    yield snapshot([], root, `Wilson's algorithm rooted at ${root} with seed ${seed}.`, 0);
    step += 1;

    if (vertices.length === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "The empty graph has one empty spanning tree.",
            codeLineNumber: 7,
            layout: "graph",
            meta: { treeEdges: [], edgeCount: 0, verticesInTree: 0, seed },
        };
        return;
    }

    treeVertices.add(root);

    // shortcut: cap the walk length, raise it only if a huge graph stalls.
    let budget = 100000;
    let capped = false;

    for (const start of vertices) {
        if (treeVertices.has(start)) continue;
        yield snapshot([start], start, `Start a loop-erased walk at ${start}.`, 1, {
            start,
        });
        step += 1;

        let path: string[] = [start];
        const position = new Map<string, number>([[start, 0]]);
        while (!treeVertices.has(path[path.length - 1] ?? "")) {
            if (budget <= 0) break;
            budget -= 1;
            const current = path[path.length - 1] ?? "";
            const options = adjacency[current] ?? [];
            const next = options[Math.floor(random() * options.length)] ?? current;
            yield snapshot(path, next, `Step from ${current} to ${next}.`, 2, {
                current,
                next,
            });
            step += 1;

            if (position.has(next)) {
                const keep = position.get(next) ?? 0;
                for (let index = path.length - 1; index > keep; index -= 1) {
                    position.delete(path[index] ?? "");
                }
                path = path.slice(0, keep + 1);
                yield snapshot(path, next, `Walk revisited ${next}, so the loop is erased.`, 3, {
                    erasedTo: next,
                    walkLength: path.length,
                });
                step += 1;
            } else {
                position.set(next, path.length);
                path.push(next);
            }
        }

        if (budget <= 0) {
            capped = true;
            yield snapshot(
                path,
                path[path.length - 1] ?? start,
                "Walk budget exhausted before reaching the tree; stop without splicing.",
                4,
                { capped: true },
            );
            step += 1;
            break;
        }

        yield snapshot(path, path[path.length - 1] ?? start, "The walk reached the tree.", 4, {
            joinedAt: path[path.length - 1] ?? start,
        });
        step += 1;

        for (let index = 0; index < path.length - 1; index += 1) {
            const a = path[index] ?? "";
            const b = path[index + 1] ?? "";
            treeEdges.push([a, b]);
            treeVertices.add(a);
        }
        treeVertices.add(path[path.length - 1] ?? start);
        yield snapshot(
            path,
            path[path.length - 1] ?? start,
            `Spliced the path into the tree (${treeVertices.size} vertices).`,
            5,
            {
                treeEdgeCount: treeEdges.length,
            },
        );
        step += 1;

        yield snapshot(
            [],
            "",
            `Tree now spans ${treeVertices.size} of ${vertices.length} vertices.`,
            6,
            {
                remaining: vertices.length - treeVertices.size,
            },
        );
        step += 1;
        if (budget <= 0) break;
    }

    const finalStates = new Map<string, EntityState>();
    for (const vertex of vertices) finalStates.set(`node-${vertex}`, "sorted");
    const finalEdges = new Set(treeEdges.map(([a, b]) => (a < b ? `${a}|${b}` : `${b}|${a}`)));
    for (const node of nodes) node.state = finalStates.get(node.id) ?? "unvisited";
    for (const edge of edges) {
        const a = edge.sourceId.slice("node-".length);
        const b = edge.targetId.slice("node-".length);
        edge.state = finalEdges.has(a < b ? `${a}|${b}` : `${b}|${a}`) ? "path" : "idle";
    }
    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description: capped
            ? `Done: walk budget exhausted with ${treeEdges.length} edge(s) on ${treeVertices.size} vertices (not a spanning tree).`
            : `Done: uniform spanning tree with ${treeEdges.length} edge(s) on ${treeVertices.size} vertices.`,
        codeLineNumber: 7,
        layout: "graph",
        meta: {
            treeEdges: treeEdges.map(([a, b]) => `${a}-${b}`),
            edgeCount: treeEdges.length,
            verticesInTree: treeVertices.size,
            seed,
            capped,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Grow a tree by launching random walks from vertices that are still outside it. Erasing loops makes each walk a simple path, and stopping at the tree keeps the result acyclic. The surprising fact is that this process is exactly uniform over all spanning trees.",
        invariants: [
            "The spliced edges always form a forest.",
            "Every vertex the walk visits after loop erasure appears exactly once in the path.",
            "The root is in the tree from the start.",
        ],
        correctness:
            "Wilson's theorem states that the loop-erased walk from a vertex to the existing tree is distributed as the path from that vertex in a uniform spanning tree. Splicing these independent paths preserves uniformity by induction on the number of covered vertices, so the final tree is uniform.",
        complexityRationale:
            "The expected length of all walks is bounded by the cover time of the graph. Each step and each loop erasure is constant time with a position map, and the tree and graph use O(V + E) space.",
        uses: [
            "Sampling random spanning trees for network reliability estimates",
            "Generating random mazes and test instances",
            "Basis for the Aldous-Broder and Propp-Wilson samplers",
        ],
        references: [
            "Wilson, Generating random spanning trees more quickly than the cover time, STOC 1996",
            "Levin, Peres, and Wilmer, Markov Chains and Mixing Times, Chapter 4",
        ],
        workedExample:
            "On a triangle rooted at A, a walk from B steps to A or C. If it steps to C then A, the erased path is B-C-A and the tree is {B-C, C-A}. Each of the three spanning trees is equally likely.",
    },
    id: "wilson-random-spanning-tree",
    name: "Wilson Random Spanning Tree",
    category: "graph",
    complexity: { time: "O(tau) expected", space: "O(V + E)" },
    defaultInput: { adjacency: DEFAULT_ADJACENCY, root: "A", seed: 12345 },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the root alone in the tree",
        "pick a vertex that is not yet in the tree",
        "walk to a uniformly random neighbor",
        "if the walk revisits a vertex, erase the loop back to it",
        "stop the walk when it reaches the tree",
        "add the loop-erased path to the tree",
        "repeat until every vertex is in the tree",
        "done: the tree is a uniform random spanning tree",
    ],
};

export default module;
