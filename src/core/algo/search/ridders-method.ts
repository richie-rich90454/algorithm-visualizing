/**
 * ridders-method.ts - Ridders' Method
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A bracketing root finder for a continuous function. Like bisection it keeps
 * an interval whose endpoints straddle zero, but it does not settle for the
 * midpoint. It evaluates the midpoint, forms the exponential factor
 * sqrt(fm^2 - fa*fb), and uses it to pull the estimate toward the root far more
 * aggressively than a plain false-position step. The bracket is then updated so
 * that it still straddles zero.
 *
 * The result converges much faster than bisection on smooth functions while
 * keeping bisection's guarantee that a root is always trapped.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(t) function evaluations for t iterations
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The bracket endpoints are neutral bars.
 *   - The midpoint probe is YELLOW (comparing).
 *   - The corrected estimate is PINK (highlight).
 *   - The final root estimate is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const f = (x: number): number => x * x * x - 2 * x - 5;

function makePoints(values: number[], states: Map<number, EntityState>): VisualEntity[] {
    return values.map((value, index) => ({
        id: `pt-${index}`,
        type: "bar" as const,
        label: value.toFixed(5),
        value: Math.round(value * 100000) / 100000,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { a?: number; b?: number; iters?: number } | null) ?? {};
    let a = Number.isFinite(cfg.a) ? (cfg.a as number) : 2;
    let b = Number.isFinite(cfg.b) ? (cfg.b as number) : 3;
    if (a > b) {
        const swap = a;
        a = b;
        b = swap;
    }
    if (a === b) {
        b = a + 1;
    }
    let fa = f(a);
    let fb = f(b);
    if (fa * fb > 0) {
        a = 2;
        b = 3;
        fa = f(a);
        fb = f(b);
    }
    const iters = Math.max(1, Math.min(10, Math.floor(cfg.iters ?? 8)));

    let step = 0;
    let evaluations = 0;
    const round = (value: number): number => Math.round(value * 100000) / 100000;

    const frame = (
        xm: number,
        x: number,
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makePoints([a, xm, x, b], states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            a: round(a),
            b: round(b),
            midpoint: round(xm),
            estimate: round(x),
            evaluations,
            ...extra,
        },
    });

    let x = (a + b) / 2;
    yield frame(
        (a + b) / 2,
        x,
        new Map<number, EntityState>(),
        `Bracket [${a.toFixed(4)}, ${b.toFixed(4)}] with f(a)=${fa.toFixed(4)} and f(b)=${fb.toFixed(4)} straddling zero.`,
        0,
        { fa: round(fa), fb: round(fb) },
    );
    step += 1;

    for (let t = 1; t <= iters; t += 1) {
        const xm = (a + b) / 2;
        const fm = f(xm);
        evaluations += 1;
        yield frame(
            xm,
            x,
            new Map<number, EntityState>([[1, "comparing"]]),
            `Iteration ${t}: midpoint ${xm.toFixed(5)} evaluates to ${fm.toFixed(5)}.`,
            1,
            { fm: round(fm) },
        );
        step += 1;

        const s = Math.sqrt(fm * fm - fa * fb);
        if (!(s > 0) || !Number.isFinite(s)) {
            x = xm;
            break;
        }
        x = xm + (xm - a) * Math.sign(fa - fb) * (fm / s);
        if (!Number.isFinite(x) || x < a || x > b) {
            x = xm;
        }
        evaluations += 1;
        yield frame(
            xm,
            x,
            new Map<number, EntityState>([[2, "highlight"]]),
            `Exponential correction moves the estimate from ${xm.toFixed(5)} to ${x.toFixed(5)}.`,
            2,
        );
        step += 1;

        const fx = f(x);
        evaluations += 1;
        yield frame(
            xm,
            x,
            new Map<number, EntityState>([[2, "active"]]),
            `Estimate ${x.toFixed(5)} evaluates to ${fx.toFixed(5)}.`,
            3,
            { fx: round(fx) },
        );
        step += 1;

        if (Math.abs(fx) < 1e-9) {
            a = x;
            b = x;
            break;
        }

        if (Math.sign(fx) !== Math.sign(fm)) {
            let na = xm;
            let nfa = fm;
            let nb = x;
            let nfb = fx;
            if (na > nb) {
                [na, nb] = [nb, na];
                [nfa, nfb] = [nfb, nfa];
            }
            a = na;
            fa = nfa;
            b = nb;
            fb = nfb;
        } else if (Math.sign(fx) !== Math.sign(fa)) {
            b = x;
            fb = fx;
        } else {
            a = x;
            fa = fx;
        }
        yield frame(
            xm,
            x,
            new Map<number, EntityState>([
                [1, "highlight"],
                [2, "highlight"],
            ]),
            `Keep the sub-bracket [${a.toFixed(5)}, ${b.toFixed(5)}] that still straddles zero.`,
            4,
        );
        step += 1;

        if (t === 1) {
            yield frame(
                xm,
                x,
                new Map<number, EntityState>(),
                "The bracket shrank quickly; repeat until it is narrow.",
                5,
            );
            step += 1;
        }
    }

    yield frame(
        (a + b) / 2,
        x,
        new Map<number, EntityState>([[2, "sorted"]]),
        `Done: root ≈ ${x.toFixed(6)} after ${evaluations} evaluations.`,
        6,
        { root: x },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Bracketing keeps a root trapped. Instead of always splitting the bracket in half, evaluate the midpoint and use the sizes of the endpoint values to guess how far the root is from that midpoint. The factor sqrt(fm^2 - fa*fb) makes the guess exact for a linear function and very accurate for smooth ones, while the bracket update keeps the guarantee.",
        invariants: [
            "The bracket endpoints always have opposite signs, unless an exact root was hit.",
            "The corrected estimate is clamped inside the current bracket.",
            "Every accepted update keeps a sign change between the new endpoints.",
        ],
        correctness:
            "For continuous f with f(a)f(b) < 0, the intermediate value theorem guarantees a root inside. The correction formula is a weighted false-position step that stays in the bracket when the signs differ, and the update rules choose the sub-interval whose endpoints still straddle zero. The bracket width therefore shrinks while always containing a root, so the estimates converge to one.",
        complexityRationale:
            "Each iteration performs three evaluations (midpoint, estimate, and its value) and constant arithmetic, so t iterations cost O(t). Only scalars are stored, giving O(1) space. Near a simple root the error shrinks roughly quadratically, which is why it beats bisection's linear rate.",
        uses: [
            "Fast root finding in numerical libraries",
            "Solving calibration and equilibrium equations in engineering",
            "Finding implied rates and other one-dimensional financial roots",
        ],
        references: [
            "Ridders, A new algorithm for computing a single root of a real continuous function, IEEE Transactions on Circuits and Systems, 1979",
            "Press, Teukolsky, Vetterling, and Flannery, Numerical Recipes, Chapter 9",
        ],
        workedExample:
            "For f(x) = x^3 - 2x - 5 on [2, 3], f(2) = -1 and f(3) = 16 straddle zero. The midpoint 2.5 has f = 5.625, and the exponential factor pulls the estimate to about 2.08 in a single step, far closer to the true root 2.09455 than the midpoint.",
    },
    id: "ridders-method",
    name: "Ridders' Method",
    category: "searching",
    complexity: { time: "O(t)", space: "O(1)" },
    defaultInput: { a: 2, b: 3, iters: 8 },
    visualType: "array",
    run,
    pseudocode: [
        "start with a bracket [a, b] where f(a) and f(b) straddle zero",
        "set xm ← (a+b)/2 and evaluate fm ← f(xm)",
        "correct to x ← xm + (xm-a)·sign(fa-fb)·fm/√(fm²-fa·fb)",
        "evaluate fx ← f(x); stop if |fx| is tiny",
        "if fx and fm differ in sign keep [xm, x], otherwise keep the half containing the root",
        "replace the bracket and repeat until it is narrow",
        "done: x approximates the root 2.09455",
    ],
};

export default module;
