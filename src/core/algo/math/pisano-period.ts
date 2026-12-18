/**
 * pisano-period.ts - Pisano period of the Fibonacci sequence modulo m.
 *
 * The Fibonacci numbers modulo m eventually repeat, and because the update
 * (a, b) -> (b, a + b) is invertible modulo m, the pair returns to its start
 * (0, 1) instead of falling into a tail. The number of steps until that return
 * is the Pisano period, the period of the whole residue sequence. It governs
 * fast Fibonacci lookups modulo m and appears in the analysis of linear
 * recurrences over finite rings.
 *
 *   Time:  O(period) steps, period at most 6m
 *   Space: O(period) for the recorded pairs
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { modulus?: number } | null) ?? {};
    const modulus = Math.min(100, Math.max(1, Math.trunc(task.modulus ?? 8)));

    let a = 0;
    let b = 1 % modulus;
    let count = 0;
    const seen = new Map<string, number>();
    seen.set(`${a},${b}`, 0);
    let step = 0;

    const cell = (
        id: string,
        label: string,
        value: number,
        state: EntityState,
        col: number,
    ): VisualEntity => ({
        id,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col },
    });

    const frame = (
        next: number,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: [
            cell("a", `a=${a}`, a, "comparing", 0),
            cell("b", `b=${b}`, b, "comparing", 1),
            cell("next", `next=${next}`, next, "active", 2),
            cell("step", `step=${count}`, count, "idle", 3),
            cell("seen", `seen=${seen.size}`, seen.size, "idle", 4),
        ],
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { rows: 1, cols: 5, modulus, a, b, next, step: count, ...meta },
    });

    yield frame(0, `Starting from the pair (0, 1) modulo ${modulus} and counting steps.`, 0);

    for (;;) {
        const next = (a + b) % modulus;
        yield frame(next, `next = (${a} + ${b}) mod ${modulus} = ${next}.`, 1, { next });

        a = b;
        b = next;
        count += 1;
        const key = `${a},${b}`;
        const prior = seen.get(key);
        yield frame(
            b,
            `Advanced to (${a}, ${b}) at step ${count}${prior === undefined ? "; recording it" : `; it was seen at step ${prior}`}.`,
            2,
            { step: count, repeated: prior !== undefined },
        );

        if (prior !== undefined) {
            const period = count - prior;
            yield frame(
                b,
                `The pair (${a}, ${b}) repeats from step ${prior}, so the period is ${period}.`,
                3,
                {
                    period,
                },
            );
            yield frame(b, `Done: the Pisano period modulo ${modulus} is ${period}.`, 4, {
                period,
                modulus,
            });
            return;
        }
        seen.set(key, count);
    }
}

const module: AlgorithmModule = {
    id: "pisano-period",
    name: "Pisano Period",
    category: "math",
    complexity: { time: "O(period)", space: "O(period)" },
    defaultInput: { modulus: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "set the pair to (0, 1) modulo m and the step counter to zero",
        "compute the next value as the sum of the pair modulo m",
        "advance the pair, increment the counter, and record each pair",
        "stop as soon as the pair (0, 1) appears again",
        "done: the counter is the Pisano period",
    ],
    education: {
        intuition:
            "Fibonacci numbers modulo m live in a finite world, so the pair of consecutive values must eventually repeat. The update is reversible, which means the sequence cannot enter a cycle different from its starting point: it must come back to (0, 1). The length of that journey is the period of the residue sequence.",
        invariants: [
            "Before each step the pair holds (F_k mod m, F_{k+1} mod m).",
            "The recorded pair at step k is unique until the first repeat.",
            "The pair returns to (0, 1), never to a different cycle.",
        ],
        correctness:
            "The transition (a, b) -> (b, (a + b) mod m) is a bijection on pairs modulo m, with inverse (a, b) -> ((b - a) mod m, a). A bijection on a finite set decomposes into disjoint cycles, and the orbit of (0, 1) must therefore be a pure cycle containing (0, 1). The first time the pair repeats is thus exactly the return to (0, 1), and the step count is the period.",
        complexityRationale:
            "Each step performs one addition and one reduction, and the recorded map uses one entry per step. The period is at most 6m for m > 2, so time and space are bounded by that period.",
        uses: [
            "Fast Fibonacci computation modulo m",
            "Analyzing linear recurrences over finite rings",
            "Project Euler style number theory puzzles",
        ],
        references: [
            "Pisano, Il periodo della serie di Fibonacci modulo m, 1960",
            "Wall, The period of the Fibonacci series modulo m, American Mathematical Monthly 67 (1960)",
        ],
        workedExample:
            "Modulo 8 the pairs run (0,1), (1,1), (1,2), (2,3), (3,5), (5,0), (0,5), (5,5), (5,2), (2,7), (7,1), (1,0), (0,1). The start returns after twelve steps, so the Pisano period modulo 8 is 12.",
    },
};

export default module;
