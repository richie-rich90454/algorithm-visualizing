/**
 * bernoulli-method.ts – Bernoulli's Method for the Dominant Root
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bernoulli's method finds the root of largest magnitude of a polynomial
 * without factoring it. Write the polynomial as
 * P(x) = a[n]x^n + a[n-1]x^(n-1) + ... + a[0] and seed the linear recurrence
 *   u[k] = -(a[n-1]u[k-1] + ... + a[0]u[k-n]) / a[n]
 * with u[0..n-2] = 0 and u[n-1] = 1. Every solution of this recurrence is a
 * combination of powers of the roots of P, so the term with the largest root
 * eventually dominates and the ratio u[k] / u[k-1] converges to that root.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps · degree) – one dot product of length degree per step
 *   Space: O(steps) for the stored sequence terms
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the most recent sequence terms, rescaled to a unit window.
 *   - The newest term is YELLOW (comparing) and the one before it is PINK
 *     (highlight); their ratio is the current root estimate.
 *   - Once the ratio settles the newest bar turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Converges only when one root is strictly larger in magnitude than the
 *     rest; ties or complex dominant pairs make the ratio oscillate.
 *   - The terms grow exponentially, so the sequence is rescaled internally
 *     whenever it approaches the floating-point limit.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** How many recent sequence terms are shown at once. */
const WINDOW = 8;

/**
 * Build the bar entities for one frame.
 *
 * @param values The window of rescaled sequence terms, oldest first.
 * @param states Optional index → state overrides.
 */
function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(3),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Bernoulli's method generator.
 *
 * @param input `{ coefficients, steps, tolerance }` with ascending coefficients.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { coefficients?: number[]; steps?: number; tolerance?: number } | null) ?? {};
    let coeffs = Array.isArray(task.coefficients)
        ? task.coefficients
              .filter((value) => typeof value === "number" && Number.isFinite(value))
              .slice(0, 8)
        : [6, -5, 1];
    while (coeffs.length > 1 && Math.abs(coeffs[coeffs.length - 1] ?? 0) < 1e-12) {
        coeffs.pop();
    }
    if (coeffs.length < 2) {
        coeffs = [6, -5, 1];
    }
    const degree = coeffs.length - 1;
    const leading = coeffs[degree] as number;
    const maxSteps = Math.max(2, Math.min(80, Math.floor(task.steps ?? 50)));
    const tolerance = Math.max(0, task.tolerance ?? 1e-6);

    // One slot per computed term; the first degree entries are the seed values.
    const u = new Array<number>(maxSteps + degree).fill(0);
    u[degree - 1] = 1;

    let step = 0;
    const emit = (
        window: number[],
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(window, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { degree, ...meta },
        };
        step += 1;
        return frame;
    };

    /** Slice the last WINDOW terms up to `end` and rescale them to unit height. */
    const windowOf = (end: number): number[] => {
        const start = Math.max(0, end - WINDOW + 1);
        const raw = u.slice(start, end + 1);
        const scale = Math.max(...raw.map((value) => Math.abs(value)), 1e-300);
        return raw.map((value) => value / scale);
    };

    yield emit(
        windowOf(degree - 1),
        new Map(),
        `Seed the recurrence: u[0..${degree - 2}] = 0 and u[${degree - 1}] = 1.`,
        0,
        { ratio: 0 },
    );

    let previous = 0;
    let estimate = 0;
    let converged = false;
    let rescaled = 0;
    let k = degree;
    for (; k < maxSteps + degree - 1; k += 1) {
        yield emit(
            windowOf(k - 1),
            new Map(),
            `Iteration ${k - degree + 1}: extend the recurrence by one term.`,
            1,
            { ratio: estimate },
        );

        let sum = 0;
        for (let i = 0; i < degree; i += 1) {
            sum += (coeffs[i] as number) * (u[k - degree + i] as number);
        }
        u[k] = -sum / leading;

        // Keep the sequence inside the floating-point range; ratios are unchanged.
        const maxAbs = Math.max(...u.slice(0, k + 1).map((value) => Math.abs(value)));
        if (maxAbs > 1e150) {
            for (let i = 0; i <= k; i += 1) {
                u[i] = (u[i] as number) / maxAbs;
            }
            rescaled += 1;
        }

        const window = windowOf(k);
        const states = new Map<number, EntityState>();
        states.set(window.length - 1, "comparing");
        if (window.length > 1) {
            states.set(window.length - 2, "highlight");
        }
        yield emit(
            window,
            states,
            `u[${k}] = ${(u[k] as number).toExponential(4)} from the last ${degree} terms.`,
            2,
            { ratio: estimate, term: k },
        );

        const previousTerm = u[k - 1] as number;
        if (Math.abs(previousTerm) > 1e-300) {
            estimate = (u[k] as number) / previousTerm;
            const settled = new Map<number, EntityState>([[window.length - 1, "sorted"]]);
            yield emit(
                windowOf(k),
                settled,
                `Root estimate r = u[${k}] / u[${k - 1}] = ${estimate.toFixed(8)}.`,
                3,
                { ratio: estimate, term: k },
            );
            if (Math.abs(estimate - previous) < tolerance && k > degree + 2) {
                converged = true;
                yield emit(
                    windowOf(k),
                    settled,
                    `The estimate moved by less than ${tolerance}; the ratio has settled.`,
                    4,
                    { ratio: estimate, converged: true },
                );
                break;
            }
            previous = estimate;
        }
    }

    yield emit(
        windowOf(k),
        new Map(),
        `Done: the dominant root is approximately ${estimate.toFixed(10)}.`,
        5,
        { ratio: estimate, converged, rescaled },
    );
}

/** The Bernoulli's Method module, registered with the engine. */
const module: AlgorithmModule = {
    id: "bernoulli-method",
    name: "Bernoulli's Method",
    category: "searching",
    complexity: { time: "O(steps · degree)", space: "O(steps)" },
    // x² - 5x + 6 has roots 2 and 3, so the ratio converges to 3.
    defaultInput: { coefficients: [6, -5, 1], steps: 50, tolerance: 1e-6 },
    visualType: "array",
    run,
    pseudocode: [
        "normalize P(x) = a[n]x^n + … + a[0] and seed u ← [0, …, 0, 1]",
        "for k ← n to maxSteps−1:",
        "  u[k] ← −(a[n−1]·u[k−1] + … + a[0]·u[k−n]) / a[n]",
        "  r ← u[k] / u[k−1]  (dominant-root estimate)",
        "  if |r − previous r| < tolerance: stop",
        "done: report r as the dominant root of P",
    ],
    education: {
        intuition:
            "The recurrence defined by the coefficients of P has every root of P to the power k as a basic solution. When one root is strictly larger in magnitude, its power grows fastest and eventually dominates the mixture, so consecutive terms are almost in the ratio of that root. Reading the ratio off the sequence therefore searches for the dominant root without ever factoring the polynomial.",
        invariants: [
            "Every term u[k] satisfies the recurrence a[n]u[k] + a[n-1]u[k-1] + … + a[0]u[k-n] = 0.",
            "Rescaling the whole sequence by a positive constant leaves every ratio unchanged.",
            "The ratio u[k] / u[k-1] is defined only while u[k-1] is nonzero.",
        ],
        correctness:
            "Any sequence satisfying the recurrence is a linear combination of the powers of the roots of P, with coefficients fixed by the seed values. If the dominant root has multiplicity one and strictly larger magnitude, dividing by its power shows that the normalized sequence converges to a nonzero multiple of it. Hence u[k] / u[k-1] converges to that root. When two roots share the largest magnitude the normalized sequence does not settle and the ratio oscillates, which is exactly the known limitation of the method.",
        complexityRationale:
            "Each step evaluates one dot product of length degree plus a constant amount of bookkeeping, so the time is O(steps · degree). The sequence is stored in full to keep the recurrence readable, which costs O(steps) space; only the last degree terms are needed in principle.",
        uses: [
            "Estimating the spectral radius of a polynomial's companion matrix",
            "Finding the growth rate of a linear recurrence",
            "Warm-starting a more precise polynomial root finder",
            "Teaching the link between recurrences and roots",
        ],
        references: [
            "Traub, Iterative Methods for the Solution of Equations, Prentice-Hall, 1964",
            "Householder, The Numerical Treatment of a Single Nonlinear Equation, McGraw-Hill, 1970",
        ],
        workedExample:
            "For x² - 5x + 6 the recurrence is u[k] = 5u[k-1] - 6u[k-2] with u[0] = 0 and u[1] = 1. The terms are 0, 1, 5, 19, 65, 211, …, and the ratios 5, 3.8, 3.42, 3.25, … approach the dominant root 3, while the smaller root 2 is washed out.",
    },
};

export default module;
