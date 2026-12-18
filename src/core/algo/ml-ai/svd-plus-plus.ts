/**
 * svd-plus-plus.ts - SVD++ Recommender with Implicit Feedback
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SVD++ predicts a rating from a global mean, user and item biases, and a
 * latent dot product. Its twist is an implicit-feedback term: the set of items
 * a user interacted with is compressed into an extra factor vector that is
 * added to the user factor. Two users with the same explicit ratings but
 * different browsing histories therefore get different predictions.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(epochs * ratings * (d + |N(u)|)) for dimension d
 *   Space: O((users + items) * d) for the factors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is users by items, each cell showing the current prediction.
 *   - Observed ratings are visited, the rating being processed is active.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SvdppInput {
    users?: number;
    items?: number;
    ratings?: Array<[number, number, number]>;
    epochs?: number;
    learningRate?: number;
    regularization?: number;
    seed?: number;
}

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function mulberry32(seed: number) {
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
    return a.reduce((sum, value, index) => sum + value * (b[index] ?? 0), 0);
}

function makeCells(
    users: number,
    items: number,
    observed: Set<string>,
    current: [number, number] | null,
    predict: (user: number, item: number) => number,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let user = 0; user < users; user += 1) {
        for (let item = 0; item < items; item += 1) {
            let state: EntityState = observed.has(`${user}-${item}`) ? "visited" : "idle";
            if (current && current[0] === user) {
                state = current[1] === item ? "active" : "comparing";
            }
            cells.push({
                id: `cell-${user}-${item}`,
                type: "cell",
                label: predict(user, item).toFixed(2),
                value: predict(user, item),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: user, col: item, observed: observed.has(`${user}-${item}`) },
            });
        }
    }
    return cells;
}

/** The SVD++ generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SvdppInput | null) ?? {};
    const users = Math.max(1, typeof task.users === "number" ? Math.floor(task.users) : 4);
    const items = Math.max(1, typeof task.items === "number" ? Math.floor(task.items) : 4);
    const ratings: Array<[number, number, number]> = task.ratings ?? [
        [0, 0, 5],
        [0, 1, 4],
        [0, 2, 3],
        [1, 1, 5],
        [1, 2, 2],
        [1, 3, 4],
        [2, 0, 3],
        [2, 2, 4],
        [2, 3, 5],
        [3, 0, 4],
        [3, 1, 3],
        [3, 3, 2],
    ];
    const epochs = Math.min(
        100,
        Math.max(1, typeof task.epochs === "number" ? Math.floor(task.epochs) : 2),
    );
    const learningRate = typeof task.learningRate === "number" ? task.learningRate : 0.02;
    const regularization = typeof task.regularization === "number" ? task.regularization : 0.02;
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 13;
    const random = mulberry32(seed);
    const dimension = 2;

    const observed = new Set(ratings.map(([user, item]) => `${user}-${item}`));
    const implicit: number[][] = Array.from({ length: users }, () => []);
    for (const [user, item] of ratings) {
        if (user < users && item < items && !implicit[user]!.includes(item)) {
            implicit[user]!.push(item);
        }
    }
    const mu =
        ratings.length === 0
            ? 0
            : ratings.reduce((sum, entry) => sum + entry[2], 0) / ratings.length;
    const bu = new Array<number>(users).fill(0);
    const bi = new Array<number>(items).fill(0);
    const p: number[][] = Array.from({ length: users }, () =>
        Array.from({ length: dimension }, () => (random() * 2 - 1) * 0.1),
    );
    const q: number[][] = Array.from({ length: items }, () =>
        Array.from({ length: dimension }, () => (random() * 2 - 1) * 0.1),
    );
    const y: number[][] = Array.from({ length: items }, () =>
        Array.from({ length: dimension }, () => (random() * 2 - 1) * 0.1),
    );

    const implicitVector = (user: number): number[] => {
        const members = implicit[user] ?? [];
        const norm = members.length === 0 ? 0 : 1 / Math.sqrt(members.length);
        return Array.from(
            { length: dimension },
            (_unused, d) => members.reduce((sum, item) => sum + (y[item]?.[d] ?? 0), 0) * norm,
        );
    };
    const predict = (user: number, item: number): number => {
        const extra = implicitVector(user);
        const combined = (p[user] ?? []).map((value, d) => value + (extra[d] ?? 0));
        return mu + (bu[user] ?? 0) + (bi[item] ?? 0) + dot(q[item] ?? [], combined);
    };
    const rmse = (): number => {
        if (ratings.length === 0) {
            return 0;
        }
        const total = ratings.reduce(
            (sum, [user, item, value]) => sum + (value - predict(user, item)) ** 2,
            0,
        );
        return Math.sqrt(total / ratings.length);
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(users, items, observed, null, predict),
        edges: [],
        description: `Initialize with global mean ${mu.toFixed(3)}, zero biases, and seeded factors (seed ${seed}).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { mu, seed, epochs, learningRate, regularization, rmse: rmse() },
    };
    step += 1;

    for (let epoch = 0; epoch < epochs; epoch += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(users, items, observed, null, predict),
            edges: [],
            description: `Epoch ${epoch + 1} of ${epochs}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { epoch, mu, rmse: rmse() },
        };
        step += 1;

        for (const [user, item, value] of ratings) {
            if (user >= users || item >= items) {
                continue;
            }
            yield {
                stepNumber: step,
                entities: makeCells(users, items, observed, [user, item], predict),
                edges: [],
                description: `Rating ${value} by user ${user} on item ${item}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { epoch, user, item, value, mu },
            };
            step += 1;

            const extra = implicitVector(user);
            yield {
                stepNumber: step,
                entities: makeCells(users, items, observed, [user, item], predict),
                edges: [],
                description: `Implicit term from ${implicit[user]!.length} item(s): [${extra.map((entry) => entry.toFixed(3)).join(", ")}].`,
                codeLineNumber: 3,
                layout: "grid",
                meta: {
                    epoch,
                    user,
                    item,
                    implicitPart: extra,
                    implicitCount: implicit[user]!.length,
                },
            };
            step += 1;

            const prediction = predict(user, item);
            yield {
                stepNumber: step,
                entities: makeCells(users, items, observed, [user, item], predict),
                edges: [],
                description: `Prediction ${prediction.toFixed(3)} = ${mu.toFixed(3)} + ${bu[user]!.toFixed(3)} + ${bi[item]!.toFixed(3)} + factor term.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: {
                    epoch,
                    user,
                    item,
                    value,
                    mu,
                    bu: bu[user],
                    bi: bi[item],
                    p: [...(p[user] ?? [])],
                    q: [...(q[item] ?? [])],
                    implicitPart: extra,
                    prediction,
                },
            };
            step += 1;

            const error = value - prediction;
            yield {
                stepNumber: step,
                entities: makeCells(users, items, observed, [user, item], predict),
                edges: [],
                description: `Error ${error.toFixed(3)} for this rating.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { epoch, user, item, error, prediction, value },
            };
            step += 1;

            const pOld = [...(p[user] ?? [])];
            const qOld = [...(q[item] ?? [])];
            bu[user] = bu[user]! + learningRate * (error - regularization * bu[user]!);
            bi[item] = bi[item]! + learningRate * (error - regularization * bi[item]!);
            p[user] = pOld.map(
                (entry, d) =>
                    entry + learningRate * (error * (qOld[d] ?? 0) - regularization * entry),
            );
            q[item] = qOld.map(
                (entry, d) =>
                    entry +
                    learningRate * (error * (pOld[d]! + (extra[d] ?? 0)) - regularization * entry),
            );
            const norm = implicit[user]!.length === 0 ? 0 : 1 / Math.sqrt(implicit[user]!.length);
            for (const implicitItem of implicit[user]!) {
                const row = y[implicitItem]!;
                for (let d = 0; d < dimension; d += 1) {
                    row[d] =
                        row[d]! +
                        learningRate * (error * norm * (qOld[d] ?? 0) - regularization * row[d]!);
                }
            }
            yield {
                stepNumber: step,
                entities: makeCells(users, items, observed, [user, item], predict),
                edges: [],
                description: `Gradient step: user bias ${bu[user]!.toFixed(3)}, item bias ${bi[item]!.toFixed(3)}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { epoch, user, item, bu: bu[user], bi: bi[item], rmse: rmse() },
            };
            step += 1;
        }

        yield {
            stepNumber: step,
            entities: makeCells(users, items, observed, null, predict),
            edges: [],
            description: `End of epoch ${epoch + 1}: training RMSE ${rmse().toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { epoch, rmse: rmse() },
        };
        step += 1;
    }

    const predictions = Array.from({ length: users }, (_unused, user) =>
        Array.from({ length: items }, (_item, item) => Number(predict(user, item).toFixed(6))),
    );
    yield {
        stepNumber: step,
        entities: makeCells(users, items, observed, null, predict),
        edges: [],
        description: `Done: predicted rating matrix ${predictions.map((row) => `[${row.join(", ")}]`).join(" ")}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { predictions, rmse: Number(rmse().toFixed(6)), mu },
    };
}

/** The SVD++ module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Explicit ratings are sparse, but behavior is not: a user who watched ten science fiction films has revealed something even if they rated only two. SVD++ folds that history into the user representation. Each implicit item contributes a learned vector, the vectors are averaged with a square-root normalization, and the result is added to the explicit user factor before the item factor is applied.",
        invariants: [
            "The prediction is the global mean plus a user bias, an item bias, and one latent dot product.",
            "The implicit term depends only on the items in the user's interaction set and their learned factors.",
            "Every gradient step shrinks the touched parameters toward zero through the regularization term.",
        ],
        correctness:
            "For fixed implicit factors the prediction is linear in the biases and the explicit factors, so the squared error is convex in those parameters and the stochastic gradient step decreases it for a small enough learning rate. The implicit factors enter through a fixed normalization, so the same argument applies to them with the item factor held fixed. Alternating these steps is the standard SVD++ training scheme, and the training RMSE is the square root of the mean squared residual.",
        complexityRationale:
            "A rating touches its user bias, item bias, two d-dimensional factors, and the d-dimensional factors of every implicit item, so one update costs O(d + |N(u)|). Over epochs times ratings this is O(epochs * ratings * (d + |N(u)|)). The factor tables hold O((users + items) * d) numbers.",
        uses: [
            "Movie and product recommendation with implicit signals",
            "Blending explicit ratings with click or view history",
            "A strong baseline for matrix-factorization competitions",
        ],
        references: [
            "Koren, Factorization Meets the Neighborhood: a Multifaceted Collaborative Filtering Model, KDD 2008",
            "Koren, Bell, and Volinsky, Matrix Factorization Techniques for Recommender Systems, IEEE Computer 2009",
        ],
        workedExample:
            "With global mean 3.75, user bias 0.2, item bias -0.1, item factor (0.5, 0.1), user factor (0.4, -0.2), and implicit term (0.1, 0.2), the combined user vector is (0.5, 0.0), the factor term is 0.25, and the prediction is 4.10.",
    },
    id: "svd-plus-plus",
    name: "SVD++ Recommender",
    category: "ml-ai",
    complexity: { time: "O(epochs * ratings * (d + |N(u)|))", space: "O((users + items) * d)" },
    defaultInput: {
        users: 4,
        items: 4,
        ratings: [
            [0, 0, 5],
            [0, 1, 4],
            [0, 2, 3],
            [1, 1, 5],
            [1, 2, 2],
            [1, 3, 4],
            [2, 0, 3],
            [2, 2, 4],
            [2, 3, 5],
            [3, 0, 4],
            [3, 1, 3],
            [3, 3, 2],
        ],
        epochs: 2,
        learningRate: 0.02,
        regularization: 0.02,
        seed: 13,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the global mean, biases, and latent factors",
        "for each training epoch and observed rating (user, item, value)",
        "sum the implicit item factors and predict the rating",
        "compute the prediction error and update biases and factors, tracking the running error",
        "done: report the predicted rating matrix",
    ],
};

export default module;
