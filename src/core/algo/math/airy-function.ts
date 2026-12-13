/**
 * airy-function.ts - Airy functions Ai and Bi by Maclaurin series.
 *
 * The Airy functions solve y'' = x y. Their power series split into two
 * interleaved pieces:
 *   f(x) = sum_k x^(3k)   * (1*4*...*(3k-2)) / (3k)!
 *   g(x) = sum_k x^(3k+1) * (2*5*...*(3k-1)) / (3k+1)!
 * and Ai = Ai(0) f + Ai'(0) g, Bi = sqrt(3) (Ai(0) f - Ai'(0) g).
 * Each term is obtained from the previous one by a rational recurrence, so no
 * factorials are ever formed.
 *
 *   Time:  O(terms)
 *   Space: O(1) working state
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

// Ai(0) = 1/(3^(2/3) Gamma(2/3)) and Ai'(0) = -1/(3^(1/3) Gamma(1/3)).
const AI0 = 0.35502805388781724;
const AI_P0 = -0.2588194037928068;

const TOLERANCE = 1e-16;
const MAX_TERMS = 40;

function format(value: number): string {
    if (!Number.isFinite(value)) return String(value);
    if (value === 0) return "0";
    const magnitude = Math.abs(value);
    if (magnitude >= 1e4 || magnitude < 1e-3) return value.toExponential(3);
    return value.toFixed(6);
}

function cells(entries: Array<[string, number]>, active: string): VisualEntity[] {
    return entries.map(([label, value], index) => ({
        id: `cell-${label}`,
        type: "cell" as const,
        label: `${label}=${format(value)}`,
        value,
        state: (label === active ? "comparing" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { x?: number } | null) ?? {};
    const x = typeof task.x === "number" && Number.isFinite(task.x) ? task.x : 1;

    let step = 0;
    const frame = (
        active: string,
        entries: Array<[string, number]>,
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(entries, active),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { x, ...extra },
    });

    yield frame(
        "x",
        [
            ["x", x],
            ["Ai0", AI0],
            ["Aip0", AI_P0],
        ],
        `Evaluate Ai(${format(x)}) and Bi(${format(x)}) from their power series.`,
        0,
    );

    const x3 = x * x * x;
    let fTerm = 1;
    let fSum = 1;
    let gTerm = x;
    let gSum = x;
    let k = 0;

    for (; k < MAX_TERMS; k += 1) {
        yield frame(
            "f",
            [
                ["k", k],
                ["fTerm", fTerm],
                ["fSum", fSum],
            ],
            `f term ${k}: ${format(fTerm)}; running f = ${format(fSum)}.`,
            1,
            { k, fTerm, fSum, gTerm, gSum },
        );
        yield frame(
            "g",
            [
                ["k", k],
                ["gTerm", gTerm],
                ["gSum", gSum],
            ],
            `g term ${k}: ${format(gTerm)}; running g = ${format(gSum)}.`,
            2,
            { k, fTerm, fSum, gTerm, gSum },
        );
        if (k > 0 && Math.abs(fTerm) < TOLERANCE && Math.abs(gTerm) < TOLERANCE) break;

        const a = 3 * k;
        fTerm = (fTerm * x3 * (a + 1)) / ((a + 1) * (a + 2) * (a + 3));
        gTerm = (gTerm * x3 * (a + 2)) / ((a + 2) * (a + 3) * (a + 4));
        fSum += fTerm;
        gSum += gTerm;
    }

    const ai = AI0 * fSum + AI_P0 * gSum;
    yield frame(
        "Ai",
        [
            ["f", fSum],
            ["g", gSum],
            ["Ai", ai],
        ],
        `Combine: Ai = Ai(0)*f + Ai'(0)*g = ${format(ai)}.`,
        3,
        { k, fSum, gSum, ai },
    );

    const bi = Math.sqrt(3) * (AI0 * fSum - AI_P0 * gSum);
    yield frame(
        "Bi",
        [
            ["f", fSum],
            ["g", gSum],
            ["Bi", bi],
        ],
        `Combine: Bi = sqrt(3)*(Ai(0)*f - Ai'(0)*g) = ${format(bi)}.`,
        4,
        { k, fSum, gSum, ai, bi },
    );

    yield frame(
        "Ai",
        [
            ["Ai", ai],
            ["Bi", bi],
            ["terms", k],
        ],
        `Done after ${k} terms: Ai(${format(x)}) = ${format(ai)}, Bi(${format(x)}) = ${format(bi)}.`,
        5,
        { k, fSum, gSum, ai, bi },
    );
}

const module: AlgorithmModule = {
    id: "airy-function",
    name: "Airy Functions (Ai, Bi)",
    category: "math",
    complexity: { time: "O(terms)", space: "O(1)" },
    defaultInput: { x: 1 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the argument x",
        "f <- sum of x^(3k) * (1*4*...*(3k-2)) / (3k)!",
        "g <- sum of x^(3k+1) * (2*5*...*(3k-1)) / (3k+1)!",
        "Ai <- Ai(0)*f + Ai'(0)*g",
        "Bi <- sqrt(3) * (Ai(0)*f - Ai'(0)*g)",
        "return Ai and Bi",
    ],
    education: {
        intuition:
            "The Airy functions are the solution pair of y'' = x y, a simple equation with no elementary closed form. Their series separates into an even-spaced piece f and a shifted piece g because the coefficient x multiplies the unknown. Ai decays for positive x and oscillates for negative x, which is why it models the quantum particle near a linear potential wall and the rainbow caustic in optics.",
        invariants: [
            "Every partial sum of f uses only powers x^(3k) and every partial sum of g only powers x^(3k+1).",
            "The term recurrence is exact: each new term equals the previous one times x^3 and a rational factor.",
            "Ai and Bi are linear combinations of the same two series f and g, so their Wronskian is fixed by the initial constants.",
        ],
        correctness:
            "Substituting the series into y'' = x y gives a three-term recurrence on the coefficients that the interleaved f and g series satisfy term by term. The initial conditions Ai(0), Ai'(0) fix the combination for Ai, and the standard identity Bi = sqrt(3)(Ai(0) f - Ai'(0) g) fixes Bi. Because each series is absolutely convergent for every x, truncating after the term falls below the tolerance leaves an error of the order of the next term.",
        complexityRationale:
            "Each loop iteration performs constant arithmetic and increases k by one, and the loop stops when both terms fall below the tolerance. Work is proportional to the number of terms, and only a fixed set of scalars is stored.",
        uses: [
            "Quantum mechanics of a particle in a linear potential",
            "Uniform asymptotic expansions near turning points",
            "Rainbow caustics and diffraction in optics",
            "Solving the Stokes equation in fluid dynamics",
        ],
        references: [
            "Airy, On the Intensity of Light in the Neighborhood of a Caustic, 1838",
            "Abramowitz and Stegun, Handbook of Mathematical Functions, section 10.4",
            "NIST Digital Library of Mathematical Functions, section 9.4",
        ],
        workedExample:
            "At x = 0 the g series vanishes and f = 1, so Ai(0) = 0.355028 and Bi(0) = sqrt(3)*0.355028 = 0.614927. At x = 1 the recurrence adds 1/6, 1/180, ... to f and 1/12, 1/504, ... to g, converging to Ai(1) = 0.135292 and Bi(1) = 1.207424.",
    },
};

export default module;
