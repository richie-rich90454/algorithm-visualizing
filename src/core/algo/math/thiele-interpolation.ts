/**
 * thiele-interpolation.ts - Thiele Continued-Fraction Interpolation
 *
 * Builds a rational interpolant as a continued fraction
 *   f(x) = b0 + (x - x0) / (b1 + (x - x1) / (b2 + ...)).
 * Each new coefficient b_k is chosen so the fraction reproduces y_k at x_k.
 * For a fixed b_k = z the fraction is a Mobius function (A z + B) / (C z + D)
 * of z, so propagating z backward through the known coefficients and solving
 * the node equation gives b_k. Unlike polynomial interpolation, the result can
 * model poles and asymptotes with few points.
 *
 * Time:  O(n^2) - each coefficient costs a backward propagation over the nodes.
 * Space: O(n) for the coefficients and chain values.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function fmt(value: number): string {
    if (!Number.isFinite(value)) return "inf";
    if (Math.abs(value) < 1e-12) return "0";
    return Number(value.toFixed(4)).toString();
}

/**
 * Solve for the next continued-fraction coefficient.
 * The tail at x_k is z; propagating it backward gives a Mobius map in z,
 * and requiring the result at x_k to equal y_k determines z.
 */
function solveNext(xs: number[], ys: number[], b: number[], k: number): number {
    let a = 1;
    let bb = 0;
    let c = 0;
    let d = 1;
    for (let j = k - 1; j >= 0; j -= 1) {
        const dx = xs[k] - xs[j];
        const na = b[j] * a + dx * c;
        const nb = b[j] * bb + dx * d;
        const nc = a;
        const nd = bb;
        a = na;
        bb = nb;
        c = nc;
        d = nd;
    }
    const denominator = a - ys[k] * c;
    if (Math.abs(denominator) < 1e-12) return 0;
    return (ys[k] * d - bb) / denominator;
}

/** Backward chain values T_k = z, T_j = b_j + (x_k - x_j) / T_{j+1}. */
function chainFor(xs: number[], b: number[], k: number, z: number): number[] {
    const chain = new Array<number>(k + 1).fill(0);
    chain[k] = z;
    for (let j = k - 1; j >= 0; j -= 1) {
        const next = chain[j + 1] ?? 1;
        chain[j] = (b[j] ?? 0) + (xs[k] - xs[j]) / (Math.abs(next) < 1e-12 ? 1e-12 : next);
    }
    return chain;
}

/** Evaluate the continued fraction at t. */
function evaluate(xs: number[], b: number[], t: number): number {
    let value = b[b.length - 1] ?? 0;
    for (let k = b.length - 2; k >= 0; k -= 1) {
        value = (b[k] ?? 0) + (t - xs[k]) / (Math.abs(value) < 1e-12 ? 1e-12 : value);
    }
    return value;
}

function cell(id: string, row: number, col: number, label: string, value: number | string, state: EntityState): VisualEntity {
    return { id, type: "cell", label, value, state, x: 0, y: 0, width: 0, height: 0, metadata: { row, col } };
}

/** The Thiele interpolation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { xs?: number[]; ys?: number[]; target?: number } | null) ?? {};
    const rawXs = Array.isArray(task.xs) ? task.xs.filter((value) => typeof value === "number" && Number.isFinite(value)) : [];
    const rawYs = Array.isArray(task.ys) ? task.ys.filter((value) => typeof value === "number" && Number.isFinite(value)) : [];
    const usable = Math.min(rawXs.length, rawYs.length, 10);
    const xs = usable >= 2 ? rawXs.slice(0, usable) : [0, 1, 4, 9];
    const ys = usable >= 2 ? rawYs.slice(0, usable) : [0, 1, 2, 3];
    const target = typeof task.target === "number" && Number.isFinite(task.target) ? task.target : 2;
    const n = xs.length;

    const b: number[] = [ys[0] ?? 0];
    const metaBase = { xs, ys, target };

    const display = (chain: number[], activeB: number, evalValues: number[]): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        xs.forEach((x, i) => cells.push(cell(`point-${i}`, 0, i, `${fmt(x)}:${fmt(ys[i] ?? 0)}`, x, "idle")));
        b.forEach((value, i) => {
            const state: EntityState = i === activeB ? "highlight" : "sorted";
            cells.push(cell(`b-${i}`, 1, i, fmt(value), value, state));
        });
        chain.forEach((value, i) => cells.push(cell(`chain-${i}`, 2, i, fmt(value), value, i === chain.length - 1 ? "highlight" : "visited")));
        evalValues.forEach((value, i) => cells.push(cell(`eval-${i}`, 3, i, fmt(value), value, i === 0 ? "sorted" : "visited")));
        return cells;
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: display([], -1, []),
        edges: [],
        description: `Interpolating ${n} points and evaluating at t = ${fmt(target)}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...metaBase, b: [...b] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: display([], 0, []),
        edges: [],
        description: `The first coefficient is b0 = y0 = ${fmt(b[0] ?? 0)}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...metaBase, b: [...b] },
    };
    step += 1;

    for (let k = 1; k < n; k += 1) {
        yield {
            stepNumber: step,
            entities: display([], k, []),
            edges: [],
            description: `For b${k}, the tail at x${k} = ${fmt(xs[k] ?? 0)} is the unknown z.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { ...metaBase, b: [...b] },
        };
        step += 1;

        const z = solveNext(xs, ys, b, k);
        const chain = chainFor(xs, b, k, z);
        for (let j = k - 1; j >= 0; j -= 1) {
            yield {
                stepNumber: step,
                entities: display(chain, k, []),
                edges: [],
                description: `Propagate backward: T${j} = ${fmt(chain[j] ?? 0)}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { ...metaBase, b: [...b], chain },
            };
            step += 1;
        }

        b.push(z);
        yield {
            stepNumber: step,
            entities: display(chain, k, []),
            edges: [],
            description: `Solving the node equation at x${k} gives b${k} = ${fmt(z)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { ...metaBase, b: [...b], chain },
        };
        step += 1;
    }

    const evalValues: number[] = [];
    let value = b[n - 1] ?? 0;
    evalValues.push(value);
    for (let k = n - 2; k >= 0; k -= 1) {
        value = (b[k] ?? 0) + (target - xs[k]) / (Math.abs(value) < 1e-12 ? 1e-12 : value);
        evalValues.push(value);
        yield {
            stepNumber: step,
            entities: display([], -1, [...evalValues].reverse()),
            edges: [],
            description: `Fold in (t - x${k}) / T${k + 1}: running value ${fmt(value)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { ...metaBase, b: [...b], value },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: display([], -1, [value]),
        edges: [],
        description: `Done: the continued fraction gives f(${fmt(target)}) = ${fmt(value)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...metaBase, b: [...b], value },
    };
}

/** The Thiele interpolation module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of forcing a polynomial through the points, Thiele builds a nested fraction. Each new coefficient controls one more node, and because the variable appears in denominators the result can bend sharply or blow up like a rational function. Choosing the coefficient at a node is a small linear equation hidden inside the nested tail.",
        invariants: [
            "After b_k is chosen, the fraction reproduces every point x_0 through x_k.",
            "For fixed b_k the fraction is a Mobius function of b_k, so one node equation has a closed-form solution.",
            "The backward chain values are exactly the tail denominators seen from x_k.",
        ],
        correctness:
            "Assume the fraction already matches the first k points. The tail starting at x_k is the single unknown z. Every earlier layer is a Mobius transform of z, and Mobius transforms compose, so the value at x_k is (A z + B)/(C z + D) for the propagated coefficients. Requiring that value to equal y_k gives a linear equation whose solution is the next coefficient. Induction over k proves the final fraction matches all points, and evaluating the same nested expression at the target gives the interpolated value.",
        complexityRationale:
            "Choosing b_k propagates through k layers, so the total work is 1 + 2 + ... + n = O(n^2). Evaluation is O(n). The coefficient array and one chain of length at most n are the only storage, so space is O(n).",
        uses: [
            "Rational interpolation of functions with poles",
            "Approximating tabulated functions with few arithmetic operations",
            "Teaching the link between continued fractions and interpolation",
        ],
        references: [
            "Thiele, Interpolationsrechnung, 1909",
            "Stoer and Bulirsch, Introduction to Numerical Analysis, Section 2.2",
            "Press et al., Numerical Recipes, Section 3.2",
        ],
        workedExample:
            "For the points (0,0), (1,1), (4,2), (9,3) the coefficients come out b0 = 0, b1 = 1, b2 = 3, b3 = 5. At x = 9 the nested value is 3, matching the fourth point, and at x = 2 it gives about 1.444, a rational estimate of sqrt(2).",
    },
    id: "thiele-interpolation",
    name: "Thiele Interpolation",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { xs: [0, 1, 4, 9], ys: [0, 1, 2, 3], target: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the points (x_i, y_i) and the target t",
        "set b_0 = y_0",
        "for the next b_k, treat the tail at x_k as an unknown z",
        "propagate z backward through the known coefficients to x_0",
        "solve the node equation for the z that reproduces y_k, then store b_k = z",
        "evaluate b_0 + (t - x_0)/(b_1 + (t - x_1)/(...)) from the inside out",
        "done: return the interpolated value at t",
    ],
};

export default module;
