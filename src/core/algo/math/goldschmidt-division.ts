/**
 * goldschmidt-division.ts - Goldschmidt Division.
 *
 * Division without a division primitive: scale the denominator into [1, 2),
 * then repeatedly multiply both operands by the correction F = 2 - D. The
 * error e = 1 - D satisfies e' = e^2, so it squares each pass and vanishes
 * quadratically while the numerator converges to the quotient.
 *
 *   Time:  O(iterations)
 *   Space: O(1)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_NUMERATOR = 22;
const DEFAULT_DENOMINATOR = 7;
const DEFAULT_ITERATIONS = 6;

/** Two bars: the running numerator and denominator. */
function bars(numerator: number, denominator: number): VisualEntity[] {
    const values = [numerator, denominator];
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(6),
        value,
        state: (index === 0 ? "active" : "comparing") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { numerator?: number; denominator?: number; iterations?: number } | null) ?? {};
    let numerator =
        typeof task.numerator === "number" && Number.isFinite(task.numerator) ? task.numerator : DEFAULT_NUMERATOR;
    let denominator =
        typeof task.denominator === "number" && Number.isFinite(task.denominator)
            ? task.denominator
            : DEFAULT_DENOMINATOR;
    if (denominator === 0) denominator = 1;
    if (denominator < 0) {
        numerator = -numerator;
        denominator = -denominator;
    }
    numerator = Math.max(-1e6, Math.min(1e6, numerator));
    denominator = Math.max(1e-6, Math.min(1e6, denominator));
    const iterations = Math.max(
        1,
        Math.min(8, typeof task.iterations === "number" ? Math.trunc(task.iterations) : DEFAULT_ITERATIONS),
    );
    const target = numerator / denominator;

    while (denominator >= 2) {
        denominator /= 2;
        numerator /= 2;
    }
    while (denominator < 1) {
        denominator *= 2;
        numerator *= 2;
    }
    const startDenominator = denominator;
    let step = 0;

    yield {
        stepNumber: step,
        entities: bars(numerator, denominator),
        edges: [],
        description: `Scale both operands by a power of two until the denominator ${denominator.toFixed(4)} lies in [1, 2).`,
        codeLineNumber: 0,
        layout: "array",
        meta: { numerator, denominator, target, iteration: 0 },
    };
    step += 1;

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        yield {
            stepNumber: step,
            entities: bars(numerator, denominator),
            edges: [],
            description: `Iteration ${iteration}: the denominator is ${denominator.toFixed(8)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { numerator, denominator, target, iteration },
        };
        step += 1;

        const factor = 2 - denominator;
        yield {
            stepNumber: step,
            entities: bars(numerator, denominator),
            edges: [],
            description: `Correction factor F = 2 - ${denominator.toFixed(8)} = ${factor.toFixed(8)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { numerator, denominator, factor, target, iteration },
        };
        step += 1;

        numerator *= factor;
        yield {
            stepNumber: step,
            entities: bars(numerator, denominator),
            edges: [],
            description: `Multiply the numerator: N = N * F = ${numerator.toFixed(8)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { numerator, denominator, factor, target, iteration },
        };
        step += 1;

        denominator *= factor;
        yield {
            stepNumber: step,
            entities: bars(numerator, denominator),
            edges: [],
            description: `Multiply the denominator: D = D * F = ${denominator.toFixed(10)}; the quotient estimate is ${(numerator / denominator).toFixed(8)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                numerator,
                denominator,
                factor,
                estimate: numerator / denominator,
                target,
                iteration,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: bars(numerator, 1),
        edges: [],
        description: `Done: ${numerator.toFixed(8)} approximates ${target.toFixed(8)}; the denominator error was ${Math.abs(1 - startDenominator).toExponential(2)} initially.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            numerator,
            denominator,
            quotient: numerator,
            target,
            startDenominator,
            iterations,
        },
    };
}

/** Goldschmidt division module. */
const module: AlgorithmModule = {
    id: "goldschmidt-division",
    name: "Goldschmidt Division",
    category: "math",
    complexity: { time: "O(iterations)", space: "O(1)" },
    defaultInput: {
        numerator: DEFAULT_NUMERATOR,
        denominator: DEFAULT_DENOMINATOR,
        iterations: DEFAULT_ITERATIONS,
    },
    visualType: "array",
    run,
    pseudocode: [
        "scale numerator and denominator by a power of two so the denominator lies in [1, 2)",
        "repeat for the requested number of iterations",
        "compute the correction factor F = 2 - D",
        "update the numerator N = N * F",
        "update the denominator D = D * F, which drives it toward 1",
        "done: report N as the quotient",
    ],
    education: {
        intuition:
            "If the denominator were exactly 1 the numerator would already be the answer. Goldschmidt turns that wish into a loop: when D is near 1, 2 - D is a good reciprocal guess, and multiplying both sides by it pushes D toward 1 while preserving the ratio.",
        invariants: [
            "The ratio N / D equals the original quotient (up to rounding).",
            "The denominator stays positive once it has been scaled into [1, 2).",
            "The error e = 1 - D squares after each pass, so it shrinks quadratically.",
        ],
        correctness:
            "Multiplying N and D by the same nonzero factor leaves N / D unchanged, so every iterate represents the same quotient. Writing D = 1 - e gives D' = D(2 - D) = (1 - e)(1 + e) = 1 - e^2, hence the error is squared each pass. For D in [1, 2) the error has magnitude below 1, so e^(2^k) tends to 0 and D tends to 1 while N tends to the quotient.",
        complexityRationale:
            "Each iteration performs a constant number of arithmetic operations, so k iterations cost O(k) time. Only a handful of scalars are kept, so space is O(1).",
        uses: [
            "Division units in processors that avoid a hardware divider",
            "Reciprocal and square-root approximation in graphics pipelines",
            "Teaching Newton-style iteration on a simple scalar problem",
        ],
        references: [
            "Goldschmidt, 'Applications of Division by Convergence', MIT master's thesis, 1964",
            "Markstein, Computation of Elementary Functions on the IBM RISC System/6000 Processor",
        ],
        workedExample:
            "Dividing 22 by 7: scale by 1/4 to get N = 5.5 and D = 1.75, with error -0.75. The first correction F = 0.25 gives N = 1.375 and D = 0.4375, whose error is the square 0.5625. Next F = 1.5625 gives D = 0.6836, then F = 1.3164 gives D = 0.8999, and the denominator keeps approaching 1 while the ratio N / D stays 22 / 7 = 3.142857.",
    },
};

export default module;
