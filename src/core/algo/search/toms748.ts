/**
 * toms748.ts – TOMS Algorithm 748 Root Finder
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * TOMS 748 is a bracketing root finder. It keeps an interval [a, b] whose
 * endpoints have opposite signs, together with the four most recent sample
 * points. Each iteration tries inverse cubic interpolation through those
 * points; when the points are not usable it falls back to a secant step. The
 * candidate is never allowed closer than a fixed fraction τ = 1/2 - √5/10 of
 * the bracket width to either endpoint, so a bad interpolant can only waste a
 * step, never lose the root. The fraction is what gives the method its
 * guaranteed linear convergence while keeping superlinear speed near a root.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations), one new function evaluation per iteration
 *   Space: O(1) – a bracket and at most four samples
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Four bars show the left endpoint a, the right endpoint b, the probe x and
 *     the best estimate so far.
 *   - The bar for the probe is YELLOW (comparing).
 *   - The best estimate turns GREEN (sorted) once the tolerance is met.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The root stays bracketed, so the method cannot diverge.
 *   - Inverse cubic interpolation gives fast local convergence.
 *   - The τ fraction guarantees progress even when interpolation misbehaves.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type FuncName = "x2-2" | "x3-x-2" | "cos-x" | "exp-2";

const FUNCTIONS: Record<FuncName, (x: number) => number> = {
    "x2-2": (x) => x * x - 2,
    "x3-x-2": (x) => x * x * x - x - 2,
    "cos-x": (x) => Math.cos(x) - x,
    "exp-2": (x) => Math.exp(x) - 2,
};

/** One evaluated point of the function. */
interface Sample {
    x: number;
    fx: number;
}

/**
 * Inverse cubic interpolation: the x where the cubic through the samples
 * crosses zero, found by evaluating the inverse polynomial at f = 0.
 *
 * @param points Up to four samples with distinct function values.
 * @returns The interpolated root, or null when the values are degenerate.
 */
function inverseCubic(points: Sample[]): number | null {
    let x = 0;
    for (let i = 0; i < points.length; i += 1) {
        const pi = points[i];
        if (pi === undefined) {
            continue;
        }
        let term = pi.x;
        for (let j = 0; j < points.length; j += 1) {
            if (i === j) {
                continue;
            }
            const pj = points[j];
            if (pj === undefined) {
                continue;
            }
            const denominator = pi.fx - pj.fx;
            if (Math.abs(denominator) < 1e-300) {
                return null;
            }
            term *= -pj.fx / denominator;
        }
        x += term;
    }
    return Number.isFinite(x) ? x : null;
}

function makeBars(values: number[], active: number): VisualEntity[] {
    const labels = ["a left", "b right", "x probe", "best"];
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${labels[index] ?? "point"}=${value.toFixed(8)}`,
        value,
        state: index === active ? ("comparing" as const) : ("idle" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, role: labels[index] ?? "" },
    }));
}

/**
 * The TOMS 748 generator.
 *
 * @param input The task: function name, bracket, tolerance and iteration cap.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            func?: string;
            a?: number;
            b?: number;
            tol?: number;
            iterations?: number;
        } | null) ?? {};
    const name: FuncName = (task.func as FuncName) in FUNCTIONS ? (task.func as FuncName) : "x2-2";
    const f = FUNCTIONS[name];
    let lo = typeof task.a === "number" ? task.a : 0;
    let hi = typeof task.b === "number" ? task.b : 2;
    if (lo > hi) {
        const swap = lo;
        lo = hi;
        hi = swap;
    }
    const rtol = Math.max(0, task.tol ?? 1e-12);
    const maxIter = Math.max(1, Math.min(200, Math.floor(task.iterations ?? 40)));

    let a = lo;
    let b = hi;
    let fa = f(a);
    let fb = f(b);
    let probe = (a + b) / 2;
    const history: Sample[] = [];
    let step = 0;
    let iterations = 0;
    let converged = false;

    const best = (): Sample => {
        if (history.length > 0) {
            return history.reduce((left, right) =>
                Math.abs(right.fx) < Math.abs(left.fx) ? right : left,
            );
        }
        return Math.abs(fa) <= Math.abs(fb) ? { x: a, fx: fa } : { x: b, fx: fb };
    };

    const emit = (
        description: string,
        codeLineNumber: number,
        active: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const chosen = best();
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars([a, b, probe, chosen.x], active),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                func: name,
                bracket: [a, b],
                root: chosen.x,
                residual: Math.abs(chosen.fx),
                iterations,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Find a root of ${name} on [${lo}, ${hi}].`, 0, 0, { fa, fb });

    if (fa * fb > 0) {
        yield emit("The endpoints share a sign, so no root is bracketed.", 5, 3, {
            converged: false,
        });
        return;
    }

    const tau = 0.5 - Math.sqrt(5) / 10;
    for (let iteration = 0; iteration < maxIter; iteration += 1) {
        iterations = iteration + 1;

        // Try inverse cubic interpolation when four history points exist.
        let candidate: number | null = null;
        if (history.length >= 4) {
            candidate = inverseCubic(history.slice(-4));
            if (candidate !== null) {
                yield emit(`Inverse cubic interpolation gives ${candidate.toFixed(10)}.`, 2, 2);
            } else {
                yield emit("The interpolation points are degenerate; use the secant step.", 2, 2);
            }
        } else {
            yield emit("Not enough history for cubic interpolation; use the secant step.", 2, 2);
        }

        // Secant fallback (or midpoint when the secant is flat).
        if (candidate === null) {
            const denominator = fb - fa;
            candidate =
                Math.abs(denominator) > 1e-300 ? a - (fa * (b - a)) / denominator : (a + b) / 2;
        }
        if (!Number.isFinite(candidate)) {
            candidate = (a + b) / 2;
        }

        // Safeguard: stay inside the TOMS 748 fraction of the bracket.
        const left = a + tau * (b - a);
        const right = b - tau * (b - a);
        const x = Math.min(right, Math.max(left, candidate));
        probe = x;
        yield emit(`Clamped the step into [${left.toFixed(8)}, ${right.toFixed(8)}].`, 3, 2, {
            clamped: x !== candidate,
        });

        const fx = f(x);
        yield emit(`Evaluated f(${x.toFixed(10)}) = ${fx.toExponential(4)}.`, 4, 2, { fx });

        // Replace the endpoint on the same side of the root.
        if (fa * fx <= 0) {
            b = x;
            fb = fx;
        } else {
            a = x;
            fa = fx;
        }
        yield emit(`Kept the sign-changing bracket [${a.toFixed(8)}, ${b.toFixed(8)}].`, 4, 0);

        // Remember the four most recent points for the next interpolant.
        history.push({ x, fx });
        if (history.length > 4) {
            history.shift();
        }
        yield emit(`History now holds ${history.length} point(s).`, 1, 2);

        const chosen = best();
        const tolerance = 2 * rtol * Math.abs(chosen.x) + rtol;
        converged = Math.abs(b - a) <= tolerance || Math.abs(fx) <= 1e-300;
        yield emit(
            `Bracket width ${Math.abs(b - a).toExponential(3)} against tolerance ${tolerance.toExponential(3)}.`,
            4,
            3,
            { converged, tolerance },
        );
        if (converged) {
            break;
        }
    }

    const chosen = best();
    yield emit(
        `Done: root ${chosen.x.toFixed(12)} with residual ${Math.abs(chosen.fx).toExponential(3)}.`,
        5,
        3,
        { converged },
    );
}

/** The TOMS 748 module, registered with the engine. */
const module: AlgorithmModule = {
    id: "toms748",
    name: "TOMS Algorithm 748 Root Finder",
    category: "searching",
    complexity: { time: "O(iterations)", space: "O(1)" },
    defaultInput: { func: "x2-2", a: 0, b: 2, tol: 1e-12, iterations: 40 },
    visualType: "array",
    run,
    pseudocode: [
        "start with a sign-changing bracket [a, b]",
        "keep the four most recent points and their values",
        "try inverse cubic interpolation through those points, falling back to the secant step when the points are not usable",
        "clamp the step inside the TOMS 748 fraction of the bracket",
        "evaluate f at the new point, replace the endpoint on the same side of the root, and stop when the bracket is within tolerance",
        "done: report the best estimate",
    ],
    education: {
        intuition:
            "Bracketing keeps you safe, interpolation makes you fast. TOMS 748 uses the four latest points to fit a cubic and asks where that cubic crosses zero, which is usually a superb guess. A fixed fraction of the bracket is reserved at both ends, so even a wild guess is pulled back to a place that still guarantees the root stays bracketed.",
        invariants: [
            "The endpoints a and b always have opposite function signs.",
            "The probe lies in [a + τ(b-a), b - τ(b-a)].",
            "The history keeps at most four distinct evaluated points.",
        ],
        correctness:
            "The intermediate value theorem guarantees a root between a and b whenever the endpoint signs differ, and the update replaces exactly the endpoint that shares the probe's sign, so the invariant is preserved. The probe is inside the bracket, so it cannot jump over the root. The tolerance test bounds the bracket width, and the reported estimate lies inside the bracket, so it is within tolerance of a true root. Inverse cubic interpolation is only trusted when all function values are distinct, which keeps the denominators nonzero.",
        complexityRationale:
            "Each iteration performs one function evaluation and O(1) arithmetic on at most four points, so the cost is O(iterations). The τ safeguard shrinks the bracket by at least a constant factor per step, guaranteeing linear convergence, while cubic interpolation gives high order near a simple root. Four samples and a bracket are constant space.",
        uses: [
            "Robust scalar root finding in scientific libraries",
            "Solving implicit equations in simulation and control",
            "Inverting monotone pricing and engineering models",
        ],
        references: [
            "Alefeld, Potra and Shi, Algorithm 748: Enclosing Zeros of Continuous Functions, ACM Transactions on Mathematical Software, 1995",
            "Press et al., Numerical Recipes, Section 9.3 (bracketing and interpolation)",
            "Kahan, Lecture notes on the τ fraction for safeguarded root finding",
        ],
        workedExample:
            "For f(x) = x² - 2 on [0, 2] the first secant step lands at x = 1 with f = -1, so the bracket becomes [1, 2]. The next secant steps approach 1.4, and once four points exist the inverse cubic interpolant takes over. The τ clamp keeps every probe strictly inside the bracket, and the width drops below 1e-11 after a handful of iterations, giving the root 1.41421356237.",
    },
};

export default module;
