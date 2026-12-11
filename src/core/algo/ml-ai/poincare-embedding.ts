/**
 * poincare-embedding.ts - Poincare Embedding of a Small Tree
 *
 * A tree with seven nodes is embedded into the two-dimensional Poincare disk.
 * Pairs joined by an edge are pulled together and randomly drawn negative
 * pairs are pushed apart, using the hyperbolic distance and a Riemannian
 * gradient that shrinks near the boundary. All starting points come from a
 * seeded generator and every negative sample is chosen deterministically.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Vec = [number, number];

interface Edge {
    u: number;
    v: number;
    neg: number;
}

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function norm2(p: Vec): number {
    return p[0] * p[0] + p[1] * p[1];
}

/** Hyperbolic distance in the Poincare ball model. */
function distance(u: Vec, v: Vec): number {
    const du = u[0] - v[0];
    const dv = u[1] - v[1];
    const a = Math.max(1e-12, 1 - norm2(u));
    const b = Math.max(1e-12, 1 - norm2(v));
    const arg = 1 + (2 * (du * du + dv * dv)) / (a * b);
    return Math.acosh(Math.max(1, arg));
}

/** Euclidean gradient of the hyperbolic distance with respect to u. */
function distanceGradient(u: Vec, v: Vec): Vec {
    const du = u[0] - v[0];
    const dv = u[1] - v[1];
    const d2 = du * du + dv * dv;
    const a = Math.max(1e-12, 1 - norm2(u));
    const b = Math.max(1e-12, 1 - norm2(v));
    const arg = 1 + (2 * d2) / (a * b);
    const scale = 4 / (a * b * Math.sqrt(Math.max(1e-12, arg * arg - 1)));
    return [scale * (du + (d2 * u[0]) / a), scale * (dv + (d2 * u[1]) / a)];
}

function sigmoid(x: number): number {
    return 1 / (1 + Math.exp(-Math.max(-60, Math.min(60, x))));
}

/** Numerically stable log of the sigmoid. */
function logSigmoid(x: number): number {
    if (x >= 0) {
        return -Math.log1p(Math.exp(-x));
    }
    return x - Math.log1p(Math.exp(x));
}

function makeNodes(points: Vec[], state: EntityState): VisualEntity[] {
    return points.map((point, index) => ({
        id: `node-${index}`,
        type: "node" as const,
        label: `${index}`,
        value: [point[0], point[1]],
        state,
        x: point[0],
        y: point[1],
        width: 0,
        height: 0,
        metadata: { index, x: point[0], y: point[1], radius: Math.sqrt(norm2(point)) },
    }));
}

function makeEdges(edges: Edge[]): VisualEdge[] {
    return edges.map((edge, index) => ({
        id: `edge-${index}`,
        sourceId: `node-${edge.u}`,
        targetId: `node-${edge.v}`,
        label: "",
        state: "path" as EntityState,
        directed: false,
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { epochs?: number; learningRate?: number; seed?: number } | null) ?? {};
    const epochs = Math.max(1, Math.floor(typeof task.epochs === "number" ? task.epochs : 8));
    const learningRate =
        typeof task.learningRate === "number" && task.learningRate > 0 ? task.learningRate : 0.1;
    const seed = typeof task.seed === "number" ? task.seed : 7;

    const parent = [0, 0, 0, 1, 1, 2, 2];
    const baseEdges: Array<[number, number]> = [];
    for (let node = 1; node < parent.length; node += 1) {
        baseEdges.push([parent[node] ?? 0, node]);
    }
    const edges: Edge[] = baseEdges.map(([u, v], index) => {
        let neg = (index * 3 + 2) % parent.length;
        while (neg === u || neg === v) {
            neg = (neg + 1) % parent.length;
        }
        return { u, v, neg };
    });

    const rng = mulberry32(seed);
    const points: Vec[] = parent.map(() => [rng() * 0.2 - 0.1, rng() * 0.2 - 0.1]);
    let step = 0;
    let loss = 0;

    yield {
        stepNumber: step,
        entities: makeNodes(points, "unvisited"),
        edges: makeEdges(edges),
        description: `Initialized ${points.length} nodes inside the Poincare disk for ${edges.length} tree edges.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { epoch: 0, loss: 0, maxRadius: Math.max(...points.map((p) => Math.sqrt(norm2(p)))) },
    };
    step += 1;

    for (let epoch = 1; epoch <= epochs; epoch += 1) {
        yield {
            stepNumber: step,
            entities: makeNodes(points, "unvisited"),
            edges: makeEdges(edges),
            description: `Epoch ${epoch} of ${epochs} begins with the current embedding.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { epoch, loss: Number(loss.toFixed(6)) },
        };
        step += 1;

        const positive: number[] = [];
        const negative: number[] = [];
        loss = 0;
        for (const edge of edges) {
            const dPos = distance(points[edge.u] ?? [0, 0], points[edge.v] ?? [0, 0]);
            const dNeg = distance(points[edge.u] ?? [0, 0], points[edge.neg] ?? [0, 0]);
            positive.push(Number(dPos.toFixed(6)));
            negative.push(Number(dNeg.toFixed(6)));
            loss += -logSigmoid(-dPos) - logSigmoid(dNeg);
        }
        yield {
            stepNumber: step,
            entities: makeNodes(points, "unvisited"),
            edges: makeEdges(edges),
            description: `Epoch ${epoch}: sampled one negative node per edge and measured both hyperbolic distances.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { epoch, positive, negative, loss: Number(loss.toFixed(6)) },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeNodes(points, "active"),
            edges: makeEdges(edges),
            description: `Negative-sampling loss after distances is ${loss.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { epoch, loss: Number(loss.toFixed(6)) },
        };
        step += 1;

        const gradients: Vec[] = points.map(() => [0, 0]);
        for (const edge of edges) {
            const u = points[edge.u] ?? [0, 0];
            const v = points[edge.v] ?? [0, 0];
            const n = points[edge.neg] ?? [0, 0];
            const dPos = distance(u, v);
            const dNeg = distance(u, n);
            const posCoef = sigmoid(dPos);
            const negCoef = -sigmoid(-dNeg);
            const gu = distanceGradient(u, v);
            const gv = distanceGradient(v, u);
            const gn = distanceGradient(u, n);
            const gnFromNeg = distanceGradient(n, u);
            const accumU = gradients[edge.u] ?? [0, 0];
            const accumV = gradients[edge.v] ?? [0, 0];
            const accumN = gradients[edge.neg] ?? [0, 0];
            accumU[0] += posCoef * gu[0] + negCoef * gn[0];
            accumU[1] += posCoef * gu[1] + negCoef * gn[1];
            accumV[0] += posCoef * gv[0];
            accumV[1] += posCoef * gv[1];
            accumN[0] += negCoef * gnFromNeg[0];
            accumN[1] += negCoef * gnFromNeg[1];
            gradients[edge.u] = accumU;
            gradients[edge.v] = accumV;
            gradients[edge.neg] = accumN;
        }

        for (let index = 0; index < points.length; index += 1) {
            const point = points[index] ?? [0, 0];
            const grad = gradients[index] ?? [0, 0];
            const scale = ((1 - norm2(point)) ** 2) / 4;
            point[0] -= learningRate * scale * grad[0];
            point[1] -= learningRate * scale * grad[1];
            const radius = Math.sqrt(norm2(point));
            const limit = 0.999;
            if (radius >= limit) {
                point[0] = (point[0] / radius) * limit;
                point[1] = (point[1] / radius) * limit;
            }
            points[index] = point;
        }

        yield {
            stepNumber: step,
            entities: makeNodes(points, "visited"),
            edges: makeEdges(edges),
            description: `Riemannian step with rate ${learningRate}; the largest radius is now ${Math.max(...points.map((p) => Math.sqrt(norm2(p)))).toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { epoch, maxRadius: Number(Math.max(...points.map((p) => Math.sqrt(norm2(p)))).toFixed(6)) },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeNodes(points, "sorted"),
        edges: makeEdges(edges),
        description: `Embedding finished after ${epochs} epochs with loss ${loss.toFixed(4)} and all radii below one.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { epoch: epochs, loss: Number(loss.toFixed(6)), maxRadius: Number(Math.max(...points.map((p) => Math.sqrt(norm2(p)))).toFixed(6)) },
    };
}

/** The Poincare embedding module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A tree grows exponentially, but a flat plane only grows polynomially, so any flat drawing of a deep tree eventually crowds its leaves. The Poincare disk has exponentially growing circumference toward its boundary, which makes it a natural canvas. Nodes connected by an edge are pulled together, unrelated nodes are pushed apart, and the step size shrinks near the rim so points never leave the disk.",
        invariants: [
            "Every point stays strictly inside the unit disk after projection.",
            "The hyperbolic distance is symmetric and satisfies the triangle inequality.",
            "The Riemannian step is the Euclidean gradient scaled by (1 - radius squared) squared over four.",
        ],
        correctness:
            "The loss is the negative log likelihood of a negative-sampling model: it rewards small distance on real edges and large distance on sampled non-edges. Its gradient with respect to each endpoint is the chain rule product of the sigmoid term and the closed-form derivative of the hyperbolic distance. Following the negative Riemannian gradient therefore decreases the loss locally, and the projection keeps iterates in the valid domain.",
        complexityRationale:
            "Each epoch visits every edge once, and each visit evaluates two distances and their gradients in constant time per dimension, so time is O(epochs * edges * dimension). Storage is O(nodes * dimension) for the embedding.",
        uses: [
            "Embedding hierarchies and taxonomies for link prediction",
            "Representing trees and graphs with low distortion",
            "A teaching example of Riemannian optimization",
        ],
        references: [
            "Nickel and Kiela, Poincare Embeddings for Learning Hierarchical Representations, NeurIPS 2017",
            "Ganea, Becigneul, and Hofmann, Hyperbolic Neural Networks, NeurIPS 2018",
        ],
        workedExample:
            "With seven nodes and six tree edges, every point starts within a small disk around the origin. After a few epochs a parent and its children are noticeably closer than the parent and a sampled stranger, and the outer nodes drift toward the boundary where hyperbolic distance grows quickly.",
    },
    id: "poincare-embedding",
    name: "Poincare Embedding",
    category: "ml-ai",
    complexity: { time: "O(epochs * edges * d)", space: "O(nodes * d)" },
    defaultInput: { epochs: 8, learningRate: 0.1, seed: 7 },
    visualType: "point",
    run,
    pseudocode: [
        "initialize each node near the origin inside the disk",
        "for each epoch",
        "for each edge draw a negative node and compute both distances",
        "accumulate the negative-sampling loss",
        "move endpoints against the Riemannian gradient and project into the disk",
        "done: report the final loss and maximum radius",
    ],
};

export default module;
