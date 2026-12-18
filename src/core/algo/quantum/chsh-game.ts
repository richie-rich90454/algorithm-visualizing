/**
 * chsh-game.ts - CHSH Nonlocal Game
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Alice and Bob each receive one bit and must answer with one bit after being
 * separated, so they can only agree on a strategy in advance. They win when
 * the xor of their answers equals the and of their questions. Any classical
 * strategy wins at most three of the four question pairs on average. Sharing a
 * Bell pair and measuring at the right angles raises the winning probability
 * to cosine squared of pi over eight, about 0.8536, which is the Tsirelson
 * bound for this game.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) for the four question pairs and the 16 classical strategies
 *   Space: O(1) for the strategy table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is a table with one row per question pair (x, y).
 *   - Columns are x, y, the required answer, both measurement angles, and the
 *     quantum winning probability.
 *   - The row being evaluated is yellow; finished rows are green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const ALICE_ANGLES = [0, Math.PI / 4];
const BOB_ANGLES = [Math.PI / 8, -Math.PI / 8];

function angleLabel(angle: number): string {
    if (Math.abs(angle) < 1e-12) return "0";
    const eighth = angle / (Math.PI / 8);
    const rounded = Math.round(eighth);
    const sign = rounded < 0 ? "-" : "";
    const magnitude = Math.abs(rounded);
    if (magnitude === 1) return `${sign}pi/8`;
    if (magnitude === 2) return `${sign}pi/4`;
    return `${sign}${magnitude}pi/8`;
}

/** Probability that the Bell-pair strategy wins for questions x and y. */
function quantumWin(x: number, y: number): number {
    const difference = (ALICE_ANGLES[x] ?? 0) - (BOB_ANGLES[y] ?? 0);
    return (x & y) === 1 ? Math.sin(difference) ** 2 : Math.cos(difference) ** 2;
}

/** Best average win rate over all 16 deterministic one-bit strategies. */
function classicalBest(): number {
    let best = 0;
    for (let alice = 0; alice < 4; alice += 1) {
        for (let bob = 0; bob < 4; bob += 1) {
            let wins = 0;
            for (let x = 0; x < 2; x += 1) {
                for (let y = 0; y < 2; y += 1) {
                    const answer = ((alice >> x) & 1) ^ ((bob >> y) & 1);
                    if (answer === (x & y)) wins += 1;
                }
            }
            best = Math.max(best, wins / 4);
        }
    }
    return best;
}

function makeCells(
    quantum: Array<number | null>,
    active: number,
    finalState: boolean,
): VisualEntity[] {
    const headers = ["x", "y", "x and y", "Alice angle", "Bob angle", "P(win)"];
    const entities: VisualEntity[] = headers.map((label, col) => ({
        id: `head-${col}`,
        type: "cell",
        label,
        value: label,
        state: "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: -1, col, role: "header" },
    }));
    for (let row = 0; row < 4; row += 1) {
        const x = row >> 1;
        const y = row & 1;
        const values = [
            String(x),
            String(y),
            String(x & y),
            angleLabel(ALICE_ANGLES[x] ?? 0),
            angleLabel(BOB_ANGLES[y] ?? 0),
            quantum[row] === null || quantum[row] === undefined
                ? "-"
                : (quantum[row] as number).toFixed(4),
        ];
        values.forEach((display, col) => {
            let state: EntityState = "idle";
            if (finalState) state = "sorted";
            else if (row === active) state = "comparing";
            else if (quantum[row] !== null && quantum[row] !== undefined) state = "sorted";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: display,
                value: display,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, x, y },
            });
        });
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rounds?: number } | null) ?? {};
    const rounds = Math.max(1, Math.min(4, Math.floor(task.rounds ?? 4)));
    const best = classicalBest();
    const quantum: Array<number | null> = [null, null, null, null];
    let step = 0;

    const meta = (phase: string, active: number, done: boolean) => {
        const filled = quantum.filter((value): value is number => value !== null);
        const average =
            filled.length > 0 ? filled.reduce((sum, value) => sum + value, 0) / filled.length : 0;
        return {
            rows: 5,
            cols: 6,
            phase,
            active,
            quantum: quantum.map((value) => value ?? -1),
            classicalBest: best,
            average,
            bound: (2 + Math.SQRT2) / 4,
            done,
        };
    };

    yield {
        stepNumber: step++,
        entities: makeCells(quantum, -1, false),
        edges: [],
        description:
            "Alice and Bob share one Bell pair and may only agree on measurement angles in advance.",
        codeLineNumber: 0,
        layout: "grid",
        meta: meta("init", -1, false),
    };

    for (let round = 0; round < rounds; round += 1) {
        const x = round >> 1;
        const y = round & 1;
        const aliceIndex = x === 0 ? 1 : 2;
        yield {
            stepNumber: step++,
            entities: makeCells(quantum, round, false),
            edges: [],
            description: `Question x=${x}: Alice measures at angle ${angleLabel(ALICE_ANGLES[x] ?? 0)}.`,
            codeLineNumber: aliceIndex,
            layout: "grid",
            meta: meta("alice", round, false),
        };
        const bobIndex = y === 0 ? 3 : 4;
        yield {
            stepNumber: step++,
            entities: makeCells(quantum, round, false),
            edges: [],
            description: `Question y=${y}: Bob measures at angle ${angleLabel(BOB_ANGLES[y] ?? 0)}.`,
            codeLineNumber: bobIndex,
            layout: "grid",
            meta: meta("bob", round, false),
        };
        const probability = quantumWin(x, y);
        quantum[round] = probability;
        yield {
            stepNumber: step++,
            entities: makeCells(quantum, round, false),
            edges: [],
            description: `Answers must satisfy a xor b = ${x & y}; the Bell strategy wins with probability ${probability.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta("outcome", round, false),
        };
    }

    const average = quantum.reduce<number>((sum, value) => sum + (value ?? 0), 0) / rounds;
    yield {
        stepNumber: step++,
        entities: makeCells(quantum, -1, true),
        edges: [],
        description: `Averaging over the ${rounds} question(s) gives ${average.toFixed(6)} for the quantum strategy.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta("average", -1, false),
    };
    yield {
        stepNumber: step++,
        entities: makeCells(quantum, -1, true),
        edges: [],
        description: `Done: ${average.toFixed(6)} beats the classical maximum ${best.toFixed(6)} but stays under the Tsirelson bound ${((2 + Math.SQRT2) / 4).toFixed(6)}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: meta("done", -1, true),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Two players who cannot communicate still share a strategy, and classical strategies are just lookup tables from a question bit to an answer bit. A shared entangled pair gives them something stronger: each measurement outcome is random, but the two outcomes are correlated, and choosing the angle based on the question tunes that correlation to the rule they need. For three of the four questions they need equal answers, and for the fourth they need different ones, so a single well-chosen angle offset wins all four more than three quarters of the time.",
        invariants: [
            "A deterministic classical strategy is a pair of functions from one bit to one bit.",
            "The required answer relation is a xor b equals x and y.",
            "Every quantum winning probability lies between zero and one.",
        ],
        correctness:
            "Enumerating the 16 deterministic strategies shows that at most three of the four question pairs can be won by any of them, giving the classical value three quarters. For the quantum strategy, measuring a Bell state at angle difference delta yields equal outcomes with probability cos squared delta and different outcomes with probability sin squared delta. With Alice at zero or pi over four and Bob at plus or minus pi over eight, each of the four pairs has angle difference with magnitude pi over eight, and the required relation matches the parity, so every pair wins with probability cos squared pi over eight. The average is therefore also cos squared pi over eight.",
        complexityRationale:
            "There are four question pairs and 16 classical strategies, each checked in constant time, so the whole computation is constant work and constant storage regardless of any input size.",
        uses: [
            "Certifying that a device produced genuine quantum correlations",
            "Device-independent quantum key distribution",
            "Teaching Bell inequalities and quantum advantage",
        ],
        references: [
            "Clauser, Horne, Shimony, and Holt, Proposed Experiment to Test Local Hidden-Variable Theories, 1969",
            "Tsirelson, Quantum Generalizations of Bell's Inequality, 1980",
            "Nielsen and Chuang, Quantum Computation and Quantum Information, Chapter 2",
        ],
        workedExample:
            "For questions (1,1) the players need different answers. Alice measures at pi over four and Bob at minus pi over eight, a difference of three pi over eight, so the probability of different answers is sin squared three pi over eight, which equals cos squared pi over eight and is about 0.8536. Overall, no deterministic classical strategy wins more than three of the four pairs on average.",
    },
    id: "chsh-game",
    name: "CHSH Game",
    category: "quantum",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { rounds: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "share one Bell pair, one qubit to Alice and one to Bob",
        "Alice measures at angle zero when her question is zero",
        "Alice measures at angle pi over four when her question is one",
        "Bob measures at angle pi over eight when his question is zero",
        "Bob measures at angle minus pi over eight when his question is one",
        "they win when the xor of their answers equals the and of the questions",
        "average the winning probability over the four equally likely questions",
        "done: report the quantum value against the classical three quarters",
    ],
};

export default module;
