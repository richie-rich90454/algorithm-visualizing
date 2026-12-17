/**
 * mastermind-minimax-solver.ts - Mastermind Solver with Minimax Guess Choice
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Mastermind hides a four-peg code drawn from six colors. A guess earns black
 * pegs for exact matches and white pegs for right colors in wrong positions.
 * The solver keeps every code still consistent with the feedback seen so far,
 * scores each possible guess by the largest partition it could leave in the
 * worst case, and plays the guess with the smallest worst case. This greedy
 * information criterion finds any secret in at most five guesses for the
 * classic four-peg six-color game.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(turns * codes^2) with a precomputed feedback table
 *   Space: O(codes^2) for the table and O(codes) for the candidates
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid has two rows: the current guess and the feedback partition
 *     sizes over every possible black/white pair.
 *   - The actual feedback cell is green, the guess is yellow, and the final
 *     frame turns everything green.
 *   - Metadata carries the turn, worst case, remaining candidates, and verdict.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const LENGTH = 4;
const COLORS = 6;
const TOTAL = COLORS ** LENGTH;
const PATTERNS = (LENGTH + 1) ** 2;

interface MastermindInput {
    secret?: number[];
    maxTurns?: number;
}

/** All codes in base six, decoded once. */
const CODES: number[][] = Array.from({ length: TOTAL }, (_, index) => {
    const code: number[] = [];
    let value = index;
    for (let position = 0; position < LENGTH; position += 1) {
        code.push(value % COLORS);
        value = Math.floor(value / COLORS);
    }
    return code;
});

/** Black and white pegs packed as black times five plus white. */
function feedback(guess: number[], secret: number[]): number {
    let black = 0;
    const guessCounts = new Array<number>(COLORS).fill(0);
    const secretCounts = new Array<number>(COLORS).fill(0);
    for (let position = 0; position < LENGTH; position += 1) {
        const g = guess[position] ?? 0;
        const s = secret[position] ?? 0;
        if (g === s) black += 1;
        else {
            guessCounts[g] = (guessCounts[g] ?? 0) + 1;
            secretCounts[s] = (secretCounts[s] ?? 0) + 1;
        }
    }
    let white = 0;
    for (let color = 0; color < COLORS; color += 1) {
        white += Math.min(guessCounts[color] ?? 0, secretCounts[color] ?? 0);
    }
    return black * (LENGTH + 1) + white;
}

let cachedTable: Uint8Array | null = null;

/** Feedback between every ordered pair of codes, built once. */
function feedbackTable(): Uint8Array {
    if (cachedTable) return cachedTable;
    const table = new Uint8Array(TOTAL * TOTAL);
    for (let guess = 0; guess < TOTAL; guess += 1) {
        const guessCode = CODES[guess]!;
        for (let secret = 0; secret < TOTAL; secret += 1) {
            table[guess * TOTAL + secret] = feedback(guessCode, CODES[secret]!);
        }
    }
    cachedTable = table;
    return table;
}

interface Choice {
    guess: number;
    worst: number;
    distribution: number[];
}

/** Pick the guess whose worst-case feedback partition is smallest. */
function chooseGuess(candidates: number[], table: Uint8Array): Choice {
    const counts = new Int32Array(PATTERNS);
    const inCandidates = new Uint8Array(TOTAL);
    for (const candidate of candidates) inCandidates[candidate] = 1;
    let bestWorst = Number.POSITIVE_INFINITY;
    let bestGuess = 0;
    let bestDistribution: number[] = [];
    for (let guess = 0; guess < TOTAL; guess += 1) {
        counts.fill(0);
        let worst = 0;
        const row = guess * TOTAL;
        for (const candidate of candidates) {
            const pattern = table[row + candidate]!;
            const next = (counts[pattern] ?? 0) + 1;
            counts[pattern] = next;
            if (next > worst) worst = next;
        }
        const better =
            worst < bestWorst ||
            (worst === bestWorst && inCandidates[guess] === 1 && inCandidates[bestGuess] === 0);
        if (better) {
            bestWorst = worst;
            bestGuess = guess;
            bestDistribution = Array.from(counts);
        }
    }
    return { guess: bestGuess, worst: bestWorst, distribution: bestDistribution };
}

function makeCells(
    guess: number[],
    distribution: number[],
    actual: number,
    final: boolean,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const columns = PATTERNS;
    for (let row = 0; row < 2; row += 1) {
        for (let col = 0; col < columns; col += 1) {
            let label = "";
            let value = 0;
            let state: EntityState = "unvisited";
            if (row === 0 && col < LENGTH) {
                label = String(guess[col] ?? 0);
                value = guess[col] ?? 0;
                state = final ? "sorted" : "comparing";
            } else if (row === 1) {
                const count = distribution[col] ?? 0;
                if (count > 0) {
                    label = String(count);
                    value = count;
                    state = final || col === actual ? "sorted" : "idle";
                }
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    pattern: col,
                    black: Math.floor(col / (LENGTH + 1)),
                    white: col % (LENGTH + 1),
                },
            });
        }
    }
    return cells;
}

/** The Mastermind minimax generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MastermindInput | null) ?? {};
    const secret: number[] = Array.from({ length: LENGTH }, (_, position) => {
        const value = Array.isArray(task.secret)
            ? Math.floor(Number(task.secret[position] ?? 0))
            : ([1, 2, 3, 4][position] ?? 0);
        return value >= 0 && value < COLORS ? value : 0;
    });
    const secretIndex = CODES.findIndex((code) =>
        code.every((value, position) => value === secret[position]),
    );
    const maxTurns = Math.max(1, Math.min(12, Math.floor(Number(task.maxTurns ?? 8)) || 8));
    const table = feedbackTable();

    let candidates: number[] = Array.from({ length: TOTAL }, (_, index) => index);
    let step = 0;
    let solved = false;
    let turn = 0;
    let worstCase = 0;

    const meta = (extra: Record<string, number | string | boolean | number[]>) => ({
        candidates: candidates.length,
        turn,
        worstCase,
        solved,
        secret,
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: makeCells([], [], -1, false),
        edges: [],
        description: `Mastermind with ${COLORS} colors and ${LENGTH} pegs: ${TOTAL} codes are initially possible.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta({ guess: [], actual: -1, phase: "init" }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells([], [], -1, false),
        edges: [],
        description: "Turn counter starts at one; the guess will be chosen by minimax.",
        codeLineNumber: 1,
        layout: "grid",
        meta: meta({ guess: [], actual: -1, phase: "start" }),
    };
    step += 1;

    while (turn < maxTurns && !solved) {
        turn += 1;
        const choice = chooseGuess(candidates, table);
        worstCase = choice.worst;
        yield {
            stepNumber: step,
            entities: makeCells([], choice.distribution, -1, false),
            edges: [],
            description: `Scored all ${TOTAL} guesses: the best worst-case partition leaves ${worstCase} candidate(s).`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta({
                guess: [],
                actual: -1,
                phase: "score",
                distribution: choice.distribution,
            }),
        };
        step += 1;

        const guessCode = CODES[choice.guess]!;
        if (turn <= 2) {
            yield {
                stepNumber: step,
                entities: makeCells(guessCode, choice.distribution, -1, false),
                edges: [],
                description: `Chose guess [${guessCode.join(", ")}] with worst case ${worstCase}.`,
                codeLineNumber: 6,
                layout: "grid",
                meta: meta({
                    guess: guessCode,
                    actual: -1,
                    phase: "choose",
                    distribution: choice.distribution,
                }),
            };
            step += 1;
        }

        const actual = table[choice.guess * TOTAL + secretIndex]!;
        const black = Math.floor(actual / (LENGTH + 1));
        const white = actual % (LENGTH + 1);
        const nextCandidates = candidates.filter(
            (candidate) => table[choice.guess * TOTAL + candidate] === actual,
        );
        yield {
            stepNumber: step,
            entities: makeCells(guessCode, choice.distribution, actual, false),
            edges: [],
            description: `Compared the guess with the secret: ${black} black and ${white} white peg(s).`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta({
                guess: guessCode,
                actual,
                phase: "feedback",
                distribution: choice.distribution,
            }),
        };
        step += 1;

        if (choice.guess === secretIndex) {
            solved = true;
            yield {
                stepNumber: step,
                entities: makeCells(guessCode, choice.distribution, actual, true),
                edges: [],
                description: `The guess equals the secret; solved in ${turn} turn(s).`,
                codeLineNumber: 3,
                layout: "grid",
                meta: meta({
                    guess: guessCode,
                    actual,
                    phase: "solved",
                    distribution: choice.distribution,
                }),
            };
            step += 1;
            break;
        }

        candidates = nextCandidates;
        yield {
            stepNumber: step,
            entities: makeCells(guessCode, choice.distribution, actual, false),
            edges: [],
            description: `Kept only the ${candidates.length} code(s) that would have given the same feedback.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: meta({
                guess: guessCode,
                actual,
                phase: "filter",
                distribution: choice.distribution,
            }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells([], [], -1, true),
        edges: [],
        description: solved
            ? `Done: the secret [${secret.join(", ")}] was found in ${turn} turn(s).`
            : `Done: stopped after ${turn} turn(s) without resolving the secret.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: meta({ guess: [], actual: -1, phase: "done" }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Every guess splits the remaining possibilities into groups by the feedback it would produce. A good guess avoids a big group, because a big group is what you may be left with. The solver therefore rates each guess by its largest group and picks the guess whose largest group is smallest, then discards the groups that the real feedback rules out.",
        invariants: [
            "The secret is always among the candidates.",
            "Every candidate would have produced exactly the feedback observed so far.",
            "The chosen guess minimizes the maximum partition size over all codes.",
            "The candidate set never grows.",
        ],
        correctness:
            "The feedback function counts exact matches first and then matches the remaining color multiplicities, so it equals the official peg count. Filtering keeps exactly the codes that agree with the observed feedback, which preserves the secret by induction. The minimax choice does not affect correctness, only the number of turns; when the guess equals the secret the solver stops. The feedback table is exhaustive, so no partition can be missed.",
        complexityRationale:
            "Building the table costs one feedback computation per ordered pair of codes, O(codes^2). Each turn scans all guesses against all candidates, also O(codes^2), and the candidate set shrinks quickly. The table dominates space at O(codes^2).",
        uses: [
            "A compact example of information-gathering under constraints",
            "Teaching minimax and entropy-style guess selection",
            "Reconstructing hidden codes in puzzle and game AI",
        ],
        references: [
            "Knuth, The Computer as Master Mind, Journal of Recreational Mathematics, 1976",
            "Chvatal, Mastermind, Combinatorica, 1983",
        ],
        workedExample:
            "Against the secret 1,2,3,4 the solver opens with 1,1,0,0, earning one black peg for the 1 in position 0 and no white pegs. That feedback discards most codes, the next minimax guess is 3,3,2,0, and the secret is reached on turn five.",
    },
    id: "mastermind-minimax-solver",
    name: "Mastermind Minimax Solver",
    category: "game",
    complexity: { time: "O(turns * codes^2)", space: "O(codes^2)" },
    defaultInput: { secret: [1, 2, 3, 4], maxTurns: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "enumerate every code as a candidate",
        "set the turn counter and plan to choose guesses by minimax",
        "compare the guess with the secret to get black and white pegs",
        "if the guess equals the secret, stop",
        "keep only candidates that would give the same feedback",
        "score every guess by the size of its worst-case remaining partition",
        "pick the guess with the smallest worst case and repeat",
        "done: report the number of turns",
    ],
};

export default module;
