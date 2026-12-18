/**
 * hidden-semi-markov-forward.ts - Hidden semi-Markov model forward pass.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A hidden semi-Markov model (HSMM) is an HMM whose states stay for an
 * explicit random duration instead of flipping a coin at every step. A run
 * of one state emits d observations, then the chain moves to the next state.
 * The forward variable
 *
 *   alpha[t][s] = P(o[0..t-1], last segment has state s and ends at t)
 *
 * satisfies, for every duration d with t-d >= 0,
 *
 *   alpha[t][s] += sum over previous p (or the start weights when t-d = 0)
 *                  of alpha[t-d][p] * A[p][s] * D[s][d] * prod E[s][o[u]].
 *
 * The product runs over the d observations covered by the segment. Summing
 * alpha[T][s] over s gives the likelihood of the whole observation sequence.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T^2 * S^2 * D) with a naive emission product, or
 *          O(T^2 * S * D) with a running product
 *   Space: O(T * S)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the observation sequence.
 *   - Row 1 names the hidden states.
 *   - Rows 2..T+2 are alpha[t][s].
 *   - The cell being extended is YELLOW (comparing), its predecessor is BLUE
 *     (active), and a finished sum is PINK (highlight).
 *   - The final likelihood cells are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - alpha[T] sums to the exact likelihood: every segmentation is counted
 *     once because the last segment is uniquely identified by (t, s, d).
 *   - With one duration value fixed at 1 the model collapses to a plain HMM.
 *   - The empty observation sequence has likelihood 1.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    observations?: number[];
    states?: string[];
    start?: number[];
    transition?: number[][];
    duration?: number[][];
    emission?: number[][];
}

interface Marks {
    obs?: Map<number, EntityState>;
    state?: Map<number, EntityState>;
    alpha?: Map<string, EntityState>;
}

function fmt(value: number): string {
    return value === 0 ? "0" : value.toFixed(5);
}

/**
 * Build the composite grid: observations, state headers, and the alpha table.
 *
 * @param alpha Forward probabilities indexed by end time and state.
 * @param obs The observation symbols.
 * @param states The state names.
 * @param t Max end time.
 * @param s Number of states.
 * @param marks Optional state overrides.
 * @returns Cell entities carrying row/col metadata.
 */
function makeEntities(
    alpha: number[][],
    obs: number[],
    states: string[],
    t: number,
    s: number,
    marks: Marks = {},
): VisualEntity[] {
    const entities: VisualEntity[] = [];

    for (let u = 0; u < obs.length; u += 1) {
        entities.push({
            id: `obs-${u}`,
            type: "cell",
            label: String(obs[u]),
            value: obs[u] ?? 0,
            state: marks.obs?.get(u) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: u, kind: "observation" },
        });
    }

    for (let j = 0; j < s; j += 1) {
        entities.push({
            id: `state-${j}`,
            type: "cell",
            label: states[j] ?? `S${j}`,
            value: states[j] ?? `S${j}`,
            state: marks.state?.get(j) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: j, kind: "state" },
        });
    }

    for (let end = 0; end <= t; end += 1) {
        const row = alpha[end];
        if (!row) {
            continue;
        }
        for (let j = 0; j < s; j += 1) {
            const value = row[j] ?? 0;
            entities.push({
                id: `a-${end}-${j}`,
                type: "cell",
                label: fmt(value),
                value,
                state: marks.alpha?.get(`${end},${j}`) ?? (value > 0 ? "visited" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: end + 2, col: j, kind: "alpha" },
            });
        }
    }

    return entities;
}

/**
 * The HSMM forward generator.
 *
 * @param input `{ observations, states, start, transition, duration, emission }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const obs = (task.observations ?? [0, 1, 0, 0, 1])
        .slice(0, 8)
        .map((o) => Math.floor(Number(o)));
    const states = (task.states ?? ["A", "B"]).slice(0, 4);
    const sCount = states.length;
    const start = task.start ?? [0.6, 0.4];
    const transition = task.transition ?? [
        [0.7, 0.3],
        [0.4, 0.6],
    ];
    const duration = task.duration ?? [
        [0.5, 0.3, 0.2],
        [0.2, 0.5, 0.3],
    ];
    const emission = task.emission ?? [
        [0.8, 0.2],
        [0.3, 0.7],
    ];

    const tMax = obs.length;
    const dMax = Math.max(1, Math.min(4, ...duration.map((row) => row.length)));

    const alpha: number[][] = Array.from({ length: tMax + 1 }, () =>
        new Array<number>(sCount).fill(0),
    );
    const rows = tMax + 3;
    const cols = Math.max(tMax, sCount, 1);

    let step = 0;
    const frame = (
        codeLine: number,
        description: string,
        marks: Marks = {},
        meta: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(alpha, obs, states, tMax, sCount, marks),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid",
        meta: { rows, cols, T: tMax, S: sCount, observations: obs.join(","), ...meta },
    });

    yield frame(
        0,
        `HSMM forward pass: ${tMax} observations, ${sCount} states, durations 1..${dMax}.`,
        {
            state: new Map(states.map((_, index) => [index, "active"] as [number, EntityState])),
        },
        { total: tMax === 0 ? 1 : 0 },
    );

    for (let t = 1; t <= tMax; t += 1) {
        yield frame(
            1,
            `End time ${t}: extend every segment that finishes here.`,
            {
                obs: new Map<number, EntityState>([[t - 1, "active"]]),
            },
            { t },
        );

        for (let s = 0; s < sCount; s += 1) {
            yield frame(
                1,
                `State ${states[s] ?? s}: alpha[${t}][${s}] collects segments ending at ${t}.`,
                {
                    state: new Map<number, EntityState>([[s, "active"]]),
                    alpha: new Map<string, EntityState>([[`${t},${s}`, "comparing"]]),
                },
                { t, state: s },
            );

            for (let d = 1; d <= Math.min(dMax, t); d += 1) {
                const dur = duration[s]?.[d - 1] ?? 0;
                yield frame(
                    2,
                    `Duration ${d} for state ${states[s] ?? s}: the segment starts at ${t - d}.`,
                    {
                        alpha: new Map<string, EntityState>([[`${t},${s}`, "comparing"]]),
                        obs: new Map(
                            Array.from(
                                { length: d },
                                (_, u) => [t - d + u, "highlight"] as [number, EntityState],
                            ),
                        ),
                    },
                    { t, state: s, duration: d },
                );

                let emitProduct = 1;
                for (let u = t - d; u < t; u += 1) {
                    emitProduct *= emission[s]?.[obs[u] ?? 0] ?? 0;
                }
                yield frame(
                    3,
                    `Emission product over ${d} step(s) is ${fmt(emitProduct)}.`,
                    {
                        alpha: new Map<string, EntityState>([[`${t},${s}`, "comparing"]]),
                        obs: new Map(
                            Array.from(
                                { length: d },
                                (_, u) => [t - d + u, "highlight"] as [number, EntityState],
                            ),
                        ),
                    },
                    { t, state: s, duration: d, emissionProduct: emitProduct },
                );

                let contribution = 0;
                if (t - d === 0) {
                    const base = (start[s] ?? 0) * dur * emitProduct;
                    contribution += base;
                    yield frame(
                        4,
                        `First segment: pi[${s}] * D[${s}][${d}] * emissions = ${fmt(base)}.`,
                        {
                            alpha: new Map<string, EntityState>([[`${t},${s}`, "comparing"]]),
                            state: new Map<number, EntityState>([[s, "active"]]),
                        },
                        { t, state: s, duration: d, contribution: base },
                    );
                } else {
                    for (let p = 0; p < sCount; p += 1) {
                        const prev = alpha[t - d]?.[p] ?? 0;
                        if (prev === 0) {
                            continue;
                        }
                        const part = prev * (transition[p]?.[s] ?? 0) * dur * emitProduct;
                        contribution += part;
                        yield frame(
                            4,
                            `From state ${states[p] ?? p} at time ${t - d}: ${fmt(prev)} * A * D * emissions = ${fmt(part)}.`,
                            {
                                alpha: new Map<string, EntityState>([
                                    [`${t - d},${p}`, "active"],
                                    [`${t},${s}`, "comparing"],
                                ]),
                                state: new Map<number, EntityState>([
                                    [p, "active"],
                                    [s, "comparing"],
                                ]),
                            },
                            { t, state: s, duration: d, previous: p, contribution: part },
                        );
                    }
                }

                alpha[t]![s] = (alpha[t]?.[s] ?? 0) + contribution;
                yield frame(
                    2,
                    `alpha[${t}][${s}] = ${fmt(alpha[t]?.[s] ?? 0)} after duration ${d}.`,
                    {
                        alpha: new Map<string, EntityState>([[`${t},${s}`, "highlight"]]),
                    },
                    { t, state: s, duration: d, alpha: alpha[t]?.[s] ?? 0 },
                );
            }
        }
    }

    const total = tMax === 0 ? 1 : (alpha[tMax] ?? []).reduce((sum, value) => sum + value, 0);
    yield frame(
        5,
        `Likelihood of ${obs.join("")} is the sum over final states: ${fmt(total)}.`,
        {
            alpha: new Map(
                Array.from(
                    { length: sCount },
                    (_, s) => [`${tMax},${s}`, "sorted"] as [string, EntityState],
                ),
            ),
        },
        { total },
    );
}

const module: AlgorithmModule = {
    id: "hidden-semi-markov-forward",
    name: "Hidden Semi-Markov Forward",
    category: "dynamic-programming",
    complexity: { time: "O(T²·S²·D)", space: "O(T·S)" },
    defaultInput: {
        observations: [0, 1, 0, 0, 1],
        states: ["A", "B"],
        start: [0.6, 0.4],
        transition: [
            [0.7, 0.3],
            [0.4, 0.6],
        ],
        duration: [
            [0.5, 0.3, 0.2],
            [0.2, 0.5, 0.3],
        ],
        emission: [
            [0.8, 0.2],
            [0.3, 0.7],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up alpha[0][s] <- 0, observations, durations, emissions, and start weights pi",
        "for end times t from 1 to T and each state s: alpha[t][s] collects segments ending at t",
        "for each possible duration d: add the contribution to alpha[t][s]",
        "multiply by duration prob D[s][d] and the emission product over the d observations",
        "if t-d = 0 use pi[s], otherwise sum over previous states p: alpha[t-d][p] * A[p][s]",
        "answer <- sum over s of alpha[T][s], the likelihood of the observation sequence",
    ],
    education: {
        intuition:
            "An ordinary HMM decides at every step whether to stay or move. An HSMM instead commits to a whole segment: a state, a duration, and the observations emitted during that duration. The forward pass ends a segment at time t in state s, looks back d steps for the previous segment, and adds the probability of that extension. Summing over every possible last segment avoids double counting because a segmentation has exactly one last segment.",
        invariants: [
            "alpha[t][s] sums the probability of every segmentation of o[0..t-1] whose final segment has state s and ends exactly at t.",
            "alpha[0][s] is zero: no segment has ended before the first observation.",
            "A contribution multiplies the previous forward value, the transition, the duration probability, and every emission in the segment.",
            "The likelihood is the sum of alpha[T][s] over all states s.",
        ],
        correctness:
            "Every segmentation of the first t observations has a unique final segment with state s, duration d, and start time t-d. Removing that segment leaves a segmentation of the first t-d observations, or the empty prefix when t-d = 0. The recurrence adds exactly the probability of each such case, so by induction on t it sums every segmentation exactly once. Summing the final row therefore yields the total likelihood.",
        complexityRationale:
            "There are T*S forward entries. Each considers up to D durations and up to S predecessor states, and the emission product inside a duration costs up to D more multiplications. The table itself stores T*S values, and the rendered frames copy it once per step.",
        uses: [
            "Speech recognition with explicit phoneme durations",
            "Activity recognition with minimum dwell times",
            "Equipment health monitoring with sojourn times",
            "Segmentation of biological sequences into variable-length domains",
        ],
        references: [
            "Rabiner, L. R., 'A tutorial on hidden Markov models and selected applications in speech recognition', Proceedings of the IEEE 77(2), 1989",
            "Murphy, K. P., Machine Learning: A Probabilistic Perspective, MIT Press, Chapter 18 (Hidden semi-Markov models)",
            "Yu, S.-Z., 'Hidden semi-Markov models', Artificial Intelligence 174(2), 2010",
        ],
        workedExample:
            "With two states, durations capped at 3, and the observation sequence 0 1 0 0 1, the first segment can be state A for one step (emitting 0), state A for two steps (emitting 0 1), and so on. Each choice leaves a shorter suffix whose forward value is already known, so the DP adds start * duration * emission for the first segment and alpha * transition * duration * emission for later ones. The final row sums to the total likelihood of 0 1 0 0 1.",
    },
};

export default module;
