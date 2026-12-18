/**
 * keith-numbers.ts - Search for Keith (repfigit) numbers.
 *
 * A Keith number regenerates itself from its own digits. Start with the
 * decimal digits of n as a window of width d, then repeatedly append the sum of
 * the last d terms. If n ever appears, it is a Keith number. Since the terms
 * are positive and increasing once past the start, the loop can stop as soon
 * as the last term reaches or passes n. The classic examples are 14, 19, 28,
 * 47, 61, 75, 197, and 742.
 *
 *   Time:  O(limit * terms)
 *   Space: O(terms) per candidate
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DISPLAY = 20;
const FRAME_LIMIT = 4990;

function* capFrames<T>(gen: Generator<T, void, unknown>): Generator<T, void, unknown> {
    let emitted = 0;
    for (const frame of gen) {
        if (emitted < FRAME_LIMIT) {
            emitted += 1;
            yield frame;
        }
    }
}

/**
 * Bars for the tail of the current sequence.
 *
 * @param sequence The terms generated so far.
 * @param states Optional absolute index to state overrides.
 * @returns Bar entities.
 */
function makeBars(
    sequence: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const offset = Math.max(0, sequence.length - DISPLAY);
    const shown = sequence.slice(offset);
    return shown.map((value, index) => {
        const position = offset + index;
        return {
            id: `bar-${position}`,
            type: "bar" as const,
            label: String(value),
            value,
            state: states.get(position) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: position },
        };
    });
}

/**
 * The Keith number generator.
 *
 * @param input `{ limit }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { limit?: number } | null) ?? {};
    const limit = Math.max(
        10,
        Math.min(5000, typeof task.limit === "number" ? Math.trunc(task.limit) : 300),
    );
    const found: number[] = [];
    let step = 0;

    const frame = (
        codeLineNumber: number,
        description: string,
        sequence: number[],
        states: Map<number, EntityState>,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(sequence, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            limit,
            found: found.slice(),
            terms: sequence.slice(-DISPLAY),
            last: sequence[sequence.length - 1] ?? 0,
            ...meta,
        },
    });

    yield {
        stepNumber: step++,
        entities: makeBars([limit]),
        edges: [],
        description: `Search for Keith numbers between 10 and ${limit}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { limit, found: [] },
    };

    function* explore(): Generator<VisualFrame, void, unknown> {
        for (let n = 10; n <= limit; n += 1) {
            const digits = String(n).split("").map(Number);
            const sequence = digits.slice();
            yield frame(
                1,
                `Candidate ${n}: seed the sequence with its digits.`,
                sequence,
                new Map(),
                {
                    candidate: n,
                    digitCount: digits.length,
                },
            );

            let guard = 0;
            while ((sequence[sequence.length - 1] ?? 0) < n && guard < 200) {
                const windowStates = new Map<number, EntityState>();
                for (
                    let i = Math.max(0, sequence.length - digits.length);
                    i < sequence.length;
                    i += 1
                ) {
                    windowStates.set(i, "comparing");
                }
                const lastWindow = sequence.slice(-digits.length);
                yield frame(
                    2,
                    `Sum the last ${digits.length} terms ${lastWindow.join(" + ")}.`,
                    sequence,
                    windowStates,
                    { candidate: n, window: lastWindow },
                );

                const next = lastWindow.reduce((total, value) => total + value, 0);
                sequence.push(next);
                yield frame(
                    3,
                    `Append ${next}; the sequence now has ${sequence.length} terms.`,
                    sequence,
                    new Map([[sequence.length - 1, "sorted"]]),
                    { candidate: n, next },
                );
                guard += 1;
            }

            const last = sequence[sequence.length - 1] ?? 0;
            yield frame(
                4,
                `The last term ${last} has reached or passed ${n}; stop extending.`,
                sequence,
                new Map([[sequence.length - 1, "highlight"]]),
                {
                    candidate: n,
                    reached: last >= n,
                },
            );

            if (last === n) {
                found.push(n);
                yield frame(
                    4,
                    `${n} regenerates itself: it is a Keith number.`,
                    sequence,
                    new Map([[sequence.length - 1, "sorted"]]),
                    {
                        candidate: n,
                        keith: true,
                    },
                );
            }
        }
    }

    yield* capFrames(explore());

    yield {
        stepNumber: Math.min(step, FRAME_LIMIT + 1),
        entities: found.map((value, index) => ({
            id: `bar-${index}`,
            type: "bar" as const,
            label: String(value),
            value,
            state: "sorted" as const,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        })),
        edges: [],
        description: `Done: Keith numbers up to ${limit} are ${found.join(", ") || "none"}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { limit, found: found.slice(), count: found.length },
    };
}

/** The Keith number module. */
const module: AlgorithmModule = {
    id: "keith-numbers",
    name: "Keith Numbers",
    category: "math",
    complexity: { time: "O(limit * terms)", space: "O(terms)" },
    defaultInput: { limit: 300 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the search range from 10 to the limit",
        "split the candidate n into its digits as the first terms",
        "repeat: sum the last d terms",
        "append the sum to the sequence",
        "stop when the last term reaches or passes n; if it equals n, record n as a Keith number",
        "done: report every Keith number found",
    ],
    education: {
        intuition:
            "A Keith number is a fixed point of its own digit dynamics. Treat the digits as the seed of a Fibonacci-like recurrence whose width is the digit count. Most numbers overshoot quickly, but a rare few land exactly on themselves, and those are the Keith numbers.",
        invariants: [
            "Every term after the seed is the sum of the previous d terms, where d is the digit count of n.",
            "The sequence is nondecreasing after the seed, so once a term exceeds n it can never return to n.",
            "A candidate is recorded only when the final term equals n exactly.",
        ],
        correctness:
            "The definition says n is a Keith number when n occurs in the digit-seeded recurrence. The loop appends exactly the recurrence's terms and stops at the first term at least n. Because all terms are positive, no later term can equal n, so testing that first term decides membership correctly. The guard only bounds pathological input and does not change the answer for the searched range.",
        complexityRationale:
            "For each candidate the recurrence runs until it passes n, which takes O(log n) terms in practice, and each term sums d digits, so the total is O(limit * terms). Only the current sequence is stored, so space is O(terms).",
        uses: [
            "Recreational number theory and OEIS sequence exploration",
            "Demonstrating self-referential integer sequences",
            "Exercises on fixed points and recurrence simulation",
        ],
        references: [
            "Keith, Repfigit numbers, Journal of Recreational Mathematics 19 (1987)",
            "OEIS A007629, Keith numbers",
        ],
        workedExample:
            "For 197 the digits are 1, 9, 7. Summing the last three gives 17, then 9+7+17 = 33, then 7+17+33 = 57, then 107, then 197. Since 197 appears in its own recurrence, it is a Keith number.",
    },
};

export default module;
