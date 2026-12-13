/**
 * error-function.ts - Evaluate erf(x) with a series and a continued fraction.
 *
 * The error function is erf(x) = (2/sqrt(pi)) * integral from 0 to x of
 * exp(-t^2) dt. For small |x| the Maclaurin series
 *
 *   erf(x) = (2/sqrt(pi)) * sum (-1)^k x^(2k+1) / (k! (2k+1))
 *
 * converges quickly. For large |x| the complementary function erfc = 1 - erf
 * is better computed by the Laplace continued fraction
 *
 *   erfc(x) = exp(-x^2) / sqrt(pi) / (x + (1/2)/(x + 1/(x + (3/2)/(x + ...))))
 *
 * Because erfc underflows only far out in the tail, this split keeps full
 * double precision across the whole real line.
 *
 *   Time:  O(terms), about 30 for double precision
 *   Space: O(1)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SERIES_LIMIT = 2;
const TOLERANCE = 1e-15;
const MAX_TERMS = 200;

function makeBars(values: Array<{ label: string; value: number }>, active: number): VisualEntity[] {
    return values.map((item, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: item.label,
        value: item.value,
        state: (index === active ? "comparing" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { x?: number } | null) ?? {};
    const x = typeof task.x === "number" && Number.isFinite(task.x) ? task.x : 1.5;

    let step = 0;
    const sign = x < 0 ? -1 : 1;
    const y = Math.abs(x);
    const useSeries = y <= SERIES_LIMIT;

    const frame = (
        description: string,
        codeLineNumber: number,
        values: Array<{ label: string; value: number }>,
        active = -1,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(values, active),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { x, y, branch: useSeries ? "series" : "continued-fraction", ...meta },
    });

    yield frame(`Evaluate erf(${x}); work with y = ${y} and remember the sign ${sign}.`, 0, [
        { label: "x", value: x },
        { label: "y", value: y },
    ], 1);

    yield frame(
        useSeries
            ? `y = ${y} is at most ${SERIES_LIMIT}, so the alternating power series is used.`
            : `y = ${y} is larger than ${SERIES_LIMIT}, so the erfc continued fraction is used.`,
        1,
        [{ label: "y", value: y }],
    );

    if (useSeries) {
        yield frame(`The continued fraction is not needed for this input.`, 2, [{ label: "y", value: y }]);
    }

    let approximation = 0;
    let terms = 0;

    if (useSeries) {
        let term = y;
        let sum = y;
        let k = 0;
        yield frame(`Series starts with term = ${term} and sum = ${sum}.`, 3, [
            { label: "term", value: term },
            { label: "sum", value: sum },
        ]);
        while (k < MAX_TERMS) {
            const ratio = (-y * y * (2 * k + 1)) / ((k + 1) * (2 * k + 3));
            term *= ratio;
            sum += term;
            k += 1;
            terms = k;
            yield frame(`Term ${k} = ${term.toExponential(4)}; partial sum = ${sum}.`, 3, [
                { label: "term", value: term },
                { label: "sum", value: sum },
            ]);
            const converged = Math.abs(term) <= TOLERANCE * Math.max(1, Math.abs(sum));
            yield frame(
                converged
                    ? `The newest term is below the tolerance, so the series stops.`
                    : `The newest term is still above the tolerance, so another term is added.`,
                4,
                [
                    { label: "term", value: Math.abs(term) },
                    { label: "tol", value: TOLERANCE },
                ],
                0,
            );
            if (converged) break;
        }
        approximation = (2 / Math.sqrt(Math.PI)) * sum;
        yield frame(`Multiply the sum by 2/sqrt(pi): erf(${y}) = ${approximation}.`, 5, [
            { label: "sum", value: sum },
            { label: "erf", value: approximation },
        ], 1);
    } else {
        yield frame(`y = ${y} is too large for the series, so the continued fraction is not skipped but used instead.`, 2, [
            { label: "y", value: y },
        ], 0);
        yield frame(`The alternating series is skipped for this input.`, 3, [{ label: "y", value: y }]);
        const levels = 40;
        let convergent = y;
        for (let k = levels; k >= 1; k -= 1) {
            const previous = convergent;
            convergent = y + k / 2 / convergent;
            terms += 1;
            yield frame(`Fold level ${k}: convergent = ${convergent}.`, 2, [
                { label: "k", value: k },
                { label: "conv", value: convergent },
            ], 1);
            const change = Math.abs(convergent - previous);
            const converged = change <= TOLERANCE * Math.max(1, Math.abs(convergent));
            yield frame(
                converged
                    ? `The convergent changed by ${change.toExponential(4)}, below the tolerance, so it stops.`
                    : `The convergent changed by ${change.toExponential(4)}, still above the tolerance.`,
                4,
                [
                    { label: "change", value: change },
                    { label: "tol", value: TOLERANCE },
                ],
                0,
            );
            if (converged) break;
        }
        const erfc = Math.exp(-y * y) / (Math.sqrt(Math.PI) * convergent);
        approximation = 1 - erfc;
        yield frame(`erfc(${y}) = ${erfc.toExponential(6)}, so erf(${y}) = ${approximation}.`, 5, [
            { label: "erfc", value: erfc },
            { label: "erf", value: approximation },
        ], 1);
    }

    const result = Math.max(-1, Math.min(1, sign * approximation));
    yield frame(`Done: erf(${x}) = ${result}.`, 6, [{ label: "erf", value: result }], 0, {
        valid: true,
        result,
        terms,
    });
}

const module: AlgorithmModule = {
    id: "error-function",
    name: "Error Function (erf)",
    category: "math",
    complexity: { time: "O(1) terms", space: "O(1)" },
    defaultInput: { x: 1.5 },
    visualType: "array",
    run,
    pseudocode: [
        "let s be the sign of x and set y = |x|",
        "if y is at most 2, use the alternating power series for erf",
        "otherwise, evaluate the continued fraction for erfc from the bottom with numerators 1/2, 1, 3/2, ...",
        "series: start with term = y and sum = term, then update term by the alternating ratio",
        "stop when the newest term or convergent changes by less than 1e-15",
        "combine the result: 2/sqrt(pi) times the sum, or 1 minus erfc",
        "done: restore the sign of s and clamp to [-1, 1]",
    ],
    education: {
        intuition:
            "The error function measures the area under a bell-shaped curve from zero to x. Close to zero, that area is well approximated by alternating power-series terms that shrink quickly. Far from zero the area is almost the whole tail, so it is numerically better to compute the small complement erfc with a continued fraction and subtract it from one. Splitting at y = 2 keeps both branches in their accurate range.",
        invariants: [
            "The partial sum always approximates erf(y) from alternating sides, with an error bounded by the next term.",
            "The continued fraction convergent is positive and increases toward its limit.",
            "The sign is applied only at the end, so the magnitude computation is symmetric.",
            "The final value lies in [-1, 1] because erf is bounded by one.",
        ],
        correctness:
            "The power series is the Maclaurin expansion of erf, so its partial sums converge to the value for every y. The continued fraction is the Laplace expansion of erfc, whose convergents converge to the true tail for positive arguments. The test stops only when the newest contribution is below 1e-15 relative to the accumulated value, which bounds the truncation error below double precision. Finally erf(-x) = -erf(x) and erf(x) = 1 - erfc(x) justify the sign handling and the branch combination.",
        complexityRationale:
            "Each iteration adds one term or one continued-fraction level, and the tolerance is reached in a few dozen steps for double precision. Only a few scalars are stored, so the extra space is constant.",
        uses: [
            "Normal distribution tails in statistics",
            "Heat equation and diffusion solutions",
            "Error bounds in numerical integration",
            "Signal processing and Gaussian filters",
        ],
        references: [
            "Abramowitz and Stegun, Handbook of Mathematical Functions, Chapter 7 (1964)",
            "Press et al., Numerical Recipes, Section 6.2",
            "Winitzki, A handy approximation for the error function and its inverse (2008)",
        ],
        workedExample:
            "For x = 1.5 the series starts at 1.5 and subtracts 1.125, adds 0.50625, and so on. The terms alternate and shrink, and the sum times 2/sqrt(pi) converges to erf(1.5) = 0.9661051464753107.",
    },
};

export default module;
