/**
 * gamma-function-lanczos.ts - Gamma Function via the Lanczos Approximation.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The gamma function extends the factorial to real (and complex) arguments,
 * with gamma(n) = (n - 1)! for positive integers. The Lanczos approximation
 * writes gamma as a prefactor times a short rational sum, which is accurate
 * to many digits with a fixed number of coefficients. For arguments below
 * one half the reflection formula moves the evaluation to 1 - x, where the
 * rational sum converges quickly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) - a fixed number of coefficients
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A grid table shows x, z, the running sum A, the prefactor, and gamma.
 *   - The row being updated is highlighted each frame.
 *   - The final frame reports the approximation after any reflection.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const G = 7;

/** Lanczos coefficients for g = 7, nine terms. */
const COEFFICIENTS: readonly number[] = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
];

interface Row {
    field: string;
    value: number | string;
}

function table(rows: Row[], activeRow: number, done: boolean): VisualEntity[] {
    return rows.map((row, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: `${row.field} = ${typeof row.value === "number" ? row.value.toPrecision(10) : row.value}`,
        value: row.value,
        state: (done ? "sorted" : index === activeRow ? "active" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: index, col: 0, field: row.field },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { x?: number } | null) ?? {};
    let x = typeof task.x === "number" && Number.isFinite(task.x) ? task.x : 0.25;
    x = Math.max(-50, Math.min(100, x));

    const pole = Number.isInteger(x) && x <= 0;
    let step = 0;
    let z = x;
    let partial = COEFFICIENTS[0] as number;
    let prefactor = 0;
    let gamma = 0;
    let reflected = false;

    const rows = (): Row[] => [
        { field: "x", value: x },
        { field: "z", value: z },
        { field: "A", value: partial },
        { field: "prefactor", value: prefactor },
        { field: "gamma", value: gamma },
    ];

    const emit = (line: number, description: string, activeRow: number, done = false): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: table(rows(), activeRow, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { x, z, partial, prefactor, gamma, reflected, pole },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Choose the Lanczos order g = ${G} and load ${COEFFICIENTS.length} coefficients.`, 1);

    if (pole) {
        yield emit(7, `${x} is a pole of the gamma function, so no finite value exists.`, 4, true);
        return;
    }

    if (x < 0.5) {
        reflected = true;
        yield emit(1, `${x} < 0.5, so reflect with gamma(x) = pi / (sin(pi x) * gamma(1 - x)).`, 0);
    } else {
        yield emit(1, `${x} >= 0.5, so evaluate gamma(${x}) directly without reflection.`, 0);
    }

    const target = reflected ? 1 - x : x;
    z = target - 1;
    partial = COEFFICIENTS[0] as number;
    yield emit(2, `Set target = ${target}, z = target - 1 = ${z}, and start A = c0 = ${partial}.`, 2);

    for (let k = 1; k < COEFFICIENTS.length; k += 1) {
        partial += (COEFFICIENTS[k] as number) / (z + k);
        yield emit(3, `k = ${k}: A += c${k} / (z + ${k}) = ${partial.toPrecision(12)}.`, 2);
    }

    const t = z + G + 0.5;
    prefactor = Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t);
    yield emit(4, `t = ${t.toPrecision(8)}; prefactor = sqrt(2 pi) * t^(z + 0.5) * exp(-t) = ${prefactor.toPrecision(12)}.`, 3);

    const value = prefactor * partial;
    gamma = value;
    yield emit(5, `Multiply: value = prefactor * A = ${value.toPrecision(12)}, approximating gamma(${target}).`, 4);

    if (reflected) {
        gamma = Math.PI / (Math.sin(Math.PI * x) * value);
        yield emit(6, `Reflect: gamma(${x}) = pi / (sin(pi ${x}) * ${value.toPrecision(12)}) = ${gamma.toPrecision(12)}.`, 4);
    }

    yield emit(7, `Done: gamma(${x}) is approximately ${gamma.toPrecision(12)}.`, 4, true);
}

const module: AlgorithmModule = {
    id: "gamma-function-lanczos",
    name: "Gamma Function (Lanczos)",
    category: "math",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { x: 0.25 },
    visualType: "grid",
    run,
    pseudocode: [
        "choose the Lanczos order g = 7 and coefficients c0 through c8",
        "if x < 0.5, plan to reflect: gamma(x) = pi / (sin(pi x) * gamma(1 - x))",
        "set target = x (or 1 - x when reflecting), z = target - 1, and A = c0",
        "for k = 1 to 8: A = A + c_k / (z + k)",
        "form t = z + g + 0.5 and prefactor = sqrt(2 pi) * t^(z + 0.5) * exp(-t)",
        "multiply: value = prefactor * A, which approximates gamma(target)",
        "if reflecting, set gamma = pi / (sin(pi x) * value)",
        "done: return gamma(x)",
    ],
    education: {
        intuition:
            "The factorial only makes sense for whole numbers, but its continuous extension, the gamma function, appears everywhere in probability and analysis. Lanczos observed that after peeling off an exponential prefactor, the remaining ratio is a smooth rational function that a short sum reproduces extremely well. Reflection handles the left half-line by folding it onto the right, where the approximation is stable.",
        invariants: [
            "The same coefficients and the same recurrence are used for every argument.",
            "The reflection identity gamma(x) * gamma(1 - x) = pi / sin(pi x) holds exactly for the true function.",
            "The partial sum A always equals c0 plus the first k rational terms.",
        ],
        correctness:
            "Lanczos derived the rational sum by matching the gamma function at a chosen set of points, so the approximation error is bounded on the right half-plane for a fixed order. When x is below one half, the reflection identity is exact, so applying it to the accurate value at 1 - x returns the accurate value at x. Poles at zero and the negative integers are detected and reported instead of divided by.",
        complexityRationale:
            "With the order fixed at g = 7 there are always eight additions and divisions, so the running time does not grow with the argument. Only a handful of scalars are kept, giving constant space.",
        uses: [
            "Probability densities such as the gamma, chi-squared, and beta distributions",
            "Normalizing constants in Bayesian statistics",
            "Extending factorials and binomial coefficients to real arguments",
        ],
        references: [
            "Lanczos, A Precision Approximation of the Gamma Function, SIAM Journal on Numerical Analysis, 1964",
            "Press, Teukolsky, Vetterling and Flannery, Numerical Recipes, Section 6.1",
            "Godfrey, The Lanczos Approximation to the Gamma Function, 2001",
        ],
        workedExample:
            "For x = 0.25 the algorithm reflects to gamma(0.75), whose rational sum and prefactor give about 1.2254167025. Dividing pi by sin(pi/4) times that value yields gamma(0.25) = 3.6256099082, matching the known constant.",
    },
};

export default module;
