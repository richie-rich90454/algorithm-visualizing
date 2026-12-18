/**
 * kharitonov-stability.ts - Robust Hurwitz stability by Kharitonov's theorem.
 *
 * Suppose every coefficient of a real polynomial lies in an interval,
 * a_i in [a_i^-, a_i^+]. Kharitonov proved that the whole family is Hurwitz
 * stable (every root has negative real part) exactly when four extreme
 * polynomials are stable. Each extreme polynomial alternates the lower and
 * upper bounds with a fixed period-four pattern. Stability of one polynomial
 * is decided with the Routh array: all entries in its first column must be
 * positive.
 *
 *   Time:  O(degree^2) per polynomial
 *   Space: O(degree^2) for the Routh arrays
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function bars(values: number[], active: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: Number.isInteger(value) ? `${value}` : value.toFixed(3),
        value,
        state: (index === active ? "active" : index < active ? "sorted" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function kharitonovPolynomials(lower: number[], upper: number[]): number[][] {
    const count = lower.length;
    const polynomials = [[], [], [], []] as number[][];
    for (let i = 0; i < count; i += 1) {
        const lo = lower[i] as number;
        const hi = upper[i] as number;
        const phase = i % 4;
        (polynomials[0] as number[]).push(phase === 0 || phase === 1 ? lo : hi);
        (polynomials[1] as number[]).push(phase === 0 || phase === 1 ? hi : lo);
        (polynomials[2] as number[]).push(phase === 0 || phase === 3 ? hi : lo);
        (polynomials[3] as number[]).push(phase === 1 || phase === 2 ? hi : lo);
    }
    return polynomials;
}

function routhFirstColumn(coefficients: number[]): number[] {
    const descending = coefficients.slice().reverse();
    const degree = descending.length - 1;
    const rows: number[][] = [];
    const first: number[] = [];
    const second: number[] = [];
    for (let i = 0; i <= degree; i += 2) first.push(descending[i] as number);
    for (let i = 1; i <= degree; i += 2) second.push(descending[i] as number);
    rows.push(first, second);
    while (rows.length <= degree) {
        const previous = rows[rows.length - 2] as number[];
        const current = rows[rows.length - 1] as number[];
        if ((current[0] as number) === 0) break;
        const next: number[] = [];
        const length = Math.max(previous.length, current.length) - 1;
        for (let i = 0; i < length; i += 1) {
            const a = previous[0] as number;
            const b = current[0] as number;
            const c = (previous[i + 1] ?? 0) as number;
            const d = (current[i + 1] ?? 0) as number;
            next.push((b * c - a * d) / b);
        }
        rows.push(next);
        if (next.length === 0) break;
    }
    return rows.map((row) => row[0] ?? 0);
}

function isHurwitzStable(firstColumn: number[]): boolean {
    if (firstColumn.length === 0) return false;
    return firstColumn.every((value) => Number.isFinite(value) && value > 0);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { lower?: number[]; upper?: number[] } | null) ?? {};
    const fallbackLower = [1, 2, 3, 1];
    const fallbackUpper = [1.5, 2.5, 3.5, 1.5];
    const clean = (raw: unknown, fallback: number[]): number[] =>
        Array.isArray(raw) &&
        raw.length >= 2 &&
        raw.every((value) => typeof value === "number" && Number.isFinite(value))
            ? raw.slice(0, 12)
            : fallback.slice();

    const lower = clean(task.lower, fallbackLower);
    const upper = clean(task.upper, fallbackUpper);
    const size = Math.min(lower.length, upper.length);
    for (let i = 0; i < size; i += 1) {
        if ((lower[i] as number) > (upper[i] as number)) {
            const swap = lower[i] as number;
            lower[i] = upper[i] as number;
            upper[i] = swap;
        }
    }
    lower.length = size;
    upper.length = size;

    const polynomials = kharitonovPolynomials(lower, upper);
    const results: boolean[] = [];
    let display = lower.slice();
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        active: number,
        meta: VisualFrame["meta"],
    ): VisualFrame => ({
        stepNumber: step,
        entities: bars(display, active),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta,
    });

    yield frame(
        `Read the coefficient intervals for a polynomial of degree ${size - 1}.`,
        0,
        lower.length - 1,
        {
            lower: lower.slice(),
            upper: upper.slice(),
        },
    );
    step += 1;

    display = [...lower, ...upper];
    yield frame(
        "Form the four Kharitonov polynomials by alternating the bounds.",
        1,
        display.length - 1,
        {
            polynomials: polynomials.map((poly) => poly.slice()),
        },
    );
    step += 1;

    for (let index = 0; index < polynomials.length; index += 1) {
        const coefficients = polynomials[index] as number[];
        yield frame(`Check Kharitonov polynomial ${index + 1} of 4.`, 2, -1, {
            index,
            coefficients: coefficients.slice(),
        });
        step += 1;

        display = coefficients.slice();
        yield frame(
            `Coefficients from constant term to leading term: ${coefficients.join(", ")}.`,
            3,
            coefficients.length - 1,
            {
                index,
                coefficients: coefficients.slice(),
            },
        );
        step += 1;

        const firstColumn = routhFirstColumn(coefficients);
        display = firstColumn;
        yield frame(
            `Routh first column: ${firstColumn.map((value) => value.toFixed(4)).join(", ")}.`,
            4,
            firstColumn.length - 1,
            {
                index,
                firstColumn: firstColumn.slice(),
            },
        );
        step += 1;

        const stable = isHurwitzStable(firstColumn);
        results.push(stable);
        yield frame(
            stable
                ? `Every first-column entry is positive, so polynomial ${index + 1} is stable.`
                : `A first-column entry is not positive, so polynomial ${index + 1} is unstable.`,
            5,
            -1,
            { index, firstColumn: firstColumn.slice(), stable, results: results.slice() },
        );
        step += 1;
    }

    const robust = results.length === 4 && results.every(Boolean);
    display = results.map((stable) => (stable ? 1 : 0));
    yield frame(
        robust
            ? "Done: all four polynomials are stable, so the whole interval family is stable."
            : "Done: at least one polynomial is unstable, so the interval family is not guaranteed stable.",
        6,
        -1,
        { results: results.slice(), stable: robust },
    );
}

const module: AlgorithmModule = {
    id: "kharitonov-stability",
    name: "Kharitonov Stability",
    category: "math",
    complexity: { time: "O(degree^2)", space: "O(degree^2)" },
    defaultInput: { lower: [1, 2, 3, 1], upper: [1.5, 2.5, 3.5, 1.5] },
    visualType: "array",
    run,
    pseudocode: [
        "read the lower and upper bounds for each coefficient",
        "form the four Kharitonov polynomials by alternating the bounds",
        "for each Kharitonov polynomial:",
        "write its coefficient vector from constant term to leading term",
        "build the Routh array and collect its first column",
        "mark it stable when every first-column entry is positive",
        "done: the interval family is stable exactly when all four are stable",
    ],
    education: {
        intuition:
            "Checking every polynomial in an interval family would mean infinitely many checks. Kharitonov showed that four carefully chosen corner polynomials carry all the information: if those four are stable, every polynomial with coefficients in the box is stable. Each corner mixes low and high bounds in a repeating pattern, and a Routh array decides each one.",
        invariants: [
            "Each Kharitonov polynomial uses only coefficient values from the interval endpoints.",
            "The Routh first column has one entry per degree level when no entry vanishes.",
            "A polynomial is Hurwitz stable only if every first-column entry is positive.",
        ],
        correctness:
            "Kharitonov's theorem states that the interval family is Hurwitz stable if and only if the four extreme polynomials are. The Routh criterion is exact for a fixed polynomial: the number of sign changes in the first column equals the number of roots in the right half-plane, so all-positive entries mean all roots are in the left half-plane. Combining the two gives an exact decision for the whole family.",
        complexityRationale:
            "A Routh array for degree d has d + 1 rows, and row i has about d - i entries, so building it costs O(d^2). Four polynomials give a constant factor, and the arrays are the only storage.",
        uses: [
            "Robust control design with uncertain coefficients",
            "Verifying stability of analog filters and regulators",
            "Teaching interval arithmetic and root location",
        ],
        references: [
            "Kharitonov, Asymptotic stability of an equilibrium position of a family of systems of linear differential equations, Differential Equations, 1978",
            "Bhattacharyya, Chapellat, and Keel, Robust Control: The Parametric Approach, Prentice Hall, 1995",
        ],
        workedExample:
            "For intervals a0 in [1, 1.5], a1 in [2, 2.5], a2 in [3, 3.5], a3 in [1, 1.5], the first Kharitonov polynomial is 1 + 2s + 3.5s^2 + 1.5s^3. Its Routh first column is 1.5, 2, (2*3.5 - 1.5*1)/2 = 2.75, and 1, all positive. The other three are positive as well, so the family is stable.",
    },
};

export default module;
