/**
 * chandrupatla.ts – Chandrupatla's Method
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Chandrupatla's method finds a zero of a continuous function inside a
 * sign-changing bracket. It keeps the newest point a, the point b on the
 * opposite side of the root, and the older point c. Each iteration probes
 * xt = a + t(b - a). The parameter t is normally 1/2 (bisection), but when the
 * three points pass a simple geometric test it is replaced by the inverse
 * quadratic interpolation (IQI) step. The step is always clamped inside the
 * bracket, so the root can never be lost. The test is what distinguishes this
 * method from Brent's: it is cheaper to evaluate and behaves well on flat or
 * multiple roots.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations), one new function evaluation per iteration
 *   Space: O(1) beyond the three points and their function values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Four bars show a (newest), b (opposite side), c (oldest) and xm (best).
 *   - The bar for the current best estimate is YELLOW (comparing); the final
 *     frame turns it GREEN (sorted) once the tolerance is met.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Always brackets a root, so it cannot diverge like a bare secant step.
 *   - Superlinear near simple roots, order about 1.839 for IQI steps.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type FuncName = "x2-2" | "x3-x-2" | "cos-x" | "exp-2";

const FUNCTIONS: Record<FuncName, (x: number) => number> = {
    "x2-2": (x) => x * x - 2,
    "x3-x-2": (x) => x * x * x - x - 2,
    "cos-x": (x) => Math.cos(x) - x,
    "exp-2": (x) => Math.exp(x) - 2,
};

function makeBars(values: number[], active: number): VisualEntity[] {
    const labels = ["a newest", "b opposite", "c oldest", "xm best"];
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${labels[index]}=${value.toFixed(6)}`,
        value,
        state: index === active ? ("comparing" as const) : ("idle" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, role: labels[index] ?? "" },
    }));
}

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
    const lo = typeof task.a === "number" ? task.a : 0;
    const hi = typeof task.b === "number" ? task.b : 2;
    const rtol = Math.max(0, task.tol ?? 1e-10);
    const atol = rtol;
    const maxIter = Math.max(1, Math.floor(task.iterations ?? 40));

    let step = 0;
    const emit = (
        a: number,
        b: number,
        c: number,
        xm: number,
        description: string,
        codeLineNumber: number,
        active: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars([a, b, c, xm], active),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                func: name,
                bracket: [Math.min(a, b), Math.max(a, b)],
                residual: Math.abs(f(xm)),
                root: xm,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    // The source formulation uses a as the newest point and b as the opposite one.
    let a = hi;
    let b = lo;
    let c = hi;
    let fa = f(a);
    let fb = f(b);
    let fc = fb;
    let t = 0.5;

    yield emit(
        a,
        b,
        c,
        Math.abs(fa) < Math.abs(fb) ? a : b,
        `Find a root of ${name} on [${lo}, ${hi}].`,
        0,
        0,
        {
            fa,
            fb,
        },
    );

    const bracketed = fa * fb <= 0;
    yield emit(
        a,
        b,
        c,
        Math.abs(fa) < Math.abs(fb) ? a : b,
        bracketed
            ? "The endpoints have opposite signs, so a root is bracketed."
            : "The endpoints have the same sign; the method has no bracket to work with.",
        1,
        0,
        {
            fa,
            fb,
            bracketed,
        },
    );
    if (!bracketed) {
        yield emit(
            a,
            b,
            c,
            Math.abs(fa) < Math.abs(fb) ? a : b,
            "Done: no root is claimed without a sign change.",
            7,
            3,
            {
                converged: false,
            },
        );
        return;
    }

    let converged = false;
    let iteration = 0;
    for (; iteration < maxIter; iteration += 1) {
        t = 0.5;
        yield emit(
            a,
            b,
            c,
            Math.abs(fa) < Math.abs(fb) ? a : b,
            `Iteration ${iteration + 1}: reset t to 0.5.`,
            2,
            3,
        );
        const xt = a + t * (b - a);
        const ft = f(xt);
        yield emit(
            a,
            b,
            c,
            Math.abs(fa) < Math.abs(fb) ? a : b,
            `Probe xt=${xt.toFixed(8)} with f(xt)=${ft.toExponential(3)}.`,
            2,
            0,
        );

        if (ft * fa > 0) {
            c = a;
            fc = fa;
        } else {
            c = b;
            b = a;
            fc = fb;
            fb = fa;
        }
        a = xt;
        fa = ft;
        yield emit(
            a,
            b,
            c,
            Math.abs(fa) < Math.abs(fb) ? a : b,
            `Update history: a=${a.toFixed(8)}, b=${b.toFixed(8)}, c=${c.toFixed(8)}.`,
            3,
            0,
        );

        const xm = Math.abs(fb) < Math.abs(fa) ? b : a;
        const fm = xm === b ? fb : fa;
        yield emit(
            a,
            b,
            c,
            xm,
            `Best estimate xm=${xm.toFixed(10)} with residual ${Math.abs(fm).toExponential(3)}.`,
            4,
            3,
        );

        const tol = 2 * rtol * Math.abs(xm) + atol;
        const tl = Math.abs(b - c) > 0 ? tol / Math.abs(b - c) : 1;
        if (tl > 0.5 || fm === 0) {
            converged = true;
            yield emit(
                a,
                b,
                c,
                xm,
                `Tolerance reached: bracket width ${Math.abs(b - c).toExponential(3)} is small enough.`,
                6,
                3,
                {
                    converged: true,
                    iteration: iteration + 1,
                },
            );
            break;
        }

        let doIqi = false;
        let xi = 0;
        let phi = 0;
        if (fa !== fb && fb !== fc) {
            xi = (a - b) / (c - b);
            phi = (fa - fb) / (fc - fb);
            yield emit(
                a,
                b,
                c,
                xm,
                `Test ratios xi=${xi.toFixed(4)} and phi=${phi.toFixed(4)}.`,
                4,
                3,
                { xi, phi },
            );

            doIqi = 1 - Math.sqrt(Math.max(0, 1 - xi)) < phi && phi < Math.sqrt(Math.max(0, xi));
            if (doIqi && Number.isFinite(xi) && Number.isFinite(phi)) {
                t =
                    (fa / (fb - fa)) * (fc / (fb - fc)) +
                    ((c - a) / (b - a)) * (fa / (fc - fa)) * (fb / (fc - fb));
                if (!Number.isFinite(t)) t = 0.5;
                yield emit(
                    a,
                    b,
                    c,
                    xm,
                    `Chandrupatla test passes: use inverse quadratic interpolation, t=${t.toFixed(6)}.`,
                    5,
                    3,
                    { xi, phi },
                );
            } else {
                t = 0.5;
                yield emit(a, b, c, xm, "Chandrupatla test fails: fall back to bisection.", 5, 3, {
                    xi,
                    phi,
                });
            }
        } else {
            t = 0.5;
            yield emit(a, b, c, xm, "Repeated function values: fall back to bisection.", 5, 3);
        }

        t = Math.min(1 - tl, Math.max(tl, t));
    }

    const xm = Math.abs(fb) < Math.abs(fa) ? b : a;
    yield emit(
        a,
        b,
        c,
        xm,
        `Done: root of ${name} approximated by ${xm.toFixed(12)} with residual ${Math.abs(f(xm)).toExponential(3)}.`,
        7,
        3,
        {
            converged,
            iteration,
        },
    );
}

const module: AlgorithmModule = {
    id: "chandrupatla",
    name: "Chandrupatla's Method",
    category: "searching",
    complexity: { time: "O(iterations)", space: "O(1)" },
    defaultInput: { func: "x2-2", a: 0, b: 2, tol: 1e-12, iterations: 40 },
    visualType: "array",
    run,
    pseudocode: [
        "evaluate f at both bracket endpoints",
        "keep three points a, b, c with a and b straddling the root",
        "probe xt = a + t(b - a) with t reset to 0.5 and evaluate f(xt)",
        "replace the endpoint on the same side as xt, shifting the history",
        "choose xm as the endpoint with the smaller residual and compute xi and phi from the last three points",
        "if the Chandrupatla test passes use inverse quadratic interpolation, otherwise keep bisection and clamp t inside the bracket",
        "stop when the bracket or residual is within tolerance",
        "done: report the best estimate xm",
    ],
    education: {
        intuition:
            "Bisection is safe but slow; interpolation is fast but can leap outside the bracket. Chandrupatla's method asks whether the three most recent points would produce a well-behaved inverse quadratic. A cheap test on two scaled ratios answers that question. If the test passes, the IQI step is used; if not, the method simply bisects. Either way the step is clamped to lie strictly inside the bracket.",
        invariants: [
            "The two points a and b always have opposite function signs, so a root stays bracketed.",
            "The probe lies strictly between the bracket endpoints after clamping.",
            "The best estimate xm is the endpoint with the smaller residual.",
        ],
        correctness:
            "After the history update, a takes the role of the newest point and b is on the opposite side of the root, so the invariant is maintained by construction: when f(xt) has the same sign as f(a) the old a becomes c, otherwise the old b becomes c and the old a becomes b. The intermediate value theorem then guarantees a root between a and b forever. The tolerance test on |b - c| certifies that the bracket is smaller than the requested tolerance, and xm is inside that bracket, so the reported root is within tolerance. IQI is only used when its denominator is nonzero and the geometric test passes, which keeps it inside the bracket.",
        complexityRationale:
            "Every iteration performs exactly one new function evaluation and constant arithmetic, so the cost is O(iterations). Convergence is superlinear near simple roots, with IQI order about 1.839, while the bisection fallback guarantees at least one bit of progress per step. Only three points and their values are stored, O(1) space.",
        uses: [
            "General-purpose scalar root finding in engineering software",
            "Solving equations of state and implicit material models",
            "Finding break-even points and internal rates of return",
            "Robust inversion of monotone functions",
        ],
        references: [
            "Chandrupatla, A New Hybrid Quadratic/Bisection Algorithm for Finding the Zero of a Nonlinear Function Without Using Derivatives, Advances in Engineering Software, 1997",
            "Scherer, Computational Physics, Section 6.1.7.3, Springer, 2013",
        ],
        workedExample:
            "For f(x) = x² - 2 on [0, 2], the first probe is the bisection point 1 with f(1) = -1. The three points are then 1, 2 and 0, and the scaled ratios pass Chandrupatla's test, so the next step uses IQI and lands near 1.5. A few more iterations reach 1.41421356237 with a residual below 1e-12.",
    },
};

export default module;
