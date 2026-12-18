/**
 * itp-method.ts – ITP Method (Interpolate, Truncate, Project)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The ITP method finds a zero of a continuous function inside a sign-changing
 * bracket. Each iteration starts from the regula falsi point, which is fast but
 * can stall on one side of the root, and then repairs it in two steps.
 *
 *   1. Interpolate: take the secant (regula falsi) estimate xf.
 *   2. Truncate: pull xf toward the midpoint by at most delta, so a one-sided
 *      estimate cannot crawl forward forever.
 *   3. Project: clamp the result into the "minmax interval" around the
 *      midpoint. The interval is sized so that the worst case is never worse
 *      than bisection by more than a small constant.
 *
 * The result is an algorithm with superlinear average speed and the optimal
 * worst-case guarantee of bisection, which is why it is called minmax optimal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations), exactly one new function evaluation per step
 *   Space: O(1) beyond the bracket and the two constants
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Four bars show the left endpoint a, the right endpoint b, the secant
 *     estimate xf, and the projected estimate xITP.
 *   - The point being evaluated is YELLOW (comparing); the final estimate
 *     turns GREEN (sorted) once the bracket is narrow enough.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Needs a sign change: f(a) and f(b) must have opposite signs.
 *   - Worst case is the same as bisection up to a factor (1 + n0 / n1/2).
 *   - Parameters k1 and k2 control the truncation size; k2 must lie in
 *     [1, 1 + phi) for the optimality proof to apply.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type FuncName = "x2-2" | "x3-x-2" | "cos-x" | "exp-2";

const FUNCTIONS: Record<FuncName, (x: number) => number> = {
    "x2-2": (x) => x * x - 2,
    "x3-x-2": (x) => x * x * x - x - 2,
    "cos-x": (x) => Math.cos(x) - x,
    "exp-2": (x) => Math.exp(x) - 2,
};

const LABELS = ["a left", "b right", "xf secant", "xITP"];

function makeBars(values: number[], active: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${LABELS[index]}=${value.toFixed(8)}`,
        value,
        state: (index === active ? "comparing" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, role: LABELS[index] ?? "" },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            func?: string;
            a?: number;
            b?: number;
            epsilon?: number;
            n0?: number;
            k1?: number;
            k2?: number;
            maxIterations?: number;
        } | null) ?? {};
    const name: FuncName = (task.func as FuncName) in FUNCTIONS ? (task.func as FuncName) : "x2-2";
    const f = FUNCTIONS[name];

    let lo = typeof task.a === "number" && Number.isFinite(task.a) ? task.a : 0;
    let hi = typeof task.b === "number" && Number.isFinite(task.b) ? task.b : 2;
    if (hi < lo) [lo, hi] = [hi, lo];
    const eps = Math.max(1e-15, typeof task.epsilon === "number" ? task.epsilon : 1e-12);
    const n0 = Math.max(0, Math.floor(typeof task.n0 === "number" ? task.n0 : 1));
    const width0 = hi - lo;
    const k1 =
        typeof task.k1 === "number" && task.k1 > 0 ? task.k1 : width0 > 0 ? 0.2 / width0 : 0.1;
    const k2 = Math.min(
        1 + (1 + Math.sqrt(5)) / 2 - 1e-9,
        Math.max(1, typeof task.k2 === "number" ? task.k2 : 2),
    );
    const maxIterations = Math.max(
        1,
        Math.floor(typeof task.maxIterations === "number" ? task.maxIterations : 100),
    );

    let step = 0;
    let iteration = 0;
    let converged = false;
    const emit = (
        a: number,
        b: number,
        xf: number,
        xitp: number,
        description: string,
        codeLineNumber: number,
        active: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const root = xitp;
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars([a, b, xf, xitp], active),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                func: name,
                bracket: [Math.min(a, b), Math.max(a, b)],
                root,
                residual: Math.abs(f(root)),
                iteration,
                converged,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    let ya = f(lo);
    let yb = f(hi);
    const middle = (lo + hi) / 2;
    yield emit(lo, hi, middle, middle, `Find a root of ${name} on [${lo}, ${hi}].`, 0, 3, {
        fa: ya,
        fb: yb,
    });

    // A floating-point endpoint can be a root up to rounding, so accept it early.
    if (Math.abs(ya) <= 1e-12 || Math.abs(yb) <= 1e-12) {
        const exact = Math.abs(ya) <= Math.abs(yb) ? lo : hi;
        converged = true;
        yield emit(exact, exact, exact, exact, `Endpoint is an exact root: ${exact}.`, 7, 3, {
            converged: true,
        });
        return;
    }

    const bracketed = ya * yb <= 0;
    yield emit(
        lo,
        hi,
        middle,
        middle,
        bracketed
            ? "The endpoints have opposite signs, so a root is bracketed."
            : "The endpoints have the same sign, so no root is bracketed.",
        1,
        3,
        { fa: ya, fb: yb, bracketed },
    );
    if (!bracketed) {
        yield emit(
            lo,
            hi,
            middle,
            middle,
            "Done: no root is claimed without a sign change.",
            1,
            3,
            {
                converged: false,
            },
        );
        return;
    }

    // Work with a function that is negative on the left and positive on the right.
    const flip = ya > 0 ? -1 : 1;
    ya *= flip;
    yb *= flip;
    const g = (x: number): number => flip * f(x);

    const n12 = Math.ceil(Math.log2(Math.max(Number.MIN_VALUE, (hi - lo) / (2 * eps))));
    const nmax = n12 + n0;
    yield emit(
        lo,
        hi,
        middle,
        middle,
        `Bisection would need n1/2 = ${n12} steps; nmax = ${nmax}.`,
        2,
        3,
        {
            n12,
            nmax,
        },
    );

    let a = lo;
    let b = hi;
    let xf = middle;
    let xitp = middle;

    while (b - a > 2 * eps && iteration < maxIterations) {
        yield emit(
            a,
            b,
            xf,
            xitp,
            `Iteration ${iteration + 1}: bracket width ${(b - a).toExponential(3)}.`,
            3,
            3,
            {
                width: b - a,
            },
        );

        const xh = (a + b) / 2;
        const r = Math.max(0, eps * 2 ** (nmax - iteration) - (b - a) / 2);
        const rawDelta = k1 * (b - a) ** k2;
        const delta = Number.isFinite(rawDelta) ? rawDelta : Math.abs(xh - xf);
        yield emit(
            a,
            b,
            xf,
            xitp,
            `Midpoint ${xh.toFixed(8)}, radius ${r.toExponential(3)}, delta ${delta.toExponential(3)}.`,
            3,
            3,
            {
                xh,
                r,
                delta,
            },
        );

        xf = yb === ya ? xh : (yb * a - ya * b) / (yb - ya);
        if (!Number.isFinite(xf)) xf = xh;
        yield emit(
            a,
            b,
            xf,
            xitp,
            `Interpolation gives the secant estimate xf = ${xf.toFixed(10)}.`,
            4,
            2,
            { xh },
        );

        const sigma = xh - xf >= 0 ? 1 : -1;
        const xt = delta <= Math.abs(xh - xf) ? xf + sigma * delta : xh;
        yield emit(
            a,
            b,
            xt,
            xitp,
            `Truncation pulls toward the midpoint: xt = ${xt.toFixed(10)}.`,
            5,
            2,
            {
                xh,
                xt,
                sigma,
            },
        );

        xitp = Math.abs(xt - xh) <= r ? xt : xh - sigma * r;
        yield emit(
            a,
            b,
            xt,
            xitp,
            `Projection clamps into the minmax interval: xITP = ${xitp.toFixed(10)}.`,
            5,
            3,
            {
                xh,
                xt,
                r,
            },
        );

        const yitp = g(xitp);
        if (yitp > 0) {
            b = xitp;
            yb = yitp;
        } else if (yitp < 0) {
            a = xitp;
            ya = yitp;
        } else {
            a = xitp;
            b = xitp;
            ya = 0;
            yb = 0;
        }
        iteration += 1;
        yield emit(
            a,
            b,
            xf,
            xitp,
            `Evaluate f(xITP) = ${(flip * yitp).toExponential(6)} and keep the half that brackets the root.`,
            6,
            3,
            {
                y: flip * yitp,
            },
        );
        converged = b - a <= 2 * eps;
    }

    const root = (a + b) / 2;
    converged = b - a <= 2 * eps;
    yield emit(
        a,
        b,
        xf,
        root,
        `Done: root ${root.toFixed(12)} with residual ${Math.abs(f(root)).toExponential(3)}.`,
        7,
        3,
        {
            converged,
        },
    );
}

const module: AlgorithmModule = {
    id: "itp-method",
    name: "ITP Method",
    category: "searching",
    complexity: { time: "O(iterations)", space: "O(1)" },
    defaultInput: {
        func: "x2-2",
        a: 0,
        b: 2,
        epsilon: 1e-12,
        n0: 1,
        k1: 0.1,
        k2: 2,
        maxIterations: 100,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the bracket [a, b], the tolerance epsilon, and the constants k1, k2, n0",
        "require f(a) and f(b) to have opposite signs; otherwise stop without a root claim",
        "n1/2 ← ceil(log2((b-a)/(2 epsilon))) and nmax ← n1/2 + n0",
        "while b - a > 2 epsilon: xh ← (a+b)/2; r ← epsilon 2^(nmax-j) - (b-a)/2; delta ← k1 (b-a)^k2",
        "interpolate: xf ← (yb a - ya b) / (yb - ya)",
        "truncate and project: xt ← xf + sigma delta when delta ≤ |xh - xf| else xh; xITP ← xt when |xt - xh| ≤ r else xh - sigma r",
        "evaluate f(xITP) and replace a or b by xITP on the matching side",
        "done: return the midpoint of the final bracket",
    ],
    education: {
        intuition:
            "Regula falsi is fast when the function is nearly linear but can get stuck when one endpoint barely moves. The ITP method keeps the secant step but truncates it toward the midpoint and then projects it into a carefully sized window around the midpoint. The window shrinks at the bisection rate, so even a hostile function cannot make the method slower than bisection by more than a small constant, while friendly functions enjoy the superlinear secant speed.",
        invariants: [
            "The endpoints always keep opposite signs, so a root stays bracketed.",
            "The projected point always lies inside the current bracket.",
            "The minmax radius r is nonnegative and shrinks geometrically with the iteration count.",
        ],
        correctness:
            "If f(a) and f(b) have opposite signs, the intermediate value theorem guarantees a root inside [a, b]. The projection keeps xITP within the bracket, and the update replaces the endpoint whose sign matches f(xITP), which preserves the sign change. The loop stops when the bracket is at most 2 epsilon wide, so the midpoint is within epsilon of the root. The minmax argument is the other half: the radius r is chosen so that the worst-case error after j steps is no larger than the bisection error times a factor controlled by n0.",
        complexityRationale:
            "Every iteration performs one function evaluation and constant arithmetic, so the cost is the iteration count. The minmax projection guarantees at most n1/2 + n0 evaluations in the worst case, matching bisection up to the additive slack n0. On smooth functions the secant-based estimate usually converges much faster. The method stores only two endpoints, their function values, and a few scalars, so the space is O(1).",
        uses: [
            "Robust scalar root finding in engineering and scientific software",
            "Solving equations of state and implicit material laws",
            "Computing break-even points and internal rates of return",
            "Inverting monotone functions where a bracket is available",
        ],
        references: [
            "I. F. D. Oliveira and R. H. C. Takahashi, An Enhancement of the Bisection Method Average Performance Preserving Minmax Optimality, ACM TOMS, 2020",
            "Wikipedia, ITP method, 2025",
        ],
        workedExample:
            "For f(x) = x² - 2 on [0, 2], the first secant estimate is xf = 1.0. The truncation pulls it toward the midpoint, and the projection keeps it in the minmax window. Each evaluation replaces 0 or 2 so that the sign change survives. After a few iterations the bracket contains 1.41421356237 and the residual is below 1e-12.",
    },
};

export default module;
