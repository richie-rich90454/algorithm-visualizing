/**
 * tensor-parallel-mlp.ts - Tensor Parallelism for a Two-Layer MLP
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Tensor parallelism splits one layer's weight matrix across devices instead
 * of splitting the model by layers. The first linear layer is column-parallel:
 * each rank owns a slice of the output columns, so every rank can compute its
 * slice from the replicated input with no communication. The activation is
 * local. The second linear layer is row-parallel: each rank owns the matching
 * slice of input rows, so each produces a partial output and a single
 * all-reduce sum combines them. The result is exactly the single-device MLP.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(b·d·h + b·h·o) arithmetic, halved per rank
 *   Space: O(d·h + h·o) weights, halved per rank, plus the replicated input
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Cells show the matrix or shard the current stage produces.
 *   - The active shard is yellow, completed shards are green.
 *   - The metadata carries every intermediate matrix as nested arrays.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

const X: Matrix = [
    [1, 2, 3, 4],
    [0, 1, 0, 1],
];
const W1: Matrix = [
    [1, 0, 1, 0],
    [0, 1, 0, 1],
    [1, 1, 0, 0],
    [0, 0, 1, 1],
];
const B1 = [1, 2, 0, -1];
const W2: Matrix = [
    [1, 0],
    [0, 1],
    [1, 1],
    [0, 1],
];
const B2 = [0.5, -0.5];
const RANKS = 2;

/** Matrix product. */
function matmul(a: Matrix, b: Matrix): Matrix {
    const rows = a.length;
    const inner = b.length;
    const cols = b[0]?.length ?? 0;
    const out: Matrix = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    for (let i = 0; i < rows; i += 1) {
        for (let k = 0; k < inner; k += 1) {
            const factor = a[i]?.[k] ?? 0;
            for (let j = 0; j < cols; j += 1) {
                out[i]![j] = (out[i]![j] ?? 0) + factor * (b[k]?.[j] ?? 0);
            }
        }
    }
    return out;
}

function addBias(m: Matrix, bias: number[]): Matrix {
    return m.map((row, i) => row.map((value, j) => value + (bias[j] ?? 0)));
}

function relu(m: Matrix): Matrix {
    return m.map((row) => row.map((value) => Math.max(0, value)));
}

function addMatrices(a: Matrix, b: Matrix): Matrix {
    return a.map((row, i) => row.map((value, j) => value + (b[i]?.[j] ?? 0)));
}

function format(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** Cells for one matrix, tagged so ids stay unique within a frame. */
function matrixCells(tag: string, m: Matrix, rank: number, state: EntityState): VisualEntity[] {
    const cells: VisualEntity[] = [];
    m.forEach((row, i) => {
        row.forEach((value, j) => {
            cells.push({
                id: `cell-${tag}-${i}-${j}`,
                type: "cell",
                label: format(value),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col: j, rank, tag },
            });
        });
    });
    return cells;
}

/** Vertical concatenation of several tagged matrices. */
function stack(entries: Array<{ tag: string; m: Matrix; rank: number; state: EntityState }>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    let offset = 0;
    for (const entry of entries) {
        entry.m.forEach((row, i) => {
            row.forEach((value, j) => {
                cells.push({
                    id: `cell-${entry.tag}-${i}-${j}`,
                    type: "cell",
                    label: format(value),
                    value,
                    state: entry.state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: offset + i, col: j, rank: entry.rank, tag: entry.tag },
                });
            });
        });
        offset += entry.m.length;
    }
    return cells;
}

/** The tensor-parallel MLP generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { ranks?: number } | null) ?? {};
    const ranks = Math.max(1, Math.min(2, Math.floor(Number(task.ranks ?? RANKS))));
    const shard = W1[0]!.length / ranks;

    const w1Shards: Matrix[] = [];
    const b1Shards: number[][] = [];
    const w2Shards: Matrix[] = [];
    for (let rank = 0; rank < ranks; rank += 1) {
        w1Shards.push(W1.map((row) => row.slice(rank * shard, (rank + 1) * shard)));
        b1Shards.push(B1.slice(rank * shard, (rank + 1) * shard));
        w2Shards.push(W2.slice(rank * shard, (rank + 1) * shard));
    }

    const yShards = w1Shards.map((shardMatrix, rank) => addBias(matmul(X, shardMatrix), b1Shards[rank]!));
    const aShards = yShards.map((matrix) => relu(matrix));
    const zShards = aShards.map((matrix, rank) => matmul(matrix, w2Shards[rank]!));
    const zCombined = zShards.reduce((sum, matrix) => addMatrices(sum, matrix), zShards[0]!.map((row) => row.map(() => 0)));
    const output = addBias(zCombined, B2);

    const shapes = {
        x: [X.length, X[0]!.length],
        w1: [W1.length, W1[0]!.length],
        y: [yShards[0]!.length, yShards[0]![0]!.length],
        w2: [W2.length, W2[0]!.length],
        output: [output.length, output[0]!.length],
    };
    const meta = {
        ranks,
        shapes,
        yShards,
        aShards,
        zShards,
        z: zCombined,
        output,
    };

    const frames: Array<{ line: number; description: string; entities: VisualEntity[]; extra: Record<string, unknown> }> = [
        {
            line: 0,
            description: `Replicate X on every rank and split W1 by columns into ${ranks} shard(s) of ${shard} column(s).`,
            entities: matrixCells("w1", W1, 0, "idle").map((cell) => ({
                ...cell,
                metadata: { ...cell.metadata, rank: Math.min(ranks - 1, Math.floor(Number(cell.metadata["col"]) / shard)) },
            })),
            extra: { stage: "split" },
        },
        {
            line: 1,
            description: "Every rank holds the same input batch X, so the column-parallel layer needs no communication.",
            entities: matrixCells("x", X, -1, "active"),
            extra: { stage: "replicate" },
        },
        {
            line: 2,
            description: "Each rank computes its column slice Y_r = X × W1_r + b1_r independently.",
            entities: stack(yShards.map((m, rank) => ({ tag: `y${rank}`, m, rank, state: "comparing" as EntityState }))),
            extra: { stage: "column-parallel" },
        },
        {
            line: 3,
            description: "Apply the activation locally: A_r = ReLU(Y_r). No rank needs another rank's values.",
            entities: stack(aShards.map((m, rank) => ({ tag: `a${rank}`, m, rank, state: "sorted" as EntityState }))),
            extra: { stage: "activation" },
        },
        {
            line: 4,
            description: "The row-parallel layer gives each rank a partial output Z_r = A_r × W2_r from the matching weight rows.",
            entities: stack(zShards.map((m, rank) => ({ tag: `z${rank}`, m, rank, state: "comparing" as EntityState }))),
            extra: { stage: "row-parallel" },
        },
        {
            line: 5,
            description: "One all-reduce sums the partial outputs: Z = Z_0 + Z_1.",
            entities: stack([
                ...zShards.map((m, rank) => ({ tag: `z${rank}`, m, rank, state: "idle" as EntityState })),
                { tag: "zsum", m: zCombined, rank: -1, state: "sorted" as EntityState },
            ]),
            extra: { stage: "all-reduce" },
        },
        {
            line: 6,
            description: "Add the output bias and return Z + b2.",
            entities: matrixCells("out", output, -1, "sorted"),
            extra: { stage: "output" },
        },
        {
            line: 7,
            description: "Done: the two-rank result equals a single-rank MLP forward pass.",
            entities: matrixCells("final", output, -1, "sorted"),
            extra: { stage: "done" },
        },
    ];

    for (let step = 0; step < frames.length; step += 1) {
        const frame = frames[step]!;
        yield {
            stepNumber: step,
            entities: frame.entities,
            edges: [],
            description: frame.description,
            codeLineNumber: frame.line,
            layout: "grid",
            meta: { ...meta, ...frame.extra },
        };
    }
}

/** The tensor-parallel MLP module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Pipeline parallelism splits layers across devices, but a single huge layer still has to fit somewhere. Tensor parallelism cuts the layer itself: the first linear layer is split by output columns, so each rank computes a slice of the activations from the same input, and the second is split by input rows, so each rank's slice of weights consumes exactly the slice it produced. Only one all-reduce is needed to sum the partial outputs.",
        invariants: [
            "Every rank starts from the same input batch.",
            "The concatenated column shards of W1 reconstruct W1.",
            "The sum of the partial outputs equals the single-device output before the bias.",
        ],
        correctness:
            "Write W1 = [W1_0 | W1_1] by columns and W2 = [W2_0; W2_1] by rows. Then X W1 = [Y_0 | Y_1] with Y_r = X W1_r, so ReLU applies shard-wise: A = [A_0 | A_1]. Finally A W2 = A_0 W2_0 + A_1 W2_1, which is exactly the all-reduced sum. Adding b2 gives the same result as the single-device forward pass.",
        complexityRationale:
            "The two matrix products dominate with O(b·d·h) and O(b·h·o) multiplications, split evenly across ranks. Each rank stores half the weights but the full input, so per-rank space is O(d·h/r + h·o/r + b·d). The all-reduce moves O(b·o) values.",
        uses: [
            "Training large transformer layers across GPUs",
            "Serving models whose weights do not fit on one device",
            "Combining tensor, pipeline, and data parallelism in one job",
        ],
        references: [
            "Shoeybi et al., Megatron-LM: Training Multi-Billion Parameter Language Models Using Model Parallelism, 2019",
            "Krizhevsky, One Weird Trick for Parallelizing Convolutional Neural Networks, 2014",
        ],
        workedExample:
            "With X = [[1,2,3,4],[0,1,0,1]], rank 0 computes Y_0 = [[5,7],[1,3]] and rank 1 computes Y_1 = [[5,5],[1,1]]. After the activation, the partial outputs are Z_0 = [[5,7],[1,3]] and Z_1 = [[5,10],[1,2]]. Their sum [[10,17],[2,5]] plus b2 = [0.5, -0.5] gives [[10.5, 16.5], [2.5, 4.5]], matching the single-device MLP.",
    },
    id: "tensor-parallel-mlp",
    name: "Tensor Parallel MLP",
    category: "parallel-distributed",
    complexity: { time: "O(b·d·h + b·h·o)", space: "O(d·h + h·o) sharded" },
    defaultInput: { ranks: RANKS },
    visualType: "grid",
    run,
    pseudocode: [
        "replicate the input batch on every rank and split W1 by columns",
        "for each rank r in parallel",
        "  Y_r ← X × W1_r + b1_r",
        "  A_r ← activation(Y_r)",
        "  Z_r ← A_r × W2_r with the matching rows of W2",
        "all-reduce: Z ← Z_0 + Z_1 (sum across ranks)",
        "add the output bias and return Z + b2",
        "done: the output equals a single-rank MLP forward pass",
    ],
};

export default module;
