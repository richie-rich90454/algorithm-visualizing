/**
 * elliptic-curve-point-counting.ts – Point Counting on an Elliptic Curve
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The curve y^2 = x^3 + a x + b over the field F_p has one point for every x
 * whose right-hand side is zero, two points when it is a nonzero quadratic
 * residue, and none when it is a nonsquare, plus the point at infinity. The
 * Legendre symbol, computed by Euler's criterion r^((p-1)/2) mod p, decides
 * which case applies. The final count is the order of the curve group and
 * must lie in the Hasse interval p + 1 ± 2 sqrt(p).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(p log p) – p values of x, each with a modular exponentiation
 *   Space: O(p) for the table of x values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows of the table are values of x, columns are r, chi, and points.
 *   - The row being evaluated is YELLOW (comparing).
 *   - A row that contributes points is BLUE (active).
 *   - A nonsquare row is RED (error) because it adds nothing.
 *   - The finished table is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The point at infinity always counts once.
 *   - Hasse's bound is a check on the answer, not an assumption.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a labeled grid.
 *
 * @param rows Number of rows.
 * @param cols Number of columns.
 * @param labels "row,col" → label.
 * @param states "row,col" → state.
 * @returns Cell entities.
 */
function makeCells(
    rows: number,
    cols: number,
    labels: Map<string, string>,
    states: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const key = `${row},${col}`;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: labels.get(key) ?? "",
                value: labels.get(key) ?? "",
                state: states.get(key) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/** Modular exponentiation with a number-safe modulus. */
function powMod(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let b = ((base % modulus) + modulus) % modulus;
    let e = exponent;
    while (e > 0) {
        if (e % 2 === 1) {
            result = (result * b) % modulus;
        }
        b = (b * b) % modulus;
        e = Math.floor(e / 2);
    }
    return result;
}

/** Trial-division primality test for the small fields used here. */
function isPrime(n: number): boolean {
    if (n < 2) {
        return false;
    }
    for (let d = 2; d * d <= n; d += 1) {
        if (n % d === 0) {
            return false;
        }
    }
    return true;
}

/**
 * The point-counting generator.
 *
 * @param input `{ p, a, b }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { p?: number; a?: number; b?: number } | null) ?? {};
    const rawP = typeof task.p === "number" ? Math.trunc(task.p) : 17;
    const p = rawP >= 5 && rawP <= 97 && isPrime(rawP) ? rawP : 17;
    const a = (((typeof task.a === "number" ? Math.trunc(task.a) : 2) % p) + p) % p;
    const b = (((typeof task.b === "number" ? Math.trunc(task.b) : 2) % p) + p) % p;

    const labels = new Map<string, string>();
    const states = new Map<string, EntityState>();
    const header = ["x", "r", "chi", "pts"];
    header.forEach((label, col) => {
        labels.set(`0,${col}`, label);
        states.set(`0,${col}`, "active");
    });

    let count = 1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(p + 1, 4, labels, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            p,
            a,
            b,
            count,
            hasseLow: Math.ceil(p + 1 - 2 * Math.sqrt(p)),
            hasseHigh: Math.floor(p + 1 + 2 * Math.sqrt(p)),
            ...extra,
        },
    });

    yield frame(
        `Count the points of y^2 = x^3 + ${a}x + ${b} over F_${p}, starting with the point at infinity.`,
        0,
        {
            x: -1,
        },
    );
    step += 1;

    for (let x = 0; x < p; x += 1) {
        const row = x + 1;
        labels.set(`${row},0`, String(x));
        states.set(`${row},0`, "comparing");
        yield frame(`Process x = ${x}.`, 1, { x });
        step += 1;

        const r = (((x * x * x + a * x + b) % p) + p) % p;
        labels.set(`${row},1`, String(r));
        states.set(`${row},1`, "comparing");
        yield frame(`r = ${x}^3 + ${a}*${x} + ${b} mod ${p} = ${r}.`, 2, { x, r });
        step += 1;

        const legendre = r === 0 ? 0 : powMod(r, (p - 1) / 2, p) === 1 ? 1 : -1;
        labels.set(`${row},2`, legendre === 0 ? "0" : legendre === 1 ? "+" : "-");
        states.set(`${row},2`, "comparing");
        yield frame(
            `Legendre symbol of ${r}: ${legendre === 0 ? "zero" : legendre === 1 ? "quadratic residue" : "nonsquare"}.`,
            3,
            { x, r, legendre },
        );
        step += 1;

        let added = 0;
        if (legendre === 0) {
            added = 1;
            states.set(`${row},3`, "active");
            yield frame(`r = 0 gives the single point (${x}, 0).`, 4, { x, added });
        } else if (legendre === 1) {
            added = 2;
            states.set(`${row},3`, "active");
            yield frame(`r is a nonzero square, so two points share x = ${x}.`, 4, { x, added });
        } else {
            states.set(`${row},3`, "error");
            yield frame(`r is a nonsquare, so no point has x = ${x}.`, 4, { x, added });
        }
        labels.set(`${row},3`, String(added));
        count += added;
        step += 1;
    }

    const deviation = Math.abs(count - (p + 1));
    const hasseOk = deviation <= 2 * Math.sqrt(p) + 1e-9;
    yield frame(
        `Hasse check: |${count} - ${p + 1}| = ${deviation} <= 2*sqrt(${p}) ~ ${(2 * Math.sqrt(p)).toFixed(2)} is ${hasseOk}.`,
        5,
        { hasseOk, deviation },
    );
    step += 1;

    for (let row = 1; row <= p; row += 1) {
        for (let col = 0; col < 4; col += 1) {
            states.set(`${row},${col}`, "sorted");
        }
    }
    yield frame(`Done: the curve has ${count} points, including infinity.`, 6, {
        hasseOk,
        groupOrder: count,
    });
}

/** The Elliptic Curve Point Counting module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "For each x, the curve equation fixes the value of y^2. In a finite field that value is either zero, a square, or a nonsquare, giving one point, two points, or none. Add them up and remember infinity.",
        invariants: [
            "The running count equals one plus the points contributed by the rows processed so far.",
            "Every nonzero square has exactly two square roots in F_p, which is why it contributes two points.",
            "The final count must satisfy Hasse's bound |#E - (p + 1)| <= 2 sqrt(p).",
        ],
        correctness:
            "For each x the points are exactly the y with y^2 = r. If r = 0 there is one such y, namely 0. If r is a nonzero square there are exactly two, and if r is a nonsquare there are none, by the definition of the Legendre symbol. Euler's criterion gives r^((p-1)/2) = 0, 1, or -1 accordingly for prime p. Summing over every x and adding the point at infinity counts each affine point exactly once. Hasse's theorem then guarantees the total lies in the stated interval, which the last frame checks.",
        complexityRationale:
            "There are p values of x and each performs one modular exponentiation with O(log p) multiplications, so time is O(p log p). The table stores four labels per x, which is O(p) space.",
        uses: [
            "Establishing the group order used in elliptic-curve cryptography",
            "Verifying point counts on small curves by hand",
            "Teaching the Legendre symbol and Euler's criterion",
        ],
        references: [
            "Silverman, The Arithmetic of Elliptic Curves, chapter on points over finite fields",
            "Hasse, Zur Theorie der abstrakten elliptischen Funktionenkörper, 1936",
        ],
        workedExample:
            "For y^2 = x^3 + x + 1 over F_17 the right-hand sides include squares, zero, and nonsquares. Counting each x and adding infinity gives 18 points, exactly p + 1, and the Hasse check |18 - 18| = 0 is comfortably inside 2 sqrt(17) ~ 8.25.",
    },
    id: "elliptic-curve-point-counting",
    name: "Elliptic Curve Point Counting",
    category: "math",
    complexity: { time: "O(p log p)", space: "O(p)" },
    defaultInput: { p: 17, a: 1, b: 1 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with y^2 = x^3 + a x + b over F_p and count 1 for infinity",
        "for each x from 0 to p-1",
        "compute r = x^3 + a x + b mod p",
        "compute the Legendre symbol r^((p-1)/2) mod p",
        "add one point if r is zero, two if a nonzero square, none if a nonsquare",
        "check the total against the Hasse bound p + 1 +/- 2 sqrt(p)",
        "done: the count is the order of the curve group",
    ],
};

export default module;
