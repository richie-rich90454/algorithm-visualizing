/**
 * soft-output-viterbi.ts - Soft-Output Viterbi (SOVA)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Viterbi algorithm finds the single best state path through a trellis.
 * SOVA also reports how reliable each decision is. The forward pass computes
 *
 *   alpha[t][s] = max over p of alpha[t-1][p] + transition[p][s] + emission[t][s]
 *
 * and the backward pass computes the best future from each state,
 *
 *   beta[t][s] = max over n of transition[s][n] + emission[t+1][n] + beta[t+1][n].
 *
 * For every step the score of the best path through state s is
 * alpha[t][s] + beta[t][s]. The margin between the best and the second-best
 * state is the soft output: a small margin means the decision is fragile.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * S^2)
 *   Space: O(T * S)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows 0..T-1 hold alpha, rows T..2T-1 hold beta, one column per state.
 *   - The state being updated is active and the states it competes with are
 *     comparing.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - alpha + beta at step t is the best total score of any path through (t, s).
 *   - The margin is never negative, and it is zero when two states tie.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * Build cells for a small matrix whose entries may be numbers or labels.
 *
 * @param matrix Row-major values.
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities.
 */
function makeCells(
    matrix: Array<Array<number | string>>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * Soft-output Viterbi over a two-or-more-state trellis.
 *
 * @param input `{ initial, transition, emission }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            initial?: number[];
            transition?: number[][];
            emission?: number[][];
        } | null) ?? {};
    const initial = (task.initial ?? [0, 0]).slice(0, 20);
    const transition = task.transition ?? [
        [1, 0],
        [0, 1],
    ];
    const emission = (
        task.emission ?? [
            [0, 1],
            [1, 0],
            [0, 2],
            [2, 0],
        ]
    ).slice(0, 40);
    const T = emission.length;
    const S = initial.length;
    const alpha: number[][] = Array.from({ length: T }, () => new Array<number>(S).fill(0));
    const beta: number[][] = Array.from({ length: T }, () => new Array<number>(S).fill(0));
    const through: number[][] = Array.from({ length: T }, () => new Array<number>(S).fill(0));
    const margins: number[] = new Array<number>(T).fill(0);
    const bestStates: number[] = new Array<number>(T).fill(0);
    let step = 0;

    const display = (): Array<Array<number | string>> => {
        const rows: Array<Array<number | string>> = [];
        for (let t = 0; t < T; t += 1) rows.push(alpha[t]!.map((v) => v));
        for (let t = 0; t < T; t += 1) rows.push(beta[t]!.map((v) => v));
        return rows;
    };

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(display(), states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    for (let s = 0; s < S; s += 1) {
        alpha[0]![s] = (initial[s] ?? 0) + (emission[0]?.[s] ?? 0);
    }
    yield frame(
        0,
        new Map(Array.from({ length: S }, (_, s) => [`0,${s}`, "sorted"] as [string, EntityState])),
        `Initialize alpha at step 0 from the initial and emission scores: ${alpha[0]!.join(", ")}.`,
        { T, S },
    );

    for (let t = 1; t < T; t += 1) {
        yield frame(
            1,
            new Map(
                Array.from(
                    { length: S },
                    (_, s) => [`${t},${s}`, "active"] as [string, EntityState],
                ),
            ),
            `Forward step ${t}: extend every path from step ${t - 1}.`,
            { t },
        );
        for (let s = 0; s < S; s += 1) {
            let best = Number.NEGATIVE_INFINITY;
            let bestFrom = 0;
            for (let p = 0; p < S; p += 1) {
                const score = (alpha[t - 1]?.[p] ?? 0) + (transition[p]?.[s] ?? 0);
                if (score > best) {
                    best = score;
                    bestFrom = p;
                }
            }
            alpha[t]![s] = best + (emission[t]?.[s] ?? 0);
            yield frame(
                2,
                new Map([
                    [`${t},${s}`, "sorted"],
                    [`${t - 1},${bestFrom}`, "highlight"],
                ]),
                `alpha[${t}][${s}] = ${best} from state ${bestFrom} plus emission ${emission[t]?.[s] ?? 0} = ${alpha[t]![s]}.`,
                { t, s, from: bestFrom, value: alpha[t]![s] ?? 0 },
            );
        }
    }

    for (let s = 0; s < S; s += 1) beta[T - 1]![s] = 0;
    yield frame(
        3,
        new Map(
            Array.from(
                { length: S },
                (_, s) => [`${T + T - 1},${s}`, "sorted"] as [string, EntityState],
            ),
        ),
        "The backward pass starts with beta equal to zero at the final step.",
        { T },
    );

    for (let t = T - 2; t >= 0; t -= 1) {
        for (let s = 0; s < S; s += 1) {
            let best = Number.NEGATIVE_INFINITY;
            let bestTo = 0;
            for (let n = 0; n < S; n += 1) {
                const score =
                    (transition[s]?.[n] ?? 0) +
                    (emission[t + 1]?.[n] ?? 0) +
                    (beta[t + 1]?.[n] ?? 0);
                if (score > best) {
                    best = score;
                    bestTo = n;
                }
            }
            beta[t]![s] = best;
            yield frame(
                4,
                new Map([
                    [`${T + t},${s}`, "sorted"],
                    [`${T + t + 1},${bestTo}`, "highlight"],
                ]),
                `beta[${t}][${s}] = ${best} by continuing to state ${bestTo}.`,
                { t, s, to: bestTo, value: best },
            );
        }
    }

    for (let t = 0; t < T; t += 1) {
        for (let s = 0; s < S; s += 1) through[t]![s] = (alpha[t]?.[s] ?? 0) + (beta[t]?.[s] ?? 0);
        const ordered = Array.from({ length: S }, (_, s) => ({
            s,
            score: through[t]?.[s] ?? 0,
        })).sort((a, b) => b.score - a.score || a.s - b.s);
        const best = ordered[0]?.score ?? 0;
        const second = ordered[1]?.score ?? best;
        margins[t] = best - second;
        bestStates[t] = ordered[0]?.s ?? 0;
        yield frame(
            5,
            new Map([
                [`${t},${bestStates[t]}`, "sorted"],
                ...Array.from({ length: S }, (_, s) =>
                    s === bestStates[t]
                        ? ([`${t},${s}`, "sorted"] as [string, EntityState])
                        : ([`${t},${s}`, "comparing"] as [string, EntityState]),
                ),
            ]),
            `Step ${t}: best state ${bestStates[t]} scores ${best}, the runner-up scores ${second}, margin ${margins[t]}.`,
            { t, bestState: bestStates[t] ?? 0, best, second, margin: margins[t] ?? 0 },
        );
    }

    const totalBest = Math.max(...Array.from({ length: S }, (_, s) => through[T - 1]?.[s] ?? 0));
    yield frame(
        6,
        new Map(
            Array.from(
                { length: T },
                (_, t) => [`${t},${bestStates[t]}`, "sorted"] as [string, EntityState],
            ),
        ),
        `Done: best path score ${totalBest}, states ${bestStates.join(" -> ")}, margins ${margins.join(", ")}.`,
        {
            bestScore: totalBest,
            states: [...bestStates],
            margins: [...margins],
        },
    );
}

/** The SOVA module, registered with the engine. */
const module: AlgorithmModule = {
    id: "soft-output-viterbi",
    name: "Soft-Output Viterbi (SOVA)",
    category: "dynamic-programming",
    complexity: { time: "O(T * S^2)", space: "O(T * S)" },
    defaultInput: {
        initial: [0, 0],
        transition: [
            [1, 0],
            [0, 1],
        ],
        emission: [
            [0, 1],
            [1, 0],
            [0, 2],
            [2, 0],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set alpha[0][s] <- initial[s] + emission[0][s]",
        "for t <- 1 to T-1: for each state s",
        "alpha[t][s] <- max over p of alpha[t-1][p] + transition[p][s] + emission[t][s]",
        "set beta[T-1][s] <- 0 for every final state",
        "for t <- T-2 down to 0: beta[t][s] <- max over n of transition[s][n] + emission[t+1][n] + beta[t+1][n]",
        "for each t: margin <- best_s(alpha+beta) - second_best_s(alpha+beta)",
        "done: report the best state per step and its reliability margin",
    ],
    education: {
        intuition:
            "Viterbi commits to one path. SOVA asks a second question: how much worse is the best competing path that disagrees at this step? The forward scores summarize the past, the backward scores summarize the future, and their sum scores every path that passes through a state. The gap to the runner-up is the reliability of that decision.",
        invariants: [
            "alpha[t][s] includes every emission up to and including step t.",
            "beta[t][s] excludes the emission at step t and includes every later term.",
            "alpha[t][s] + beta[t][s] is the best total score among paths through (t, s).",
            "The margin is at least zero because it is a difference of the top two scores.",
        ],
        correctness:
            "Any path through state s at time t splits into a prefix ending at s and a suffix starting at s, and those two parts are optimized independently. Thus alpha plus beta is exactly the best score among such paths. The globally best path must pass through some state at every time, so the largest of these scores is the Viterbi score and the second largest is the best competing path. Their difference is precisely the soft-output reliability.",
        complexityRationale:
            "The forward and backward passes each visit T steps and try S previous or next states per state, giving O(T*S^2) time. Storing both tables takes O(T*S) space.",
        uses: [
            "Error-resilient decoding of convolutional and turbo codes",
            "Confidence estimation for speech recognition and sequence labeling",
            "Teaching the relation between Viterbi, forward-backward, and max-product message passing",
        ],
        references: [
            "Hagenauer and Hoeher, A Viterbi Algorithm with Soft-Decision Outputs, IEEE GLOBECOM 1989",
            "Rabiner, A Tutorial on Hidden Markov Models, Proceedings of the IEEE 77(2), 1989",
        ],
        workedExample:
            "With two states and the default trellis, the forward scores after four steps favor alternating high-emission states. At the first step the two states are far apart, so the margin is large; where emissions are equal the margin drops to zero and the decision is genuinely ambiguous.",
    },
};

export default module;
