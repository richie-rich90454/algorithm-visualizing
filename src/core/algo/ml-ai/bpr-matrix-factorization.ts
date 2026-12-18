/**
 * bpr-matrix-factorization.ts - Bayesian Personalized Ranking Matrix Factorization
 *
 * BPR learns latent factors for users and items from implicit feedback such as
 * clicks or purchases. For every observed user-item pair it samples an item the
 * user never touched and trains the model so that the observed item scores
 * higher than the sampled one. The pairwise objective is the log-sigmoid of the
 * score difference plus L2 regularization, optimized by stochastic gradient
 * descent with a seeded negative sampler.
 *
 * Time:  O(epochs * interactions * factors)
 * Space: O(users * factors + items * factors)
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface BprInput {
    interactions?: Array<[number, number]>;
    users?: number;
    items?: number;
    factors?: number;
    epochs?: number;
    learningRate?: number;
    reg?: number;
    seed?: number;
}

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function dot(a: number[], b: number[]): number {
    let sum = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) sum += (a[i] ?? 0) * (b[i] ?? 0);
    return sum;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BprInput | null) ?? {};
    const rawPairs =
        Array.isArray(task.interactions) && task.interactions.length > 0
            ? task.interactions
            : ([
                  [0, 0],
                  [0, 1],
                  [1, 1],
                  [1, 2],
                  [2, 2],
                  [2, 3],
                  [3, 3],
                  [3, 4],
              ] as Array<[number, number]>);
    const users = Math.max(
        1,
        Math.floor(Number(task.users ?? Math.max(...rawPairs.map((pair) => pair[0])) + 1)) || 1,
    );
    const items = Math.max(
        1,
        Math.floor(Number(task.items ?? Math.max(...rawPairs.map((pair) => pair[1])) + 1)) || 1,
    );
    const factors = Math.min(6, Math.max(1, Math.floor(Number(task.factors ?? 2)) || 2));
    const epochs = Math.min(20, Math.max(1, Math.floor(Number(task.epochs ?? 3)) || 3));
    const learningRate = Math.max(1e-4, Number(task.learningRate ?? 0.05) || 0.05);
    const reg = Math.max(0, Number(task.reg ?? 0.01) || 0);
    const seed = Math.max(1, Math.floor(Number(task.seed ?? 42)) || 42);
    const pairs = rawPairs
        .map((pair) => [Math.floor(pair[0]), Math.floor(pair[1])] as [number, number])
        .filter((pair) => pair[0] >= 0 && pair[0] < users && pair[1] >= 0 && pair[1] < items);

    const rng = mulberry32(seed);
    const userFactors: number[][] = Array.from({ length: users }, () =>
        Array.from({ length: factors }, () => rng() * 0.1 - 0.05),
    );
    const itemFactors: number[][] = Array.from({ length: items }, () =>
        Array.from({ length: factors }, () => rng() * 0.1 - 0.05),
    );
    const itemBias = new Array<number>(items).fill(0);
    const positives = new Map<number, Set<number>>();
    for (const [user, item] of pairs) {
        if (!positives.has(user)) positives.set(user, new Set());
        positives.get(user)!.add(item);
    }
    const score = (user: number, item: number): number =>
        dot(userFactors[user] ?? [], itemFactors[item] ?? []) + (itemBias[item] ?? 0);

    const makeCells = (
        active: [number, number] | null,
        negative: number,
        done: boolean,
    ): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let user = 0; user < users; user += 1) {
            for (let item = 0; item < items; item += 1) {
                const observed = positives.get(user)?.has(item) ?? false;
                let state: VisualEntity["state"] = "idle";
                if (done) state = "sorted";
                else if (active && active[0] === user && active[1] === item) state = "comparing";
                else if (active && active[0] === user && item === negative) state = "swapped";
                else if (observed) state = "visited";
                entities.push({
                    id: `cell-${user}-${item}`,
                    type: "cell" as const,
                    label: score(user, item).toFixed(2),
                    value: score(user, item),
                    state,
                    x: item,
                    y: user,
                    width: 0,
                    height: 0,
                    metadata: { user, item, observed },
                });
            }
        }
        return entities;
    };

    const auc = (): number => {
        let wins = 0;
        let total = 0;
        for (let user = 0; user < users; user += 1) {
            const pos = [...(positives.get(user) ?? [])];
            const neg = Array.from({ length: items }, (_, item) => item).filter(
                (item) => !(positives.get(user)?.has(item) ?? false),
            );
            for (const i of pos) {
                for (const j of neg) {
                    total += 1;
                    const diff = score(user, i) - score(user, j);
                    wins += diff > 0 ? 1 : diff === 0 ? 0.5 : 0;
                }
            }
        }
        return total > 0 ? wins / total : 0.5;
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(null, -1, false),
        edges: [],
        description: `BPR starts with ${users} user(s), ${items} item(s), ${factors} factor(s), and ${pairs.length} observed interaction(s).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { users, items, factors, epochs, pairs: pairs.length, seed },
    };
    step += 1;

    let lastLoss = 0;
    let epochLoss = 0;
    let epochCount = 0;
    for (let epoch = 0; epoch < epochs; epoch += 1) {
        let sumLoss = 0;
        let count = 0;
        yield {
            stepNumber: step,
            entities: makeCells(null, -1, false),
            edges: [],
            description: `Epoch ${epoch + 1} of ${epochs}: visit every observed pair once.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { epoch: epoch + 1, epochs, pairIndex: -1, auc: auc() },
        };
        step += 1;

        for (let index = 0; index < pairs.length; index += 1) {
            const [user, positive] = pairs[index]!;
            let negative = Math.floor(rng() * items);
            let guard = 0;
            while ((positives.get(user)?.has(negative) ?? false) && guard < items) {
                negative = (negative + 1) % items;
                guard += 1;
            }
            yield {
                stepNumber: step,
                entities: makeCells([user, positive], negative, false),
                edges: [],
                description: `Pair ${index + 1}: user ${user} likes item ${positive}; sampled item ${negative} as the negative.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { epoch: epoch + 1, pairIndex: index, user, positive, negative },
            };
            step += 1;

            const diff = score(user, positive) - score(user, negative);
            const g = 1 - 1 / (1 + Math.exp(-diff));
            const loss = -Math.log(Math.max(1e-12, 1 / (1 + Math.exp(-diff))));
            sumLoss += loss;
            count += 1;
            lastLoss = loss;
            epochLoss = sumLoss;
            epochCount = count;

            yield {
                stepNumber: step,
                entities: makeCells([user, positive], negative, false),
                edges: [],
                description: `Score difference ${diff.toFixed(3)} gives gradient factor ${g.toFixed(3)} and loss ${loss.toFixed(3)}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { user, positive, negative, diff, gradient: g, loss, auc: auc() },
            };
            step += 1;

            const p = userFactors[user]!;
            const qi = itemFactors[positive]!;
            const qj = itemFactors[negative]!;
            for (let f = 0; f < factors; f += 1) {
                const pf = p[f] ?? 0;
                const qif = qi[f] ?? 0;
                const qjf = qj[f] ?? 0;
                p[f] = pf + learningRate * (g * (qif - qjf) - reg * pf);
                qi[f] = qif + learningRate * (g * pf - reg * qif);
                qj[f] = qjf + learningRate * (-g * pf - reg * qjf);
            }
            itemBias[positive] =
                (itemBias[positive] ?? 0) + learningRate * (g - reg * (itemBias[positive] ?? 0));
            itemBias[negative] =
                (itemBias[negative] ?? 0) + learningRate * (-g - reg * (itemBias[negative] ?? 0));

            yield {
                stepNumber: step,
                entities: makeCells([user, positive], negative, false),
                edges: [],
                description: `Updated user ${user}, item ${positive}, and item ${negative} by the regularized gradient step.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { user, positive, negative, learningRate, reg, auc: auc() },
            };
            step += 1;
        }
    }

    const finalAuc = auc();
    yield {
        stepNumber: step,
        entities: makeCells(null, -1, false),
        edges: [],
        description: `Ranking check: a positive pair outranks a random unseen item ${(finalAuc * 100).toFixed(1)}% of the time.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { auc: finalAuc, averageLoss: epochCount > 0 ? epochLoss / epochCount : lastLoss },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(null, -1, true),
        edges: [],
        description: `Done: BPR finished ${epochs} epoch(s) with ranking AUC ${finalAuc.toFixed(3)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            auc: finalAuc,
            userFactors: userFactors.map((row) => [...row]),
            itemFactors: itemFactors.map((row) => [...row]),
            itemBias: [...itemBias],
            users,
            items,
            factors,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Explicit ratings are rare, but clicks and purchases tell us what a user preferred. BPR turns that implicit feedback into pairwise comparisons: the user chose this item, so it should score above an item they ignored. Each comparison is a small logistic classification problem, and stochastic gradient descent nudges the user and item vectors until the chosen item wins.",
        invariants: [
            "Every training triple contains one observed positive and one item the user never interacted with.",
            "The pairwise loss is the negative log-sigmoid of the score difference plus an L2 penalty.",
            "Each factor update moves the positive item and the negative item in opposite directions by the same gradient factor.",
        ],
        correctness:
            "The gradient of the pairwise loss with respect to the score difference is sigmoid(difference) minus one, which is negative and shrinks as the positive item already wins. Applying it to the factor vectors increases the dot product with the positive item and decreases it with the negative one, so the ranking loss decreases monotonically for a small enough step. The regularization term keeps the factors bounded, and the final AUC counts exactly how often the learned order agrees with held-out positive versus unobserved pairs.",
        complexityRationale:
            "Each triple costs O(factors) to score and update, and one epoch visits every observed interaction once, so training is O(epochs * interactions * factors). Storing both factor tables and the item biases takes O((users + items) * factors) space. Computing the displayed score matrix costs O(users * items * factors).",
        uses: [
            "Recommending products, songs, or articles from implicit feedback",
            "Ranking candidate documents from click logs",
            "Cold-start item embeddings in e-commerce systems",
        ],
        references: [
            "Rendle, Freudenthaler, Gantner, and Schmidt-Thieme, BPR: Bayesian Personalized Ranking from Implicit Feedback, UAI 2009",
            "Koren, Bell, and Volinsky, Matrix Factorization Techniques for Recommender Systems, 2009",
        ],
        workedExample:
            "With two users and three items, suppose user 0 clicked items 0 and 1. The algorithm samples item 2 as a negative and finds that item 1 already scores above item 2, so the gradient factor is close to minus zero and the factors barely move. For user 1, whose positive item ties with the sampled negative, the gradient factor is about minus one half and the positive item's vector moves toward the user while the negative item's vector moves away.",
    },
    id: "bpr-matrix-factorization",
    name: "BPR Matrix Factorization",
    category: "ml-ai",
    complexity: { time: "O(epochs * pairs * factors)", space: "O((users + items) * factors)" },
    defaultInput: {
        interactions: [
            [0, 0],
            [0, 1],
            [1, 1],
            [1, 2],
            [2, 2],
            [2, 3],
            [3, 3],
            [3, 4],
        ],
        users: 4,
        items: 5,
        factors: 2,
        epochs: 3,
        learningRate: 0.05,
        reg: 0.01,
        seed: 42,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the user and item factors with small seeded random values",
        "for each training epoch",
        "for each observed user-item pair sample a negative item the user did not interact with",
        "compute x = score(user, positive) - score(user, negative) and the descent factor g = 1 - sigmoid(x)",
        "update the factors and biases by the gradient step with L2 regularization",
        "measure how often a positive pair outranks an unseen item pair",
        "done: report the final ranking AUC and the factor tables",
    ],
};

export default module;
