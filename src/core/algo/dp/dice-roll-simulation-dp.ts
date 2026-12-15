/**
 * dice-roll-simulation-dp.ts - Dice Roll Simulation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Count the sequences of n rolls of a six-sided die in which face f never
 * appears more than rollMax[f] times in a row. The state is the last face and
 * the length of its current run:
 *
 *   dp[face][run] = number of valid sequences ending in `face`
 *                   repeated exactly `run` times
 *
 * Extending the same face increases the run, while switching to any other
 * face starts a new run of length one. Runs longer than the limit are dropped.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * 6 * maxRun * 6)
 *   Space: O(6 * maxRun) for the two layers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per (face, run) state, labeled with its count.
 *   - The state being expanded is YELLOW (comparing).
 *   - Reached states are BLUE (visited) and the final total is GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Input = { n?: number; rollMax?: number[] };

const FACES = 6;
const DEFAULT_ROLL_MAX = [1, 1, 2, 2, 2, 3];

/** Clamp an arbitrary input to an integer in [lo, hi], or use the fallback. */
function clampInt(value: unknown, lo: number, hi: number, fallback: number): number {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(lo, Math.min(hi, Math.floor(num)));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const n = clampInt(task.n, 1, 8, 5);
    const raw = Array.isArray(task.rollMax) ? task.rollMax : DEFAULT_ROLL_MAX;
    const rollMax = Array.from({ length: FACES }, (_, face) =>
        clampInt(raw[face], 1, 4, DEFAULT_ROLL_MAX[face] as number),
    );
    const maxRun = Math.max(...rollMax);

    let dp: number[][] = Array.from({ length: FACES }, () => new Array<number>(maxRun + 1).fill(0));
    let step = 0;

    const total = (table: number[][]): number =>
        table.reduce((sum, row) => sum + row.reduce((rowSum, value) => rowSum + value, 0), 0);

    const cells = (currentFace: number, currentRun: number): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let face = 0; face < FACES; face += 1) {
            for (let run = 1; run <= maxRun; run += 1) {
                const count = dp[face]?.[run] ?? 0;
                const allowed = run <= (rollMax[face] as number);
                let state: EntityState = "idle";
                if (face === currentFace && run === currentRun) {
                    state = "comparing";
                } else if (count > 0) {
                    state = "visited";
                } else if (!allowed) {
                    state = "unvisited";
                }
                entities.push({
                    id: `cell-${face}-${run}`,
                    type: "cell" as const,
                    label: count > 0 ? String(count) : allowed ? "." : "x",
                    value: count,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { face: face + 1, run, count, allowed },
                });
            }
        }
        return entities;
    };

    const emit = (
        line: number,
        description: string,
        face = -1,
        run = -1,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(face, run),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { length: 0, total: total(dp), face: face + 1, run, ...extra },
    });

    yield emit(0, `Allocate a ${FACES} by ${maxRun} table of run counts and zero it.`);
    for (let face = 0; face < FACES; face += 1) {
        (dp[face] as number[])[1] = 1;
    }
    yield emit(1, "Length 1: each face has exactly one sequence at run length 1.");

    for (let length = 2; length <= n; length += 1) {
        yield emit(2, `Build all valid sequences of length ${length}.`, -1, -1, { length });
        const next: number[][] = Array.from({ length: FACES }, () =>
            new Array<number>(maxRun + 1).fill(0),
        );
        yield emit(3, "Clear the next layer to all zeros.", -1, -1, { length });

        for (let face = 0; face < FACES; face += 1) {
            for (let run = 1; run <= maxRun; run += 1) {
                const count = dp[face]?.[run] ?? 0;
                if (count === 0) continue;
                yield emit(
                    4,
                    `Expand face ${face + 1} at run ${run} with count ${count}.`,
                    face,
                    run,
                    { length },
                );
                yield emit(5, "Choose the next face: repeat this one or switch.", face, run, {
                    length,
                });

                if (run < (rollMax[face] as number)) {
                    (next[face] as number[])[run + 1] =
                        ((next[face] as number[])[run + 1] ?? 0) + count;
                    yield emit(
                        6,
                        `Repeat face ${face + 1} to run ${run + 1}: add ${count}.`,
                        face,
                        run,
                        { length },
                    );
                }

                for (let other = 0; other < FACES; other += 1) {
                    if (other === face) continue;
                    (next[other] as number[])[1] = ((next[other] as number[])[1] ?? 0) + count;
                }
                yield emit(
                    7,
                    `Switch to any of the other 5 faces: add ${count} to each run of length 1.`,
                    face,
                    run,
                    { length },
                );
            }
        }

        dp = next;
        yield emit(8, `After length ${length}: ${total(dp)} valid sequence(s).`, -1, -1, {
            length,
            total: total(dp),
        });
    }

    yield emit(9, `Answer: ${total(dp)} valid sequences of length ${n}.`, -1, -1, {
        length: n,
        sequences: total(dp),
    });
}

const module: AlgorithmModule = {
    id: "dice-roll-simulation-dp",
    name: "Dice Roll Simulation (Run-Length DP)",
    category: "dynamic-programming",
    complexity: { time: "O(n * 6 * maxRun * 6)", space: "O(6 * maxRun)" },
    defaultInput: { n: 5, rollMax: DEFAULT_ROLL_MAX },
    visualType: "grid",
    run,
    pseudocode: [
        "zero the dp table indexed by last face and current run length",
        "for every face, set dp[face][1] <- 1 for sequences of length 1",
        "for each length from 2 to n",
        "  clear the next table",
        "  for every face and run with a positive count",
        "    choose the next face",
        "    if the next face repeats and the run is below its limit: extend the run",
        "    if the next face differs: start a new run of length 1",
        "  replace dp with the next table",
        "answer <- sum of all counts after n rolls",
    ],
    education: {
        intuition:
            "A sequence is legal as long as no face overstays its run limit. The only thing the future cares about is which face came last and how long its current streak is, so those two values form the state. Each state feeds one longer streak of the same face and five fresh streaks of other faces, and the layer of length L depends only on the layer of length L-1.",
        invariants: [
            "dp[face][run] counts exactly the legal sequences ending in `face` with a streak of `run`.",
            "Every stored run satisfies run <= rollMax[face].",
            "The sum over the layer equals the number of legal sequences of the current length.",
        ],
        correctness:
            "Every legal sequence of length L has a unique last face and run length, so it is counted in exactly one state. Removing the last roll gives a legal sequence of length L-1, which is either the same face with a run one shorter or a different face with any run. The transition adds each predecessor exactly once, and states over the limit are never written, so induction on L shows the table counts precisely the legal sequences.",
        complexityRationale:
            "There are O(6 * maxRun) states per layer, each spending O(6) work on the switch transitions, over n layers, giving O(n * 6 * maxRun * 6) time. Only two layers are retained, so the space is O(6 * maxRun).",
        uses: [
            "Counting constrained strings and passwords",
            "Modeling run limits in games of chance",
            "A template for state machines with bounded memory",
        ],
        references: [
            "Graham, Knuth, and Patashnik, Concrete Mathematics, Addison-Wesley",
            "Knuth, The Art of Computer Programming, Volume 1, Addison-Wesley",
        ],
        workedExample:
            "With n = 2 and every limit equal to 1, a repeated face is forbidden, so the first roll has 6 choices and the second must differ: 6 * 5 = 30 sequences. The table reaches this as six states of run 1, each spreading one count to the five other faces.",
    },
};

export default module;
