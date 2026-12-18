/**
 * series-reversion.ts – Power Series Reversion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a power series f(x) = a[1]x + a[2]x² + … with a[1] ≠ 0, reversion finds
 * the series g(x) such that f(g(x)) = x. The constant term of f is zero and
 * g(x) = b[1]x + b[2]x² + … also starts at degree one.
 *
 * The algorithm solves for one coefficient at a time. If g is already known
 * through degree n-1, substitute it into f with b[n] = 0. The coefficient of
 * xⁿ in that composition, call it c, comes only from the terms of f that do
 * not involve b[n], and the single term a[1]·b[n] is the only contribution
 * b[n] itself can make. Setting the total to zero gives b[n] = -c / a[1].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N³ · deg f) – one truncated composition per degree
 *   Space: O(N · deg f) – the current inverse and its powers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the coefficients of f, row 1 the coefficients of g.
 *   - Row 2 shows the composition f(g) at the current degree.
 *   - The degree being solved is YELLOW (comparing).
 *   - Coefficients already fixed are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - g is unique: the derivative a[1] at zero is nonzero.
 *   - Each new coefficient depends on all earlier ones, so the work grows.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function fmt(value: number): string {
    if (Number.isInteger(value)) return String(value);
    return value.toFixed(4);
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
    f: number[],
    g: number[],
    h: number[],
    states: Map<string, EntityState>,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    f.forEach((value, index) =>
        entities.push(cell("f", index, value, 0, states.get(`f-${index}`) ?? "idle")),
    );
    g.forEach((value, index) =>
        entities.push(cell("g", index, value, 1, states.get(`g-${index}`) ?? "idle")),
    );
    h.forEach((value, index) =>
        entities.push(cell("h", index, value, 2, states.get(`h-${index}`) ?? "idle")),
    );
    return entities;
}

function multiply(a: number[], b: number[], limit: number): number[] {
    const size = Math.min(a.length + b.length - 1, limit);
    const out = new Array<number>(Math.max(0, size)).fill(0);
    for (let i = 0; i < a.length; i += 1) {
        for (let j = 0; j < b.length; j += 1) {
            if (i + j >= limit) break;
            out[i + j] = (out[i + j] ?? 0) + (a[i] as number) * (b[j] as number);
        }
    }
    return out;
}

/** Compose f with g, keeping degrees below `limit`. */
function compose(f: number[], g: number[], limit: number): number[] {
    const out = new Array<number>(limit).fill(0);
    let power: number[] = [1];
    for (let k = 0; k < f.length; k += 1) {
        const coefficient = f[k] as number;
        if (coefficient !== 0) {
            for (let i = 0; i < power.length && i < limit; i += 1) {
                out[i] = (out[i] ?? 0) + coefficient * (power[i] as number);
            }
        }
        power = multiply(power, g, limit);
    }
    return out;
}

/**
 * The power series reversion generator.
 *
 * @param input `{ f, order }` – f's coefficients lowest first, and how many
 *        terms of the inverse to compute.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { f?: number[]; order?: number } | null) ?? {};
    const fRaw =
        Array.isArray(task.f) && task.f.length > 1
            ? task.f.slice(0, 20).map(Number).filter(Number.isFinite)
            : [];
    const f = fRaw.length > 1 ? fRaw : [0, 1, 1];
    const order = Math.max(2, Math.min(10, Math.floor(task.order ?? 6)));
    const a1 = f[1] ?? 0;

    const g = new Array<number>(order + 1).fill(0);
    let step = 0;
    let h: number[] = [];

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: rows(f, g, h, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { inverse: g.slice(), residual: h.slice() },
    });

    yield frame(
        `Revert f(x) = ${f.map((c, i) => `${fmt(c)}x^${i}`).join(" + ")} through order ${order}.`,
        0,
        new Map(),
    );
    step += 1;

    if (a1 === 0) {
        yield frame("a[1] is zero, so f has no compositional inverse.", 6, new Map());
        return;
    }

    g[1] = 1 / a1;
    yield frame(
        `The linear term is b[1] = 1 / a[1] = ${fmt(g[1] as number)}.`,
        1,
        new Map([["g-1", "sorted"]]),
    );
    step += 1;

    for (let n = 2; n <= order; n += 1) {
        h = compose(f, g, n + 1);
        const states = new Map<string, EntityState>();
        for (let k = 2; k < n; k += 1) states.set(`g-${k}`, "sorted");
        yield frame(`Substitute the known inverse into f and truncate after x^${n}.`, 2, states);
        step += 1;

        const c = h[n] ?? 0;
        yield frame(
            `The coefficient of x^${n} before solving is ${fmt(c)}.`,
            3,
            new Map([["h-" + n, "comparing"]]),
        );
        step += 1;

        g[n] = -c / a1;
        yield frame(
            `Solve a[1]·b[${n}] + ${fmt(c)} = 0, so b[${n}] = ${fmt(g[n] as number)}.`,
            4,
            new Map([["g-" + n, "active"]]),
        );
        step += 1;

        yield frame(
            `Store b[${n}] and continue to degree ${n + 1}.`,
            5,
            new Map([["g-" + n, "sorted"]]),
        );
        step += 1;
    }

    yield frame(
        `Inverse series: g(x) = ${g.map((c, i) => `${fmt(c)}x^${i}`).join(" + ")}.`,
        6,
        new Map(g.map((_, index) => [`g-${index}`, "sorted" as EntityState])),
    );
}

/** The Power Series Reversion module, registered with the engine. */
const module: AlgorithmModule = {
    id: "series-reversion",
    name: "Power Series Reversion",
    category: "math",
    complexity: { time: "O(N³·deg f)", space: "O(N·deg f)" },
    defaultInput: { f: [0, 1, 1], order: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "read f(x) = a[1]x + a[2]x² + … with a[1] ≠ 0",
        "set b[1] ← 1 / a[1]",
        "for n = 2 to N: form the truncated series f(g) using known coefficients",
        "collect the coefficient c of xⁿ in f(g)",
        "solve a[1]·b[n] + c = 0, so b[n] ← -c / a[1]",
        "store b[n] and continue to the next degree",
        "return g(x), the compositional inverse of f",
    ],
    education: {
        intuition:
            "Reversion asks for the input that produces a given output. At degree n, every coefficient of g below n is already settled, and the only unknown contribution to the xⁿ term of f(g) is a[1]·b[n]. Reading that coefficient off the composition and forcing it to zero gives b[n] directly.",
        invariants: [
            "After processing degree n, f(g(x)) agrees with x through degree n.",
            "g has no constant term because f does not.",
            "b[1] = 1/a[1] is nonzero, so each later coefficient is uniquely determined.",
        ],
        correctness:
            "Assume f(g) = x modulo xⁿ. The coefficient of xⁿ in f(g) is c + a[1]·b[n], where c depends only on b[1..n-1]. Choosing b[n] = -c/a[1] cancels it, so the identity extends to degree n. Induction from n = 1 establishes the inverse through the requested order, and uniqueness follows because a[1] is invertible.",
        complexityRationale:
            "Each of the N degrees performs a truncated composition. Computing the powers of g up to degree n costs O(N²) per power and there are O(deg f) powers, so one composition is O(N²·deg f) and the total is O(N³·deg f). The stored powers and the inverse use O(N·deg f) space.",
        uses: [
            "Inverting generating functions in combinatorics",
            "Solving implicit equations defined by power series",
            "Change of variables in perturbation expansions",
        ],
        references: [
            "Lagrange, Nouvelle manière de résoudre les équations littérales par le moyen des séries, 1770",
            "Sedgewick and Flajolet, Analytic Combinatorics, Chapter A",
        ],
        workedExample:
            "For f(x) = x + x², b[1] = 1. At n = 2, f(x) = x + x² gives c = 1, so b[2] = -1. At n = 3 with g = x - x², f(g) = x - 2x³ + x⁴, so c = -2 and b[3] = 2. Continuing gives g(x) = x - x² + 2x³ - 5x⁴ + 14x⁵, the alternating Catalan series.",
    },
};

export default module;
