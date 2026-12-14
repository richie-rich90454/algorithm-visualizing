/**
 * counterpoint-species-dp.ts - Species Counterpoint by Dynamic Programming
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * First-species counterpoint sets one counterpoint note against each note of a
 * fixed cantus firmus. The rules are local: consonant intervals, smooth melodic
 * motion, and no parallel perfect fifths or octaves. Because the allowed next
 * note depends only on the previous counterpoint note, the best line can be
 * found with a DP over (cantus position, previous pitch):
 *
 *   dp[i][p] <- max over q of dp[i-1][q]
 *                + consonance(cantus[i], p)
 *                + motion(cantus[i-1], cantus[i], q, p)
 *                + melodic(q, p)
 *
 * A backtrack through the recorded argmax recovers the melody itself.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * P^2) for n cantus notes and P candidate pitches
 *   Space: O(n * P) for the score table and the predecessor table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are cantus positions, columns are candidate counterpoint pitches.
 *   - The cell being filled is YELLOW; its best predecessor is BLUE.
 *   - The backtracked melody is GREEN.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_CANTUS = [0, 2, 4, 2, 0];
const DEFAULT_RANGE = 8;
const DISSONANCE = -100;

/** Distance to the nearest octave, so an interval and its inversion score alike. */
function intervalClass(a: number, b: number): number {
    const distance = Math.abs(a - b) % 12;
    return Math.min(distance, 12 - distance);
}

/** Perfect consonances are the unison, fifth, and octave. */
function isPerfect(cf: number, cp: number): boolean {
    const value = intervalClass(cf, cp);
    return value === 0 || value === 7;
}

/** Imperfect consonances (thirds and sixths) are the smooth middle ground. */
function consonance(cf: number, cp: number): number {
    const value = intervalClass(cf, cp);
    if (value === 0 || value === 7) return 3;
    if (value === 3 || value === 4) return 5;
    return DISSONANCE;
}

/** Reward contrary motion and punish parallel or similar perfect intervals. */
function motion(previousCf: number, cf: number, previousCp: number, cp: number): number {
    const cfDirection = Math.sign(cf - previousCf);
    const cpDirection = Math.sign(cp - previousCp);
    const previousPerfect = isPerfect(previousCf, previousCp);
    const currentPerfect = isPerfect(cf, cp);
    if (cfDirection !== 0 && cfDirection === cpDirection) {
        if (previousPerfect && currentPerfect) return -25;
        if (currentPerfect) return -8;
        return 0;
    }
    if (cfDirection !== 0 && cpDirection !== 0) return 4;
    return 1;
}

/** Prefer steps, tolerate small leaps, and discourage large jumps and repeats. */
function melodic(previous: number, current: number): number {
    const leap = Math.abs(current - previous);
    if (leap === 0) return -2;
    if (leap <= 2) return 3;
    if (leap <= 4) return 0;
    return -5;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { cantus?: number[]; range?: number } | null) ?? {};
    const cantus =
        Array.isArray(task.cantus) && task.cantus.length > 0
            ? task.cantus.map((note) => Math.round(Number(note)) || 0)
            : DEFAULT_CANTUS;
    const range =
        typeof task.range === "number" && Number.isFinite(task.range)
            ? Math.max(2, Math.min(12, Math.floor(task.range)))
            : DEFAULT_RANGE;
    const n = cantus.length;
    const pitches = Array.from({ length: range }, (_, index) => index);
    const dp: number[][] = Array.from({ length: n }, () => new Array<number>(range).fill(Number.NEGATIVE_INFINITY));
    const choice: number[][] = Array.from({ length: n }, () => new Array<number>(range).fill(-1));
    let step = 0;

    const makeCells = (states: Map<string, EntityState>): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let row = 0; row < n; row += 1) {
            for (let col = 0; col < range; col += 1) {
                const value = dp[row]?.[col] ?? Number.NEGATIVE_INFINITY;
                const filled = Number.isFinite(value);
                cells.push({
                    id: `dp-${row}-${col}`,
                    type: "cell" as const,
                    label: filled ? String(Math.round(value)) : ".",
                    value: filled ? value : ".",
                    state: states.get(`dp-${row}-${col}`) ?? (filled ? "visited" : "idle"),
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, cantus: cantus[row] ?? 0, pitch: col },
                });
            }
        }
        return cells;
    };

    const frame = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { cantus: [...cantus], range, ...meta },
    });

    yield frame(0, `Set up a ${n} x ${range} score table for [${cantus.join(", ")}].`);

    for (const pitch of pitches) {
        dp[0]![pitch] = 2 * consonance(cantus[0] ?? 0, pitch);
        yield frame(
            1,
            `Opening note ${pitch}: consonance with ${cantus[0]} gives ${dp[0]?.[pitch]}.`,
            new Map([[`dp-0-${pitch}`, "active"]]),
            { pitch, score: dp[0]?.[pitch] ?? 0 },
        );
    }

    for (let i = 1; i < n; i += 1) {
        yield frame(2, `Row ${i}: score every candidate against cantus note ${cantus[i]}.`, new Map(), { row: i });
        for (const pitch of pitches) {
            let best = Number.NEGATIVE_INFINITY;
            let bestPrevious = -1;
            for (const previous of pitches) {
                const base = dp[i - 1]?.[previous] ?? Number.NEGATIVE_INFINITY;
                if (!Number.isFinite(base)) continue;
                const total =
                    base +
                    consonance(cantus[i] ?? 0, pitch) +
                    motion(cantus[i - 1] ?? 0, cantus[i] ?? 0, previous, pitch) +
                    melodic(previous, pitch);
                if (total > best) {
                    best = total;
                    bestPrevious = previous;
                }
            }
            yield frame(
                3,
                `Pitch ${pitch}: every previous pitch was compared; the best total so far is ${Math.round(best)}.`,
                new Map([
                    [`dp-${i - 1}-${bestPrevious}`, "comparing"],
                    [`dp-${i}-${pitch}`, "active"],
                ]),
                { row: i, pitch, previous: bestPrevious, best },
            );
            if (bestPrevious >= 0) {
                yield frame(
                    4,
                    `Keep predecessor ${bestPrevious} for pitch ${pitch} with total ${Math.round(best)}.`,
                    new Map([
                        [`dp-${i - 1}-${bestPrevious}`, "comparing"],
                        [`dp-${i}-${pitch}`, "active"],
                    ]),
                    { row: i, pitch, previous: bestPrevious, best },
                );
            }
            dp[i]![pitch] = best;
            choice[i]![pitch] = bestPrevious;
            yield frame(
                5,
                `dp[${i}][${pitch}] = ${Math.round(best)}.`,
                new Map([[`dp-${i}-${pitch}`, "active"]]),
                { row: i, pitch, best },
            );
        }
    }

    let bestPitch = 0;
    for (const pitch of pitches) {
        if ((dp[n - 1]?.[pitch] ?? Number.NEGATIVE_INFINITY) > (dp[n - 1]?.[bestPitch] ?? Number.NEGATIVE_INFINITY)) {
            bestPitch = pitch;
        }
    }
    const answer = dp[n - 1]?.[bestPitch] ?? Number.NEGATIVE_INFINITY;
    yield frame(
        6,
        `Best final cell is pitch ${bestPitch} with score ${Math.round(answer)}.`,
        new Map([[`dp-${n - 1}-${bestPitch}`, "sorted"]]),
        { pitch: bestPitch, answer },
    );

    const line = new Array<number>(n).fill(0);
    const pathStates = new Map<string, EntityState>();
    let pitch = bestPitch;
    for (let i = n - 1; i >= 0; i -= 1) {
        line[i] = pitch;
        pathStates.set(`dp-${i}-${pitch}`, "path");
        yield frame(
            7,
            `Backtrack: cantus ${cantus[i]} against counterpoint ${pitch}.`,
            pathStates,
            { row: i, pitch },
        );
        if (i > 0) pitch = choice[i]?.[pitch] ?? 0;
    }

    yield frame(
        8,
        `Done: counterpoint [${line.join(", ")}] scores ${Math.round(answer)}.`,
        pathStates,
        { answer, counterpoint: line },
    );
}

const module: AlgorithmModule = {
    id: "counterpoint-species-dp",
    name: "Species Counterpoint (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(n·P²)", space: "O(n·P)" },
    defaultInput: { cantus: DEFAULT_CANTUS, range: DEFAULT_RANGE },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the score table: rows are cantus notes, columns are candidate pitches",
        "score the opening note; only consonant intervals survive against the first cantus note",
        "for each later cantus note i and candidate pitch p",
        "try every previous pitch q: total <- dp[i-1][q] + consonance + motion + melodic",
        "keep the best total and remember the predecessor q for p",
        "dp[i][p] <- best total",
        "read the best final cell as the answer",
        "backtrack through the recorded predecessors to recover the melody",
        "done: report the counterpoint line and its score",
    ],
    education: {
        intuition:
            "Counterpoint is a chain of local decisions: each new note is judged against the cantus note beside it and against the note just before it. That is exactly what a DP state needs, so the state is the pair (position, previous pitch), and the best score for each state is kept instead of re-exploring every melody.",
        invariants: [
            "dp[i][p] is the best score of any counterpoint prefix of length i + 1 that ends on pitch p.",
            "A cell is final before any later row reads it, because rows are filled left to right.",
            "The recorded predecessor of a final cell always points to a final cell in the previous row.",
        ],
        correctness:
            "Every counterpoint line of length i + 1 ending on p extends exactly one line of length i ending on some q, and its score is the old score plus the three local terms. Taking the maximum over q therefore considers every possible extension, and induction on i shows each cell holds the true best prefix score. The final maximum over the last row is the best complete line, and following the recorded predecessors reproduces it.",
        complexityRationale:
            "There are n rows and P columns, and each cell compares P predecessors, so the time is O(n * P^2). The score and predecessor tables each hold n * P entries, giving O(n * P) space.",
        uses: [
            "Teaching local-rule optimization in music theory",
            "Modeling voice leading and harmony exercises",
            "A small example of sequence DP with a backtracked witness",
        ],
        references: [
            "Fux, Gradus ad Parnassum (1725), the classic counterpoint treatise",
            "Jeppesen, Counterpoint: The Polyphonic Vocal Style of the Sixteenth Century, Dover",
            "Cormen et al., Introduction to Algorithms, Chapter 15 (dynamic programming)",
        ],
        workedExample:
            "With cantus [0, 2, 4, 2, 0] and eight candidate pitches, the opening row rewards fifths and octaves. Row by row the DP prefers stepwise contrary motion, so a line such as 4, 2, 0, 2, 4 stays consonant while moving opposite the cantus. Parallel perfect intervals are penalized so heavily that the optimum avoids them.",
    },
};

export default module;
