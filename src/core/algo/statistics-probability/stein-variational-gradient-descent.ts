/**
 * stein-variational-gradient-descent.ts - Stein Variational Gradient Descent
 *
 * SVGD moves a cloud of particles so that it approximates a target
 * distribution. Each particle follows the average target score, smoothed by an
 * RBF kernel, plus a repulsive term from the kernel gradient that keeps the
 * particles spread out. The result is a deterministic particle flow that
 * preserves diversity where ordinary gradient ascent would collapse every
 * particle onto the mode.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Particle {
    x: number;
    y: number;
}

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** One standard normal pair via Box-Muller. */
function normalPair(rng: () => number): [number, number] {
    const u1 = Math.max(1e-12, rng());
    const u2 = rng();
    const radius = Math.sqrt(-2 * Math.log(u1));
    const angle = 2 * Math.PI * u2;
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
}

/** Score of a diagonal Gaussian target. */
function score(x: number, y: number, mean: number[], variance: number[]): [number, number] {
    return [((mean[0] ?? 0) - x) / (variance[0] ?? 1), ((mean[1] ?? 0) - y) / (variance[1] ?? 1)];
}

/** Build nodes for the target and every particle. */
function makeEntities(particles: Particle[], mean: number[], done: boolean): VisualEntity[] {
    const target: VisualEntity = {
        id: "target",
        type: "node",
        label: "target",
        value: [mean[0] ?? 0, mean[1] ?? 0],
        state: "pivot",
        x: mean[0] ?? 0,
        y: mean[1] ?? 0,
        width: 0,
        height: 0,
        metadata: { role: "target", mu0: mean[0] ?? 0, mu1: mean[1] ?? 0 },
    };
    const nodes = particles.map((particle, index) => {
        let state: EntityState = "idle";
        if (done) {
            state = "sorted";
        } else {
            const distance = Math.hypot(particle.x - (mean[0] ?? 0), particle.y - (mean[1] ?? 0));
            state = distance < 1 ? "visited" : "comparing";
        }
        return {
            id: `particle-${index}`,
            type: "node" as const,
            label: `${index}`,
            value: [particle.x, particle.y],
            state,
            x: particle.x,
            y: particle.y,
            width: 0,
            height: 0,
            metadata: { role: "particle", index, x0: particle.x, x1: particle.y },
        };
    });
    return [target, ...nodes];
}

/** The SVGD generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as {
            particles?: number[][];
            mean?: number[];
            sigma?: number[];
            stepSize?: number;
            iterations?: number;
            bandwidth?: number;
            seed?: number;
            count?: number;
        } | null
    ) ?? {};
    const mean: number[] = (task.mean ?? [2, -1]).slice();
    const sigma: number[] = (task.sigma ?? [1, 0.6]).slice();
    const variance = sigma.map((s) => Math.max(1e-6, s * s));
    const stepSize = typeof task.stepSize === "number" ? task.stepSize : 0.1;
    const iterations = Math.max(1, Math.floor(task.iterations ?? 20));
    const bandwidth = Math.max(1e-3, typeof task.bandwidth === "number" ? task.bandwidth : 1.2);
    const seed = Math.floor(task.seed ?? 3) || 3;
    const count = Math.max(2, Math.floor(task.count ?? 12));
    const rng = makeRng(seed);

    const particles: Particle[] = [];
    if (Array.isArray(task.particles) && task.particles.length > 0) {
        for (const pair of task.particles) {
            particles.push({ x: Number(pair[0] ?? 0), y: Number(pair[1] ?? 0) });
        }
    } else {
        for (let i = 0; i < count; i += 1) {
            const [z0, z1] = normalPair(rng);
            particles.push({ x: 2 * z0, y: 2 * z1 });
        }
    }

    const spreadOf = (): number => {
        const mx = particles.reduce((sum, p) => sum + p.x, 0) / particles.length;
        const my = particles.reduce((sum, p) => sum + p.y, 0) / particles.length;
        return particles.reduce((sum, p) => sum + (p.x - mx) ** 2 + (p.y - my) ** 2, 0) / particles.length;
    };
    const meanOf = (): [number, number] => [
        particles.reduce((sum, p) => sum + p.x, 0) / particles.length,
        particles.reduce((sum, p) => sum + p.y, 0) / particles.length,
    ];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(particles, mean, false),
        edges: [],
        description: `Initialized ${particles.length} particles from a seeded Gaussian around the origin.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { iteration: 0, count: particles.length, stepSize, bandwidth, spread: spreadOf(), particleMean: meanOf(), mu0: mean[0] ?? 0, mu1: mean[1] ?? 0 },
    };
    step += 1;

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const scores = particles.map((p) => score(p.x, p.y, mean, variance));
        yield {
            stepNumber: step,
            entities: makeEntities(particles, mean, false),
            edges: [],
            description: `Iteration ${iteration + 1}: computed the target score at every particle.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { iteration: iteration + 1, count: particles.length, stepSize, bandwidth, spread: spreadOf(), particleMean: meanOf(), mu0: mean[0] ?? 0, mu1: mean[1] ?? 0, scores: scores.map((s) => [s[0], s[1]]) },
        };
        step += 1;

        const kernel: number[][] = particles.map((a) =>
            particles.map((b) => Math.exp(-(((a.x - b.x) ** 2 + (a.y - b.y) ** 2) / (2 * bandwidth * bandwidth)))),
        );
        yield {
            stepNumber: step,
            entities: makeEntities(particles, mean, false),
            edges: [],
            description: `Iteration ${iteration + 1}: formed the ${particles.length} by ${particles.length} RBF kernel matrix.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { iteration: iteration + 1, count: particles.length, stepSize, bandwidth, spread: spreadOf(), particleMean: meanOf(), mu0: mean[0] ?? 0, mu1: mean[1] ?? 0, kernelTrace: kernel.reduce((sum, row, i) => sum + (row[i] ?? 0), 0) },
        };
        step += 1;

        const updates: Array<[number, number]> = [];
        for (let i = 0; i < particles.length; i += 1) {
            const target = particles[i] ?? { x: 0, y: 0 };
            let ux = 0;
            let uy = 0;
            for (let j = 0; j < particles.length; j += 1) {
                const source = particles[j] ?? { x: 0, y: 0 };
                const k = kernel[i]?.[j] ?? 0;
                const s = scores[j] ?? [0, 0];
                const gradX = -((source.x - target.x) / (bandwidth * bandwidth)) * k;
                const gradY = -((source.y - target.y) / (bandwidth * bandwidth)) * k;
                ux += k * (s[0] ?? 0) + gradX;
                uy += k * (s[1] ?? 0) + gradY;
            }
            updates.push([ux / particles.length, uy / particles.length]);
        }
        for (let i = 0; i < particles.length; i += 1) {
            const particle = particles[i];
            const update = updates[i];
            if (particle && update) {
                particle.x += stepSize * (update[0] ?? 0);
                particle.y += stepSize * (update[1] ?? 0);
            }
        }
        yield {
            stepNumber: step,
            entities: makeEntities(particles, mean, false),
            edges: [],
            description: `Iteration ${iteration + 1}: moved every particle by the averaged kernel update.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { iteration: iteration + 1, count: particles.length, stepSize, bandwidth, spread: spreadOf(), particleMean: meanOf(), mu0: mean[0] ?? 0, mu1: mean[1] ?? 0 },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(particles, mean, true),
        edges: [],
        description: `Finished after ${iterations} iterations; particle mean (${meanOf()[0].toFixed(3)}, ${meanOf()[1].toFixed(3)}) with spread ${spreadOf().toFixed(3)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { iteration: iterations, count: particles.length, stepSize, bandwidth, spread: spreadOf(), particleMean: meanOf(), mu0: mean[0] ?? 0, mu1: mean[1] ?? 0 },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Ordinary gradient ascent sends every particle to the same peak, so you learn where the mode is but nothing about the shape around it. SVGD adds a repulsion between particles: each one is pushed toward high-probability regions while nearby particles push each other apart. The balance makes the cloud spread out in proportion to the target distribution.",
        invariants: [
            "The kernel weights are symmetric and lie between zero and one.",
            "The repulsive term vanishes when two particles coincide and grows with their separation.",
            "For a positive definite kernel the update is a descent direction on the Kullback-Leibler divergence to the target, up to the step size.",
        ],
        correctness:
            "The SVGD update is the Stein operator applied to the kernel, averaged over particles. The Stein identity makes the expected update equal to the gradient of the KL divergence when the particles are distributed according to the target, so the flow has the target as a fixed point. The kernelized form is a valid discrepancy because the RBF kernel is characteristic, which is why the particles converge to the target rather than only to its mode.",
        complexityRationale:
            "Each iteration evaluates n scores, builds an n by n kernel, and applies n by n updates, so the time is O(iterations * n^2) and the space is O(n^2) for the kernel.",
        uses: [
            "Bayesian inference with expressive particle approximations",
            "Sampling multimodal posterior distributions",
            "Uncertainty-aware ensemble training in reinforcement learning",
        ],
        references: [
            "Liu and Wang, Stein Variational Gradient Descent: A General Purpose Bayesian Inference Algorithm, 2016",
            "Liu, Lee, and Jordan, A Kernelized Stein Discrepancy for Goodness-of-fit Tests, 2016",
        ],
        workedExample:
            "With a target centered at (2, -1), particles start scattered around the origin. In the first update the score term pulls them toward (2, -1) while the repulsion keeps neighbors from merging. After several iterations the cloud is centered near the target and its spread reflects the target variance.",
    },
    id: "stein-variational-gradient-descent",
    name: "Stein Variational Gradient Descent",
    category: "statistics-probability",
    complexity: { time: "O(iterations * n^2)", space: "O(n^2)" },
    defaultInput: { mean: [2, -1], sigma: [1, 0.6], stepSize: 0.1, iterations: 20, bandwidth: 1.2, seed: 3, count: 12 },
    visualType: "point",
    run,
    pseudocode: [
        "initialize particles from a seeded Gaussian around the origin",
        "for each iteration, compute the target score at every particle",
        "form the pairwise kernel and add its gradient term",
        "move every particle by the average of the kernel-weighted updates",
        "done: report the particles and their mean",
    ],
};

export default module;
