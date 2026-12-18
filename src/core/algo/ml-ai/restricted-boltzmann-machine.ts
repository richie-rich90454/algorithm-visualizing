/**
 * restricted-boltzmann-machine.ts - Restricted Boltzmann Machine with CD-1
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An RBM is a two-layer energy-based model with visible and hidden binary
 * units and no connections inside a layer. Training with one-step contrastive
 * divergence samples the hidden layer from the data, reconstructs the visible
 * layer from that sample, and then samples the hidden layer again from the
 * reconstruction. The weight update pushes the data statistics and the model
 * statistics apart, which lowers the reconstruction error over time.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(epochs * n * V * H) for n examples, V visible, H hidden
 *   Space: O(V * H) for the weights plus O(V + H) for the biases
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Row 0 shows the visible units, row 1 the sampled hidden units.
 *   - Row 2 shows the reconstruction of the visible layer.
 *   - The active row is highlighted; meta carries weights and error.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Logistic function. */
function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

/** Small deterministic initial weight for visible unit i and hidden unit j. */
function initWeight(i: number, j: number): number {
    return (((i * 7 + j * 3 + 1) % 11) - 5) / 50;
}

/** Draw a grid of visible, hidden, and reconstructed bits. */
function makeCells(
    visible: number[],
    hidden: number[],
    reconstruction: number[],
    currentRow: number,
    probabilities: number[],
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const rows = [visible, hidden, reconstruction];
    rows.forEach((bits, row) => {
        bits.forEach((bit, col) => {
            let state: EntityState = bit === 1 ? "active" : "idle";
            if (row === currentRow) {
                state = "comparing";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: String(bit),
                value: bit,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    bit,
                    probability: Number((probabilities[row * 100 + col] ?? 0).toFixed(4)),
                },
            });
        });
    });
    return cells;
}

/** Pack probabilities into a flat lookup indexed by row times 100 plus column. */
function packProbabilities(rows: number[][]): number[] {
    const flat: number[] = [];
    rows.forEach((row, r) => {
        row.forEach((value, c) => {
            flat[r * 100 + c] = value;
        });
    });
    return flat;
}

/** The RBM generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            data?: number[][];
            hidden?: number;
            epochs?: number;
            lr?: number;
            seed?: number;
        } | null) ?? {};
    const raw =
        Array.isArray(task.data) && task.data.length > 0
            ? task.data
            : [
                  [1, 0, 1, 1],
                  [0, 1, 1, 0],
                  [1, 1, 0, 0],
                  [0, 0, 1, 1],
              ];
    const data = raw.map((row) => row.map((value) => (Number(value) >= 0.5 ? 1 : 0)));
    const V = data[0]?.length ?? 1;
    const H = Math.min(64, Math.max(1, Math.floor(Number(task.hidden ?? 3)) || 3));
    const epochs = Math.min(50, Math.max(1, Math.floor(Number(task.epochs ?? 2)) || 2));
    const lr = Number.isFinite(Number(task.lr)) ? Math.max(1e-6, Number(task.lr)) : 0.1;
    const seed = Math.floor(Number(task.seed ?? 7)) || 7;
    const rng = makeRng(seed);

    const w: number[][] = [];
    for (let i = 0; i < V; i += 1) {
        const row: number[] = [];
        for (let j = 0; j < H; j += 1) {
            row.push(initWeight(i, j));
        }
        w.push(row);
    }
    const a: number[] = new Array(V).fill(0);
    const b: number[] = new Array(H).fill(0);

    const flattenW = (): number[] => w.flat();
    let step = 0;
    let updates = 0;

    const firstVisible = data[0] ?? new Array(V).fill(0);
    yield {
        stepNumber: step,
        entities: makeCells(
            firstVisible,
            new Array(H).fill(0),
            new Array(V).fill(0),
            -1,
            packProbabilities([firstVisible, new Array(H).fill(0), new Array(V).fill(0)]),
        ),
        edges: [],
        description: `Initialize ${V} visible and ${H} hidden units with small weights and learning rate ${lr}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: {
            rows: 3,
            cols: Math.max(V, H),
            epoch: 0,
            example: 0,
            weights: flattenW(),
            biasesVisible: [...a],
            biasesHidden: [...b],
            reconstructionError: 0,
            updates,
        },
    };
    step += 1;

    for (let epoch = 0; epoch < epochs; epoch += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(
                firstVisible,
                new Array(H).fill(0),
                new Array(V).fill(0),
                -1,
                packProbabilities([firstVisible, new Array(H).fill(0), new Array(V).fill(0)]),
            ),
            edges: [],
            description: `Epoch ${epoch + 1} of ${epochs}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: {
                rows: 3,
                cols: Math.max(V, H),
                epoch,
                example: -1,
                weights: flattenW(),
                biasesVisible: [...a],
                biasesHidden: [...b],
                reconstructionError: 0,
                updates,
            },
        };
        step += 1;

        for (let e = 0; e < data.length; e += 1) {
            const v = data[e] as number[];
            const zeroHidden = new Array(H).fill(0);
            const zeroVisible = new Array(V).fill(0);

            yield {
                stepNumber: step,
                entities: makeCells(
                    v,
                    zeroHidden,
                    zeroVisible,
                    0,
                    packProbabilities([v, zeroHidden, zeroVisible]),
                ),
                edges: [],
                description: `Clamp example ${e + 1} on the visible layer: [${v.join(", ")}].`,
                codeLineNumber: 2,
                layout: "grid",
                meta: {
                    rows: 3,
                    cols: Math.max(V, H),
                    epoch,
                    example: e,
                    weights: flattenW(),
                    biasesVisible: [...a],
                    biasesHidden: [...b],
                    reconstructionError: 0,
                    updates,
                },
            };
            step += 1;

            const ph: number[] = [];
            const h: number[] = [];
            for (let j = 0; j < H; j += 1) {
                let z = b[j] ?? 0;
                for (let i = 0; i < V; i += 1) {
                    z += (v[i] ?? 0) * (w[i]?.[j] ?? 0);
                }
                const p = sigmoid(z);
                ph.push(p);
                h.push(rng() < p ? 1 : 0);
            }

            yield {
                stepNumber: step,
                entities: makeCells(v, h, zeroVisible, 1, packProbabilities([v, ph, zeroVisible])),
                edges: [],
                description: `Sample hidden units from the data: [${h.join(", ")}].`,
                codeLineNumber: 3,
                layout: "grid",
                meta: {
                    rows: 3,
                    cols: Math.max(V, H),
                    epoch,
                    example: e,
                    weights: flattenW(),
                    biasesVisible: [...a],
                    biasesHidden: [...b],
                    reconstructionError: 0,
                    updates,
                },
            };
            step += 1;

            const pv: number[] = [];
            const v2: number[] = [];
            for (let i = 0; i < V; i += 1) {
                let z = a[i] ?? 0;
                for (let j = 0; j < H; j += 1) {
                    z += (h[j] ?? 0) * (w[i]?.[j] ?? 0);
                }
                const p = sigmoid(z);
                pv.push(p);
                v2.push(rng() < p ? 1 : 0);
            }

            yield {
                stepNumber: step,
                entities: makeCells(v, h, v2, 2, packProbabilities([v, h, pv])),
                edges: [],
                description: `Reconstruct the visible layer: [${v2.join(", ")}].`,
                codeLineNumber: 4,
                layout: "grid",
                meta: {
                    rows: 3,
                    cols: Math.max(V, H),
                    epoch,
                    example: e,
                    weights: flattenW(),
                    biasesVisible: [...a],
                    biasesHidden: [...b],
                    reconstructionError: 0,
                    updates,
                },
            };
            step += 1;

            const ph2: number[] = [];
            const h2: number[] = [];
            for (let j = 0; j < H; j += 1) {
                let z = b[j] ?? 0;
                for (let i = 0; i < V; i += 1) {
                    z += (v2[i] ?? 0) * (w[i]?.[j] ?? 0);
                }
                const p = sigmoid(z);
                ph2.push(p);
                h2.push(rng() < p ? 1 : 0);
            }

            yield {
                stepNumber: step,
                entities: makeCells(v, h2, v2, 1, packProbabilities([v, ph2, v2])),
                edges: [],
                description: `Sample hidden units again from the reconstruction: [${h2.join(", ")}].`,
                codeLineNumber: 5,
                layout: "grid",
                meta: {
                    rows: 3,
                    cols: Math.max(V, H),
                    epoch,
                    example: e,
                    weights: flattenW(),
                    biasesVisible: [...a],
                    biasesHidden: [...b],
                    reconstructionError: 0,
                    updates,
                },
            };
            step += 1;

            for (let i = 0; i < V; i += 1) {
                for (let j = 0; j < H; j += 1) {
                    w[i]![j] =
                        (w[i]?.[j] ?? 0) +
                        lr * ((v[i] ?? 0) * (h[j] ?? 0) - (v2[i] ?? 0) * (h2[j] ?? 0));
                }
                a[i] = (a[i] ?? 0) + lr * ((v[i] ?? 0) - (v2[i] ?? 0));
            }
            for (let j = 0; j < H; j += 1) {
                b[j] = (b[j] ?? 0) + lr * ((h[j] ?? 0) - (h2[j] ?? 0));
            }
            updates += 1;

            const mismatch = v.reduce((sum, bit, i) => sum + (bit !== (v2[i] ?? 0) ? 1 : 0), 0) / V;

            yield {
                stepNumber: step,
                entities: makeCells(v, h2, v2, 2, packProbabilities([v, h2, pv])),
                edges: [],
                description: `Update weights and biases; reconstruction error is ${mismatch.toFixed(4)}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: {
                    rows: 3,
                    cols: Math.max(V, H),
                    epoch,
                    example: e,
                    weights: flattenW(),
                    biasesVisible: [...a],
                    biasesHidden: [...b],
                    reconstructionError: mismatch,
                    updates,
                },
            };
            step += 1;
        }
    }

    const lastVisible = data[data.length - 1] ?? new Array(V).fill(0);
    yield {
        stepNumber: step,
        entities: makeCells(
            lastVisible,
            new Array(H).fill(0),
            lastVisible,
            -1,
            packProbabilities([lastVisible, new Array(H).fill(0), lastVisible]),
        ),
        edges: [],
        description: `Finished ${updates} contrastive-divergence updates over ${epochs} epochs.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            rows: 3,
            cols: Math.max(V, H),
            epoch: epochs,
            example: -1,
            weights: flattenW(),
            biasesVisible: [...a],
            biasesHidden: [...b],
            reconstructionError: 0,
            updates,
            converged: true,
        },
    };
}

/** The restricted Boltzmann machine module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of an RBM as a committee of switches. Visible switches describe the data and hidden switches describe features. Given the visible layer, each hidden switch turns on with a probability from its bias plus the votes of the visible units. Running that in reverse gives a reconstruction, and comparing the two phases tells the weights how to change so the model's dream looks more like the data.",
        invariants: [
            "There are no connections within the visible layer or within the hidden layer.",
            "Each hidden unit's probability depends only on the visible bits and the weights.",
            "The weight update uses the difference between data statistics and model statistics.",
        ],
        correctness:
            "The RBM defines an energy over visible and hidden configurations, and its gradient of the log-likelihood is the difference between the expected outer product under the data and under the model. One-step contrastive divergence replaces the model expectation with a short Gibbs chain started at the data, which is a biased but low-variance estimator that moves the parameters in the correct direction. Conditional independence inside each layer makes the Gibbs sampling steps exact block updates.",
        complexityRationale:
            "Each Gibbs step multiplies a V by H weight matrix, so one example costs O(V H), and the full run is O(epochs n V H). The weights dominate storage at O(V H).",
        uses: [
            "Feature learning for collaborative filtering",
            "Building blocks for deep belief networks",
            "Dimensionality reduction on binary data",
        ],
        references: [
            "Hinton, Training Products of Experts by Minimizing Contrastive Divergence, 2002",
            "Fischer and Igel, Training Restricted Boltzmann Machines: An Introduction, 2014",
        ],
        workedExample:
            "With visible bits (1, 0) and one hidden unit whose bias is zero and whose weights are (0.5, -0.5), the hidden pre-activation is 0.5, so the hidden unit turns on with probability 0.62. Reconstructing from that hidden state gives visible probabilities near (0.62, 0.38), and the weight update compares these reconstructed statistics against the original bits.",
    },
    id: "restricted-boltzmann-machine",
    name: "Restricted Boltzmann Machine",
    category: "ml-ai",
    complexity: { time: "O(epochs * n * V * H)", space: "O(V * H)" },
    defaultInput: {
        data: [
            [1, 0, 1, 1],
            [0, 1, 1, 0],
            [1, 1, 0, 0],
            [0, 0, 1, 1],
        ],
        hidden: 3,
        epochs: 2,
        lr: 0.1,
        seed: 7,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the weights and biases to small values",
        "for each training epoch",
        "for each training example v",
        "sample hidden units h from sigmoid of the visible input",
        "reconstruct visible units v' from h",
        "sample h' again and update weights and biases toward data minus reconstruction",
        "done: report the average reconstruction error",
    ],
};

export default module;
