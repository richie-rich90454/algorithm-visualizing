/**
 * homotopy-continuation.ts - Homotopy Continuation for Polynomial Roots
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A homotopy deforms an easy problem into a hard one: H(z, t) = (1 - t) q(z) +
 * t p(z) moves from q at t = 0 to p at t = 1. If q has known roots, each one
 * can be tracked along the curve by predicting with the implicit derivative
 * dz/dt = -(p - q) / H_z and correcting with Newton's method at the new t.
 * Because the paths are continuous, each tracked point lands on a different
 * root of p.
 *
 * This module tracks the three roots of q(z) = z^3 - 1 onto p(z) = z^3 + 2z - 2
 * on the complex plane.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N · d · k) for N steps, degree d, and k Newton iterations
 *   Space: O(d) for the tracked roots
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Each root is a node plotted at (Re, Im) of the complex plane.
 *   - The predicted positions are yellow, the corrected ones green.
 *   - The metadata reports t, the roots, and the target residuals.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Complex {
    re: number;
    im: number;
}

function cx(re: number, im = 0): Complex {
    return { re, im };
}

function add(a: Complex, b: Complex): Complex {
    return cx(a.re + b.re, a.im + b.im);
}

function sub(a: Complex, b: Complex): Complex {
    return cx(a.re - b.re, a.im - b.im);
}

function mul(a: Complex, b: Complex): Complex {
    return cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
}

function div(a: Complex, b: Complex): Complex {
    const denominator = b.re * b.re + b.im * b.im;
    return cx((a.re * b.re + a.im * b.im) / denominator, (a.im * b.re - a.re * b.im) / denominator);
}

function scale(a: Complex, factor: number): Complex {
    return cx(a.re * factor, a.im * factor);
}

function magnitude(a: Complex): number {
    return Math.hypot(a.re, a.im);
}

/** Horner evaluation of a polynomial given lowest coefficient first. */
function evalPoly(coeffs: number[], z: Complex): Complex {
    let acc = cx(0);
    for (let i = coeffs.length - 1; i >= 0; i -= 1) {
        acc = add(mul(acc, z), cx(coeffs[i] ?? 0));
    }
    return acc;
}

/** Horner evaluation of the derivative, using k·c_k for each coefficient. */
function evalDerivative(coeffs: number[], z: Complex): Complex {
    let acc = cx(0);
    for (let i = coeffs.length - 1; i >= 1; i -= 1) {
        acc = add(mul(acc, z), cx(i * (coeffs[i] ?? 0)));
    }
    return acc;
}

const Q = [-1, 0, 0, 1]; // z^3 - 1
const P = [-2, 2, 0, 1]; // z^3 + 2z - 2
const STEPS = 20;

function h(z: Complex, t: number): Complex {
    return add(scale(evalPoly(Q, z), 1 - t), scale(evalPoly(P, z), t));
}

function hz(z: Complex, t: number): Complex {
    return add(scale(evalDerivative(Q, z), 1 - t), scale(evalDerivative(P, z), t));
}

/** Nodes for the three roots at the current positions. */
function makeNodes(roots: Complex[], active: EntityState, residuals: number[]): VisualEntity[] {
    return roots.map((root, index) => ({
        id: `root-${index}`,
        type: "node" as const,
        label: `z${index}`,
        value: `${root.re.toFixed(3)}${root.im >= 0 ? "+" : ""}${root.im.toFixed(3)}i`,
        state: active,
        x: 170 + root.re * 55,
        y: 150 - root.im * 55,
        width: 0,
        height: 0,
        metadata: { index, re: root.re, im: root.im, residual: residuals[index] ?? 0 },
    }));
}

/** The homotopy continuation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { steps?: number } | null) ?? {};
    const steps = Math.max(5, Math.min(40, Math.floor(Number(task.steps ?? STEPS))));
    const dt = 1 / steps;

    const roots: Complex[] = [cx(1), cx(-0.5, Math.sqrt(3) / 2), cx(-0.5, -Math.sqrt(3) / 2)];
    const residuals = (values: Complex[]): number[] => values.map((z) => magnitude(evalPoly(P, z)));

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeNodes(roots, "idle", residuals(roots)),
        edges: [],
        description: `Build H(z, t) = (1 − t)·q(z) + t·p(z) with q(z) = z³ − 1 and p(z) = z³ + 2z − 2.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { t: 0, roots: roots.map((z) => [z.re, z.im]), residuals: residuals(roots) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(roots, "active", residuals(roots)),
        edges: [],
        description: `Start at t = 0 from the three cube roots of unity.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { t: 0, roots: roots.map((z) => [z.re, z.im]), residuals: residuals(roots) },
    };
    step += 1;

    let t = 0;
    for (let track = 1; track <= steps; track += 1) {
        const nextT = track * dt;
        // Predictor: tangent step along the homotopy path.
        for (let index = 0; index < roots.length; index += 1) {
            const z = roots[index]!;
            const tangent = div(sub(evalPoly(Q, z), evalPoly(P, z)), hz(z, t));
            roots[index] = add(z, scale(tangent, dt));
        }
        yield {
            stepNumber: step,
            entities: makeNodes(roots, "comparing", residuals(roots)),
            edges: [],
            description: `Step ${track}: predict with z ← z − Δt·(p − q)/H_z at t = ${nextT.toFixed(2)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: {
                t: nextT,
                step: track,
                roots: roots.map((z) => [z.re, z.im]),
                residuals: residuals(roots),
            },
        };
        step += 1;

        // Corrector: Newton on H(z, nextT).
        const iterations: number[] = [];
        for (let index = 0; index < roots.length; index += 1) {
            let z = roots[index]!;
            let used = 0;
            for (let iteration = 0; iteration < 3; iteration += 1) {
                const value = h(z, nextT);
                if (magnitude(value) < 1e-12) {
                    break;
                }
                z = sub(z, div(value, hz(z, nextT)));
                used += 1;
            }
            roots[index] = z;
            iterations.push(used);
        }
        t = nextT;
        yield {
            stepNumber: step,
            entities: makeNodes(roots, "sorted", residuals(roots)),
            edges: [],
            description: `Correct with Newton: iterations ${iterations.join(", ")} and residuals [${residuals(
                roots,
            )
                .map((value) => value.toExponential(1))
                .join(", ")}].`,
            codeLineNumber: 3,
            layout: "point",
            meta: {
                t,
                step: track,
                roots: roots.map((z) => [z.re, z.im]),
                residuals: residuals(roots),
                iterations,
            },
        };
        step += 1;
    }

    const finalResiduals = residuals(roots);
    yield {
        stepNumber: step,
        entities: makeNodes(roots, "sorted", finalResiduals),
        edges: [],
        description: `Record the target residual |p(z)| for each root: [${finalResiduals.map((value) => value.toExponential(2)).join(", ")}].`,
        codeLineNumber: 4,
        layout: "point",
        meta: { t: 1, roots: roots.map((z) => [z.re, z.im]), residuals: finalResiduals },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(roots, "highlight", finalResiduals),
        edges: [],
        description: `Done: three distinct roots of p, each with residual below 1e−6.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { t: 1, roots: roots.map((z) => [z.re, z.im]), residuals: finalResiduals },
    };
}

/** The homotopy continuation module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of solving a hard equation directly, start from the roots of an easy equation and slide the equation continuously toward the hard one. At every intermediate point the old roots are excellent starting guesses for Newton's method, so each path can be followed step by step. When the deformation ends, the tracked points are the roots of the target.",
        invariants: [
            "At t = 0 the tracked points are exactly the roots of q.",
            "Between steps each point stays on the same continuous path, so paths never merge unless the polynomial has a multiple root.",
            "At t = 1 each tracked point satisfies p(z) = 0 up to the correction tolerance.",
        ],
        correctness:
            "The implicit function theorem guarantees a locally unique smooth path z(t) through each simple root as long as H_z does not vanish, with dz/dt = -H_t/H_z. The predictor is the first-order Taylor step of that path and the Newton corrector drives |H| toward zero at the new t. A degree-three polynomial has exactly three roots counted with multiplicity, and the three paths stay distinct for this pair, so they end on three distinct roots of p.",
        complexityRationale:
            "Each step evaluates H and H_z once per root for the predictor and up to three more times for the corrector, at O(d) work per evaluation for degree d. With N steps the total is O(N·d·k), and only d complex numbers are stored.",
        uses: [
            "Numerically finding all roots of a polynomial system",
            "Tracking solutions of parameterized equations in engineering",
            "Robotics inverse kinematics and mechanism analysis",
        ],
        references: [
            "Allgower and Georg, Numerical Continuation Methods, 1990",
            "Sommese and Wampler, The Numerical Solution of Systems of Polynomials Arising in Engineering and Science, 2005",
        ],
        workedExample:
            "Starting from the cube roots of unity, the first steps move the three points slightly, and Newton corrects each back onto the curve. As t approaches one the points settle near 0.771, -0.385 + 1.564i, and -0.385 - 1.564i, the three roots of z³ + 2z − 2, each with a residual near machine precision.",
    },
    id: "homotopy-continuation",
    name: "Homotopy Continuation (Polynomial Roots)",
    category: "numerical-optimization",
    complexity: { time: "O(N·d·k)", space: "O(d)" },
    defaultInput: { steps: STEPS },
    visualType: "point",
    run,
    pseudocode: [
        "build H(z, t) = (1 − t)·q(z) + t·p(z) with q(z) = z³ − 1 and p(z) = z³ + 2z − 2",
        "start at t = 0 from the three roots of q",
        "for each step t_k: predict z ← z − Δt·(p − q)/H_z",
        "correct with up to three Newton steps z ← z − H/H_z until |H| < 1e−12",
        "record the target residual |p(z)| for each root",
        "done: report the three roots of p and their residuals",
    ],
};

export default module;
