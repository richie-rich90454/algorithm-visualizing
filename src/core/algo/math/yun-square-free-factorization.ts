/**
 * yun-square-free-factorization.ts - Yun's square-free factorization.
 *
 * Any polynomial over the rationals factors uniquely as a product
 * p1^1 * p2^2 * ... where each pi is square-free and the pi are pairwise
 * coprime. Yun's algorithm recovers those pi without factoring: it repeatedly
 * takes gcds of the current remainder with its derivative, peeling off the
 * factors of smallest multiplicity first. Exact rational arithmetic keeps every
 * intermediate coefficient correct.
 *
 * Time:  O(n^2) gcd steps for degree n
 * Space: O(n) per stored polynomial
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** An exact rational number with a positive denominator. */
interface Frac {
    n: number;
    d: number;
}

/** A polynomial as coefficients from the constant term upward. */
type Poly = Frac[];

/** Greatest common divisor of two integers, never zero. */
function gcdInt(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x || 1;
}

/** Build a reduced rational. */
function frac(n: number, d = 1): Frac {
    if (d === 0) {
        return { n: 0, d: 1 };
    }
    let num = n;
    let den = d;
    if (den < 0) {
        num = -num;
        den = -den;
    }
    const k = gcdInt(num, den);
    return { n: num / k, d: den / k };
}

const ZERO = frac(0);
const ONE = frac(1);

const fAdd = (a: Frac, b: Frac): Frac => frac(a.n * b.d + b.n * a.d, a.d * b.d);
const fSub = (a: Frac, b: Frac): Frac => frac(a.n * b.d - b.n * a.d, a.d * b.d);
const fMul = (a: Frac, b: Frac): Frac => frac(a.n * b.n, a.d * b.d);
const fDiv = (a: Frac, b: Frac): Frac => frac(a.n * b.d, a.d * b.n);
const fIsZero = (a: Frac): boolean => a.n === 0;

/** Drop trailing zero coefficients, keeping at least the constant term. */
function trim(p: Poly): Poly {
    const q = p.slice();
    while (q.length > 1 && fIsZero(q[q.length - 1] as Frac)) {
        q.pop();
    }
    return q;
}

const isZeroPoly = (p: Poly): boolean => p.length === 1 && fIsZero(p[0] as Frac);
const isConstant = (p: Poly): boolean => trim(p).length <= 1;

/** Formal derivative. */
function derivative(p: Poly): Poly {
    return trim(p.slice(1).map((c, i) => fMul(c, frac(i + 1))));
}

/** Polynomial subtraction. */
function sub(a: Poly, b: Poly): Poly {
    const n = Math.max(a.length, b.length);
    const out: Poly = [];
    for (let i = 0; i < n; i += 1) {
        out.push(fSub(a[i] ?? ZERO, b[i] ?? ZERO));
    }
    return trim(out);
}

/** Long division over the rationals. */
function divmod(a: Poly, b: Poly): { q: Poly; r: Poly } {
    let r = trim(a);
    const d = trim(b);
    if (isZeroPoly(d)) {
        return { q: [ZERO], r: [ZERO] };
    }
    const q: Poly = new Array(Math.max(1, r.length - d.length + 1)).fill(ZERO);
    const lead = d[d.length - 1] as Frac;
    while (r.length >= d.length && !isZeroPoly(r)) {
        const shift = r.length - d.length;
        const coef = fDiv(r[r.length - 1] as Frac, lead);
        q[shift] = coef;
        for (let i = 0; i < d.length; i += 1) {
            r[shift + i] = fSub(r[shift + i] as Frac, fMul(coef, d[i] as Frac));
        }
        r = trim(r);
    }
    return { q: trim(q), r };
}

/** Monic polynomial gcd by the Euclidean algorithm. */
function gcdPoly(a: Poly, b: Poly): Poly {
    let x = trim(a);
    let y = trim(b);
    while (!isZeroPoly(y)) {
        const { r } = divmod(x, y);
        x = y;
        y = r;
    }
    if (isZeroPoly(x)) {
        return [ZERO];
    }
    const lead = x[x.length - 1] as Frac;
    return x.map((c) => fDiv(c, lead));
}

/** Exact quotient, used when the divisor is known to divide evenly. */
function exactDiv(a: Poly, b: Poly): Poly {
    return divmod(a, b).q;
}

/** Human-readable coefficient. */
function fracLabel(c: Frac): string {
    return c.d === 1 ? String(c.n) : `${c.n}/${c.d}`;
}

/** Human-readable polynomial such as "x^3 - 3x + 2". */
function polyLabel(p: Poly): string {
    const parts: string[] = [];
    const t = trim(p);
    t.slice()
        .reverse()
        .forEach((c, index) => {
            const power = t.length - 1 - index;
            if (fIsZero(c)) {
                return;
            }
            const sign = c.n < 0 ? "-" : parts.length === 0 ? "" : "+";
            const magnitude = fracLabel({ n: Math.abs(c.n), d: c.d });
            const term =
                power === 0
                    ? magnitude
                    : power === 1
                      ? `${magnitude === "1" ? "" : magnitude}x`
                      : `${magnitude === "1" ? "" : magnitude}x^${power}`;
            parts.push(`${sign}${term}`.trim());
        });
    return parts.length === 0 ? "0" : parts.join(" ");
}

/** Numeric coefficient list of a polynomial. */
function numeric(p: Poly): number[] {
    return trim(p).map((c) => c.n / c.d);
}

/** One drawable coefficient cell. */
function C(
    row: number,
    col: number,
    name: string,
    label: string,
    state: EntityState,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col, name },
    };
}

const ORDER = ["f", "f'", "a", "b", "c", "d", "p"];

/** The Yun generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { coeffs?: number[] } | null) ?? {};
    const raw =
        Array.isArray(task.coeffs) && task.coeffs.length >= 2
            ? task.coeffs.slice(0, 8)
            : [2, -3, 0, 1];
    const f = trim(raw.map((k) => frac(Math.round(Number.isFinite(k) ? k : 0))));

    let step = 0;
    const polys = new Map<string, Poly>();
    const factors: Array<{ coeffs: number[]; multiplicity: number }> = [];
    let highlight = "f";
    let multiplicity = 1;

    const frame = (
        codeLineNumber: number,
        description: string,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => {
        let maxLen = 1;
        for (const name of ORDER) {
            const poly = polys.get(name);
            if (poly) {
                maxLen = Math.max(maxLen, poly.length);
            }
        }
        const entities: VisualEntity[] = [];
        ORDER.forEach((name, row) => {
            const poly = polys.get(name);
            if (!poly) {
                return;
            }
            for (let col = 0; col < maxLen; col += 1) {
                const c = poly[col];
                const state: EntityState =
                    name === highlight ? "comparing" : c === undefined ? "unvisited" : "idle";
                entities.push(C(row, col, name, c === undefined ? "" : fracLabel(c), state));
            }
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                multiplicity,
                factors: factors.map((item) => ({
                    coeffs: item.coeffs,
                    multiplicity: item.multiplicity,
                })),
                ...extra,
            },
        };
    };

    polys.set("f", f);
    yield frame(
        0,
        `Normalize ${polyLabel(f)} and compute its derivative ${polyLabel(derivative(f))}.`,
    );

    if (isZeroPoly(f)) {
        yield frame(8, "The zero polynomial has no square-free factorization.", { final: true });
        return;
    }

    const a = gcdPoly(f, derivative(f));
    let b = exactDiv(f, a);
    const c = exactDiv(derivative(f), a);
    polys.set("a", a);
    polys.set("b", b);
    polys.set("c", c);
    highlight = "a";
    yield frame(
        1,
        `a = gcd(f, f') = ${polyLabel(a)}, b = f/a = ${polyLabel(b)}, c = f'/a = ${polyLabel(c)}.`,
    );

    let d = sub(c, derivative(b));
    polys.set("d", d);
    highlight = "d";
    yield frame(2, `d = c - b' = ${polyLabel(d)} and multiplicity i = 1.`);

    let i = 1;
    for (let guard = 0; guard < 50 && !isConstant(b); guard += 1) {
        highlight = "b";
        yield frame(3, `b = ${polyLabel(b)} is not constant, so continue with i = ${i}.`);

        const p = gcdPoly(b, d);
        polys.set("p", p);
        highlight = "p";
        yield frame(4, `p = gcd(b, d) = ${polyLabel(p)}.`);

        if (!isConstant(p)) {
            factors.push({ coeffs: numeric(p), multiplicity: i });
            yield frame(5, `Record ${polyLabel(p)} with multiplicity ${i}.`);
        }

        d = sub(d, derivative(b));
        b = exactDiv(b, p);
        polys.set("b", b);
        polys.set("d", d);
        highlight = "d";
        yield frame(6, `Update d = d - b' = ${polyLabel(d)} and b = b/p = ${polyLabel(b)}.`);

        i += 1;
        multiplicity = i;
        highlight = "b";
        yield frame(7, `Increment the multiplicity to ${i}.`);
    }

    yield frame(
        8,
        factors.length === 0
            ? "Done: the polynomial is already square-free."
            : `Done: ${factors.map((item) => `(${item.coeffs.join(",")})^${item.multiplicity}`).join(" * ")}.`,
        { final: true },
    );
}

/** The Yun square-free factorization module. */
const module: AlgorithmModule = {
    id: "yun-square-free-factorization",
    name: "Yun Square-Free Factorization",
    category: "math",
    complexity: { time: "O(n^2) gcd steps", space: "O(n)" },
    defaultInput: { coeffs: [2, -3, 0, 1] },
    visualType: "grid",
    run,
    pseudocode: [
        "normalize f and compute its derivative f'",
        "a = gcd(f, f'); b = f / a; c = f' / a",
        "d = c - b' and multiplicity i = 1",
        "while b is not constant:",
        "p = gcd(b, d)",
        "if p is not constant, record factor p with multiplicity i",
        "d = d - b' and b = b / p",
        "i = i + 1",
        "done: report the square-free factors",
    ],
    education: {
        intuition:
            "Repeated roots make a polynomial and its derivative share factors. Dividing by their gcd strips one copy of every repeated factor, and comparing the pieces reveals which factors had multiplicity one, two, and so on. Yun's algorithm automates that peeling one layer at a time.",
        invariants: [
            "At the start of iteration i, b * d tracks the factors of f with multiplicity at least i.",
            "The recorded factors are pairwise coprime and each is square-free.",
            "Every division is exact over the rationals, so no coefficient is lost.",
        ],
        correctness:
            "Write f = product pj^j. Then gcd(f, f') contains every pj for j >= 2 with power j-1, so b holds each pj with power one for j >= 2 plus p1. The recurrence extracts gcd(b, d), which is exactly the product of the pj whose multiplicity is i, then removes it and advances. Induction on i shows each factor is recorded once with its true multiplicity, and the product of the records equals f.",
        complexityRationale:
            "There are at most n iterations, since each iteration removes a factor of positive degree, and each iteration runs a gcd on polynomials of degree at most n. Classical polynomial gcd is O(n^2) field operations, giving O(n^3) in the worst case for the whole routine, with O(n) coefficients stored per polynomial.",
        uses: [
            "Preprocessing for polynomial factorization and root finding",
            "Simplifying rational functions before integration",
            "Exact algebraic computation in computer algebra systems",
        ],
        references: [
            "Yun, On square-free decomposition algorithms, 1976",
            "von zur Gathen and Gerhard, Modern Computer Algebra, Chapter 14",
        ],
        workedExample:
            "For f = x^3 - 3x + 2 = (x-1)^2 (x+2), the first round finds p = x+2 with multiplicity 1, and the second round finds p = x-1 with multiplicity 2. Multiplying the records gives back f.",
    },
};

export default module;
