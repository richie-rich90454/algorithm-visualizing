/**
 * maximum-common-subgraph.ts – Maximum Common Induced Subgraph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given two graphs, the maximum common induced subgraph (MCIS) is the largest
 * vertex set that can be embedded injectively into both graphs while
 * preserving adjacency *and* non-adjacency. This module runs a backtracking
 * search over partial injections: a vertex of the first graph is either
 * skipped or mapped to an unused vertex of the second that is compatible with
 * every mapped pair. The best mapping seen is kept and reported.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V1! · V2^V1) worst case
 *   Space: O(V1 + V2 + E1 + E2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Both graphs are drawn together, prefixed G1- and G2-.
 *   - Mapped vertices are GREEN (path) and mapped pairs are linked in meta.
 *   - Each improvement of the best size emits a frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Isomorphic graphs have MCIS equal to their order.
 *   - MCIS is symmetric in its two inputs.
 *   - It is at most the smaller of the two vertex counts.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface PairInput {
    graph1?: Record<string, string[]>;
    graph2?: Record<string, string[]>;
}

const MAX_VERTICES = 10;

const DEFAULT_INPUT: PairInput = {
    graph1: { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
    graph2: {
        "1": ["2", "5"],
        "2": ["1", "3"],
        "3": ["2", "4"],
        "4": ["3", "5"],
        "5": ["4", "1"],
    },
};

function normalize(graph: Record<string, string[]> | undefined): Record<string, string[]> {
    const source = graph ?? {};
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
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PairInput | null) ?? {};
    const g1 = normalize(task.graph1 ?? DEFAULT_INPUT.graph1);
    const g2 = normalize(task.graph2 ?? DEFAULT_INPUT.graph2);
    const labels1 = Object.keys(g1);
    const labels2 = Object.keys(g2);

    const combined: Record<string, string[]> = {};
    for (const [u, neighbors] of Object.entries(g1))
        combined[`G1-${u}`] = neighbors.map((v) => `G1-${v}`);
    for (const [u, neighbors] of Object.entries(g2))
        combined[`G2-${u}`] = neighbors.map((v) => `G2-${v}`);
    const allLabels = [
        ...new Set([...Object.keys(combined), ...Object.values(combined).flat()]),
    ].sort();
    const nodes = makeGraphNodes(allLabels.length > 0 ? allLabels : ["G1-A"]);
    const edges = makeGraphEdges(combined);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta,
    });

    if (labels1.length === 0 || labels2.length === 0) {
        yield snap("One graph is empty – the common subgraph has size 0.", 0, { size: 0 });
        return;
    }

    const index1 = new Map(labels1.map((v, i) => [v, i]));
    const index2 = new Map(labels2.map((v, i) => [v, i]));
    const adj1 = labels1.map((v) => new Set(g1[v].map((u) => index1.get(u) as number)));
    const adj2 = labels2.map((v) => new Set(g2[v].map((u) => index2.get(u) as number)));

    yield snap("Map a vertex of G1 to a compatible vertex of G2, or skip it.", 0, {
        left: labels1.length,
        right: labels2.length,
    });
    step += 1;

    if (labels1.length > MAX_VERTICES || labels2.length > MAX_VERTICES) {
        yield snap(
            `Inputs have ${labels1.length} and ${labels2.length} vertices; the exact search is capped at ${MAX_VERTICES} per graph, so the common subgraph is undecided.`,
            4,
            { size: "undecided", capped: true },
        );
        return;
    }

    let best: Array<[number, number]> = [];
    let frames = 0;
    let prunes = 0;
    const mapping: Array<[number, number]> = [];
    const used = new Set<number>();
    const pending: string[] = [];

    const search = (i: number): void => {
        if (mapping.length + (labels1.length - i) <= best.length) {
            prunes += 1;
            return;
        }
        if (i === labels1.length) {
            if (mapping.length > best.length) {
                best = mapping.map((pair) => [pair[0], pair[1]] as [number, number]);
                if (frames < 100) {
                    pending.push(best.map(([a, b]) => `${labels1[a]}→${labels2[b]}`).join(", "));
                    frames += 1;
                }
            }
            return;
        }
        search(i + 1);
        for (let j = 0; j < labels2.length; j++) {
            if (used.has(j)) continue;
            let ok = true;
            for (const [a, b] of mapping) {
                if (adj1[i].has(a) !== adj2[j].has(b)) {
                    ok = false;
                    break;
                }
            }
            if (!ok) continue;
            mapping.push([i, j]);
            used.add(j);
            search(i + 1);
            mapping.pop();
            used.delete(j);
        }
    };

    search(0);

    yield snap(
        "Search branches over G1 vertices, skipping each or mapping it to an unused G2 vertex.",
        1,
        {
            left: labels1.length,
            right: labels2.length,
            prunes,
        },
    );
    step += 1;
    yield snap(`Pruned ${prunes} branch(es) that could not beat the best size.`, 3, { prunes });
    step += 1;

    // Replay the recorded improvements as frames.
    for (const text of pending) {
        for (const node of nodes) node.state = "unvisited";
        for (const edge of edges) edge.state = "idle";
        for (const part of text.split(", ")) {
            const [a, b] = part.split("→");
            const na = byId.get(`node-G1-${a}`);
            const nb = byId.get(`node-G2-${b}`);
            if (na) na.state = "path";
            if (nb) nb.state = "path";
        }
        yield snap(`New best common subgraph: ${text}.`, 2, { size: text.split(", ").length });
        step += 1;
    }

    const mappingText = best.map(([a, b]) => `${labels1[a]}→${labels2[b]}`).join(",");
    for (const node of nodes) node.state = "unvisited";
    for (const [i, j] of best) {
        const a = byId.get(`node-G1-${labels1[i]}`);
        const b = byId.get(`node-G2-${labels2[j]}`);
        if (a) a.state = "sorted";
        if (b) b.state = "sorted";
    }
    yield snap(
        `Maximum common induced subgraph has ${best.length} vertex(es): ${mappingText || "none"}.`,
        4,
        { size: best.length, mapping: mappingText },
    );
}

const module: AlgorithmModule = {
    id: "maximum-common-subgraph",
    name: "Maximum Common Subgraph",
    category: "graph",
    complexity: { time: "O(V1! · V2^V1)", space: "O(V1 + V2 + E1 + E2)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "graph",
    run,
    pseudocode: [
        "process the vertices of G1 in a fixed order",
        "for each vertex, either skip it or map it to an unused vertex of G2",
        "accept a mapping only if adjacency and non-adjacency agree with every mapped pair",
        "prune when the current size plus the remaining vertices cannot beat the best",
        "done: the largest compatible mapping found",
    ],
    education: {
        intuition:
            "A common induced subgraph is a set of vertices that can be renamed so that both graphs look identical on that set, including missing edges. Backtracking builds the renaming pair by pair, rejecting any pair that would create an edge in one graph but not the other.",
        invariants: [
            "The partial mapping is injective and induced-compatible on every mapped pair.",
            "Skipping a vertex never invalidates the current mapping.",
            "The best size only increases when a complete larger mapping is found.",
        ],
        correctness:
            "Every common induced subgraph corresponds to some injective mapping that the search considers, because the search branches over all choices of image for each vertex. Compatibility is checked against all previously mapped pairs, so accepted mappings are exactly induced isomorphisms onto their image. Taking the largest one therefore yields the maximum common induced subgraph.",
        complexityRationale:
            "In the worst case each of V1 vertices branches over up to V2 images, giving V2^V1 leaves, and each mapping check costs O(V1), for O(V1! · V2^V1) as a coarse bound. Pruning by the remaining vertex count cuts most branches in practice. The adjacency structures and mapping use space linear in the two graphs.",
        uses: [
            "Measuring molecular similarity in cheminformatics",
            "Pattern discovery in program and circuit graphs",
            "Matching schemas and knowledge graphs",
        ],
        references: [
            "Levi, A note on the derivation of maximal common subgraphs of two directed or undirected graphs (1973)",
            "McGregor, Backtrack search algorithms and the maximal common subgraph problem (1982)",
            "Cordella, Foggia, Sansone, and Vento, A (sub)graph isomorphism algorithm for matching large graphs (2004)",
        ],
        workedExample:
            "A four-vertex path and a 5-cycle have a common induced subgraph of size 4: delete one vertex of the cycle and it becomes exactly a path on four vertices. No size-5 common subgraph exists because the path only has four vertices, so the answer is 4.",
    },
};

export default module;
