/**
 * core-periphery-structure.ts – Core-Periphery Structure
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Many networks split into a dense, well-connected core and a sparse
 * periphery attached to it. Borgatti and Everett turned that picture into an
 * optimization problem: choose a core set C, build the ideal block matrix with
 * ones on core-core and core-periphery pairs and zeros on periphery-periphery
 * pairs, and score C by the Pearson correlation between that ideal matrix and
 * the observed adjacency matrix. The best-scoring C is the core.
 *
 * This module enumerates every nonempty proper core set for small graphs and
 * keeps the highest correlation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V * V^2) over all candidate core sets
 *   Space: O(V + E) for the graph plus O(V^2) pair arrays
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Candidate core vertices are green (sorted), the rest stay gray.
 *   - Core-core and core-periphery edges are highlighted; periphery-periphery
 *     edges stay idle.
 *   - The final frame shows the best core found.
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

function normalizeGraph(graph: Adjacency): {
    vertices: string[];
    adjacency: Map<string, Set<string>>;
} {
    const adjacency = new Map<string, Set<string>>();
    const ensure = (v: string): Set<string> => {
        let set = adjacency.get(v);
        if (!set) {
            set = new Set<string>();
            adjacency.set(v, set);
        }
        return set;
    };
    for (const [u, neighbors] of Object.entries(graph)) {
        ensure(u);
        for (const v of neighbors) {
            if (u === v) continue;
            ensure(u).add(v);
            ensure(v).add(u);
        }
    }
    return { vertices: [...adjacency.keys()].sort(), adjacency };
}

function undirectedEdges(
    vertices: string[],
    adjacency: Map<string, Set<string>>,
): Array<[string, string]> {
    const edges: Array<[string, string]> = [];
    for (const u of vertices) {
        for (const v of adjacency.get(u) ?? []) {
            if (u < v) edges.push([u, v]);
        }
    }
    return edges.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
}

function buildVisualEdges(edges: Array<[string, string]>): VisualEdge[] {
    return edges.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));
}

/** Pearson correlation; a constant vector has zero correlation with anything. */
function pearson(x: number[], y: number[]): number {
    const n = x.length;
    if (n === 0) return 0;
    const mx = x.reduce((sum, value) => sum + value, 0) / n;
    const my = y.reduce((sum, value) => sum + value, 0) / n;
    let cov = 0;
    let vx = 0;
    let vy = 0;
    for (let i = 0; i < n; i += 1) {
        const dx = (x[i] as number) - mx;
        const dy = (y[i] as number) - my;
        cov += dx * dy;
        vx += dx * dx;
        vy += dy * dy;
    }
    if (vx === 0 || vy === 0) return 0;
    return cov / Math.sqrt(vx * vy);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const graph: Adjacency = task.graph ?? {
        A: ["B", "C", "D"],
        B: ["A", "C", "D"],
        C: ["A", "B", "D"],
        D: ["A", "B", "C", "E"],
        E: ["D", "F"],
        F: ["E"],
    };
    const { vertices, adjacency } = normalizeGraph(graph);
    const nodes = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    const edgePairs = undirectedEdges(vertices, adjacency);
    const edges = buildVisualEdges(edgePairs);
    const pairs: Array<[string, string]> = [];
    for (let i = 0; i < vertices.length; i += 1) {
        for (let j = i + 1; j < vertices.length; j += 1) {
            pairs.push([vertices[i] as string, vertices[j] as string]);
        }
    }
    const observed = pairs.map(([u, v]) => (adjacency.get(u)?.has(v) ? 1 : 0));

    let best = -2;
    let bestCore: string[] = [];
    let examined = 0;
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n, metadata: { ...n.metadata } })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const paint = (core: string[]): void => {
        const coreSet = new Set(core);
        for (const node of nodes)
            node.state = coreSet.has(String(node.value)) ? "sorted" : "unvisited";
        for (const edge of edges) {
            const u = edge.sourceId.replace("node-", "");
            const v = edge.targetId.replace("node-", "");
            edge.state = coreSet.has(u) || coreSet.has(v) ? "active" : "idle";
        }
    };

    yield snap(
        "Core-periphery search scores every candidate core against an ideal block matrix.",
        0,
        {
            bestCorrelation: best,
            subsetsExamined: examined,
        },
    );
    step += 1;

    const MAX_VERTICES = 16;
    if (vertices.length > MAX_VERTICES) {
        yield snap(
            `Input has ${vertices.length} vertices; the exhaustive core search is capped at ${MAX_VERTICES}.`,
            1,
            { capped: true, vertexCount: vertices.length },
        );
        return;
    }

    if (vertices.length >= 2) {
        yield snap("Enumerate each nonempty proper subset as a candidate core.", 1, {
            vertexCount: vertices.length,
        });
        step += 1;

        const total = 1 << vertices.length;
        for (let mask = 1; mask < total - 1; mask += 1) {
            const core = vertices.filter((_, index) => (mask & (1 << index)) !== 0);
            const coreSet = new Set(core);
            examined += 1;
            paint(core);

            const ideal: number[] = pairs.map(([u, v]) =>
                coreSet.has(u) || coreSet.has(v) ? 1 : 0,
            );
            const ones = ideal.reduce((sum, value) => sum + value, 0);
            yield snap(
                `Candidate core {${core.join(", ")}} gives an ideal matrix with ${ones} one(s).`,
                2,
                {
                    core,
                    idealOnes: ones,
                    subsetsExamined: examined,
                },
            );
            step += 1;

            const correlation = pearson(ideal, observed);
            yield snap(
                `Correlation of ideal and observed adjacency: ${correlation.toFixed(4)}.`,
                3,
                {
                    core,
                    correlation,
                    bestCorrelation: best,
                },
            );
            step += 1;

            if (correlation > best + 1e-12) {
                best = correlation;
                bestCore = core;
                yield snap(
                    `New best core {${core.join(", ")}} with correlation ${best.toFixed(4)}.`,
                    4,
                    {
                        core,
                        bestCore,
                        bestCorrelation: best,
                    },
                );
                step += 1;
            }
        }

        yield snap(`Examined ${examined} candidate core set(s).`, 5, {
            subsetsExamined: examined,
            bestCorrelation: best,
        });
        step += 1;
    }

    paint(bestCore);
    for (const node of nodes) {
        if (bestCore.includes(String(node.value))) node.state = "sorted";
    }
    yield snap(
        bestCore.length > 0
            ? `Done: core {${bestCore.join(", ")}} with correlation ${best.toFixed(4)}.`
            : "Done: no proper core set exists for this graph.",
        6,
        {
            bestCore,
            bestCorrelation: best,
            subsetsExamined: examined,
        },
    );
}

const module: AlgorithmModule = {
    id: "core-periphery-structure",
    name: "Core-Periphery Structure",
    category: "graph",
    complexity: { time: "O(2^V * V^2)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "C", "D"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D"],
            D: ["A", "B", "C", "E"],
            E: ["D", "F"],
            F: ["E"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "best <- -1; bestCore <- empty",
        "for each nonempty proper subset C of vertices:",
        "  ideal(u, v) <- 1 if u or v lies in C, else 0",
        "  r <- Pearson correlation of ideal and observed adjacency",
        "  if r > best: best <- r; bestCore <- C",
        "end for (next core candidate)",
        "done: report bestCore and its correlation",
    ],
    education: {
        intuition:
            "A core-periphery network has a tightly connected core and a periphery that mostly hangs off it. Instead of guessing a core, score every possible core set by how closely its ideal block pattern matches the real adjacency matrix.",
        invariants: [
            "Each candidate core is nonempty and leaves at least one periphery vertex.",
            "The ideal matrix is 1 for core-core and core-periphery pairs and 0 for periphery-periphery pairs.",
            "The recorded best correlation is never smaller than any candidate examined so far.",
        ],
        correctness:
            "The loop visits every nonempty proper subset exactly once. For each subset it computes the Pearson correlation between the ideal pattern and the observed matrix, and keeps the maximum. Since the search is exhaustive, the reported subset maximizes the Borgatti-Everett core-periphery objective among all such partitions.",
        complexityRationale:
            "There are 2^V - 2 candidate cores. Each evaluation builds V(V-1)/2 pair entries and computes a correlation over them, so the total is O(2^V * V^2) time. The graph and the pair arrays need O(V + E) and O(V^2) space respectively.",
        uses: [
            "Describing the mesoscale organization of social and biological networks",
            "Testing whether a network has a genuine dense core rather than a smooth degree gradient",
            "Visualizing the core-periphery split of a small graph",
        ],
        references: [
            "Borgatti and Everett, Models of core/periphery structures, Social Networks, 2000",
            "Csermely et al., Structure and dynamics of core/periphery networks, Journal of Complex Networks, 2013",
        ],
        workedExample:
            "On a triangle A-B-C with pendant D attached to A, the candidate core {A, B, C} gives ideal ones on every pair except B-D and C-D, which matches the observed matrix closely, so it scores highest.",
    },
};

export default module;
