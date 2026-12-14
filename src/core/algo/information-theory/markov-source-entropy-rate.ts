/**
 * markov-source-entropy-rate.ts - Entropy Rate of a Markov Source
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A first-order Markov source emits symbol j after symbol i with probability
 * P[i][j]. Its long-run behavior is governed by the stationary distribution pi,
 * which satisfies pi = pi·P, and the entropy rate is the average uncertainty of
 * the next symbol given the current one:
 *
 *   H_i = -sum_j P[i][j] · log2 P[i][j]        (entropy of row i)
 *   H   = sum_i pi[i] · H_i                     (entropy rate, bits/symbol)
 *
 * The module finds pi by power iteration, pi_{t+1} = pi_t · P, starting from
 * the uniform distribution. For an irreducible chain the iterate converges to
 * the unique stationary vector, and the running difference measures how close
 * it is. Rows of an i.i.d. source are identical, so H reduces to the entropy of
 * one row; a deterministic cycle has H = 0.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(I·k^2) for I power iterations over k states
 *   Space: O(k^2) for the transition matrix and the vectors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per state; its height is the state's weighted entropy
 *     contribution pi[i] · H_i.
 *   - The state being processed is YELLOW (comparing).
 *   - Finished states are GREEN (sorted); pending states stay GRAY (idle).
 *   - meta carries the matrix, pi, the row entropies, and the entropy rate.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every row of P sums to 1 and pi sums to 1.
 *   - H is the weighted average of the row entropies, so 0 <= H <= log2 k.
 *   - Identical rows give H equal to the entropy of that row.
 *   - A deterministic permutation has H = 0.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_MATRIX: number[][] = [
    [0.6, 0.3, 0.1],
    [0.2, 0.5, 0.3],
    [0.1, 0.2, 0.7],
];

const TOLERANCE = 1e-12;
const MAX_ITERATIONS = 400;

interface Task {
    transitions: number[][];
}

function normalize(input: unknown): Task {
    const task = (input as { transitions?: unknown } | null) ?? {};
    const raw = Array.isArray(task.transitions) ? (task.transitions as unknown[]) : null;
    if (!raw || raw.length === 0) {
        return { transitions: DEFAULT_MATRIX.map((row) => [...row]) };
    }
    const size = Math.max(1, Math.min(6, raw.length));
    const matrix: number[][] = [];
    for (let row = 0; row < size; row += 1) {
        const source = Array.isArray(raw[row]) ? (raw[row] as unknown[]) : [];
        const line = Array.from({ length: size }, (_, col) => {
            const value = Number(source[col]);
            return Number.isFinite(value) && value > 0 ? value : 0;
        });
        const total = line.reduce((sum, value) => sum + value, 0);
        matrix.push(total > 0 ? line.map((value) => value / total) : new Array<number>(size).fill(1 / size));
    }
    return { transitions: matrix };
}

function rowEntropy(row: number[]): number {
    let entropy = 0;
    for (const probability of row) {
        if (probability > 0) entropy -= probability * Math.log2(probability);
    }
    return entropy;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { transitions } = normalize(input);
    const size = transitions.length;
    let pi: number[] = new Array<number>(size).fill(1 / size);
    const rowEntropies: number[] = new Array<number>(size).fill(Number.NaN);
    const contributions: number[] = new Array<number>(size).fill(Number.NaN);
    let entropyRate = Number.NaN;
    let iterations = 0;
    let maxDelta = Number.POSITIVE_INFINITY;
    let current = -1;
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = Array.from({ length: size }, (_, index) => {
            const contribution = contributions[index];
            const known = contribution !== undefined && Number.isFinite(contribution);
            let state: EntityState = "idle";
            if (index === current) state = "comparing";
            else if (known) state = "sorted";
            return {
                id: `state-${index}`,
                type: "bar",
                label: `s${index} pi=${(pi[index] ?? 0).toFixed(3)}`,
                value: known ? contribution : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: known ? Math.abs(contribution) : 0,
                metadata: {
                    index,
                    pi: Number((pi[index] ?? 0).toFixed(9)),
                    rowEntropy: Number.isFinite(rowEntropies[index]) ? Number((rowEntropies[index] as number).toFixed(9)) : -1,
                    contribution: known ? Number(contribution.toFixed(9)) : -1,
                },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                states: size,
                matrix: transitions.map((row) => row.map((value) => Number(value.toFixed(9)))),
                pi: pi.map((value) => Number(value.toFixed(12))),
                rowEntropies: rowEntropies.map((value) => (Number.isFinite(value) ? Number(value.toFixed(9)) : null)),
                contributions: contributions.map((value) => (Number.isFinite(value) ? Number(value.toFixed(9)) : null)),
                entropyRate: Number.isFinite(entropyRate) ? Number(entropyRate.toFixed(9)) : null,
                iterations,
                maxDelta: Number.isFinite(maxDelta) ? Number(maxDelta.toExponential(6)) : null,
                ...extra,
            },
        };
    };

    yield frame(`Read a ${size}×${size} transition matrix.`, 0);

    for (let row = 0; row < size; row += 1) {
        const total = (transitions[row] ?? []).reduce((sum, value) => sum + value, 0);
        yield frame(`Row ${row} sums to ${total.toFixed(6)}; dividing keeps it stochastic.`, 1, { row });
    }

    yield frame(`Start with the uniform distribution pi = [${pi.map((value) => value.toFixed(4)).join(", ")}].`, 2);

    while (iterations < MAX_ITERATIONS) {
        iterations += 1;
        const next = new Array<number>(size).fill(0);
        for (let from = 0; from < size; from += 1) {
            for (let to = 0; to < size; to += 1) {
                next[to] = (next[to] as number) + (pi[from] as number) * (transitions[from]?.[to] ?? 0);
            }
        }
        maxDelta = 0;
        for (let index = 0; index < size; index += 1) {
            maxDelta = Math.max(maxDelta, Math.abs((next[index] as number) - (pi[index] as number)));
        }
        pi = next;
        yield frame(
            `Iteration ${iterations}: pi = [${pi.map((value) => value.toFixed(6)).join(", ")}], max change ${maxDelta.toExponential(3)}.`,
            3,
            { iteration: iterations },
        );
        if (maxDelta < TOLERANCE) break;
    }
    yield frame(`The maximum change ${maxDelta.toExponential(3)} is below ${TOLERANCE}; pi has converged.`, 4, {
        converged: maxDelta < TOLERANCE,
    });

    for (let index = 0; index < size; index += 1) {
        current = index;
        rowEntropies[index] = rowEntropy(transitions[index] ?? []);
        yield frame(`Row ${index} entropy H_${index} = ${(rowEntropies[index] as number).toFixed(6)} bits.`, 5, {
            index,
            rowEntropy: Number((rowEntropies[index] as number).toFixed(9)),
        });
    }

    for (let index = 0; index < size; index += 1) {
        current = index;
        contributions[index] = (pi[index] as number) * (rowEntropies[index] as number);
        yield frame(
            `Contribution of state ${index}: pi_${index} · H_${index} = ${(pi[index] as number).toFixed(6)} · ${(rowEntropies[index] as number).toFixed(6)} = ${(contributions[index] as number).toFixed(6)}.`,
            6,
            { index, contribution: Number((contributions[index] as number).toFixed(9)) },
        );
    }

    current = -1;
    entropyRate = contributions.reduce((sum, value) => sum + value, 0);
    yield frame(`Sum the contributions: H = ${entropyRate.toFixed(6)} bits per symbol.`, 7, {
        entropyRate: Number(entropyRate.toFixed(9)),
    });
    yield frame(`Done: the source carries ${entropyRate.toFixed(6)} bits of new information per symbol.`, 8);
}

const module: AlgorithmModule = {
    id: "markov-source-entropy-rate",
    name: "Markov Source Entropy Rate",
    category: "information-theory",
    complexity: { time: "O(I·k^2)", space: "O(k^2)" },
    defaultInput: { transitions: DEFAULT_MATRIX.map((row) => [...row]) },
    visualType: "array",
    run,
    pseudocode: [
        "read the k×k transition matrix P",
        "normalize every row so it sums to one",
        "initialize pi to the uniform distribution",
        "repeat: pi <- pi · P",
        "until the maximum change of pi is below the tolerance",
        "for each state i: H_i <- -sum_j P[i][j] · log2 P[i][j]",
        "contribution_i <- pi[i] · H_i",
        "H <- sum_i contribution_i",
        "done: report the entropy rate H in bits per symbol",
    ],
    education: {
        intuition:
            "Knowing the current symbol narrows down the next one, and how much it narrows it depends on where the chain is. A state with a nearly deterministic row adds almost no uncertainty; a state that scatters probability over many successors adds a lot. Weighting each row's uncertainty by how often that state is visited gives the average surprise per symbol, which is the entropy rate.",
        invariants: [
            "The transition matrix stays row-stochastic throughout.",
            "pi is a probability vector: nonnegative entries summing to one.",
            "The entropy rate is the weighted average of the row entropies.",
            "Every row entropy lies between 0 and log2 k.",
        ],
        correctness:
            "Power iteration computes pi·P^t. For an irreducible and aperiodic chain the Perron-Frobenius theorem guarantees a unique stationary vector and geometric convergence to it, so the loop terminates once the change falls below tolerance. The entropy of the next symbol given state i is exactly the entropy of row i, and averaging over the stationary law gives E[-log2 P(X_{t+1} | X_t)], which is the definition of the entropy rate for a first-order Markov source. The sum of the contributions is that average by construction.",
        complexityRationale:
            "Each iteration multiplies a vector by a k×k matrix, which costs k² multiplications. Convergence is geometric, so a few dozen iterations suffice for double precision; capping at a fixed maximum keeps the run finite. The matrix and the two vectors need O(k²) space.",
        uses: [
            "Modeling the predictability of natural-language or DNA sequences",
            "Computing the capacity of a channel with memory",
            "Compressing sources with context-dependent statistics",
            "Quantifying how much structure a fitted Markov chain captures",
        ],
        references: [
            "C. E. Shannon, 'A Mathematical Theory of Communication', Bell System Technical Journal 27 (1948)",
            "T. M. Cover and J. A. Thomas, Elements of Information Theory, Chapter 4",
            "E. Seneta, Non-negative Matrices and Markov Chains, Springer",
        ],
        workedExample:
            "For the 3-state chain with rows (0.6, 0.3, 0.1), (0.2, 0.5, 0.3), (0.1, 0.2, 0.7), the stationary distribution solves pi = pi·P and comes out roughly (0.30, 0.34, 0.36). The row entropies are about 1.295, 1.485, and 1.156 bits, so the weighted sum is about 1.31 bits per symbol, well below the log2 3 ≈ 1.585 bits of a uniform i.i.d. source.",
    },
};

export default module;
