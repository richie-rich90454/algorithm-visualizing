/**
 * k-best-viterbi.ts - K-Best Viterbi (List Viterbi)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Instead of one best path, keep the K best scores ending in every state at
 * every step:
 *
 *   list[t][s] = top K of { score + transition[p][s] + emission[t][s] }
 *                over every p and every score in list[t-1][p].
 *
 * Merging the final lists gives the K best path scores in the trellis. Keeping
 * more than one score per state is what lets the second-best path overtake the
 * Viterbi path at a later step.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * S^2 * K log K)
 *   Space: O(T * S * K)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row per time step and one column per state.
 *   - Each cell lists its retained scores from best to worst; the cell being
 *     processed is active and its source states are comparing.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - list[t][s] is sorted in non-increasing order and has at most K entries.
 *   - The final top score equals the ordinary Viterbi score.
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
 * K-best Viterbi over a trellis.
 *
 * @param input `{ initial, transition, emission, k }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            initial?: number[];
            transition?: number[][];
            emission?: number[][];
            k?: number;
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
    ).slice(0, 50);
    const K = Math.max(1, Math.min(20, Math.floor(Number(task.k ?? 3)) || 3));
    const T = emission.length;
    const S = initial.length;
    const lists: number[][][] = Array.from({ length: T }, () =>
        Array.from({ length: S }, () => [] as number[]),
    );
    let step = 0;

    const display = (): Array<Array<number | string>> =>
        lists.map((row) => row.map((scores) => (scores.length ? scores.join("|") : "\u00b7")));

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
        lists[0]![s] = [(initial[s] ?? 0) + (emission[0]?.[s] ?? 0)];
    }
    yield frame(
        0,
        new Map(Array.from({ length: S }, (_, s) => [`0,${s}`, "sorted"] as [string, EntityState])),
        `Initialize each state at step 0 with a single score; keep K = ${K}.`,
        { T, S, K },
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
            `Step ${t}: extend the retained scores from step ${t - 1}.`,
            { t },
        );
        for (let s = 0; s < S; s += 1) {
            yield frame(
                2,
                new Map([
                    [`${t},${s}`, "active"],
                    ...Array.from(
                        { length: S },
                        (_, p) => [`${t - 1},${p}`, "comparing"] as [string, EntityState],
                    ),
                ]),
                `Build the candidate list for state ${s}.`,
                { t, s },
            );

            const candidates: number[] = [];
            for (let p = 0; p < S; p += 1) {
                for (const score of lists[t - 1]?.[p] ?? []) {
                    candidates.push(score + (transition[p]?.[s] ?? 0) + (emission[t]?.[s] ?? 0));
                }
            }
            yield frame(
                3,
                new Map([
                    [`${t},${s}`, "active"],
                    ...Array.from(
                        { length: S },
                        (_, p) => [`${t - 1},${p}`, "highlight"] as [string, EntityState],
                    ),
                ]),
                `State ${s} has ${candidates.length} candidates: ${candidates.join(", ")}.`,
                { t, s, candidates: [...candidates] },
            );

            const kept = [...candidates].sort((a, b) => b - a).slice(0, K);
            lists[t]![s] = kept;
            yield frame(
                4,
                new Map([[`${t},${s}`, "sorted"]]),
                `Keep the top ${kept.length}: ${kept.join(", ")}.`,
                { t, s, kept: [...kept] },
            );
        }
    }

    const finalScores = lists[T - 1]!.flat()
        .sort((a, b) => b - a)
        .slice(0, K);
    yield frame(
        5,
        new Map(
            Array.from(
                { length: S },
                (_, s) => [`${T - 1},${s}`, "highlight"] as [string, EntityState],
            ),
        ),
        `Merge the last column into the global top ${finalScores.length}: ${finalScores.join(", ")}.`,
        { finalScores: [...finalScores] },
    );

    yield frame(
        6,
        new Map(
            Array.from(
                { length: S },
                (_, s) => [`${T - 1},${s}`, "sorted"] as [string, EntityState],
            ),
        ),
        `Done: the K best path scores are ${finalScores.join(", ")}.`,
        { bestScores: [...finalScores] },
    );
}

/** The K-best Viterbi module, registered with the engine. */
const module: AlgorithmModule = {
    id: "k-best-viterbi",
    name: "K-Best Viterbi",
    category: "dynamic-programming",
    complexity: { time: "O(T * S^2 * K log K)", space: "O(T * S * K)" },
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
        k: 3,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set list[0][s] <- { initial[s] + emission[0][s] } for every state",
        "for t <- 1 to T-1: for each state s",
        "for each previous state p and each score in list[t-1][p]:",
        "candidate <- score + transition[p][s] + emission[t][s]",
        "sort the candidates and keep the largest K in list[t][s]",
        "merge the final column and keep the largest K overall",
        "done: report the K best path scores",
    ],
    education: {
        intuition:
            "The best path at a later step may come from the second-best path at an earlier state, so discarding all but the single best score per state can lose the global second-best path. Keeping the K best scores per state preserves exactly the candidates that can still finish in the global top K.",
        invariants: [
            "Every list is sorted in non-increasing order.",
            "No list holds more than K scores.",
            "After step t, list[t][s] contains the K best scores of paths ending at s.",
        ],
        correctness:
            "Any path ending at (t, s) is a path ending at some (t-1, p) extended by one transition and one emission. If a candidate were missing from list[t-1][p] because it ranked below K, then at least K better paths already end at p, and each of them extends to a path at least as good, so the missing path cannot be in the global top K either. Inducting over t shows each list holds the true top K, and the final merge yields the global top K.",
        complexityRationale:
            "Each of T steps and S states gathers at most S*K candidates; sorting them costs O(SK log(SK)), which is dominated by the stated O(T*S^2*K log K) bound. The lists store T*S*K scores.",
        uses: [
            "N-best list decoding in speech recognition and machine translation",
            "Turbo and LDPC decoding with candidate lists",
            "Finding near-optimal paths when the best path is ambiguous",
        ],
        references: [
            "Forney, On Iterative Decoding and the Two-Way Algorithm, 1998",
            "Seshadri and Sundberg, List Viterbi Decoding Algorithms with Applications, IEEE Transactions on Communications, 1994",
        ],
        workedExample:
            "In a two-state trellis with K = 3, one state may end with scores 5, 3, 2 and the other with 4, 4, 1. The global three best are then 5, 4, and 4, even though only one of those fours came from the Viterbi state.",
    },
};

export default module;
