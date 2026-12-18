/**
 * cheeger-constant-exact.ts – Edge Conductance (Cheeger Constant)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The conductance of a graph measures the worst bottleneck: for a vertex
 * subset S, compare the number of edges leaving S with the volume of S (the
 * sum of its degrees). The conductance is the minimum of that ratio over all
 * nonempty S whose volume is at most half of the total, h(G) = min |∂S| /
 * vol(S). It appears in the Cheeger inequalities that sandwich it between the
 * algebraic connectivity of the Laplacian and its square root, and it drives
 * the analysis of random walks, mixing, and expander graphs.
 *
 * Computing it exactly is NP-hard, so this module enumerates every vertex
 * subset, computes its volume and boundary, and keeps the best ratio. The
 * enumeration is the honest exact algorithm for small graphs and serves as a
 * reference for spectral approximations.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · n) for n vertices
 *   Space: O(n + m) for the adjacency and the best set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices of the current subset S are ORANGE (visited).
 *   - The best subset found so far is GREEN (sorted).
 *   - Boundary edges leaving S are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - h(G) lies between λ2/2 and sqrt(2 λ2) for the normalized Laplacian.
 *   - A disconnected graph has conductance zero.
 *   - A complete graph K_n has conductance ceil(n/2)/(n−1).
 *   - Adding edges can only increase the conductance.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? {
        A: ["B", "F"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C", "E"],
        E: ["D", "F"],
        F: ["E", "A"],
    };

    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const index = new Map(vertices.map((v, i) => [v, i]));
    const n = vertices.length;
    const neighbors: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
    for (const [from, tos] of Object.entries(adjacency)) {
        const i = index.get(from);
        if (i === undefined) continue;
        for (const to of tos) {
            const j = index.get(to);
            if (j === undefined || i === j) continue;
            neighbors[i]?.add(j);
            neighbors[j]?.add(i);
        }
    }
    const degree = neighbors.map((set) => set.size);
    let edges = 0;
    for (const set of neighbors) edges += set.size;
    edges /= 2;
    const totalVolume = 2 * edges;
    const half = edges;

    const nodes = makeGraphNodes(vertices);
    let step = 0;
    let budget = 60;

    const render = (
        description: string,
        line: number,
        subset: Set<number>,
        bestSet: Set<number>,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            const i = index.get(node.label) ?? 0;
            let state: EntityState = "unvisited";
            if (bestSet.has(i)) state = "sorted";
            else if (subset.has(i)) state = "visited";
            return { ...node, state };
        });
        const visualEdges: VisualEdge[] = [];
        for (let i = 0; i < n; i += 1) {
            for (const j of [...(neighbors[i] ?? [])].sort((a, b) => a - b)) {
                if (j <= i) continue;
                const crossing = subset.has(i) !== subset.has(j);
                visualEdges.push({
                    id: `edge-${vertices[i]}-${vertices[j]}`,
                    sourceId: `node-${vertices[i]}`,
                    targetId: `node-${vertices[j]}`,
                    label: "",
                    state: crossing ? "active" : "idle",
                    directed: false,
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    const empty = new Set<number>();
    yield render("Start: no subset has been scored yet.", 0, empty, empty, {
        edges,
        volume: totalVolume,
    });

    if (n === 0 || edges === 0) {
        yield render("Done – a graph without edges has conductance 0.", 4, empty, empty, {
            conductance: 0,
        });
        return;
    }

    yield render(`Enumerate all ${2 ** n - 1} nonempty vertex subsets.`, 1, empty, empty, {
        subsets: 2 ** n - 1,
    });

    let best = Number.POSITIVE_INFINITY;
    let bestSet = new Set<number>();
    for (let mask = 1; mask < 2 ** n; mask += 1) {
        const subset = new Set<number>();
        for (let v = 0; v < n; v += 1) if ((mask & (1 << v)) !== 0) subset.add(v);
        let volume = 0;
        for (const v of subset) volume += degree[v] ?? 0;
        let boundary = 0;
        for (const v of subset) {
            for (const w of neighbors[v] ?? []) if (!subset.has(w)) boundary += 1;
        }
        if (volume > half) {
            if (budget > 0) {
                budget -= 1;
                yield render(
                    `S = {${[...subset].map((v) => vertices[v]).join(", ")}} has volume ${volume} > ${half}; skip.`,
                    2,
                    subset,
                    bestSet,
                    { volume, boundary },
                );
            }
            continue;
        }
        const ratio = boundary / volume;
        if (volume > 0 && ratio < best - 1e-12) {
            best = ratio;
            bestSet = new Set(subset);
            if (budget > 0) {
                budget -= 1;
                yield render(
                    `S = {${[...subset].map((v) => vertices[v]).join(", ")}}: ${boundary}/${volume} = ${ratio.toFixed(4)} is the new minimum.`,
                    3,
                    subset,
                    bestSet,
                    { volume, boundary, conductance: ratio },
                );
            }
        }
    }

    yield render(
        `Done – conductance ${best.toFixed(4)} attained by {${[...bestSet].map((v) => vertices[v]).join(", ")}}.`,
        4,
        bestSet,
        bestSet,
        {
            conductance: best,
            set: [...bestSet].map((v) => vertices[v]).join("-"),
        },
    );
}

const module: AlgorithmModule = {
    id: "cheeger-constant-exact",
    name: "Cheeger Constant (Conductance)",
    category: "graph",
    complexity: { time: "O(2^n * n)", space: "O(n + m)" },
    defaultInput: {
        graph: {
            A: ["B", "F"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C", "E"],
            E: ["D", "F"],
            F: ["E", "A"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "compute each vertex degree and the total volume 2m",
        "enumerate every vertex subset S",
        "compute vol(S) and the number of edges leaving S",
        "consider S only when 0 < vol(S) ≤ m; keep the smallest ratio",
        "done: report the conductance and the minimizing set",
    ],
    education: {
        intuition:
            "A good cut splits the graph into two substantial pieces while cutting few edges. Volume normalizes by how much of the graph sits on one side, so a tiny set with a few leaving edges does not automatically win. Conductance is the best such normalized cut, and it is the combinatorial twin of the second Laplacian eigenvalue.",
        invariants: [
            "The volume of S plus the volume of its complement equals 2m.",
            "Every boundary edge is counted exactly once, from its endpoint inside S.",
            "Only sets with volume at most m are considered, since a set and its complement have the same ratio up to swapping.",
            "The best ratio never increases as the enumeration proceeds.",
        ],
        correctness:
            "The enumeration visits every nonempty proper subset, and for each one computes |∂S| and vol(S) exactly. Restricting to vol(S) ≤ m is safe because |∂S|/vol(S) equals |∂(V−S)|/vol(V−S) after cross-multiplying, so every pair is represented by its smaller side. The minimum over the enumerated ratios is therefore the conductance.",
        complexityRationale:
            "There are 2^n − 1 nonempty subsets. Building a subset and summing degrees and boundary edges costs O(n + m) naively, or O(n) with the degree array. The adjacency structure stores O(n + m) entries, and only the best set is retained.",
        uses: [
            "Bounding mixing times of random walks via Cheeger inequalities",
            "Community detection and graph partitioning objectives",
            "Analyzing expander graphs and error-correcting codes",
            "Evaluating the robustness of communication and power networks",
        ],
        references: [
            "J. Cheeger, A lower bound for the smallest eigenvalue of the Laplacian, 1970",
            "F. Chung, Spectral Graph Theory, 1997",
            "S. Arora, S. Rao, and U. Vazirani, Expander flows, geometric embeddings and graph partitioning, 2004",
        ],
        workedExample:
            "On a 6-cycle, a single vertex has volume 2 and boundary 2, ratio 1. Two adjacent vertices have volume 4 and boundary 2, ratio 1/2. Three consecutive vertices have volume 6 and boundary 2, ratio 1/3. Any other half-sized set is no better, so the conductance is 1/3, matching 2/n for the even cycle.",
    },
};

export default module;
