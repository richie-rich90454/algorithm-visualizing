/**
 * aldous-broder-spanning-tree.ts – Aldous-Broder Random Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A single random walk over a connected graph discovers a uniformly random
 * spanning tree. Start anywhere and mark the start visited. At every step move
 * to a uniformly random neighbor; whenever the walk enters a vertex for the
 * first time, record the edge just traversed. Once every vertex has been
 * seen, the recorded edges form a spanning tree. The walk may wander for a
 * long time, but its stationary behavior makes the resulting tree uniform
 * over all spanning trees.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(τ) where τ is the cover time of the random walk (expected
 *          O(V · E) for a connected graph, O(V^3) on a dense one)
 *   Space: O(V + E) for the visited set and the tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current walk position is YELLOW (comparing).
 *   - Visited vertices are ORANGE (visited).
 *   - Tree edges are GREEN (path); the edge just traversed is BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every spanning tree is equally likely, exactly like Wilson's algorithm.
 *   - Wilson grows the tree from loop-erased paths; Aldous-Broder uses one
 *     walk and first-visit edges, so the two mechanisms are different even
 *     though their output distribution is identical.
 *   - The walk can revisit edges many times before covering the graph.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;
type Meta = Record<string, number | string | boolean | Array<number | string>>;

interface WalkInput {
    graph?: Adjacency;
    seed?: number;
}

const DEFAULT_GRAPH: Adjacency = {
    A: ["B", "C"],
    B: ["A", "D", "E"],
    C: ["A", "E"],
    D: ["B", "F"],
    E: ["B", "C", "F"],
    F: ["D", "E"],
};

function normalize(source: Adjacency): Adjacency {
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            if (v === u) continue;
            const sv = sets.get(v);
            if (!sv) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Adjacency = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0 || 0x9e3779b9;
    return () => {
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        state >>>= 0;
        return state / 4294967296;
    };
}

const edgeKey = (a: string, b: string): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as WalkInput | null) ?? {};
    const adjacency = normalize(task.graph ?? DEFAULT_GRAPH);
    const labels = Object.keys(adjacency);
    const seed = Math.floor(Number(task.seed ?? 7)) || 7;
    const rng = makeRng(seed);
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const baseEdges: VisualEdge[] = [];
    const seen = new Set<string>();
    for (const u of labels) {
        for (const v of adjacency[u] ?? []) {
            const key = edgeKey(u, v);
            if (seen.has(key)) continue;
            seen.add(key);
            baseEdges.push({
                id: `edge-${key}`,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }

    const visited = new Set<string>();
    const tree = new Set<string>();
    let step = 0;
    let walkSteps = 0;
    let current: string | null = null;

    const snap = (
        description: string,
        line: number,
        meta: Meta,
        activeEdge?: string,
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            let state: EntityState = visited.has(node.label) ? "visited" : "unvisited";
            if (node.label === current) state = "comparing";
            return { ...node, state };
        });
        const edges = baseEdges.map((edge) => {
            const key = edge.id.replace("edge-", "");
            let state: EntityState = "idle";
            if (tree.has(key)) state = "path";
            if (key === activeEdge) state = "active";
            return { ...edge, state };
        });
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    const meta = (extra: Meta = {}): Meta => ({
        seed,
        visited: visited.size,
        treeEdges: [...tree].sort(),
        walkSteps,
        ...extra,
    });

    if (labels.length === 0) {
        yield snap("Empty graph: there is no walk to run.", 0, meta());
        return;
    }

    current = labels[0] as string;
    const component = new Set<string>([current]);
    const queue = [current];
    while (queue.length > 0) {
        const v = queue.shift() as string;
        for (const w of adjacency[v] ?? []) {
            if (!component.has(w)) {
                component.add(w);
                queue.push(w);
            }
        }
    }
    visited.add(current);
    yield snap(`Start the walk at ${current} and mark it visited.`, 0, meta(), undefined);

    const maxSteps = 200 * labels.length * labels.length;
    while (visited.size < component.size && walkSteps < maxSteps) {
        const neighbors = adjacency[current] ?? [];
        if (neighbors.length === 0) break;
        const next = neighbors[Math.floor(rng() * neighbors.length)] as string;
        walkSteps += 1;
        const key = edgeKey(current, next);
        const from = current;
        current = next;
        yield snap(`Step ${walkSteps}: ${from} → ${next}.`, 1, meta(), key);
        if (!visited.has(next)) {
            tree.add(key);
            yield snap(`First visit to ${next}: add ${key} to the tree.`, 2, meta(), key);
            visited.add(next);
            yield snap(`Mark ${next} visited (${visited.size}/${labels.length}).`, 3, meta(), key);
        }
    }

    if (visited.size === labels.length) {
        yield snap("Every vertex has been visited; the walk is finished.", 4, meta());
        yield snap(
            `Done: ${tree.size} tree edges after ${walkSteps} walk steps.`,
            5,
            meta({ spanning: true }),
        );
    } else if (visited.size === component.size) {
        yield snap(
            `Only ${component.size} of ${labels.length} vertices are reachable from ${labels[0]}.`,
            4,
            meta({ spanning: false }),
        );
        yield snap(
            "Done: the graph is disconnected, so no spanning tree exists.",
            5,
            meta({ spanning: false }),
        );
    } else {
        yield snap(
            `Walk budget reached with ${visited.size}/${labels.length} vertices visited.`,
            4,
            meta({ spanning: false }),
        );
        yield snap("Done: the walk budget was exhausted.", 5, meta({ spanning: false }));
    }
}

const module: AlgorithmModule = {
    id: "aldous-broder-spanning-tree",
    name: "Aldous-Broder Spanning Tree",
    category: "graph",
    complexity: { time: "O(τ) cover time", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH, seed: 7 },
    visualType: "graph",
    run,
    pseudocode: [
        "start a random walk at any vertex and mark it visited",
        "move from the current vertex to a uniformly random neighbor",
        "if the neighbor is new, add the traversed edge to the tree",
        "mark the neighbor visited",
        "repeat until every vertex has been visited",
        "done: the collected edges form a uniform spanning tree",
    ],
    education: {
        intuition:
            "A random walk spends time at each vertex in proportion to its degree, and the edges it crosses on first arrival stitch the graph into a tree. Because every edge crossing is as likely as its reverse, the tree that emerges carries no bias toward any particular spanning tree.",
        invariants: [
            "The recorded edges always form a forest on the visited vertices.",
            "Adding an edge only happens when its target was unvisited, so no cycle is created.",
            "The visit count of a vertex is proportional to its degree in the long run.",
        ],
        correctness:
            "For any fixed spanning tree T, consider the product of transition probabilities along the walk that first discovers T. Reversibility of the random walk, π(u)P(u,v) = π(v)P(v,u) with π proportional to degree, makes the probability of discovering T equal for every T: any walk that builds T can be paired with its reverse, and the degree factors cancel. Hence the output is uniform over spanning trees, and it spans because a connected graph is covered with probability one.",
        complexityRationale:
            "The walk must visit every vertex, so the running time is governed by the cover time τ. The expected cover time of a connected graph is O(V · E), and O(V^3) on a dense graph. Storing the visited set and the tree costs O(V + E) space.",
        uses: [
            "Uniform sampling of spanning trees for network null models",
            "Generating random mazes and self-avoiding structures",
            "A simple proof technique for electrical network and Markov chain identities",
        ],
        references: [
            "Aldous, The random walk construction of uniform spanning trees and uniform labelled trees, SIAM Journal on Discrete Mathematics 1990",
            "Broder, Generating random spanning trees, Proceedings of FOCS 1989",
            "Levin and Peres, Markov Chains and Mixing Times, Chapter 4",
        ],
        workedExample:
            "On a triangle A-B-C starting at A, the walk might go A→B (new, add A-B), B→A (old), A→C (new, add A-C). Two edges now span three vertices, so the tree is complete after only a few steps. Every one of the three spanning trees is equally likely across runs.",
    },
};

export default module;
