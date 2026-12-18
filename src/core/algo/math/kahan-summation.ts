/**
 * kahan-summation.ts - Kahan compensated summation.
 *
 * Naive floating-point addition loses the low bits of a small value whenever it
 * is added to a much larger running sum. Kahan summation keeps a second
 * register holding the rounding error that was just lost, and subtracts it
 * from the next value before adding. The result is often the correctly rounded
 * sum even when the terms differ wildly in magnitude.
 *
 *   Time:  O(n)
 *   Space: O(1) beyond the emitted frames
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function format(value: number): string {
    if (value === 0) return "0";
    const magnitude = Math.abs(value);
    if (magnitude >= 1e6 || magnitude < 1e-3) return value.toExponential(2);
    return String(value);
}

function valueCells(values: number[], index: number): VisualEntity[] {
    return values.map((value, i) => ({
        id: `value-${i}`,
        type: "cell" as const,
        label: format(value),
        value,
        state: (i < index ? "sorted" : i === index ? "comparing" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: i },
    }));
}

function registerCells(entries: Array<[string, number]>, active: string): VisualEntity[] {
    return entries.map(([label, value], index) => ({
        id: `reg-${label}`,
        type: "cell" as const,
        label: `${label}=${format(value)}`,
        value,
        state: (label === active ? "active" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[] } | null) ?? {};
    const values = (
        Array.isArray(task.values)
            ? task.values.filter((value) => typeof value === "number" && Number.isFinite(value))
            : [1e16, 1, 1, -1e16]
    ).slice(0, 40);

    let sum = 0;
    let compensation = 0;
    let naive = 0;
    let step = 0;

    const frame = (
        index: number,
        active: string,
        y: number,
        t: number,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: [
            ...valueCells(values, index),
            ...registerCells(
                [
                    ["sum", sum],
                    ["c", compensation],
                    ["y", y],
                    ["t", t],
                    ["naive", naive],
                ],
                active,
            ),
        ],
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: 2,
            cols: Math.max(values.length, 5),
            index,
            sum,
            compensation,
            naive,
            y,
            t,
        },
    });

    yield frame(
        -1,
        "sum",
        0,
        0,
        `Summing ${values.length} value(s); naive sum will be shown for comparison.`,
        0,
    );

    for (let index = 0; index < values.length; index += 1) {
        const x = values[index];
        const y = x - compensation;
        yield frame(
            index,
            "y",
            y,
            0,
            `Value ${format(x)}: subtract the stored compensation to get y = ${format(y)}.`,
            1,
        );

        const t = sum + y;
        yield frame(
            index,
            "t",
            y,
            t,
            `Add y to the running sum: t = ${format(sum)} + ${format(y)} = ${format(t)}.`,
            2,
        );

        compensation = t - sum - y;
        sum = t;
        naive += x;
        yield frame(
            index,
            "c",
            y,
            t,
            `Recovered rounding error ${format(compensation)}; running sum is ${format(sum)} versus naive ${format(naive)}.`,
            3,
        );
    }

    yield frame(
        values.length,
        "sum",
        0,
        0,
        `Done: compensated sum ${format(sum)} (naive ${format(naive)}).`,
        4,
    );
}

const module: AlgorithmModule = {
    id: "kahan-summation",
    name: "Kahan Summation",
    category: "math",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { values: [1e16, 1, 1, -1e16] },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the running sum and the compensation both zero",
        "for each value x, subtract the compensation to get y",
        "add y to the running sum to get t",
        "set the compensation to (t - sum) - y and the sum to t",
        "done: return the running sum",
    ],
    education: {
        intuition:
            "When a tiny number is added to a huge one, most of the tiny number is rounded away. The lost part is not random: it is exactly the difference between the mathematical sum and the floating-point result. Kahan summation captures that difference in a compensation register and feeds it back into the next addition, so the error is carried forward instead of disappearing.",
        invariants: [
            "The true sum of the processed values equals sum plus the unapplied compensation, up to the current rounding.",
            "The compensation holds the low-order part of the last addition that could not be represented in sum.",
            "Each input value is read exactly once.",
        ],
        correctness:
            "Let t be the rounded value of sum + y. The exact error of that addition is (sum + y) - t, and the code estimates it as (t - sum) - y with the sign flipped. Subtracting that estimate from the next value pre-corrects the following addition. When the estimate is exact, which holds whenever the intermediate operations are exact, the compensated total equals the exact sum rounded once at the end.",
        complexityRationale:
            "The loop performs a constant number of floating-point operations per value, so time is linear. Only a handful of scalar registers are kept, so auxiliary space is constant apart from the frames emitted for the visualization.",
        uses: [
            "Accumulating long dot products and norms",
            "Numerically robust statistics and integration",
            "Base layer for Neumaier and pairwise summation",
        ],
        references: [
            "Kahan, Further remarks on reducing truncation errors, Communications of the ACM 8 (1965)",
            "Higham, Accuracy and Stability of Numerical Algorithms, Chapter 4",
        ],
        workedExample:
            "Adding 1e16, 1, 1, -1e16 naively gives 0 because both ones vanish against the huge value. Kahan keeps the two lost units in the compensation register and returns 2.",
    },
};

export default module;
