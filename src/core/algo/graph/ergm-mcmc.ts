/**
 * ergm-mcmc.ts – Exponential Random Graph Model (Metropolis MCMC)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An exponential random graph model assigns a graph G probability
 * proportional to exp(θ · s(G)), where s(G) is a vector of sufficient
 * statistics. With the edge count and the triangle count as statistics, a
 * positive triangle parameter favors clustered graphs beyond what the edge
 * count alone predicts. This module samples from that distribution with a
 * Metropolis chain: pick a random pair, toggle it, and accept the toggle with
 * probability min(1, exp(Δ)) where Δ is the change in θ · s. Averaging the
 * sampled statistics and comparing them with the observed graph gives a
 * contrastive-divergence gradient step for θ.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(proposals · n) – each toggle counts common neighbors
 *   Space: O(n^2) for the adjacency matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair being toggled is YELLOW (comparing).
 *   - Added edges are BLUE (active); removed edges are RED (swapped).
 *   - Triangles closed by an accepted addition are highlighted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The chain is symmetric, so the acceptance rule targets the ERGM exactly.
 *   - The graph stays simple: only distinct non-adjacent or adjacent pairs are
 *     toggled, and no self-loop is ever proposed.
 *   - A positive triangle parameter raises the stationary triangle count.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface ErgmInput {
    graph?: Record<string, string[]>;
    thetaEdges?: number;
    thetaTriangles?: number;
    proposals?: number;
    eta?: number;
    seed?: number;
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

function triangleCount(adj: boolean[][]): number {
    const n = adj.length;
    let total = 0;
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            if (!adj[i]?.[j]) continue;
            for (let k = j + 1; k < n; k += 1) {
                if (adj[i]?.[k] && adj[j]?.[k]) total += 1;
            }
        }
    }
    return total;
}

function commonNeighbors(adj: boolean[][], u: number, v: number): number {
    let count = 0;
    for (let k = 0; k < adj.length; k += 1) {
        if (adj[u]?.[k] && adj[v]?.[k]) count += 1;
    }
    return count;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ErgmInput | null) ?? {};
    const adjacencyInput = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C"],
        C: ["A", "B", "D"],
        D: ["C", "E"],
        E: ["D"],
    };
    const thetaEdges = Number(task.thetaEdges ?? 0.4);
    const thetaTriangles = Number(task.thetaTriangles ?? 0.8);
    const proposals = Math.max(1, Math.min(60, Math.floor(Number(task.proposals ?? 14)) || 14));
    const eta = Math.max(0.01, Math.min(1, Number(task.eta ?? 0.1)));
    const seed = Math.floor(Number(task.seed ?? 5)) || 5;
    const rng = makeRng(seed);

    const labels = [
        ...new Set([...Object.keys(adjacencyInput), ...Object.values(adjacencyInput).flat()]),
    ].sort();
    const n = labels.length;
    const indexOf = new Map(labels.map((label, i) => [label, i]));
    const nodes = makeGraphNodes(labels);
    const adj: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    for (const [u, neighbors] of Object.entries(adjacencyInput)) {
        const i = indexOf.get(u);
        if (i === undefined) continue;
        for (const v of neighbors) {
            const j = indexOf.get(v);
            if (j === undefined || i === j) continue;
            adj[i]![j] = true;
            adj[j]![i] = true;
        }
    }

    const edgePairs = (): Array<[number, number]> => {
        const pairs: Array<[number, number]> = [];
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) {
                if (adj[i]?.[j]) pairs.push([i, j]);
            }
        }
        return pairs;
    };
    const buildEdges = (): Array<{
        id: string;
        sourceId: string;
        targetId: string;
        label: string;
        state: EntityState;
        directed: boolean;
    }> =>
        edgePairs().map(([a, b]) => ({
            id: `edge-${labels[a]}-${labels[b]}`,
            sourceId: `node-${labels[a]}`,
            targetId: `node-${labels[b]}`,
            label: "",
            state: "idle",
            directed: false,
        }));
    const countEdges = (): number => edgePairs().length;
    const observedEdges = countEdges();
    const observedTriangles = triangleCount(adj);
    let sampledEdges = 0;
    let sampledTriangles = 0;
    let accepted = 0;
    let step = 0;

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: buildEdges(),
        description,
        codeLineNumber: line,
        layout: "graph" as const,
        meta: {
            edges: countEdges(),
            triangles: triangleCount(adj),
            thetaEdges,
            thetaTriangles,
            ...meta,
        },
    });

    for (const node of nodes) node.state = "visited";
    yield snap(
        `Observed graph: ${observedEdges} edges and ${observedTriangles} triangles, θ = (${thetaEdges}, ${thetaTriangles}).`,
        0,
    );
    step += 1;

    yield snap("Begin the Metropolis proposals from the observed graph.", 1);
    step += 1;

    const made = n >= 2 ? proposals : 0;
    for (let t = 0; t < made; t += 1) {
        const u = Math.floor(rng() * n);
        let v = Math.floor(rng() * n);
        if (n > 1) {
            while (v === u) v = Math.floor(rng() * n);
        }
        const a = Math.min(u, v);
        const b = Math.max(u, v);
        const adding = !adj[a]?.[b];
        const deltaEdges = adding ? 1 : -1;
        const common = commonNeighbors(adj, a, b);
        const deltaTriangles = adding ? common : -common;
        const delta = thetaEdges * deltaEdges + thetaTriangles * deltaTriangles;

        if (t === 0) {
            for (const node of nodes) node.state = "unvisited";
            const left = nodes[a];
            const right = nodes[b];
            if (left) left.state = "comparing";
            if (right) right.state = "comparing";
            yield snap(
                `Propose toggling the pair ${labels[a]}–${labels[b]} (${adding ? "add" : "remove"}).`,
                2,
                {
                    u: labels[a] ?? "",
                    v: labels[b] ?? "",
                    adding,
                    delta,
                },
            );
            step += 1;
            yield snap(
                `Δ = θ_edges·(${deltaEdges}) + θ_triangles·(${deltaTriangles}) = ${delta.toFixed(3)}.`,
                3,
                { delta, deltaEdges, deltaTriangles },
            );
            step += 1;
        }

        const accept = delta >= 0 || rng() < Math.exp(delta);
        if (accept) {
            adj[a]![b] = adding;
            adj[b]![a] = adding;
            accepted += 1;
        }
        sampledEdges += countEdges();
        sampledTriangles += triangleCount(adj);

        for (const node of nodes) node.state = "unvisited";
        const left = nodes[a];
        const right = nodes[b];
        if (left) left.state = accept ? (adding ? "sorted" : "swapped") : "comparing";
        if (right) right.state = accept ? (adding ? "sorted" : "swapped") : "comparing";
        yield snap(
            `Proposal ${t + 1}: ${accept ? "accepted" : "rejected"} (Δ = ${delta.toFixed(3)}, uniform draw decides ties).`,
            4,
            { proposal: t + 1, accepted, delta },
        );
        step += 1;
    }

    const meanEdges = made > 0 ? sampledEdges / made : 0;
    const meanTriangles = made > 0 ? sampledTriangles / made : 0;
    yield snap(
        `Sampled means over ${made} proposals: edges ${meanEdges.toFixed(2)}, triangles ${meanTriangles.toFixed(2)}.`,
        5,
        {
            meanEdges: Number(meanEdges.toFixed(3)),
            meanTriangles: Number(meanTriangles.toFixed(3)),
        },
    );
    step += 1;

    const nextThetaEdges = thetaEdges + eta * (observedEdges - meanEdges);
    const nextThetaTriangles = thetaTriangles + eta * (observedTriangles - meanTriangles);
    yield snap(
        `Contrastive update: θ_edges → ${nextThetaEdges.toFixed(3)}, θ_triangles → ${nextThetaTriangles.toFixed(3)}.`,
        6,
        {
            nextThetaEdges: Number(nextThetaEdges.toFixed(4)),
            nextThetaTriangles: Number(nextThetaTriangles.toFixed(4)),
            eta,
        },
    );
    step += 1;

    for (const node of nodes) node.state = "sorted";
    yield snap(
        `Done: ${accepted} of ${made} proposals accepted; observed (${observedEdges}, ${observedTriangles}) vs sampled (${meanEdges.toFixed(2)}, ${meanTriangles.toFixed(2)}).`,
        7,
        {
            accepted,
            observedEdges,
            observedTriangles,
            meanEdges: Number(meanEdges.toFixed(3)),
            meanTriangles: Number(meanTriangles.toFixed(3)),
            nextThetaEdges: Number(nextThetaEdges.toFixed(4)),
            nextThetaTriangles: Number(nextThetaTriangles.toFixed(4)),
            eta,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An ERGM scores a whole graph with a weighted sum of features. Edges and triangles are the features here. The weight of a graph is the exponential of that score, so the parameters tilt the distribution toward or away from clustered graphs. Because the normalizing constant is intractable, the algorithm samples graphs with a Metropolis chain that toggles one pair at a time and compares the sampled features with the observed ones to nudge the parameters.",
        invariants: [
            "Every state of the chain is a simple undirected graph on the same vertex set.",
            "The proposal is symmetric: the chance of proposing u→v equals v→u.",
            "The acceptance ratio is exp(Δ) for a proposal with score change Δ.",
        ],
        correctness:
            "For a symmetric proposal, the Metropolis rule accepts with probability min(1, exp(Δ)), which satisfies detailed balance with respect to exp(θ·s). Toggling exactly one pair changes the edge count by ±1 and the triangle count by ± the number of common neighbors, so Δ is computed exactly. Averaging s over the chain estimates its expectation under the model, and the contrastive update moves θ toward the observed statistics.",
        complexityRationale:
            "Each proposal counts common neighbors in O(n) time and recomputes the statistics in O(n^2) for the frame, giving O(proposals·n^2) in this reference implementation. The adjacency matrix uses O(n^2) space.",
        uses: [
            "Testing whether observed clustering exceeds a random-graph baseline",
            "Estimating homophily and reciprocity parameters in social networks",
            "Simulating ensembles of graphs with prescribed structural features",
        ],
        references: [
            "Snijders, Pattison, Robins, and Handcock, New Specifications for Exponential Random Graph Models, 2006",
            "Robins, Pattison, Kalish, and Lusher, An Introduction to Exponential Random Graph Models for Social Networks, 2007",
        ],
        workedExample:
            "On the triangle A–B–C with θ_edges = 0.4 and θ_triangles = 0.8, proposing to add A–C when A and C share B gives Δ = 0.4·1 + 0.8·1 = 1.2, so the move is accepted. Proposing to remove A–B gives Δ = −0.4 − 0.8·0 = −0.4, accepted with probability exp(−0.4) ≈ 0.67.",
    },
    id: "ergm-mcmc",
    name: "Exponential Random Graph Model (Metropolis)",
    category: "graph",
    complexity: { time: "O(proposals · n^2)", space: "O(n^2)" },
    defaultInput: {
        graph: { A: ["B", "C"], B: ["A", "C"], C: ["A", "B", "D"], D: ["C", "E"], E: ["D"] },
        thetaEdges: 0.4,
        thetaTriangles: 0.8,
        proposals: 14,
        eta: 0.1,
        seed: 5,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the observed graph and count its edges and triangles",
        "repeat for a fixed number of proposals",
        "pick a random unordered pair {u,v} and toggle it",
        "compute Δ ← θ_edges·Δedges + θ_triangles·Δtriangles",
        "accept with probability min(1, exp(Δ)), otherwise revert",
        "accumulate the sampled edge and triangle counts",
        "update θ ← θ + η·(observed − sampled)",
        "done: adjusted parameters and sampled statistics",
    ],
};

export default module;
