import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(
    row: number,
    col: number,
    label: string,
    value: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function format(value: number): string {
    if (!Number.isFinite(value)) return String(value);
    if (Math.abs(value - Math.round(value)) < 1e-9) return String(Math.round(value));
    return value.toFixed(4);
}

function clampUnit(value: number): number {
    return Math.max(-1, Math.min(1, value));
}

/**
 * cardano-cubic-formula – Closed-form roots of a monic cubic.
 *
 * Depress x^3 + p x^2 + q x + r with x = t - p/3, then solve
 * t^3 + P t + Q = 0. The discriminant D = (Q/2)^2 + (P/3)^3 decides between one
 * real root (Cardano), a repeated root, and three real roots (the trigonometric
 * casus irreducibilis).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { p?: number; q?: number; r?: number } | null) ?? {};
    const p = typeof task.p === "number" && Number.isFinite(task.p) ? task.p : -6;
    const q = typeof task.q === "number" && Number.isFinite(task.q) ? task.q : 11;
    const r = typeof task.r === "number" && Number.isFinite(task.r) ? task.r : -6;

    const P = q - (p * p) / 3;
    const Q = (2 * p * p * p) / 27 - (p * q) / 3 + r;
    const D = (Q / 2) * (Q / 2) + (P / 3) * (P / 3) * (P / 3);

    let branch: "one" | "double" | "three";
    const tRoots: number[] = [];
    if (D > 1e-12) {
        branch = "one";
        const u = Math.cbrt(-Q / 2 + Math.sqrt(D));
        const v = Math.cbrt(-Q / 2 - Math.sqrt(D));
        tRoots.push(u + v);
    } else if (D < -1e-12) {
        branch = "three";
        const m = 2 * Math.sqrt(-P / 3);
        const theta = Math.acos(clampUnit((3 * Q) / (P * m))) / 3;
        for (let k = 0; k < 3; k += 1) tRoots.push(m * Math.cos(theta - (2 * Math.PI * k) / 3));
    } else {
        branch = "double";
        const base = Math.cbrt(-Q / 2);
        tRoots.push(2 * base, -base);
    }
    tRoots.sort((a, b) => a - b);
    const roots = tRoots.map((t) => t - p / 3).sort((a, b) => a - b);
    const residual = (x: number): number => x * x * x + p * x * x + q * x + r;

    let step = 0;
    const frame = (
        line: number,
        description: string,
        rows: Array<Array<[string, number]>>,
        meta: Record<string, number | string | number[]> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        rows.forEach((row, rowIndex) => {
            row.forEach(([name, value], colIndex) => {
                entities.push(cell(rowIndex, colIndex, `${name}=${format(value)}`, value, rowIndex === rows.length - 1 ? "sorted" : "idle"));
            });
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { p, q, r, P, Q, D, branch, roots: [...roots], residuals: roots.map(residual), ...meta },
        };
    };

    yield frame(0, `Monic cubic x^3 + (${format(p)}) x^2 + (${format(q)}) x + (${format(r)}).`, [[["p", p], ["q", q], ["r", r]]]);
    step += 1;

    yield frame(1, `Depress with x = t - p/3: t^3 + (${format(P)}) t + (${format(Q)}).`, [[["P", P], ["Q", Q]]]);
    step += 1;

    yield frame(2, `Discriminant D = (Q/2)^2 + (P/3)^3 = ${format(D)}.`, [[["D", D]]]);
    step += 1;

    const branchText = branch === "one"
        ? "D > 0: one real root from u + v with u = cbrt(-Q/2 + sqrt D), v = cbrt(-Q/2 - sqrt D)."
        : branch === "double"
            ? "D = 0: a double root -cbrt(-Q/2) and a simple root 2 cbrt(-Q/2)."
            : "D < 0: three real roots from 2 sqrt(-P/3) cos(acos(A)/3 - 2 pi k/3).";
    yield frame(3, branchText, tRoots.map((t, index) => [[`t${index}`, t]]));
    step += 1;

    yield frame(4, `Shift back: x = t - p/3 = t + ${format(-p / 3)}.`, roots.map((x, index) => [[`x${index}`, x]]));
    step += 1;

    const worst = Math.max(...roots.map((x) => Math.abs(residual(x))));
    yield frame(5, `Done: ${roots.length} root value(s), largest residual ${worst.toExponential(2)}.`, roots.map((x, index) => [[`f(x${index})`, residual(x)] ]));
}

const module: AlgorithmModule = {
    education: {
        intuition: "Every cubic can be shifted so the squared term disappears: substituting x = t - p/3 turns it into t^3 + P t + Q. That depressed cubic is solved by writing t = u + v and forcing 3uv = -P, which makes u^3 and v^3 the roots of a quadratic. The discriminant tells which case you are in: one real root, a repeated root, or three real roots where the quadratic has complex conjugates.",
        invariants: [
            "x = t - p/3 is a bijection, so the roots of the depressed cubic map exactly to the roots of the original.",
            "u^3 + v^3 = -Q and u v = -P/3 whenever t = u + v solves the depressed cubic.",
            "The sign of D = (Q/2)^2 + (P/3)^3 decides the number of real roots."
        ],
        correctness: "With t = u + v and 3uv = -P, the depressed equation becomes u^3 + v^3 + Q = 0. Since u^3 v^3 = -(P/3)^3, the pair u^3, v^3 are the roots of z^2 + Q z - (P/3)^3 = 0, whose discriminant is exactly D. When D > 0 the pair is real and t = u + v is the unique real root; when D = 0 the pair coincides and gives a double root; when D < 0 the pair is complex, and Euler's formula rewrites the three real solutions as cosines. Shifting by -p/3 recovers every x.",
        complexityRationale: "The formula evaluates a fixed number of arithmetic operations, cube roots, and (in the casus irreducibilis) one inverse cosine, so time and space are O(1).",
        uses: [
            "Solving cubic equations in exact and numeric algebra systems",
            "Intersections of a line with an elliptic curve in real coordinates",
            "Kinematics and volume problems that reduce to a cubic",
            "Teaching the role of the discriminant in root counting"
        ],
        references: [
            "Cardano, Ars Magna, 1545",
            "Nickalls, 'A New Approach to Solving the Cubic', Mathematical Gazette, 1993",
            "Jacobson, Basic Algebra I, Dover, 2009"
        ],
        workedExample: "For x^3 - 6x^2 + 11x - 6, p = -6, q = 11, r = -6. Then P = -1 and Q = 0, so D = -1/27 < 0. The trigonometric form gives t = -1, 0, 1, and x = t + 2 gives 1, 2, 3, exactly the known factorization (x - 1)(x - 2)(x - 3)."
    },
    id: "cardano-cubic-formula",
    name: "Cardano's Cubic Formula",
    category: "math",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { p: -6, q: 11, r: -6 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the monic cubic x^3 + p x^2 + q x + r",
        "substitute x = t - p/3 to depress it: t^3 + P t + Q",
        "compute the discriminant D = (Q/2)^2 + (P/3)^3",
        "branch on the sign of D and evaluate the matching root formula for t",
        "shift each t back with x = t - p/3",
        "done: report every root and its residual",
    ],
};

export default module;
