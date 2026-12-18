/**
 * kronecker-graph-generator.ts – Kronecker Graph Generator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Kronecker graph is built from a tiny initiator matrix by taking its
 * Kronecker product with itself k times. The result is a 2^k by 2^k matrix
 * whose entries are edge probabilities. Reading a vertex index as a k-bit
 * string, the probability of an edge between u and v is the product of
 * initiator entries at the matching bit positions. Sampling every entry with
 * a seeded random number yields a graph that reproduces the initiator's
 * recursive, self-similar structure, which is why the model fits many real
 * networks with a handful of parameters.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(4^k) to score and sample every vertex pair
 *   Space: O(2^k + E) for the labels and sampled edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair under test is GOLD (comparing); connected vertices are BLUE.
 *   - Accepted edges are drawn BLUE (path); rejected pairs leave no edge.
 *   - Every frame reports the probability and the random draw for the pair.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - An all-ones initiator yields the complete graph.
 *   - An all-zeros initiator yields the empty graph.
 *   - A diagonal initiator with zero off-diagonal entries yields no edges,
 *     because two distinct indices differ in some bit.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const DEFAULT_INITIATOR: number[][] = [
    [0.85, 0.55],
    [0.55, 0.25],
];

/** Deterministic 32-bit PRNG used by every randomized module in this folder. */
function mulberry32(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function readInitiator(raw: unknown): number[][] {
    if (!Array.isArray(raw) || raw.length !== 2) return DEFAULT_INITIATOR;
    const rows: number[][] = [];
    for (const row of raw) {
        if (!Array.isArray(row) || row.length !== 2) return DEFAULT_INITIATOR;
        rows.push(
            row.map((x) => Math.max(0, Math.min(1, Number.isFinite(Number(x)) ? Number(x) : 0))),
        );
    }
    return rows;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            initiator?: number[][];
            iterations?: number;
            seed?: number;
        } | null) ?? {};
    const initiator = readInitiator(task.initiator);
    const levels = Math.max(1, Math.min(4, Math.floor(task.iterations ?? 3)));
    const seed = Math.floor(task.seed ?? 7);
    const rand = mulberry32(seed);
    const size = 2 ** levels;
    const labels = Array.from({ length: size }, (_, i) => i.toString(2).padStart(levels, "0"));
    const nodes = makeGraphNodes(labels);
    const degree = new Map<string, number>(labels.map((l) => [l, 0]));
    const currentEdges: VisualEdge[] = [];
    let pairsTested = 0;
    let step = 0;

    const bits = (index: number): number[] =>
        Array.from({ length: levels }, (_, t) => (index >> (levels - 1 - t)) & 1);

    const probability = (a: number, b: number): number => {
        const ba = bits(a);
        const bb = bits(b);
        let p = 1;
        for (let t = 0; t < levels; t++) p *= initiator[ba[t]][bb[t]];
        return p;
    };

    const paint = (pair: [string, string] | null): void => {
        for (const n of nodes) {
            const isPair = pair !== null && (n.label === pair[0] || n.label === pair[1]);
            n.state = (
                isPair ? "comparing" : (degree.get(n.label) ?? 0) > 0 ? "visited" : "unvisited"
            ) as EntityState;
        }
        for (const e of currentEdges) e.state = "path";
    };

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((n) => ({ ...n })),
        edges: currentEdges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph",
        meta: {
            levels,
            vertices: size,
            edgeCount: currentEdges.length,
            pairsTested,
            seed,
            ...meta,
        },
    });

    yield snap(
        `Kronecker graph with ${levels} level(s), initiator probabilities ${initiator.flat().join(", ")}.`,
        0,
    );
    yield snap(`Create ${size} vertices labeled by their ${levels}-bit strings.`, 1);

    const totalPairs = (size * (size - 1)) / 2;
    yield snap(`Test all ${totalPairs} unordered vertex pairs.`, 2, { totalPairs });

    for (let i = 0; i < size; i++) {
        for (let j = i + 1; j < size; j++) {
            const u = labels[i];
            const v = labels[j];
            const p = probability(i, j);
            paint([u, v]);
            pairsTested += 1;
            yield snap(
                `Probability for ${u}–${v} is the product of initiator entries at matching bits: ${p.toFixed(4)}.`,
                3,
                { u, v, probability: p, pairsTested },
            );
            const roll = rand();
            const accepted = roll < p;
            if (accepted) {
                currentEdges.push({
                    id: `edge-${u}-${v}`,
                    sourceId: `node-${u}`,
                    targetId: `node-${v}`,
                    label: "",
                    state: "path",
                    directed: false,
                });
                degree.set(u, (degree.get(u) ?? 0) + 1);
                degree.set(v, (degree.get(v) ?? 0) + 1);
            }
            yield snap(
                accepted
                    ? `Draw ${roll.toFixed(4)} < ${p.toFixed(4)}: keep edge ${u}–${v}.`
                    : `Draw ${roll.toFixed(4)} ≥ ${p.toFixed(4)}: reject ${u}–${v}.`,
                4,
                { u, v, probability: p, roll, accepted, pairsTested },
            );
        }
    }

    for (const n of nodes) n.state = "sorted";
    const density = totalPairs === 0 ? 0 : currentEdges.length / totalPairs;
    yield snap(
        `Done: ${currentEdges.length} edge(s) over ${size} vertices, density ${density.toFixed(4)}.`,
        5,
        { density, final: true },
    );
}

const module: AlgorithmModule = {
    id: "kronecker-graph-generator",
    name: "Kronecker Graph Generator",
    category: "graph",
    complexity: { time: "O(4^k)", space: "O(2^k + E)" },
    defaultInput: { initiator: DEFAULT_INITIATOR, iterations: 3, seed: 7 },
    visualType: "graph",
    run,
    pseudocode: [
        "read the initiator matrix, the number of levels k, and the seed",
        "create 2^k vertices labeled by their k-bit strings",
        "for each unordered pair of vertices",
        "multiply the initiator entries at matching bit positions to get p",
        "draw a seeded random number and add the edge when it is below p",
        "done: report the sampled graph",
    ],
    education: {
        intuition:
            "Self-similarity is the whole idea: one small probability matrix describes how likely edges are inside and between groups, and the Kronecker product repeats that pattern at every scale. A vertex's bit string says which group it belongs to at each level, so the edge probability is just the product of the matching entries. Real networks often show exactly this nested community structure.",
        invariants: [
            "There are exactly 2^k vertices, one per bit string.",
            "Each pair is tested once and its probability lies in [0, 1].",
            "The expected adjacency matrix is the k-fold Kronecker product of the initiator.",
        ],
        correctness:
            "The Kronecker product of the initiator with itself k times has entry (u, v) equal to the product over bit positions of initiator[bit_t(u)][bit_t(v)], which is exactly the probability the code computes. Sampling each independent pair with a fresh uniform draw therefore realizes the Kronecker graph distribution. Simple-graph variants drop self-loops, which are diagonal entries and do not affect pairs of distinct vertices.",
        complexityRationale:
            "There are 2^k vertices, so there are about 4^k / 2 unordered pairs. Computing a probability takes O(k) multiplications and each pair costs one random draw, giving O(k * 4^k) = O(4^k) for fixed k. The labels, degree table, and sampled edges use O(2^k + E) space.",
        uses: [
            "Generating realistic benchmark graphs for network analysis",
            "Modeling self-similar community structure in social and web graphs",
            "Stress-testing graph algorithms on controllable, reproducible inputs",
        ],
        references: [
            "Leskovec, Chakrabarti, Kleinberg, and Faloutsos, Kronecker Graphs: An Approach to Modeling Networks, JMLR (2010)",
            "Mahdian and Xu, Stochastic Kronecker Graphs, WAW (2007)",
            "Chakrabarti, Leskovec, Faloutsos, R-MAT: A Recursive Model for Graph Mining, SDM (2004)",
        ],
        workedExample:
            "With k = 2 and initiator [[a, b], [b, c]], vertex 01 connects to vertex 10 with probability b * b, because the first bits differ (b) and the second bits differ (b). Vertices 00 and 01 share the first bit, so their probability is a * b.",
    },
};

export default module;
