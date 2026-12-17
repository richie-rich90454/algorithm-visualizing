/**
 * jenkins-traub.ts – Jenkins-Traub Polynomial Root Finder
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Jenkins-Traub finds the roots of a polynomial one at a time with a
 * three-stage iteration on an auxiliary polynomial H. Starting from
 * H = p', each step updates H by removing from it the component along p at a
 * chosen shift σ, then divides by (z - σ). A Newton step on the normalized H
 * gives the next root estimate. The shift is zero in stage one, a fixed
 * complex value in stage two, and the current estimate in stage three. After
 * a root is accepted the polynomial is deflated and the process repeats.
 *
 * This is a teaching version: it uses a fixed stage schedule instead of the
 * adaptive transition tests of the production algorithm, and it solves the
 * final linear and quadratic factors in closed form. Complex arithmetic is
 * used throughout because real polynomials can have complex roots.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · n^2) complex operations for degree n
 *   Space: O(n) for the coefficients, H, and the root list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes are drawn in the complex plane at (real, imaginary).
 *   - Accepted roots are GREEN (sorted); the running estimate is YELLOW
 *     (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - H always has degree at most n - 1, and the Newton step uses its
 *     normalized form.
 *   - Deflation preserves the remaining roots, counting multiplicity.
 *   - The fixed stage schedule makes every run deterministic.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Complex = [number, number];

const cAdd = (a: Complex, b: Complex): Complex => [a[0] + b[0], a[1] + b[1]];
const cSub = (a: Complex, b: Complex): Complex => [a[0] - b[0], a[1] - b[1]];
const cMul = (a: Complex, b: Complex): Complex => [
    a[0] * b[0] - a[1] * b[1],
    a[0] * b[1] + a[1] * b[0],
];
const cScale = (a: Complex, k: number): Complex => [a[0] * k, a[1] * k];
const cDiv = (a: Complex, b: Complex): Complex => {
    const d = b[0] * b[0] + b[1] * b[1];
    if (d === 0) return [0, 0];
    return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
const cAbs = (a: Complex): number => Math.hypot(a[0], a[1]);
const cSqrt = (a: Complex): Complex => {
    const r = cAbs(a);
    const re = Math.sqrt(Math.max(0, (r + a[0]) / 2));
    const im = Math.sqrt(Math.max(0, (r - a[0]) / 2)) * (a[1] < 0 ? -1 : 1);
    return [re, im];
};

/** Horner evaluation; coefficients are in descending degree order. */
function evaluate(coeff: Complex[], z: Complex): Complex {
    let p: Complex = [coeff[0]?.[0] ?? 0, coeff[0]?.[1] ?? 0];
    for (let i = 1; i < coeff.length; i += 1) p = cAdd(cMul(p, z), coeff[i] as Complex);
    return p;
}

function derivative(coeff: Complex[]): Complex[] {
    const n = coeff.length - 1;
    return coeff.slice(0, n).map((c, i) => cScale(c, n - i));
}

/** Synthetic division by (z - root); returns the quotient. */
function deflate(coeff: Complex[], root: Complex): Complex[] {
    const n = coeff.length - 1;
    const q: Complex[] = [coeff[0] as Complex];
    for (let i = 1; i < n; i += 1)
        q.push(cAdd(coeff[i] as Complex, cMul(q[i - 1] as Complex, root)));
    return q;
}

/** Roots of a z^2 + b z + c = 0 over the complex numbers. */
function quadraticRoots(a: Complex, b: Complex, c: Complex): [Complex, Complex] {
    const disc = cSqrt(cSub(cMul(b, b), cScale(cMul(a, c), 4)));
    const q = cScale(cAdd(b, disc), -0.5);
    if (cAbs(q) < 1e-300) {
        const r = cDiv(cScale(b, -1), cScale(a, 2));
        return [r, r];
    }
    return [cDiv(q, a), cDiv(c, q)];
}

/** A lower bound on the root radius, used as the fixed stage-two shift. */
function fixedShift(coeff: Complex[]): Complex {
    const n = coeff.length - 1;
    const a0 = cAbs(coeff[n] as Complex);
    if (a0 === 0) return [1, 0];
    const F = (r: number): number => {
        let v = Math.pow(r, n);
        for (let k = 1; k <= n; k += 1) v += cAbs(coeff[n - k] as Complex) * Math.pow(r, n - k);
        return v - a0;
    };
    let lo = 0;
    let hi = 1;
    while (F(hi) < 0) hi *= 2;
    for (let i = 0; i < 60; i += 1) {
        const mid = (lo + hi) / 2;
        if (F(mid) < 0) lo = mid;
        else hi = mid;
    }
    const radius = (lo + hi) / 2;
    const theta = (49 * Math.PI) / 180;
    return [radius * Math.cos(theta), radius * Math.sin(theta)];
}

function formatRoot(z: Complex): string {
    return `${z[0].toFixed(3)}${z[1] >= 0 ? "+" : ""}${z[1].toFixed(3)}i`;
}

function makeEntities(roots: Complex[], current: Complex, final: boolean): VisualEntity[] {
    const out: VisualEntity[] = roots.map((z, i) => ({
        id: `root-${i}`,
        type: "node" as const,
        label: `r${i}=${formatRoot(z)}`,
        value: formatRoot(z),
        state: "sorted" as EntityState,
        x: z[0],
        y: z[1],
        width: 0,
        height: 0,
        metadata: { index: i, re: z[0], im: z[1], kind: "root" },
    }));
    if (final) return out;
    out.push({
        id: "current",
        type: "node" as const,
        label: `s=${formatRoot(current)}`,
        value: formatRoot(current),
        state: final ? ("sorted" as EntityState) : ("comparing" as EntityState),
        x: current[0],
        y: current[1],
        width: 0,
        height: 0,
        metadata: { re: current[0], im: current[1], kind: "estimate" },
    });
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { coefficients?: number[]; maxIterations?: number } | null) ?? {};
    const raw =
        Array.isArray(task.coefficients) && task.coefficients.length >= 2
            ? task.coefficients.map((c) => Number(c) || 0)
            : [1, -5, 8, -6];
    const fixedRaw = raw[0] === 0 ? [1, ...raw.slice(1)] : raw;
    const maxIterations = Math.min(
        60,
        Math.max(4, Math.floor(Number(task.maxIterations ?? 24)) || 24),
    );

    let coeff: Complex[] = fixedRaw.map((c) => [c, 0] as Complex);
    const leading = coeff[0] as Complex;
    coeff = coeff.map((c) => cDiv(c, leading));

    const roots: Complex[] = [];
    let step = 0;
    let stage = 0;
    let iteration = 0;

    const frame = (
        estimate: Complex,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(roots, estimate, false),
        edges: [],
        description,
        codeLineNumber,
        layout: "point",
        meta: {
            degree: coeff.length - 1,
            stage,
            iteration,
            estimate: [estimate[0], estimate[1]],
            residual: cAbs(evaluate(coeff, estimate)),
            roots: roots.map((z) => [z[0], z[1]]),
            ...extra,
        },
    });

    yield frame(
        [0, 0],
        `Find the roots of the degree-${coeff.length - 1} polynomial by Jenkins-Traub.`,
        0,
    );

    let guard = 0;
    while (coeff.length > 1 && guard < 20) {
        guard += 1;
        const degree = coeff.length - 1;

        if (degree === 1) {
            const root = cDiv(cScale(coeff[1] as Complex, -1), coeff[0] as Complex);
            roots.push(root);
            iteration = 0;
            yield frame(root, `The remaining factor is linear: root ${formatRoot(root)}.`, 5, {
                accepted: true,
            });
            break;
        }

        if (degree === 2) {
            const [r1, r2] = quadraticRoots(
                coeff[0] as Complex,
                coeff[1] as Complex,
                coeff[2] as Complex,
            );
            roots.push(r1);
            yield frame(r1, `The remaining factor is quadratic: root ${formatRoot(r1)}.`, 5, {
                accepted: true,
            });
            roots.push(r2);
            yield frame(r2, `Its companion root is ${formatRoot(r2)}.`, 5, { accepted: true });
            break;
        }

        const norm = coeff.reduce((m, c) => Math.max(m, cAbs(c)), 0);
        let H = derivative(coeff);
        let s: Complex = [0, 0];
        stage = 0;
        let stageIter = 0;
        let lastStageShown = -1;
        const shift2 = fixedShift(coeff);
        let accepted: Complex | null = null;
        let bestS: Complex = s;
        let bestResidual = Number.POSITIVE_INFINITY;

        for (let iter = 1; iter <= maxIterations; iter += 1) {
            iteration = iter;

            let sigma: Complex = stage === 0 ? [0, 0] : stage === 1 ? shift2 : s;
            let pSig = evaluate(coeff, sigma);
            let hSig = evaluate(H, sigma);
            const hNorm = H.reduce((m, c) => Math.max(m, cAbs(c)), 0);

            if (cAbs(hSig) < 1e-12 * hNorm && stage < 2) {
                stage += 1;
                stageIter = 0;
                yield frame(
                    s,
                    `H(σ) is nearly zero at the shift, so advance to stage ${stage + 1}.`,
                    6,
                    {
                        reason: "degenerate H",
                    },
                );
                sigma = stage === 0 ? [0, 0] : stage === 1 ? shift2 : s;
                pSig = evaluate(coeff, sigma);
                hSig = evaluate(H, sigma);
            }

            if (lastStageShown !== stage) {
                lastStageShown = stage;
                yield frame(s, `Stage ${stage + 1}: shift σ = ${formatRoot(sigma)}.`, 1);
                yield frame(
                    s,
                    `Evaluate p(σ) = ${formatRoot(pSig)} and H(σ) = ${formatRoot(hSig)}.`,
                    2,
                    { shift: [sigma[0], sigma[1]] },
                );
            }

            if (cAbs(pSig) < 1e-14 * norm) {
                accepted = sigma;
                break;
            }

            const ratio = cDiv(hSig, pSig);
            const num: Complex[] = [cMul(coeff[0] as Complex, cScale(ratio, -1))];
            for (let k = 1; k < degree; k += 1) {
                num.push(cSub(H[k - 1] as Complex, cMul(coeff[k] as Complex, ratio)));
            }
            num.push(cSub(H[degree - 1] as Complex, cMul(coeff[degree] as Complex, ratio)));
            H = deflate(num, sigma);
            yield frame(s, "Update H by removing its p component at σ and dividing by (z − σ).", 3);

            const lead = H.find((c) => cAbs(c) > 1e-14) ?? ([1, 0] as Complex);
            const hBar = H.map((c) => cDiv(c, lead));
            const hs = evaluate(hBar, s);
            if (cAbs(hs) > 1e-14) s = cSub(s, cDiv(evaluate(coeff, s), hs));
            else s = cAdd(s, [0.5, 0.5]);

            const residual = cAbs(evaluate(coeff, s));
            if (residual < bestResidual) {
                bestResidual = residual;
                bestS = s;
            }
            yield frame(s, `Newton step on the normalized H gives s = ${formatRoot(s)}.`, 4, {
                residual,
            });

            if (residual < 1e-10 * norm) {
                accepted = s;
                break;
            }

            stageIter += 1;
            if (stageIter >= 2 && stage < 2) {
                stage += 1;
                stageIter = 0;
                yield frame(s, `Stage ${stage} stalled, so switch to stage ${stage + 1}.`, 6, {
                    reason: "schedule",
                });
            }
        }

        const root = accepted ?? bestS;
        roots.push(root);
        yield frame(
            root,
            accepted
                ? `Accept ${formatRoot(root)} as a root and deflate the polynomial.`
                : `Iteration budget exhausted; accept the best estimate ${formatRoot(root)}.`,
            5,
            { accepted: accepted !== null },
        );
        coeff = deflate(coeff, root);
    }

    const lastRoot = roots[roots.length - 1] ?? ([0, 0] as Complex);
    yield {
        stepNumber: step,
        entities: makeEntities(roots, lastRoot, true),
        edges: [],
        description: `Done: ${roots.length} root(s): ${roots.map(formatRoot).join(", ")}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: {
            degree: fixedRaw.length - 1,
            roots: roots.map((z) => [z[0], z[1]]),
            final: true,
        },
    };
}

/** The Jenkins-Traub module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Newton's method needs a good starting point and a polynomial with no nearby multiple roots. Jenkins-Traub instead builds a sequence of auxiliary polynomials H that quietly emphasize one root over the others, then applies Newton to the normalized H. Changing the shift σ from zero to a fixed complex value to the current estimate lets the sequence escape degeneracies while always keeping the arithmetic exact in the sense of polynomial division.",
        invariants: [
            "H has degree at most n − 1, and the numerator in the H update is exactly divisible by (z − σ).",
            "Deflating by an accepted root leaves a polynomial whose roots are the remaining roots, with multiplicity.",
            "The Newton step uses the normalized H, so its scale does not depend on the leading coefficient.",
        ],
        correctness:
            "Writing H as a combination of the cofactors p/(z − r_i), the H update multiplies each cofactor weight by 1/(r_i − σ). Repeating the update magnifies the cofactor of the root closest to the shifts, so normalized H converges to that cofactor and Newton on H converges to that root. Deflation removes the converged root exactly. This is the Jenkins-Traub convergence argument; the fixed stage schedule only decides when to change σ.",
        complexityRationale:
            "Evaluating p and H at a point costs O(n), and updating H costs O(n) complex operations, so an iteration is O(n). A root search uses a bounded number of iterations, and deflating n roots gives O(iterations · n^2) overall. The coefficient arrays, H, and the root list each hold O(n) values.",
        uses: [
            "Root finding in computer algebra systems and numerical libraries",
            "Stability analysis of control systems from characteristic polynomials",
            "Filter design and signal processing where polynomial zeros are needed",
        ],
        references: [
            "Jenkins and Traub, Algorithm 419: Zeros of a Complex Polynomial, Communications of the ACM, 1972",
            "Press, Teukolsky, Vetterling, and Flannery, Numerical Recipes, Chapter 9, Cambridge University Press, 2007",
        ],
        workedExample:
            "For p(z) = z^3 − 5z^2 + 8z − 6 the roots are 3 and 1 ± i. Starting at s = 0, the no-shift stage runs first, the fixed-shift stage separates the roots of equal modulus, and the variable-shift stage converges to 1 + i. Deflating leaves a quadratic whose closed-form roots are 1 − i and 3.",
    },
    id: "jenkins-traub",
    name: "Jenkins-Traub Root Finder",
    category: "searching",
    complexity: { time: "O(iterations · n^2)", space: "O(n)" },
    defaultInput: { coefficients: [1, -5, 8, -6], maxIterations: 24 },
    visualType: "point",
    run,
    pseudocode: [
        "normalize p to monic and set H ← p′",
        "choose the shift σ: 0, a fixed value, or the current estimate s",
        "evaluate p(σ) and H(σ) at the shift",
        "update H ← (H − p·H(σ)/p(σ)) / (z − σ)",
        "normalize H and take the Newton step s ← s − p(s)/H(s)",
        "if |p(s)| is tiny, accept s as a root and deflate p",
        "advance to the next stage when the current stage stalls",
        "done: report all n roots",
    ],
};

export default module;
