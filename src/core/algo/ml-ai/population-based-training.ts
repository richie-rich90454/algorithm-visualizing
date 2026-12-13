/**
 * population-based-training.ts - Population-Based Training
 *
 * PBT runs a population of models in parallel and repeatedly applies two
 * operators: exploit, which copies weights and hyperparameters from the best
 * members into the worst ones, and explore, which perturbs the copied
 * hyperparameters. Each member keeps training between these events, so good
 * hyperparameters spread through the population while still being mutated.
 * The demo trains one scalar parameter per member on a quadratic objective,
 * with the learning rate as the evolved hyperparameter.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Member {
    weight: number;
    lr: number;
    loss: number;
}

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Half squared distance to the target, the objective every member minimizes. */
function loss(weight: number, target: number): number {
    const d = weight - target;
    return 0.5 * d * d;
}

/** Build one bar per member, labeled with its learning rate. */
function makeBars(
    members: Member[],
    best: number,
    copied: Set<number>,
    current: number,
    done: boolean,
): VisualEntity[] {
    return members.map((member, index) => {
        let state: EntityState = "idle";
        if (done) {
            state = index === best ? "sorted" : "idle";
        } else if (index === best) {
            state = "sorted";
        } else if (copied.has(index)) {
            state = "swapped";
        } else if (index === current) {
            state = "comparing";
        }
        return {
            id: `member-${index}`,
            type: "bar",
            label: `lr ${member.lr.toFixed(3)}`,
            value: member.loss,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index,
                lr: Number(member.lr.toFixed(6)),
                weight: Number(member.weight.toFixed(6)),
                loss: Number(member.loss.toFixed(6)),
            },
        };
    });
}

/** The population-based training generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as {
            population?: number;
            generations?: number;
            seed?: number;
            target?: number;
            lrMin?: number;
            lrMax?: number;
        } | null
    ) ?? {};
    const population = Math.max(2, Math.floor(task.population ?? 8));
    const generations = Math.max(1, Math.floor(task.generations ?? 6));
    const seed = Math.floor(task.seed ?? 7) || 7;
    const target = typeof task.target === "number" ? task.target : 3;
    const lrMin = typeof task.lrMin === "number" ? task.lrMin : 0.01;
    const lrMax = typeof task.lrMax === "number" ? task.lrMax : 1;
    const rng = makeRng(seed);

    const members: Member[] = [];
    for (let i = 0; i < population; i += 1) {
        const weight = (rng() * 2 - 1) * 4;
        const lr = lrMin + rng() * (lrMax - lrMin);
        members.push({ weight, lr, loss: loss(weight, target) });
    }

    const bestOf = (): number => {
        let best = 0;
        for (let i = 1; i < members.length; i += 1) {
            if ((members[i]?.loss ?? Infinity) < (members[best]?.loss ?? Infinity)) {
                best = i;
            }
        }
        return best;
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(members, bestOf(), new Set(), -1, false),
        edges: [],
        description: `Population of ${population} members initialized with learning rates between ${lrMin} and ${lrMax}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { generation: 0, population, bestLoss: members[bestOf()]?.loss ?? 0, bestLr: members[bestOf()]?.lr ?? 0 },
    };
    step += 1;

    for (let generation = 0; generation < generations; generation += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(members, bestOf(), new Set(), -1, false),
            edges: [],
            description: `Generation ${generation + 1} begins; best loss so far is ${(members[bestOf()]?.loss ?? 0).toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { generation: generation + 1, population, bestLoss: members[bestOf()]?.loss ?? 0, bestLr: members[bestOf()]?.lr ?? 0 },
        };
        step += 1;

        for (const member of members) {
            member.weight -= member.lr * (member.weight - target);
            member.loss = loss(member.weight, target);
        }
        yield {
            stepNumber: step,
            entities: makeBars(members, bestOf(), new Set(), -1, false),
            edges: [],
            description: `Each member took one gradient step scaled by its own learning rate.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { generation: generation + 1, population, bestLoss: members[bestOf()]?.loss ?? 0, bestLr: members[bestOf()]?.lr ?? 0 },
        };
        step += 1;

        const order = members
            .map((_, index) => index)
            .sort((a, b) => ((members[a]?.loss ?? Infinity) - (members[b]?.loss ?? Infinity)) || a - b);
        yield {
            stepNumber: step,
            entities: makeBars(members, order[0] ?? 0, new Set(), -1, false),
            edges: [],
            description: `Members ranked by loss; the best is member ${order[0]} with loss ${(members[order[0] ?? 0]?.loss ?? 0).toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { generation: generation + 1, population, bestLoss: members[order[0] ?? 0]?.loss ?? 0, bestLr: members[order[0] ?? 0]?.lr ?? 0 },
        };
        step += 1;

        const topCount = Math.max(1, Math.floor(population / 2));
        const copied = new Set<number>();
        for (let rank = topCount; rank < order.length; rank += 1) {
            const worst = order[rank] ?? 0;
            const donor = order[rank % topCount] ?? 0;
            const source = members[donor];
            const victim = members[worst];
            if (source && victim) {
                victim.weight = source.weight;
                victim.lr = source.lr;
                victim.loss = source.loss;
                copied.add(worst);
            }
        }
        yield {
            stepNumber: step,
            entities: makeBars(members, order[0] ?? 0, copied, -1, false),
            edges: [],
            description: `The best ${topCount} members copied their weights and learning rates into the worst ${order.length - topCount}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { generation: generation + 1, population, bestLoss: members[bestOf()]?.loss ?? 0, bestLr: members[bestOf()]?.lr ?? 0, copied: copied.size },
        };
        step += 1;

        for (const index of copied) {
            const member = members[index];
            if (!member) {
                continue;
            }
            const factor = 0.8 + 0.4 * rng();
            member.lr = Math.min(lrMax, Math.max(lrMin, member.lr * factor));
        }
        yield {
            stepNumber: step,
            entities: makeBars(members, bestOf(), copied, -1, false),
            edges: [],
            description: `Copied learning rates were perturbed by seeded random factors.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { generation: generation + 1, population, bestLoss: members[bestOf()]?.loss ?? 0, bestLr: members[bestOf()]?.lr ?? 0, copied: copied.size },
        };
        step += 1;
    }

    const best = bestOf();
    yield {
        stepNumber: step,
        entities: makeBars(members, best, new Set(), -1, true),
        edges: [],
        description: `Finished: member ${best} has loss ${(members[best]?.loss ?? 0).toFixed(6)} with learning rate ${(members[best]?.lr ?? 0).toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { generation: generations, population, bestLoss: members[best]?.loss ?? 0, bestLr: members[best]?.lr ?? 0 },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Run many training jobs at once, then let the successful ones share their settings with the struggling ones. After copying, jitter the copied learning rate a little so the population keeps exploring instead of collapsing onto one value. Because every member keeps training, a lucky mutation can prove itself before the next round of sharing.",
        invariants: [
            "Every member's learning rate stays inside the configured minimum and maximum.",
            "After exploitation the best loss in the population has not increased, because the best member is never overwritten.",
            "With learning rates at most one on this unit-curvature quadratic, every gradient step does not increase a member's loss.",
        ],
        correctness:
            "Exploitation copies the exact weight and learning rate of a donor, so the recipient's loss becomes the donor's loss and the population maximum loss cannot exceed the previous best half. Exploration changes only the learning rate, never the weight, so it cannot undo the copied progress. On the quadratic, a step with rate between zero and one shrinks the distance to the target by a factor of one minus the rate, which keeps every trained member at least as close as before.",
        complexityRationale:
            "Each generation trains, scores, sorts, and edits a population of P members, so the time is O(generations * P log P) and the space is O(P).",
        uses: [
            "Joint hyperparameter and weight scheduling for large training runs",
            "Neural architecture search where models train asynchronously",
            "Reinforcement learning agents tuned across a pool of workers",
        ],
        references: [
            "Jaderberg et al., Population Based Training of Neural Networks, 2017",
            "Real et al., Regularized Evolution for Image Classifier Architecture Search, 2019",
        ],
        workedExample:
            "Start four members with learning rates 0.2, 0.5, 0.8, and 0.3. After one step the member with rate 0.8 usually has the smallest loss, so the bottom two copy its weight and rate. A seeded factor of about 1.1 gives one copy rate 0.88, while a factor of about 0.85 gives the other 0.68, so the population keeps probing around the current winner.",
    },
    id: "population-based-training",
    name: "Population-Based Training",
    category: "ml-ai",
    complexity: { time: "O(generations * P log P)", space: "O(P)" },
    defaultInput: { population: 8, generations: 6, seed: 7, target: 3, lrMin: 0.01, lrMax: 1 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize a population of weights and learning rates with the seed",
        "for each generation",
        "train each member one gradient step with its own learning rate",
        "rank the members from best to worst by loss",
        "copy weights and learning rate from the best half into the worst half",
        "perturb each copied learning rate by a seeded random factor",
        "done: report the best member's learning rate and loss",
    ],
};

export default module;
