/**
 * neural-collaborative-filtering.ts - Neural Collaborative Filtering (NeuMF)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Neural Collaborative Filtering replaces the plain inner product of matrix
 * factorization with a learned interaction function. It runs two branches in
 * parallel: a generalized matrix factorization (GMF) branch that multiplies
 * user and item embeddings elementwise, and a multilayer perceptron branch that
 * concatenates the same embeddings and passes them through a ReLU hidden layer.
 * The two scores are summed and squashed by a sigmoid into a ranking score.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(I * (d + h)) to score I items with embedding width d and hidden h
 *   Space: O(I * h) for the per-item hidden activations
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A grid with one row per candidate item.
 *   - Columns are the GMF score, the three hidden units, the MLP score, and the
 *     fused score; cells fill in as each stage is evaluated.
 *   - The current item row is active and scored rows become sorted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Item {
    label: string;
    embedding: [number, number];
}

interface NcfInput {
    userEmbedding: [number, number];
    items: Item[];
    gmfWeights: [number, number];
    W1: number[][];
    b1: number[];
    w2: number[];
}

const COLUMNS = ["GMF", "h1", "h2", "h3", "MLP", "fused"];

function sigmoid(x: number): number {
    return 1 / (1 + Math.exp(-x));
}

/** Build the grid of stage values for every item. */
function makeCells(
    rows: Array<Array<number | null>>,
    current: number,
    labels: string[],
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < rows.length; row += 1) {
        for (let col = 0; col < COLUMNS.length; col += 1) {
            const value = rows[row]![col] ?? null;
            let state: EntityState = "idle";
            if (row < current) state = "sorted";
            if (row === current) state = col === COLUMNS.length - 1 ? "highlight" : "active";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value === null ? "-" : `${COLUMNS[col]} ${value.toFixed(3)}`,
                value: value ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, item: labels[row] ?? "" },
            });
        }
    }
    return entities;
}

/** The NeuMF generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<NcfInput> | null) ?? {};
    const rawUser = task.userEmbedding;
    const user: [number, number] =
        Array.isArray(rawUser) && rawUser.length >= 2
            ? [Number(rawUser[0]) || 0, Number(rawUser[1]) || 0]
            : [0.8, -0.4];
    const items: Item[] = task.items ?? [
        { label: "A", embedding: [0.9, 0.2] },
        { label: "B", embedding: [-0.3, 0.8] },
        { label: "C", embedding: [0.4, -0.7] },
        { label: "D", embedding: [0.1, 0.1] },
    ];
    const gmfWeights: [number, number] = task.gmfWeights ?? [0.5, -0.25];
    const W1: number[][] = task.W1 ?? [
        [0.3, -0.2, 0.5, 0.1],
        [-0.4, 0.6, 0.2, -0.3],
        [0.2, 0.1, -0.5, 0.4],
    ];
    const b1: number[] = task.b1 ?? [0.05, -0.1, 0.0];
    const w2: number[] = task.w2 ?? [0.7, -0.5, 0.3];
    const labels = items.map((item) => item.label);
    const rows: Array<Array<number | null>> = items.map(() => COLUMNS.map(() => null));
    const scores: number[] = [];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(rows, -1, labels),
        edges: [],
        description: `Read the user embedding (${user[0]}, ${user[1]}) and ${items.length} candidate items.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: items.length, cols: COLUMNS.length, columns: COLUMNS, scores: [] },
    };
    step += 1;

    for (let index = 0; index < items.length; index += 1) {
        const item = items[index]!;
        const [q0, q1] = item.embedding;
        yield {
            stepNumber: step,
            entities: makeCells(rows, index, labels),
            edges: [],
            description: `Score item ${item.label} with embedding (${q0}, ${q1}).`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { rows: items.length, cols: COLUMNS.length, item: index, scores: [...scores] },
        };
        step += 1;

        const gmf = user[0] * q0 * gmfWeights[0] + user[1] * q1 * gmfWeights[1];
        rows[index]![0] = gmf;
        yield {
            stepNumber: step,
            entities: makeCells(rows, index, labels),
            edges: [],
            description: `GMF score = (${(user[0] * q0).toFixed(3)}) * ${gmfWeights[0]} + (${(user[1] * q1).toFixed(3)}) * ${gmfWeights[1]} = ${gmf.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: {
                rows: items.length,
                cols: COLUMNS.length,
                item: index,
                gmf,
                scores: [...scores],
            },
        };
        step += 1;

        const z = [user[0], user[1], q0, q1];
        const hidden = W1.map((row, r) =>
            Math.max(0, row.reduce((acc, weight, c) => acc + weight * z[c]!, 0) + (b1[r] ?? 0)),
        );
        for (let r = 0; r < hidden.length; r += 1) rows[index]![1 + r] = hidden[r]!;
        yield {
            stepNumber: step,
            entities: makeCells(rows, index, labels),
            edges: [],
            description: `Hidden ReLU layer = [${hidden.map((value) => value.toFixed(3)).join(", ")}].`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                rows: items.length,
                cols: COLUMNS.length,
                item: index,
                hidden,
                scores: [...scores],
            },
        };
        step += 1;

        const mlp = hidden.reduce((acc, value, r) => acc + value * w2[r]!, 0);
        const fused = sigmoid(gmf + mlp);
        rows[index]![4] = mlp;
        rows[index]![5] = fused;
        scores.push(fused);
        yield {
            stepNumber: step,
            entities: makeCells(rows, index, labels),
            edges: [],
            description: `MLP score ${mlp.toFixed(4)}; fused = sigmoid(GMF + MLP) = ${fused.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: {
                rows: items.length,
                cols: COLUMNS.length,
                item: index,
                mlp,
                fused,
                scores: [...scores],
            },
        };
        step += 1;
    }

    const ranking = scores
        .map((score, index) => ({ score, label: labels[index] ?? String(index) }))
        .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
    yield {
        stepNumber: step,
        entities: makeCells(rows, items.length, labels),
        edges: [],
        description: `Ranked items: ${ranking.map((entry) => `${entry.label} (${entry.score.toFixed(3)})`).join(", ")}; top item ${ranking[0]?.label}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            rows: items.length,
            cols: COLUMNS.length,
            scores,
            ranking: ranking.map((entry) => entry.label),
            topItem: ranking[0]?.label ?? "",
        },
    };
}

/** The NeuMF module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A dot product forces user-item affinity to be linear in the embeddings. NeuMF keeps that cheap linear branch but adds a small neural branch that can bend the interaction: the same embeddings are concatenated and passed through a ReLU layer, and the two scores are added before a sigmoid. The fused score is what ranks the items.",
        invariants: [
            "Every hidden unit is the ReLU of an affine function of the concatenated embeddings.",
            "The fused score lies in (0, 1) because it is a sigmoid.",
            "Ranking is by fused score in decreasing order, with ties broken by label.",
        ],
        correctness:
            "The forward pass evaluates the NeuMF definition directly: GMF is the weighted elementwise product, the MLP is one ReLU layer followed by a linear output, and the sigmoid of their sum is the predicted interaction probability. Sorting these probabilities yields the ranking.",
        complexityRationale:
            "Scoring one item costs O(d) for the GMF branch and O(h * d) for the hidden layer, so I items cost O(I * (d + h * d)). Storing the grid of stage values is O(I * (h + 3)) space.",
        uses: [
            "Implicit-feedback recommendation from clicks and purchases",
            "Ranking candidates in retrieval and advertising pipelines",
            "Any setting that needs a learned user-item interaction instead of a dot product",
        ],
        references: [
            "He, Liao, Zhang, Nie, Hu, and Chua, Neural Collaborative Filtering, 2017",
            "Rendle et al., BPR: Bayesian Personalized Ranking from Implicit Feedback, 2009",
        ],
        workedExample:
            "For a user embedding (0.8, -0.4) and an item embedding (0.9, 0.2), the GMF elementwise product is (0.72, -0.08). Weighting by (0.5, -0.25) gives 0.38. The concatenated vector feeds the hidden layer, and the sigmoid of GMF plus MLP produces the fused score used for ranking.",
    },
    id: "neural-collaborative-filtering",
    name: "Neural Collaborative Filtering",
    category: "ml-ai",
    complexity: { time: "O(I * h * d)", space: "O(I * h)" },
    defaultInput: {
        userEmbedding: [0.8, -0.4],
        items: [
            { label: "A", embedding: [0.9, 0.2] },
            { label: "B", embedding: [-0.3, 0.8] },
            { label: "C", embedding: [0.4, -0.7] },
            { label: "D", embedding: [0.1, 0.1] },
        ],
        gmfWeights: [0.5, -0.25],
        W1: [
            [0.3, -0.2, 0.5, 0.1],
            [-0.4, 0.6, 0.2, -0.3],
            [0.2, 0.1, -0.5, 0.4],
        ],
        b1: [0.05, -0.1, 0.0],
        w2: [0.7, -0.5, 0.3],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the user embedding, item embeddings, and the MLP weights",
        "for each candidate item",
        "  GMF score = weighted elementwise product of user and item embeddings",
        "  concatenate user and item embeddings and apply a ReLU hidden layer",
        "  fuse the GMF and MLP scores through a sigmoid",
        "rank the items by fused score and report the top item",
    ],
};

export default module;
