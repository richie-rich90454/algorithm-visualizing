/**
 * successor-representation.ts - Successor Representation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The successor representation M of a Markov chain records the discounted
 * expected number of visits to every state from every starting state:
 * M = (I - gamma T)^-1 where T is the transition matrix. Once M is known the
 * value of any reward vector r is a single matrix-vector product, M r, which
 * separates the environment's dynamics from its rewards. The module also
 * compares the result with the truncated power series sum of gamma^t T^t r.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3 + horizon * n^2)
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per entry of M, revealed column by column.
 *   - The column being solved is yellow; finished columns are green.
 *   - The final frame reports M, the state values, and the series residual.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface SuccessorInput {
    transition?: number[][];
    rewards?: number[];
    gamma?: number;
    horizon?: number;
}

/** Solve A x = e_column by Gaussian elimination with partial pivoting. */
export function inverseColumn(A: number[][], column: number): number[] {
    const n = A.length;
    const rows = A.map((row, i) => [...row, i === column ? 1 : 0]);
    for (let c = 0; c < n; c += 1) {
        let pivot = c;
        for (let r = c + 1; r < n; r += 1) {
            if (Math.abs(rows[r]?.[c] ?? 0) > Math.abs(rows[pivot]?.[c] ?? 0)) {
                pivot = r;
            }
        }
        const swap = rows[c] as number[];
        rows[c] = rows[pivot] as number[];
        rows[pivot] = swap;
        const pivotValue = rows[c]?.[c] ?? 0;
        if (Math.abs(pivotValue) < 1e-12) {
            continue;
        }
        for (let j = c; j <= n; j += 1) {
            rows[c]![j] = (rows[c]?.[j] ?? 0) / pivotValue;
        }
        for (let r = 0; r < n; r += 1) {
            if (r === c) {
                continue;
            }
            const factor = rows[r]?.[c] ?? 0;
            for (let j = c; j <= n; j += 1) {
                rows[r]![j] = (rows[r]?.[j] ?? 0) - factor * (rows[c]?.[j] ?? 0);
            }
        }
    }
    return rows.map((row) => row[n] ?? 0);
}

function makeCells(M: number[][], revealed: number, current: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    M.forEach((row, i) => {
        row.forEach((value, j) => {
            const shown = j < revealed;
            const state: EntityState = j === current ? "comparing" : shown ? "sorted" : "idle";
            entities.push({
                id: `cell-${i}-${j}`,
                type: "cell",
                label: shown ? value.toFixed(3) : "?",
                value: shown ? value : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col: j },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SuccessorInput | null) ?? {};
    const transition: number[][] = Array.isArray(task.transition)
        ? task.transition.map((row) => [...row])
        : [
              [0.8, 0.2, 0],
              [0.1, 0.7, 0.2],
              [0, 0.3, 0.7],
          ];
    const n = transition.length;
    const rewards =
        Array.isArray(task.rewards) && task.rewards.length === n
            ? [...task.rewards]
            : new Array<number>(n).fill(1);
    const gamma = typeof task.gamma === "number" ? Math.min(0.999, Math.max(0, task.gamma)) : 0.9;
    const horizon = Math.max(1, Math.min(500, Math.floor(task.horizon ?? 40)));

    const A = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0) - gamma * (transition[i]?.[j] ?? 0)),
    );
    const M: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));

    let step = 0;
    const emit = (
        revealed: number,
        current: number,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | number[] | boolean>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(M, revealed, current),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            states: n,
            gamma,
            rewards,
            matrix: M.flat(),
            values: M.map((row) =>
                row.reduce((sum, value, j) => sum + value * (rewards[j] ?? 0), 0),
            ),
            ...extra,
        },
    });

    yield emit(0, -1, `Successor representation for ${n} states with discount ${gamma}.`, 0, {
        seriesResidual: 0,
    });
    yield emit(0, -1, `Formed A = I - gamma T.`, 1, { seriesResidual: 0 });

    for (let column = 0; column < n; column += 1) {
        const solved = inverseColumn(A, column);
        yield emit(
            column,
            column,
            `Solving A x = e${column} by elimination with partial pivoting.`,
            2,
            { column, solved, seriesResidual: 0 },
        );
        solved.forEach((value, row) => {
            M[row]![column] = value;
        });
        yield emit(
            column + 1,
            column,
            `Column ${column} is the discounted visitation from state ${column}: [${solved.map((v) => v.toFixed(4)).join(", ")}].`,
            3,
            { column, solved, seriesResidual: 0 },
        );
    }

    const values = M.map((row) =>
        row.reduce((sum, value, j) => sum + value * (rewards[j] ?? 0), 0),
    );
    yield emit(n, -1, `State values M r = [${values.map((v) => v.toFixed(4)).join(", ")}].`, 4, {
        seriesResidual: 0,
        values,
    });

    let series = new Array<number>(n).fill(0);
    let term = [...rewards];
    for (let t = 0; t <= horizon; t += 1) {
        series = series.map((value, i) => value + (term[i] ?? 0));
        term = transition.map(
            (row) => gamma * row.reduce((sum, p, j) => sum + p * (term[j] ?? 0), 0),
        );
    }
    const seriesResidual = Math.max(
        ...values.map((value, i) => Math.abs(value - (series[i] ?? 0))),
    );
    yield emit(
        n,
        -1,
        `Truncated series after ${horizon} terms differs by ${seriesResidual.toExponential(3)}.`,
        5,
        { seriesResidual, series },
    );

    yield emit(n, -1, `Done: (I - gamma T) M is the identity up to rounding, and V = M r.`, 6, {
        seriesResidual,
        done: true,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The value of a state is the reward collected now plus discounted reward later. The successor representation stores the 'later' part once: how often, discounted, the chain is expected to visit each state from each start. Reward enters only at the end as a dot product. Change the reward and the values update instantly without re-solving the dynamics.",
        invariants: [
            "M equals the identity plus gamma T M, because one step either stays or moves.",
            "Every column of M is nonnegative for a valid transition matrix.",
            "The value vector satisfies V = r + gamma T V.",
            "The truncated series converges to M r geometrically at rate gamma.",
        ],
        correctness:
            "Expanding the inverse as a geometric series gives M = I + gamma T + gamma^2 T^2 + ..., whose entries are exactly discounted expected visit counts. Multiplying by r sums the reward of each visit, so V = M r solves the Bellman equation V = r + gamma T V. Each column is obtained by solving the linear system A x = e_column with row operations that preserve the solution set, so the assembled M inverts A. Partial pivoting selects a nonzero pivot whenever the matrix is nonsingular, which holds for gamma below one.",
        complexityRationale:
            "Solving n columns by dense elimination costs n times O(n^3) in the worst case, but each column shares the same elimination cost of O(n^3) and n is small; forming values is O(n^2). The truncated series costs O(horizon * n^2). The matrix and its working copies dominate space at O(n^2).",
        uses: [
            "Transfer in reinforcement learning when rewards change",
            "Predictive coding of environment dynamics",
            "Fast replanning for navigation and recommendation",
        ],
        references: [
            "Dayan, Improving Generalization for Temporal Difference Learning, Neural Computation 1993",
            "Barreto et al., Successor Features for Transfer in Reinforcement Learning, NeurIPS 2017",
        ],
        workedExample:
            "For a two-state chain that stays put with probability 0.9 and switches with 0.1, and gamma 0.9, the first column of M is about (6.79, 3.21). With rewards (1, 0) the first state is worth about 6.79, and the Bellman residual of that value is near zero.",
    },
    id: "successor-representation",
    name: "Successor Representation",
    category: "ml-ai",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: {
        transition: [
            [0.8, 0.2, 0],
            [0.1, 0.7, 0.2],
            [0, 0.3, 0.7],
        ],
        rewards: [1, 0, 2],
        gamma: 0.9,
        horizon: 40,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the transition matrix, rewards, discount, and horizon",
        "form A = I minus gamma times T",
        "for each column solve A x = e_column by Gaussian elimination with partial pivoting",
        "store the column as the discounted visitation from that start state",
        "multiply M by the reward vector to get the value of every state",
        "compare the values with the truncated series sum of gamma^t T^t r",
        "done: report M, the state values, and the series residual",
    ],
};

export default module;
