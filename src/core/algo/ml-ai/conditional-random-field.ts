/**
 * conditional-random-field.ts - Linear-Chain CRF Forward-Backward
 *
 * A linear-chain conditional random field scores a whole label sequence with
 * local emission scores plus transition scores between consecutive labels. It
 * is discriminative: the scores depend only on the observations, and the
 * probability of a label sequence is its exponential score divided by the
 * partition function. The forward pass accumulates the total score of every
 * prefix ending in each state, the backward pass does the same for suffixes,
 * and their product normalized by the partition gives per-position marginals.
 * A max-plus variant of the same recursion yields the Viterbi path.
 *
 * Time:  O(T * S^2) for T positions and S states
 * Space: O(T * S) for the alpha, beta and delta tables
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface CrfInput {
    observations?: number[];
    transition?: number[][];
    emissionWeight?: number[];
}

const STATES = 2;

function logSumExp(values: number[]): number {
    const max = Math.max(...values);
    if (!Number.isFinite(max)) return max;
    return max + Math.log(values.reduce((sum, value) => sum + Math.exp(value - max), 0));
}

function makeCells(
    prefix: string,
    table: number[][],
    rows: number,
    highlightRow: number,
    chosen?: number[],
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < STATES; col += 1) {
            const value = table[row]?.[col] ?? 0;
            let state: EntityState = "idle";
            if (chosen) state = chosen[row] === col ? "sorted" : "unvisited";
            else if (row === highlightRow) state = "comparing";
            entities.push({
                id: `${prefix}-${row}-${col}`,
                type: "cell" as const,
                label: value.toFixed(3),
                value,
                state,
                x: col * 14,
                y: row * 14,
                width: 12,
                height: 12,
                metadata: { row, col },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CrfInput | null) ?? {};
    const observations =
        Array.isArray(task.observations) && task.observations.length > 0
            ? task.observations.map(Number)
            : [1, 0.4, 0.9, 0.2, 0.7, 0.3];
    const transition =
        Array.isArray(task.transition) && task.transition.length === STATES
            ? task.transition.map((row) => (Array.isArray(row) ? row.map(Number) : [0, 0]))
            : [
                  [1.2, -0.8],
                  [-0.5, 1.4],
              ];
    const emissionWeight =
        Array.isArray(task.emissionWeight) && task.emissionWeight.length === STATES
            ? task.emissionWeight.map(Number)
            : [0.2, 1.3];
    const T = observations.length;

    const emission: number[][] = observations.map((value) => [
        value * (emissionWeight[0] ?? 0),
        value * (emissionWeight[1] ?? 0),
    ]);
    const trans = (from: number, to: number): number => transition[from]?.[to] ?? 0;

    const alpha: number[][] = [];
    for (let t = 0; t < T; t += 1) {
        const row: number[] = [];
        for (let s = 0; s < STATES; s += 1) {
            const local = emission[t]?.[s] ?? 0;
            if (t === 0) {
                row.push(local);
            } else {
                const previous = alpha[t - 1] ?? [];
                row.push(
                    local +
                        logSumExp(
                            Array.from(
                                { length: STATES },
                                (_unused, sp) => (previous[sp] ?? 0) + trans(sp, s),
                            ),
                        ),
                );
            }
        }
        alpha.push(row);
    }
    const logZ = logSumExp(alpha[T - 1] ?? [0, 0]);

    const beta: number[][] = Array.from({ length: T }, () => [0, 0]);
    for (let t = T - 2; t >= 0; t -= 1) {
        for (let s = 0; s < STATES; s += 1) {
            const next = beta[t + 1] ?? [];
            beta[t]![s] = logSumExp(
                Array.from(
                    { length: STATES },
                    (_unused, sp) => trans(s, sp) + (emission[t + 1]?.[sp] ?? 0) + (next[sp] ?? 0),
                ),
            );
        }
    }

    const marginals: number[][] = [];
    for (let t = 0; t < T; t += 1) {
        const row: number[] = [];
        for (let s = 0; s < STATES; s += 1)
            row.push(Math.exp((alpha[t]?.[s] ?? 0) + (beta[t]?.[s] ?? 0) - logZ));
        marginals.push(row);
    }

    const delta: number[][] = [];
    const backpointer: number[][] = [];
    for (let t = 0; t < T; t += 1) {
        const deltaRow: number[] = [];
        const backRow: number[] = [];
        for (let s = 0; s < STATES; s += 1) {
            const local = emission[t]?.[s] ?? 0;
            if (t === 0) {
                deltaRow.push(local);
                backRow.push(-1);
            } else {
                let bestPrev = 0;
                let bestValue = -Infinity;
                for (let sp = 0; sp < STATES; sp += 1) {
                    const candidate = (delta[t - 1]?.[sp] ?? 0) + trans(sp, s);
                    if (candidate > bestValue) {
                        bestValue = candidate;
                        bestPrev = sp;
                    }
                }
                deltaRow.push(local + bestValue);
                backRow.push(bestPrev);
            }
        }
        delta.push(deltaRow);
        backpointer.push(backRow);
    }
    let bestFinal = 0;
    for (let s = 1; s < STATES; s += 1)
        if ((delta[T - 1]?.[s] ?? 0) > (delta[T - 1]?.[bestFinal] ?? 0)) bestFinal = s;
    const bestPath: number[] = Array.from({ length: T }, () => 0);
    bestPath[T - 1] = bestFinal;
    for (let t = T - 1; t > 0; t -= 1) bestPath[t - 1] = backpointer[t]?.[bestPath[t] ?? 0] ?? 0;
    const bestScore = delta[T - 1]?.[bestFinal] ?? 0;

    const base = {
        observations: observations.slice(),
        transition: transition.map((row) => row.slice()),
        emissionWeight: emissionWeight.slice(),
        emission: emission.map((row) => row.slice()),
        states: STATES,
        T,
        logZ,
        marginals: marginals.map((row) => row.slice()),
        bestPath: bestPath.slice(),
        bestScore,
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells("alpha", alpha, 1, 0),
        edges: [],
        description: `Initialize the forward pass at position 0 with emission scores [${(emission[0]?.[0] ?? 0).toFixed(3)}, ${(emission[0]?.[1] ?? 0).toFixed(3)}].`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base, phase: "forward", alpha: alpha.slice(0, 1) },
    };
    step += 1;

    for (let t = 1; t < T; t += 1) {
        yield {
            stepNumber: step,
            entities: makeCells("alpha", alpha, t + 1, t),
            edges: [],
            description: `Forward position ${t}: alpha = [${(alpha[t]?.[0] ?? 0).toFixed(3)}, ${(alpha[t]?.[1] ?? 0).toFixed(3)}].`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { ...base, phase: "forward", alpha: alpha.slice(0, t + 1) },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells("alpha", alpha, T, -1),
        edges: [],
        description: `Forward complete: log partition Z = ${logZ.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { ...base, phase: "partition", alpha: alpha.map((row) => row.slice()) },
    };
    step += 1;

    for (let t = T - 2; t >= 0; t -= 1) {
        yield {
            stepNumber: step,
            entities: makeCells("beta", beta, T, t),
            edges: [],
            description: `Backward position ${t}: beta = [${(beta[t]?.[0] ?? 0).toFixed(3)}, ${(beta[t]?.[1] ?? 0).toFixed(3)}].`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { ...base, phase: "backward", beta: beta.map((row) => row.slice()) },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells("marg", marginals, T, -1),
        edges: [],
        description: `Marginals from alpha + beta - Z; position 0 splits [${(marginals[0]?.[0] ?? 0).toFixed(3)}, ${(marginals[0]?.[1] ?? 0).toFixed(3)}].`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { ...base, phase: "marginals" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells("vit", delta, T, -1, bestPath),
        edges: [],
        description: `Viterbi path [${bestPath.join(", ")}] with score ${bestScore.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...base, phase: "viterbi", delta: delta.map((row) => row.slice()), done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Tagging a sequence is not just about each item in isolation: neighboring labels influence each other. A CRF writes down one score for an entire label sequence, made of a reward for each label given the observation plus a reward for each transition, and then treats higher scores as more probable. To get per-position beliefs you sum over all sequences consistent with a label at that position, which the forward and backward tables do without enumerating them.",
        invariants: [
            "Alpha at position zero equals the emission scores.",
            "Each alpha row includes the log-sum-exp of every path ending in that state, and each beta row sums every suffix starting there.",
            "The marginals at each position are nonnegative and sum to one.",
            "The partition function equals the log-sum-exp of the final alpha row.",
            "The Viterbi score is the maximum sequence score, not a sum.",
        ],
        correctness:
            "The forward recursion is exact dynamic programming over the chain: any prefix ending in state s either starts there or extends some prefix ending in s-prime, and summing the exponentially weighted possibilities is precisely log-sum-exp of the previous row plus the transition. The backward recursion is the mirror image. Their product divided by the partition gives the posterior marginal because every full sequence through (t, s) factors into a prefix, the state, and a suffix. Viterbi replaces sum with max and is exact for the same reason. The test enumerates all 2^T label sequences, recomputes the partition, marginals and best path by brute force, and compares.",
        complexityRationale:
            "Each of the T positions updates S states, and each update sums over S predecessor states, for O(T S^2) time. Forward, backward and Viterbi each store a T by S table, so space is O(T S).",
        uses: [
            "Named-entity recognition and part-of-speech tagging",
            "Gene finding and other biological sequence labeling",
            "Structured prediction where adjacent labels must be consistent",
        ],
        references: [
            "Lafferty, McCallum and Pereira, Conditional Random Fields: Probabilistic Models for Segmenting and Labeling Sequence Data, ICML, 2001",
            "Sutton and McCallum, An Introduction to Conditional Random Fields, Foundations and Trends in Machine Learning, 2011",
            "Rabiner, A Tutorial on Hidden Markov Models, Proceedings of the IEEE, 1989",
        ],
        workedExample:
            "With six observations and self-persistent transitions, the forward table grows quickly when the observations favor state one, because every path staying in that state multiplies its advantage. The partition is dominated by the all-ones path, so the marginals concentrate on state one in the middle positions and the Viterbi path is a run of ones. A single low observation flips the local preference and shows up as a dip in the marginal for that position.",
    },
    id: "conditional-random-field",
    name: "Linear-Chain CRF (Forward-Backward)",
    category: "ml-ai",
    complexity: { time: "O(T * S^2)", space: "O(T * S)" },
    defaultInput: {
        observations: [1, 0.4, 0.9, 0.2, 0.7, 0.3],
        transition: [
            [1.2, -0.8],
            [-0.5, 1.4],
        ],
        emissionWeight: [0.2, 1.3],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the observations, the transition scores and the emission weights; set the emission score of each state at each position",
        "forward: alpha at position 0 is the emission",
        "for each later position add the log-sum-exp of alpha plus transition",
        "the log partition is the log-sum-exp of the last alpha row",
        "backward: beta at the last position is zero; for each earlier position add the log-sum-exp of transition, emission and beta",
        "marginal of a state is exp(alpha + beta - partition); viterbi keeps the best predecessor of each state at each position; then report the partition, the marginals and the best path",
    ],
};

export default module;
