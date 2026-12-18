/**
 * narcissistic-numbers.ts - Narcissistic (Armstrong) number check.
 *
 * A number is narcissistic when it equals the sum of its own digits, each
 * raised to the power of the digit count. For example 153 has three digits and
 * 1^3 + 5^3 + 3^3 = 153.
 *
 *   Time:  O(d) for d digits
 *   Space: O(d) for the digit list and powers
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(
    row: number,
    col: number,
    label: string,
    value: number,
    state: EntityState = "idle",
): VisualEntity {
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
    const task = (input as { n?: number } | null) ?? {};
    const raw =
        typeof task.n === "number" && Number.isFinite(task.n)
            ? Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(task.n))
            : 153;
    let step = 0;

    if (raw < 0) {
        yield {
            stepNumber: 0,
            entities: [cell(0, 0, "n?", raw, "highlight")],
            edges: [],
            description: "Narcissistic numbers are defined for non-negative integers only.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { n: raw },
        };
        return;
    }

    const n = raw;
    const digits = String(n)
        .split("")
        .map((d) => Number(d));
    const p = digits.length;
    const powers: number[] = [];
    let sum = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        active = -1,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        digits.forEach((digit, index) => {
            entities.push(
                cell(0, index, `d${index}=${digit}`, digit, index === active ? "active" : "idle"),
            );
            const power = powers[index];
            if (power !== undefined) {
                entities.push(
                    cell(
                        1,
                        index,
                        `${digit}^${p}=${power}`,
                        power,
                        index === active ? "comparing" : "sorted",
                    ),
                );
            }
        });
        entities.push(cell(2, 0, `sum=${sum}`, sum, "highlight"));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { n, digits: digits.slice(), sum, ...meta },
        };
    };

    yield frame(`Check whether ${n} is a narcissistic number with ${p} digit(s).`, 0);
    step += 1;

    yield frame(`n = ${n} has ${p} digit(s), so each digit is raised to the power ${p}.`, 1);
    step += 1;

    for (let index = 0; index < p; index += 1) {
        const digit = digits[index] ?? 0;
        const power = digit ** p;
        powers[index] = power;
        sum += power;
        yield frame(`${digit}^${p} = ${power}; the running sum is ${sum}.`, 2, index);
        step += 1;
    }

    yield frame(`Compare the digit-power sum ${sum} with n = ${n}.`, 3);
    step += 1;

    const narcissistic = sum === n;
    yield frame(
        narcissistic
            ? `${sum} equals ${n}, so the number is narcissistic.`
            : `${sum} differs from ${n}, so the number is not narcissistic.`,
        4,
        -1,
        { narcissistic },
    );
    step += 1;

    yield frame(`Done: ${n} is ${narcissistic ? "" : "not "}a narcissistic number.`, 5, -1, {
        narcissistic,
        finalSum: sum,
    });
}

const module: AlgorithmModule = {
    id: "narcissistic-numbers",
    name: "Narcissistic Numbers",
    category: "math",
    complexity: { time: "O(d)", space: "O(d)" },
    defaultInput: { n: 153 },
    visualType: "grid",
    run,
    pseudocode: [
        "take n and write out its digits",
        "let p be the number of digits",
        "raise each digit to the power p and add it to the sum",
        "compare the sum with n",
        "if the sum equals n, n is narcissistic; otherwise it is not",
        "done: report the verdict and the sum",
    ],
    education: {
        intuition:
            "A narcissistic number is one that can be rebuilt exactly from its own digits. Count the digits, raise every digit to that count, and add the results. If the total returns to the original number, the number is fixed under this digit operation.",
        invariants: [
            "After processing the first t digits, sum holds the total of their p-th powers.",
            "The digit list never changes during the check; only the running sum grows.",
            "Every digit contributes exactly one term to the final sum.",
        ],
        correctness:
            "The loop visits each digit once and adds its p-th power, so at termination sum is exactly the sum of the p-th powers of all digits. The final comparison therefore decides the defining equation sum equals n exactly, with no digits omitted or counted twice.",
        complexityRationale:
            "There are d digits, and each is used a constant number of times, so the work is linear in the digit count. Storing the digits and their powers costs O(d) space.",
        uses: [
            "Recreational number theory and digit puzzles",
            "Teaching base-10 digit extraction and exponentiation",
            "Warm-up exercises for loop and accumulator invariants",
        ],
        references: [
            "Hardy, A Mathematician's Apology, on digital invariants",
            "OEIS A005188, Armstrong (narcissistic) numbers",
        ],
        workedExample:
            "For 153 there are three digits. Compute 1^3 = 1, 5^3 = 125, and 3^3 = 27. Their sum is 1 + 125 + 27 = 153, which equals the original number, so 153 is narcissistic. For 154 the same procedure gives 1 + 125 + 64 = 190, which differs from 154, so 154 is not narcissistic.",
    },
};

export default module;
