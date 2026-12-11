/**
 * kraft-mcmillan-inequality.ts - Kraft-McMillan Code-Length Check
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A prefix-free binary code with codeword lengths l1..ln exists if and only if
 * sum_i 2^(-l_i) <= 1. The necessity direction is McMillan's theorem (any
 * uniquely decodable code obeys it) and sufficiency is Kraft's construction,
 * which builds a binary tree by repeatedly splitting the largest available
 * node. Equality means the code is complete: every leaf of the tree is a
 * codeword. This module accumulates the sum and reports whether a prefix code
 * with the given lengths can exist.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n codeword lengths
 *   Space: O(n) for the displayed per-length terms
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per codeword length showing the length and its term 2^-l.
 *   - The running sum is carried in a trailing cell that updates each step.
 *   - The final frame colors the verdict: feasible or impossible.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    lengths?: number[];
}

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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = Array.isArray(task.lengths) ? task.lengths : [1, 2, 3, 3];
    const lengths = raw
        .filter((value) => Number.isFinite(value) && value >= 1)
        .map((value) => Math.min(20, Math.floor(value)))
        .slice(0, 8);
    if (lengths.length === 0) lengths.push(1);

    let running = 0;
    const terms: number[] = [];
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        active: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let i = 0; i < lengths.length; i += 1) {
            const state: EntityState = i === active ? "comparing" : i < terms.length ? "visited" : "idle";
            entities.push(cell(i, 0, `l${i + 1}=${lengths[i]}`, lengths[i] ?? 0, state));
            entities.push(cell(i, 1, terms[i] === undefined ? "-" : (terms[i] as number).toFixed(4), terms[i] ?? 0, state));
        }
        entities.push(cell(lengths.length, 0, `S=${running.toFixed(4)}`, running, "highlight"));
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                family: "kraft-mcmillan",
                lengths: lengths.slice(),
                running: Number(running.toFixed(6)),
                feasible: running <= 1 + 1e-9,
                ...extra,
            },
        };
    };

    yield frame(`Codeword lengths ${lengths.join(", ")}; check whether a prefix code can have them.`, 0, -1);
    yield frame("Initialize the Kraft sum S = 0.", 1, -1);

    for (let i = 0; i < lengths.length; i += 1) {
        const term = 2 ** -(lengths[i] as number);
        terms.push(term);
        running += term;
        yield frame(`Add 2^-${lengths[i]} = ${term.toFixed(4)}; S is now ${running.toFixed(4)}.`, 2, i);
    }

    const feasible = running <= 1 + 1e-9;
    yield frame(
        feasible
            ? `S = ${running.toFixed(4)} <= 1, so a prefix code with these lengths exists.`
            : `S = ${running.toFixed(4)} > 1, so no prefix-free code can have these lengths.`,
        3,
        -1,
    );
    const complete = Math.abs(running - 1) <= 1e-9;
    yield frame(
        `Done: S = ${running.toFixed(4)}; ${feasible ? (complete ? "feasible and complete" : "feasible but incomplete") : "infeasible"}.`,
        4,
        -1,
        { feasible, complete },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of a binary prefix code as a set of leaves in a binary tree. A leaf at depth l occupies a fraction 2^-l of the tree's total capacity, so the lengths are realizable exactly when the fractions fit inside one whole tree. The sum being below one leaves room to split nodes further; being above one would require more than the whole tree.",
        invariants: [
            "Every term 2^-l is positive and at most one half.",
            "The running sum only increases as lengths are added.",
            "A sum at most one is necessary and sufficient for a prefix code to exist.",
        ],
        correctness:
            "Kraft's construction assigns disjoint binary intervals of width 2^-l to each codeword by greedily taking the next free interval; this succeeds exactly when the widths total at most one, and the intervals guarantee no codeword is a prefix of another. McMillan proved the same inequality holds for every uniquely decodable code, not only prefix codes, by bounding the expansion of a power of the sum. Hence the check is both necessary and sufficient.",
        complexityRationale:
            "The generator reads each length once, forms its power of two, and updates the sum, so time is O(n). It keeps one term per length for the grid, so space is O(n).",
        uses: [
            "Validating length sets before building Huffman or canonical codes",
            "Proving that a proposed code is not uniquely decodable",
            "Reasoning about code completeness in compression design",
        ],
        references: [
            "Kraft, A device for quantizing, grouping, and coding amplitude modulated pulses, Master's thesis, MIT, 1949",
            "McMillan, Two inequalities implied by unique decipherability, IRE Transactions on Information Theory, 1956",
            "Cover and Thomas, Elements of Information Theory, Chapter 5",
        ],
        workedExample:
            "For lengths 1, 2, 3, 3 the terms are 0.5, 0.25, 0.125, 0.125 and the total is exactly 1, so the code is complete. For lengths 1, 1, 1 the total is 1.5, which exceeds one: three one-bit codewords cannot be prefix-free because only two one-bit strings exist.",
    },
    id: "kraft-mcmillan-inequality",
    name: "Kraft-McMillan Inequality",
    category: "information-theory",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { lengths: [1, 2, 3, 3] },
    visualType: "grid",
    run,
    pseudocode: [
        "input: codeword lengths l1..ln",
        "set S = 0",
        "for i = 1 to n: S = S + 2^(-l_i)",
        "if S <= 1 a prefix code exists, otherwise none can be prefix-free",
        "done: report S and the verdict",
    ],
};

export default module;
