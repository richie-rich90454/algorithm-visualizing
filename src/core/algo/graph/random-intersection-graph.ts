/**
 * random-intersection-graph.ts – Random Intersection Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The random intersection graph builds edges through shared membership. There
 * are m elements and n vertices; each vertex selects k distinct elements, and
 * two vertices become adjacent exactly when their selections intersect. The
 * elements act as hidden attributes: vertices that picked the same attribute
 * are linked, so the graph is the intersection graph of a family of sets.
 * Cliques arise naturally whenever several vertices share one element.
 *
 * Element sets may be supplied by the caller for reproducibility, or drawn
 * uniformly with a seeded generator. A self-loop is impossible because edges
 * only connect distinct vertices.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · k + n^2 · k) – choosing sets plus pairwise intersections
 *   Space: O(n · k + E) for the sets and the edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex choosing elements is YELLOW (comparing).
 *   - Vertices that already chose are ORANGE (visited).
 *   - Edges created by a shared element are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The graph is simple and undirected.
 *   - A common element among r vertices forms a clique of size r.
 *   - With k = 1 the graph is a disjoint union of cliques, one per element.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface RigInput {
    n?: number;
    elements?: number;
    picks?: number;
    seed?: number;
    choices?: number[][];
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RigInput | null) ?? {};
    const n = Math.max(2, Math.min(20, Math.floor(Number(task.n ?? 7)) || 7));
    const elements = Math.max(1, Math.min(30, Math.floor(Number(task.elements ?? 6)) || 6));
    const picks = Math.max(1, Math.min(elements, Math.floor(Number(task.picks ?? 2)) || 2));
    const seed = Math.floor(Number(task.seed ?? 11)) || 11;
    const rng = makeRng(seed);
    const labels = Array.from(
        { length: n },
        (_, i) => String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : ""),
    );
    const nodes = makeGraphNodes(labels);
    const supplied = Array.isArray(task.choices) ? task.choices : null;

    const sets: number[][] = [];
    const edges: Array<{
        id: string;
        sourceId: string;
        targetId: string;
        label: string;
        state: EntityState;
        directed: boolean;
    }> = [];

    let step = 0;
    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: [],
        description: `Created ${elements} elements and ${n} empty vertex sets.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { n, elements, picks },
    };
    step += 1;

    for (let v = 0; v < n; v += 1) {
        const current = nodes[v];
        if (current) {
            current.state = "comparing";
        }
        const chosen = new Set<number>();
        const given = supplied?.[v];
        if (Array.isArray(given)) {
            for (const raw of given) {
                const value = Math.floor(Number(raw));
                if (value >= 0 && value < elements) chosen.add(value);
            }
        }
        while (chosen.size < picks) {
            chosen.add(Math.floor(rng() * elements));
        }
        sets.push([...chosen].sort((a, b) => a - b));

        yield {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description: `${labels[v]} picked elements {${sets[v]!.join(", ")}}.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: { vertex: labels[v] ?? "", set: sets[v]!.join(","), size: sets[v]!.length },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description: `Stored S(${labels[v]}) = {${sets[v]!.join(", ")}}.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: { vertex: labels[v] ?? "", set: sets[v]!.join(",") },
        };
        step += 1;

        for (let u = 0; u < v; u += 1) {
            const shared = sets[u]!.filter((element) => sets[v]!.includes(element));
            if (shared.length > 0) {
                edges.push({
                    id: `edge-${labels[u]}-${labels[v]}`,
                    sourceId: `node-${labels[u]}`,
                    targetId: `node-${labels[v]}`,
                    label: shared.join(","),
                    state: "active",
                    directed: false,
                });
            }
            yield {
                stepNumber: step,
                entities: nodes.map((node) => ({ ...node })),
                edges: edges.map((edge) => ({ ...edge })),
                description:
                    shared.length > 0
                        ? `${labels[u]} and ${labels[v]} share {${shared.join(", ")}} – edge added.`
                        : `${labels[u]} and ${labels[v]} share nothing – no edge.`,
                codeLineNumber: 3,
                layout: "graph",
                meta: {
                    u: labels[u] ?? "",
                    v: labels[v] ?? "",
                    shared: shared.join(","),
                    edgeCount: edges.length,
                },
            };
            step += 1;
        }
        if (current) {
            current.state = "visited";
        }
        yield {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description: `${v + 1} of ${n} vertices have chosen their elements.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: { done: v + 1, total: n, edgeCount: edges.length },
        };
        step += 1;
    }

    for (const node of nodes) {
        node.state = "sorted";
    }
    for (const edge of edges) {
        edge.state = "path";
    }
    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description: `Done: ${edges.length} edge(s) from shared elements.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: { edgeCount: edges.length, sets: sets.map((set) => set.join(",")) },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Give every vertex a small set of hidden attributes. Two vertices are linked when they have an attribute in common, so the graph records overlap rather than distance. Sharing an attribute makes all its holders mutually adjacent, which is why intersection graphs are full of cliques.",
        invariants: [
            "Each vertex set holds exactly k distinct elements within 0..m-1.",
            "An edge exists between u and v exactly when S(u) ∩ S(v) is nonempty.",
            "The graph is simple: no self-loops and no repeated pairs.",
        ],
        correctness:
            "The algorithm stores each vertex's set before comparing it with earlier vertices. For a pair u < v it computes the intersection directly and adds the edge if and only if the intersection is nonempty. Every unordered pair is examined exactly once, so the final edge set is precisely the intersection graph of the stored sets.",
        complexityRationale:
            "Choosing k elements per vertex costs O(n·k). Comparing vertex v with all earlier vertices costs O(v·k), and summing over v gives O(n^2·k). The sets use O(n·k) space and the edges O(E).",
        uses: [
            "Modeling actor collaboration through shared events or projects",
            "Generating graphs with planted overlapping communities",
            "Studying clustering and connectivity in random set systems",
        ],
        references: [
            "Karoński, Scheinerman, and Singer-Cohen, On Random Intersection Graphs, 1999",
            "Erdős and Renyi, On random matrices, 1964",
        ],
        workedExample:
            "With elements {0,1,2} and sets S(A) = {0,1}, S(B) = {1,2}, S(C) = {0,2}, every pair intersects: A∩B = {1}, A∩C = {0}, B∩C = {2}. The result is the triangle A–B–C.",
    },
    id: "random-intersection-graph",
    name: "Random Intersection Graph",
    category: "graph",
    complexity: { time: "O(n^2 · k)", space: "O(n · k + E)" },
    defaultInput: { n: 7, elements: 6, picks: 2, seed: 11 },
    visualType: "graph",
    run,
    pseudocode: [
        "create m elements and an empty set S(v) for each vertex",
        "for each vertex v choose k distinct elements uniformly",
        "store S(v) as its element set",
        "for each earlier u, add edge {u,v} when S(u) ∩ S(v) ≠ ∅",
        "repeat until every vertex has chosen",
        "done: intersection graph with shared-element edges",
    ],
};

export default module;
