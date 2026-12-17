/**
 * chung-lu-model.ts – Chung-Lu Random Graph Model
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Chung-Lu model builds a random graph from an expected degree sequence w.
 * Vertices i and j become adjacent independently with probability
 *
 *   p(i, j) = min(1, w_i · w_j / Σ w)
 *
 * so that the expected degree of i is w_i (up to the cap at 1). It sits between
 * the uniform Erdős–Rényi model, which ignores degrees, and the configuration
 * model, which fixes them exactly. It is the standard null model for networks
 * with a heavy-tailed degree distribution.
 *
 * A small linear congruential generator makes the sampling deterministic for a
 * given seed, so the frames can be replayed exactly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2)
 *   Space: O(n + m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two vertices of the candidate pair are YELLOW (comparing).
 *   - Accepted edges are GREEN (path); a rejected candidate flashes RED (error).
 *   - Vertices with at least one edge are BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Each unordered pair is decided once, so there are no loops or parallel
 *     edges.
 *   - The expected number of edges is Σ_{i<j} p(i, j).
 *   - The same seed always reproduces the same graph.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const labelFor = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : `v${i}`);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { weights?: number[]; seed?: number } | null) ?? {};
    const weights = (task.weights ?? [3, 3, 2, 2, 1, 1]).map((w) => Math.max(0, w));
    const n = weights.length;
    const labels = weights.map((_, i) => labelFor(i));
    const total = weights.reduce((sum, w) => sum + w, 0);

    let state = (task.seed ?? 2024) >>> 0;
    const nextRandom = (): number => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };

    const nodes = makeGraphNodes(labels);
    const accepted: VisualEdge[] = [];
    const degree: number[] = Array(n).fill(0);
    let candidate: [number, number] | null = null;
    let candidateState: VisualEdge["state"] = "comparing";
    let step = 0;

    const snap = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node, i) => ({
            ...node,
            state:
                candidate && (i === candidate[0] || i === candidate[1])
                    ? "comparing"
                    : (degree[i] ?? 0) > 0
                      ? "visited"
                      : "unvisited",
        }));
        const frameEdges: VisualEdge[] = [...accepted];
        if (candidate) {
            frameEdges.push({
                id: `candidate-${candidate[0]}-${candidate[1]}`,
                sourceId: `node-${labels[candidate[0]]}`,
                targetId: `node-${labels[candidate[1]]}`,
                label: "",
                state: candidateState,
                directed: false,
            });
        }
        return {
            stepNumber: step++,
            entities,
            edges: frameEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                edgeCount: accepted.length,
                degrees: [...degree],
                ...extra,
            },
        };
    };

    yield snap("Chung-Lu model – read the expected degree weights.", 0, {
        weights: [...weights],
        total,
    });
    yield snap(`Seed the deterministic generator (seed ${task.seed ?? 2024}).`, 1, {
        seed: task.seed ?? 2024,
    });

    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            candidate = [i, j];
            candidateState = "comparing";
            yield snap(`Consider the pair ${labels[i]}–${labels[j]}.`, 2, {
                pair: `${labels[i]}-${labels[j]}`,
            });

            const p = total > 0 ? Math.min(1, ((weights[i] ?? 0) * (weights[j] ?? 0)) / total) : 0;
            yield snap(`Edge probability p = min(1, w·w / W) = ${p.toFixed(4)}.`, 3, {
                probability: p,
            });

            const r = nextRandom();
            yield snap(`Draw r = ${r.toFixed(4)} from the generator.`, 4, { draw: r });

            if (r < p) {
                accepted.push({
                    id: `edge-${labels[i]}-${labels[j]}`,
                    sourceId: `node-${labels[i]}`,
                    targetId: `node-${labels[j]}`,
                    label: "",
                    state: "path",
                    directed: false,
                });
                degree[i] = (degree[i] ?? 0) + 1;
                degree[j] = (degree[j] ?? 0) + 1;
                candidate = null;
                yield snap(`r < p – add the edge ${labels[i]}–${labels[j]}.`, 5, {
                    accepted: true,
                });
            } else {
                candidateState = "error";
                yield snap(`r ≥ p – leave ${labels[i]} and ${labels[j]} unconnected.`, 5, {
                    accepted: false,
                });
            }
        }
    }

    candidate = null;
    const degrees = degree.map((d, i) => `${labels[i]}:${d}`).join(", ");
    yield snap(`Done – ${accepted.length} edges sampled; degrees {${degrees}}.`, 6, {
        degrees: [...degree],
        edgeCount: accepted.length,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Give every vertex a target degree and connect vertices in proportion to those targets: a pair with large weights is very likely to be linked, a pair with tiny weights rarely is. This produces a random graph whose degrees look like the input sequence on average, which is exactly what a null model for a real network needs.",
        invariants: [
            "Every pair is decided exactly once, so no loops or parallel edges appear.",
            "The probability for a pair lies in [0, 1] by the min cap.",
            "For a fixed seed the whole sequence of draws is reproducible.",
        ],
        correctness:
            "Independent Bernoulli decisions per pair give a well-defined random graph whose edge indicators have the stated probabilities. The expected degree of vertex i is Σ_{j≠i} p(i, j), which is at most w_i and close to it when no probability is capped. The deterministic generator only fixes which sample is produced, not the distribution.",
        complexityRationale:
            "There are n(n−1)/2 pairs and each is handled in constant time, so O(n^2). Storing the accepted edges and degree array is O(n + m).",
        uses: [
            "Null model for networks with arbitrary degree distributions",
            "Generating test graphs with prescribed expected degrees",
            "Community detection baselines",
            "Epidemic and percolation simulations",
        ],
        references: [
            "F. Chung and L. Lu, Connected Components in Random Graphs with Given Expected Degree Sequences, 2002",
            "F. Chung and L. Lu, Complex Graphs and Networks, AMS, 2006",
        ],
        workedExample:
            "With weights (3, 3, 2, 2, 1, 1) the total is 12. The pair of weight-3 vertices is joined with probability 9/12 = 0.75, while the pair of weight-1 vertices only with probability 1/12 ≈ 0.083, so the sampled graph usually concentrates edges on the heavy vertices.",
    },
    id: "chung-lu-model",
    name: "Chung-Lu Random Graph",
    category: "graph",
    complexity: { time: "O(n^2)", space: "O(n + m)" },
    defaultInput: { weights: [3, 3, 2, 2, 1, 1], seed: 2024 },
    visualType: "graph",
    run,
    pseudocode: [
        "read the expected degree weights w and their total W",
        "seed a deterministic random generator",
        "for every unordered pair i < j",
        "  p ← min(1, w_i · w_j / W)",
        "  draw r uniformly from [0, 1)",
        "  if r < p, add the edge i–j, otherwise leave i and j unconnected",
        "done: report the sampled graph and its realized degrees",
    ],
};

export default module;
