/**
 * polynomial-composition.ts – Polynomial Composition by Horner's Scheme
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given two polynomials p and q, this computes r(x) = p(q(x)). Horner's scheme
 * rewrites p as a nested chain:
 *
 *     p(t) = p[0] + t·(p[1] + t·(p[2] + … ))
 *
 * so the composition can be evaluated coefficient by coefficient from the
 * highest degree down. Each iteration multiplies the running result by q and
 * adds the next coefficient of p. The coefficients are stored lowest degree
 * first, which is the natural order for convolution.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · m²) – n coefficients of p, each convolution costs O(m²)
 *   Space: O(n · m) – the running result grows to degree n·m
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the coefficients of p, row 1 the coefficients of q.
 *   - Row 2 shows the running result r.
 *   - The coefficient of p being folded in is YELLOW (comparing).
 *   - Coefficients already folded in are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Horner's scheme needs no extra storage beyond the running polynomial.
 *   - The final degree is deg(p) · deg(q), so the result can be much longer.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function fmt(value: number): string {
    if (Number.isInteger(value)) return String(value);
    return value.toFixed(3);
}

function cell(
    prefix: string,
    index: number,
    value: number,
    row: number,
    state: EntityState,
): VisualEntity {
    return {
        id: `${prefix}-${index}`,
        type: "cell" as const,
        label: fmt(value),
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col: index },
    };
}

function rows(
    p: number[],
    q: number[],
    r: number[],
    states: Map<string, EntityState>,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    p.forEach((value, index) =>
        entities.push(cell("p", index, value, 0, states.get(`p-${index}`) ?? "idle")),
    );
    q.forEach((value, index) =>
        entities.push(cell("q", index, value, 1, states.get(`q-${index}`) ?? "idle")),
    );
    r.forEach((value, index) =>
        entities.push(cell("r", index, value, 2, states.get(`r-${index}`) ?? "idle")),
    );
    return entities;
}

function convolve(a: number[], b: number[]): number[] {
    if (a.length === 0 || b.length === 0) return [];
    const out = new Array<number>(a.length + b.length - 1).fill(0);
    for (let i = 0; i < a.length; i += 1) {
        for (let j = 0; j < b.length; j += 1) {
            out[i + j] = (out[i + j] ?? 0) + (a[i] as number) * (b[j] as number);
        }
    }
    return out;
}

/** Drop high-degree zeros while keeping at least one coefficient. */
function trim(values: number[]): number[] {
    let end = values.length;
    while (end > 1 && values[end - 1] === 0) end -= 1;
    return values.slice(0, end);
}

/**
 * The polynomial composition generator.
 *
 * @param input `{ p, q }` – coefficient arrays stored lowest degree first.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { p?: number[]; q?: number[] } | null) ?? {};
    const pRaw = Array.isArray(task.p)
        ? task.p.slice(0, 8).map(Number).filter(Number.isFinite)
        : [];
    const qRaw = Array.isArray(task.q)
        ? task.q.slice(0, 8).map(Number).filter(Number.isFinite)
        : [];
    const p = pRaw.length > 0 ? pRaw : [1, 2, 3];
    const q = qRaw.length > 0 ? qRaw : [1, 1];

    let step = 0;
    let r: number[] = [];

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: rows(p, q, r, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { result: r.slice(), degree: r.length === 0 ? 0 : r.length - 1 },
    });

    yield frame(
        `Compose p(x) = ${p.map((c, i) => `${fmt(c)}x^${i}`).join(" + ")} with q(x) = ${q.map((c, i) => `${fmt(c)}x^${i}`).join(" + ")}.`,
        0,
        new Map(),
    );
    step += 1;

    r = [0];
    yield frame("Start the running result at r(x) = 0.", 1, new Map());
    step += 1;

    for (let i = p.length - 1; i >= 0; i -= 1) {
        const highlight = new Map<string, EntityState>([["p-" + i, "comparing"]]);
        for (let k = i + 1; k < p.length; k += 1) highlight.set(`p-${k}`, "sorted");
        yield frame(`Take the next coefficient p[${i}] = ${fmt(p[i] as number)}.`, 2, highlight);
        step += 1;

        r = convolve(r, q);
        const multiplied = new Map<string, EntityState>();
        r.forEach((_, index) => multiplied.set(`r-${index}`, "comparing"));
        yield frame(
            `Multiply r(x) by q(x): r(x) = ${r.map((c, k) => `${fmt(c)}x^${k}`).join(" + ")}.`,
            3,
            multiplied,
        );
        step += 1;

        r[0] = (r[0] ?? 0) + (p[i] as number);
        r = trim(r);
        const added = new Map<string, EntityState>([["r-0", "active"]]);
        yield frame(
            `Add p[${i}] to the constant term: r(x) = ${r.map((c, k) => `${fmt(c)}x^${k}`).join(" + ")}.`,
            4,
            added,
        );
        step += 1;

        yield frame(`Folded in p[${i}]; ${i} coefficient(s) of p remain.`, 5, highlight);
        step += 1;
    }

    yield frame(
        `Composition complete: p(q(x)) = ${r.map((c, k) => `${fmt(c)}x^${k}`).join(" + ")}.`,
        6,
        new Map(r.map((_, index) => [`r-${index}`, "sorted" as EntityState])),
    );
}

/** The Polynomial Composition module, registered with the engine. */
const module: AlgorithmModule = {
    id: "polynomial-composition",
    name: "Polynomial Composition (Horner)",
    category: "math",
    complexity: { time: "O(n·m²)", space: "O(n·m)" },
    defaultInput: { p: [1, 2, 3], q: [1, 1] },
    visualType: "grid",
    run,
    pseudocode: [
        "read coefficients p[0..n] and q[0..m], lowest degree first",
        "initialize the running result r(x) ← 0",
        "scan p from its highest coefficient down to the constant term",
        "multiply r(x) by q(x) with a convolution",
        "add the current coefficient p[i] to the constant term of r",
        "repeat until every coefficient of p has been folded in",
        "return r(x) = p(q(x))",
    ],
    education: {
        intuition:
            "Substituting q into p looks expensive, but Horner's scheme turns p into a nest of multiply-and-add steps. Replacing the variable t with the whole polynomial q turns each step into a polynomial convolution followed by adding a constant. The running result is exactly p(q(x)) restricted to the coefficients processed so far.",
        invariants: [
            "Before processing p[i], the running result equals the composition of the already processed higher coefficients, evaluated at q.",
            "After adding p[i], the running result equals the composition of p[i..n] at q.",
            "The degree of the running result never exceeds (n - i) · m.",
        ],
        correctness:
            "Horner's identity p(t) = p[0] + t·(p[1] + t·(…)) holds for every t, in particular for t = q(x). Processing coefficients from the top down maintains exactly the inner part of that nest. The final iteration adds p[0], so the running polynomial equals p(q(x)) as a polynomial identity.",
        complexityRationale:
            "There are n iterations. At iteration i the running result has at most (n - i) · m coefficients, and convolving it with q costs O(m² · (n - i)), which sums to O(n²m²) in the worst case; for the common case where p is short this is O(n·m²). The running result needs O(n·m) storage.",
        uses: [
            "Evaluating a polynomial at a matrix or another polynomial",
            "Modular composition inside polynomial factorization",
            "Elliptic-curve and finite-field arithmetic",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 2, Section 4.6.4",
            "von zur Gathen and Gerhard, Modern Computer Algebra",
        ],
        workedExample:
            "For p(x) = 1 + 2x + 3x² and q(x) = 1 + x: start r = 0. Fold in p[2] = 3: r = 3. Fold in p[1] = 2: r = 3(1 + x) + 2 = 5 + 3x. Fold in p[0] = 1: r = (5 + 3x)(1 + x) + 1 = 6 + 8x + 3x². Indeed 1 + 2(1 + x) + 3(1 + x)² = 6 + 8x + 3x².",
    },
};

export default module;
