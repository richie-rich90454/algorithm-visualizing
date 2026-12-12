/**
 * bit-flip-ldpc-decoding.ts - Gallager Bit-Flipping Decoder
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An LDPC code is the null space of a sparse parity-check matrix H. Given a
 * received word y, the syndrome s = H y (mod 2) is zero exactly when y is a
 * codeword. Gallager's bit-flipping decoder counts, for each bit, how many of
 * its checks are unsatisfied, flips the bits with the largest count, and
 * repeats. It is a hard-decision message-passing decoder: simple, fast, and
 * able to repair a single error whenever the error's column is the unique
 * heaviest in the syndrome.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(t * m * n) for t rounds on an m-by-n check matrix
 *   Space: O(m * n) for the matrix and per-bit counters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the current bits, row 1 the unsatisfied-check counts, and
 *     row 2 the syndrome.
 *   - The parity-check matrix H is drawn below with unsatisfied checks marked.
 *   - Flipped bits turn red for one round; a valid word turns green.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    matrix?: number[][];
    received?: number[];
    maxIterations?: number;
}

const DEFAULT_MATRIX = [
    [1, 1, 1, 0, 0, 0],
    [1, 0, 0, 1, 1, 0],
    [0, 1, 0, 1, 0, 1],
    [0, 0, 1, 0, 1, 1],
];

function cell(row: number, col: number, label: string, value: number, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function syndromeOf(matrix: number[][], word: number[]): number[] {
    return matrix.map((row) => row.reduce((sum, entry, j) => sum + entry * (word[j] ?? 0), 0) % 2);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const matrix =
        Array.isArray(task.matrix) && task.matrix.length > 0 && task.matrix.every((row) => Array.isArray(row))
            ? task.matrix.map((row) => row.map((value) => (Number(value) ? 1 : 0)))
            : DEFAULT_MATRIX;
    const checks = matrix.length;
    const bits = matrix[0]?.length ?? 0;
    if (checks === 0 || bits === 0) return;
    const word =
        Array.isArray(task.received) && task.received.length === bits
            ? task.received.map((value) => (Number(value) ? 1 : 0))
            : [0, 0, 1, 1, 0, 1];
    const budget = typeof task.maxIterations === "number" ? Math.max(1, Math.min(20, Math.floor(task.maxIterations))) : 8;

    let step = 0;
    let flipped: number[] = [];
    const frame = (
        description: string,
        codeLineNumber: number,
        syndrome: number[],
        unsatisfied: number[],
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let j = 0; j < bits; j += 1) {
            const flippedNow = flipped.includes(j);
            const state: EntityState = flippedNow ? "error" : (word[j] ?? 0) === 1 ? "visited" : "idle";
            entities.push(cell(0, j, String(word[j] ?? 0), word[j] ?? 0, state));
            entities.push(cell(1, j, String(unsatisfied[j] ?? 0), unsatisfied[j] ?? 0, "comparing"));
        }
        for (let i = 0; i < checks; i += 1) {
            entities.push(cell(2, i, String(syndrome[i] ?? 0), syndrome[i] ?? 0, (syndrome[i] ?? 0) === 1 ? "error" : "idle"));
        }
        for (let i = 0; i < checks; i += 1) {
            for (let j = 0; j < bits; j += 1) {
                const value = matrix[i]?.[j] ?? 0;
                const bad = value === 1 && (syndrome[i] ?? 0) === 1;
                entities.push(cell(3 + i, j, String(value), value, bad ? "highlight" : "idle"));
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                family: "bit-flip-ldpc",
                bits,
                checks,
                syndrome: syndrome.slice(),
                unsatisfied: unsatisfied.slice(),
                flipped: flipped.slice(),
                ...extra,
            },
        };
    };

    let syndrome = syndromeOf(matrix, word);
    const zeros = (values: number[]): number[] => values.map(() => 0);
    yield frame("Received word and the sparse parity-check matrix H.", 0, syndrome, zeros(syndrome));

    let iteration = 0;
    let done = false;
    for (; iteration < budget; iteration += 1) {
        syndrome = syndromeOf(matrix, word);
        yield frame(`Round ${iteration + 1}: syndrome s = H y mod 2 is [${syndrome.join("")}].`, 1, syndrome, zeros(syndrome));

        if (syndrome.every((value) => value === 0)) {
            yield frame("Syndrome is all zero, so the word is a valid codeword: stop.", 2, syndrome, zeros(syndrome), {
                corrected: true,
                valid: true,
            });
            done = true;
            break;
        }

        const unsatisfied = Array.from({ length: bits }, (_, j) =>
            matrix.reduce((sum, row, i) => sum + (row[j] ?? 0) * (syndrome[i] ?? 0), 0),
        );
        yield frame(
            `Count unsatisfied checks u(j) per bit: [${unsatisfied.join(",")}].`,
            3,
            syndrome,
            unsatisfied,
        );

        const maximum = Math.max(...unsatisfied);
        flipped = unsatisfied.map((value, j) => (value === maximum && value > 0 ? j : -1)).filter((j) => j >= 0);
        for (const j of flipped) word[j] = (word[j] ?? 0) ^ 1;
        yield frame(`Flip bits [${flipped.join(",")}] with the largest count ${maximum}.`, 4, syndrome, unsatisfied);

        yield frame("Recompute the syndrome and repeat.", 5, syndromeOf(matrix, word), unsatisfied);
        flipped = [];
    }

    if (!done) {
        syndrome = syndromeOf(matrix, word);
        yield frame(`Iteration budget of ${budget} reached.`, 5, syndrome, zeros(syndrome), { corrected: false });
    }
    const valid = syndromeOf(matrix, word).every((value) => value === 0);
    yield frame(
        `Done: corrected word [${word.join("")}], ${valid ? "a valid codeword" : "still invalid"}.`,
        6,
        syndromeOf(matrix, word),
        zeros(syndrome),
        { corrected: valid, valid },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Each parity check complains when its bits violate even parity. A corrupted bit is involved in several complaining checks, while innocent bits are involved in fewer, so the bit with the most complaints is the best flip candidate. Flipping it silences those checks, and repeating the vote lets the decoder walk toward a codeword without any soft reliability information.",
        invariants: [
            "The syndrome equals H times the current word modulo two.",
            "The unsatisfied count u(j) is the number of set checks containing bit j.",
            "Only bits attaining the maximum positive count are flipped in a round.",
        ],
        correctness:
            "If the syndrome is zero the word satisfies every parity check and is a codeword. Otherwise, for a single error the syndrome equals the error's column, so that column has the strictly largest unsatisfied count whenever columns are distinct, and flipping it clears the syndrome. With multiple errors the greedy vote is a heuristic that can cycle, which is why the iteration budget is part of the contract.",
        complexityRationale:
            "Computing the syndrome costs O(mn), counting unsatisfied checks costs O(mn), and flipping is O(n). Over t rounds the total is O(tmn) time. The matrix and counters occupy O(mn) space.",
        uses: [
            "Low-complexity decoding in flash-memory error correction",
            "Fast decoding of LDPC codes in communication receivers",
            "Teaching hard-decision message passing before sum-product decoding",
        ],
        references: [
            "Gallager, Low-Density Parity-Check Codes, MIT Press, 1963",
            "MacKay, Information Theory, Inference, and Learning Algorithms, Chapter 47",
        ],
        workedExample:
            "Take a 4-by-6 matrix whose columns are the six distinct pairs of rows, transmit the codeword 101101, and flip bit 0. The syndrome becomes the column of bit 0, so bit 0 sees two unsatisfied checks while every other bit sees at most one. Flipping bit 0 restores the all-zero syndrome.",
    },
    id: "bit-flip-ldpc-decoding",
    name: "Bit-Flipping LDPC Decoding",
    category: "information-theory",
    complexity: { time: "O(t m n)", space: "O(m n)" },
    defaultInput: { matrix: DEFAULT_MATRIX, received: [0, 0, 1, 1, 0, 1] },
    visualType: "grid",
    run,
    pseudocode: [
        "input: received bits y and parity-check matrix H",
        "compute the syndrome s = H·y mod 2",
        "if s is all zero, y is a valid codeword: stop",
        "for each bit j count unsatisfied checks u(j) = sum over i of H[i][j]·s(i)",
        "flip every bit whose u(j) is the largest and positive",
        "recompute the syndrome and repeat until the budget runs out",
        "done: report the corrected word or failure",
    ],
};

export default module;
