/**
 * rudin-shapiro-sequence.ts - The Rudin-Shapiro Sequence.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Rudin-Shapiro sequence assigns +1 or -1 to each index n according to the
 * parity of the number of adjacent "11" pairs in the binary expansion of n. It
 * is a classic automatic sequence with surprisingly flat Fourier spectrum:
 * its partial sums stay far smaller than a random walk would, which makes it
 * useful for low-crest-factor signals. This module builds the sequence term by
 * term and tracks the running prefix sum.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N log N) for N terms (bit scanning)
 *   Space: O(N)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the binary digits of the current index.
 *   - Row 1 shows the counted adjacent pairs, the signed value, and the prefix sum.
 *   - Row 2 accumulates the sequence produced so far.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function binaryDigits(value: number): string {
    return value === 0 ? "0" : value.toString(2);
}

function countAdjacentOnes(bits: string): number {
    let count = 0;
    for (let i = 1; i < bits.length; i += 1) {
        if (bits[i - 1] === "1" && bits[i] === "1") count += 1;
    }
    return count;
}

function cell(id: string, label: string, value: number | string, row: number, col: number, state: EntityState): VisualEntity {
    return {
        id,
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

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { count?: number } | null) ?? {};
    const count = Math.trunc(clamp(typeof task.count === "number" ? task.count : 24, 1, 64));

    const sequence: number[] = [];
    let prefix = 0;
    let step = 0;
    let index = 0;
    let bits = "0";
    let pairs = 0;
    let value = 1;

    const board = (activeRow: number, done = false): VisualEntity[] => {
        const entities: VisualEntity[] = bits
            .split("")
            .map((bit, col) => cell(`bit-${col}`, bit, bit, 0, col, activeRow === 0 ? "comparing" : "idle"));
        entities.push(cell("pairs", `${pairs}`, pairs, 1, 0, activeRow === 1 ? "active" : "idle"));
        entities.push(cell("value", `${value > 0 ? "+" : ""}${value}`, value, 1, 1, activeRow === 1 ? "active" : "idle"));
        entities.push(cell("prefix", `${prefix}`, prefix, 1, 2, activeRow === 1 ? "active" : "idle"));
        sequence.forEach((term, col) => {
            entities.push(cell(`term-${col}`, `${term > 0 ? "+" : ""}${term}`, term, 2, col, done ? "sorted" : "idle"));
        });
        return entities;
    };

    const emit = (line: number, description: string, activeRow: number, done = false): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: board(activeRow, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { index, bits, pairs, value, prefix, sequence: sequence.slice() },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Start at index 0 with prefix sum P = 0 and an empty sequence.`, 1);

    for (let i = 0; i < count; i += 1) {
        index = i;
        bits = binaryDigits(i);
        yield emit(1, `i = ${i} has binary representation ${bits}.`, 0);

        pairs = countAdjacentOnes(bits);
        yield emit(2, `Count adjacent 11 pairs in ${bits}: ${pairs}.`, 1);

        value = pairs % 2 === 0 ? 1 : -1;
        yield emit(3, `The pair count is ${pairs % 2 === 0 ? "even" : "odd"}, so r(${i}) = ${value > 0 ? "+1" : "-1"}.`, 1);

        sequence.push(value);
        prefix += value;
        yield emit(4, `Record r(${i}) and set P = ${prefix}.`, 1);
    }

    yield emit(5, `Stop after N = ${count} terms.`, 2);

    yield emit(6, `Done: the prefix sum after ${count} terms is ${prefix}.`, 2, true);
}

const module: AlgorithmModule = {
    id: "rudin-shapiro-sequence",
    name: "Rudin-Shapiro Sequence",
    category: "math",
    complexity: { time: "O(N log N)", space: "O(N)" },
    defaultInput: { count: 24 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with index i = 0 and prefix sum P = 0",
        "write i in binary (no leading zeros)",
        "count adjacent pairs of 1 bits in that representation",
        "set r(i) = -1 if the count is odd, otherwise +1",
        "record r(i), update P = P + r(i), and advance i",
        "stop after N terms",
        "done: report the sequence and the final prefix sum",
    ],
    education: {
        intuition:
            "Thue-Morse flips a coin based on the parity of all ones; Rudin-Shapiro only cares about neighboring ones. That local rule makes the sequence look noisy while keeping its cumulative sum unusually small. Tracking the prefix sum in the visualization makes that cancellation visible: the walk keeps returning toward zero instead of drifting away.",
        invariants: [
            "r(i) is fully determined by the binary digits of i.",
            "The prefix sum after k terms equals the sum of the first k recorded values.",
            "An index with an even number of 11 pairs contributes +1, an odd number contributes -1.",
        ],
        correctness:
            "The algorithm scans each binary expansion once and counts every adjacent pair exactly once, so the parity it computes is precisely the parity in the definition. The recorded sequence is therefore the true Rudin-Shapiro sequence, and the prefix sum is updated by the same value that is appended, so it always equals the running total.",
        complexityRationale:
            "Index i has about log2(i) bits, so the total bit work up to N is the sum of log2(i), which is O(N log N). The sequence and the entities displayed for it need O(N) storage.",
        uses: [
            "Low-crest-factor signal design and spread spectrum",
            "Automatic sequences and combinatorics on words",
            "Fourier analysis of flat polynomials",
            "Teaching finite automata and morphic sequences",
        ],
        references: [
            "Rudin, Some Theorems on Fourier Coefficients, Proceedings of the AMS, 1959",
            "Shapiro, Extremal Problems for Polynomials, Communications of the ACM, 1951",
            "Allouche and Shallit, Automatic Sequences, Chapter 5",
        ],
        workedExample:
            "For i = 7 the binary expansion is 111, which contains two adjacent 11 pairs. The count is even, so r(7) = +1. For i = 6 the expansion 110 has one pair, so r(6) = -1. The first eight values are +1, +1, +1, -1, +1, +1, -1, +1.",
    },
};

export default module;
