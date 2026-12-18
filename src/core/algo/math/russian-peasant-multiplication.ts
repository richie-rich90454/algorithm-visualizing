/**
 * russian-peasant-multiplication.ts - Russian Peasant (doubling) multiplication.
 *
 * Rather than multiplying the two factors directly, the method halves one
 * factor while doubling the other. Whenever the halved factor is odd, the
 * doubled value is added into an accumulator. Halving is a right shift and
 * doubling is a left shift, so no multiplication table is ever needed.
 *
 *   Time:  O(log a)
 *   Space: O(1) beyond the emitted frames
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(
    col: number,
    label: string,
    value: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-0-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number; b?: number } | null) ?? {};
    let x =
        typeof task.a === "number" && Number.isFinite(task.a)
            ? Math.min(1e6, Math.trunc(task.a))
            : 13;
    let y =
        typeof task.b === "number" && Number.isFinite(task.b)
            ? Math.min(1e6, Math.trunc(task.b))
            : 11;
    if (x < 0) x = 0;
    if (y < 0) y = 0;

    const product = x * y;
    let result = 0;
    let iteration = 0;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        xState: EntityState,
        yState: EntityState,
        sumState: EntityState,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: [
            cell(0, `x=${x}`, x, xState),
            cell(1, `y=${y}`, y, yState),
            cell(2, `sum=${result}`, result, sumState),
        ],
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { x, y, result, iteration, ...meta },
    });

    yield frame(`Multiply ${x} by ${y} by halving and doubling.`, 0, "idle", "idle", "idle", {
        product,
    });
    step += 1;

    while (x > 0) {
        yield frame(
            `Check: x = ${x} is greater than zero, so continue.`,
            1,
            "active",
            "idle",
            "idle",
        );
        step += 1;

        const odd = x % 2 === 1;
        if (odd) result += y;
        yield frame(
            odd
                ? `x = ${x} is odd, so add y = ${y} to the sum: ${result}.`
                : `x = ${x} is even, so leave the sum at ${result}.`,
            2,
            "comparing",
            odd ? "sorted" : "idle",
            odd ? "sorted" : "idle",
            { odd },
        );
        step += 1;

        x = Math.floor(x / 2);
        y *= 2;
        iteration += 1;
        yield frame(
            `Halve x and double y: now x = ${x}, y = ${y}.`,
            3,
            "idle",
            "comparing",
            "idle",
        );
        step += 1;
    }

    yield frame(`Done: ${product} = ${result}.`, 4, "idle", "idle", "sorted", { product: result });
}

const module: AlgorithmModule = {
    id: "russian-peasant-multiplication",
    name: "Russian Peasant Multiplication",
    category: "math",
    complexity: { time: "O(log a)", space: "O(1)" },
    defaultInput: { a: 13, b: 11 },
    visualType: "grid",
    run,
    pseudocode: [
        "set sum = 0 and take the pair (x, y)",
        "while x is greater than zero:",
        "if x is odd, add y to sum",
        "halve x (drop the remainder) and double y",
        "done: sum is the product x × y",
    ],
    education: {
        intuition:
            "Write one factor in binary. Doubling the other factor builds y, 2y, 4y, 8y, and so on, each aligned with one bit of the first factor. Adding the doubled values where a bit is 1 is exactly the distributive law, so the accumulator ends up holding the product.",
        invariants: [
            "At the start of every iteration, sum plus x times y equals the original product.",
            "After halving and doubling, the product x times y is unchanged, while x strictly shrinks.",
            "The bits of the original first factor already processed are exactly the doubled values folded into sum.",
        ],
        correctness:
            "Each pass peels off the lowest bit of x. When that bit is 1 the current y contributes to the product and is added; when it is 0 nothing is added. Halving x discards that bit and doubling y shifts it into the next position, so after all bits are consumed sum equals the original x times y.",
        complexityRationale:
            "x loses one bit per iteration, so there are at most O(log a) passes. Each pass does one parity test, at most one addition, one halving, and one doubling, all constant time, and only a fixed set of variables is stored.",
        uses: [
            "Teaching binary representation and the distributive law",
            "Multiplication on hardware without a fast multiplier",
            "Fast exponentiation-style loops that pair halving with a doubling update",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 2, Section 4.6.3",
            "Wikipedia, Ancient Egyptian multiplication",
        ],
        workedExample:
            "For 13 × 11, start with sum 0. x = 13 is odd so sum becomes 11; halve to 6 and double to 22. x = 6 is even so sum stays 11; halve to 3 and double to 44. x = 3 is odd so sum becomes 55; halve to 1 and double to 88. x = 1 is odd so sum becomes 143; halve to 0. The product is 143.",
    },
};

export default module;
