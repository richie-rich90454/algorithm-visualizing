/**
 * korobov-lattice-quadrature.ts - Korobov Lattice Rule Quadrature
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A rank-1 lattice rule estimates an integral over the unit cube by averaging
 * a function over q points of the form (k / q) times a generating vector,
 * taken modulo one. Korobov's construction uses a single generator a and the
 * vector (1, a, a^2, ..., a^(s-1)), so a two-dimensional rule places points at
 * (k / q, k * a mod q / q). Because the points are evenly spread in a lattice
 * sense, the rule converges faster than plain random sampling for smooth
 * functions and costs exactly q evaluations.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(q * s) for q points in s dimensions
 *   Space: O(q) for the displayed points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every quadrature point is a node placed at its coordinates.
 *   - The current point is yellow; evaluated points are blue; the end is green.
 *   - meta carries coordinates, function values, the running sum, and error.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export type IntegrandName = "exp-sum" | "product" | "wave";

export const EXACT_INTEGRALS: Record<IntegrandName, number> = {
    "exp-sum": (Math.E - 1) * (Math.E - 1),
    product: 0.25,
    wave: 0,
};

export function evaluateIntegrand(name: IntegrandName, x: number, y: number): number {
    if (name === "product") {
        return x * y;
    }
    if (name === "wave") {
        return Math.cos(2 * Math.PI * (x + 0.3 * y));
    }
    return Math.exp(x + y);
}

/** The Korobov generating vector (1, a, a^2, ...) reduced modulo q. */
export function korobovGeneratorVector(q: number, a: number, dimensions: number): number[] {
    const vector: number[] = [];
    let power = 1;
    for (let j = 0; j < dimensions; j += 1) {
        vector.push(power % q);
        power = (power * a) % q;
    }
    return vector;
}

/** The q lattice points as coordinate pairs in the unit square. */
export function korobovPoints(q: number, a: number, dimensions = 2): Array<number[]> {
    const vector = korobovGeneratorVector(q, a, dimensions);
    return Array.from({ length: q }, (_unused, k) => vector.map((entry) => ((k * entry) % q) / q));
}

export function korobovEstimate(name: IntegrandName, q: number, a: number): number {
    const points = korobovPoints(q, a, 2);
    const sum = points.reduce(
        (total, point) => total + evaluateIntegrand(name, point[0]!, point[1]!),
        0,
    );
    return sum / q;
}

function makeNodes(points: Array<number[]>, active: number, done: boolean): VisualEntity[] {
    return points.map((point, index) => {
        let state: EntityState = "unvisited";
        if (done) {
            state = "sorted";
        } else if (index === active) {
            state = "active";
        } else if (index < active) {
            state = "visited";
        }
        return {
            id: `point-${index}`,
            type: "node",
            label: `k${index}`,
            value: index,
            state,
            x: 30 + point[0]! * 560,
            y: 30 + point[1]! * 560,
            width: 0,
            height: 0,
            metadata: { index, x: point[0]!, y: point[1]! },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: number; generator?: number; func?: string } | null) ?? {};
    const q = Math.max(4, Math.min(64, Math.floor(Number(task.points ?? 32)) || 32));
    let a = Math.max(2, Math.floor(Number(task.generator ?? 13)) || 13);
    const gcd = (m: number, n: number): number => (n === 0 ? m : gcd(n, m % n));
    while (gcd(a, q) !== 1) {
        a += 1;
    }
    const name: IntegrandName =
        task.func === "product" || task.func === "wave" ? task.func : "exp-sum";
    const points = korobovPoints(q, a, 2);
    const values = points.map((point) => evaluateIntegrand(name, point[0]!, point[1]!));
    const exact = EXACT_INTEGRALS[name];
    let sum = 0;
    let step = 0;

    const emit = (
        description: string,
        codeLine: number,
        active: number,
        done = false,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeNodes(points, active, done),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "point",
            meta: {
                q,
                a,
                dimensions: 2,
                func: name,
                point: active,
                coordinates: points[active] ?? [0, 0],
                value: values[active] ?? 0,
                sum,
                estimate: sum / Math.max(1, active + 1),
                exact,
                error: Math.abs(sum / Math.max(1, active + 1) - exact),
                points: points,
                values: [...values],
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Korobov rule with q = ${q} points, generator a = ${a}, and integrand ${name}.`,
        0,
        0,
    );
    yield emit(
        `Loop over k = 0 to ${q - 1}; each point uses coordinates (k/q, (k*a mod q)/q).`,
        1,
        0,
    );
    for (let k = 0; k < q; k += 1) {
        const [x, y] = points[k]!;
        if (k === 0) {
            yield emit(
                `Point 0 has coordinates (${x.toFixed(3)}, ${y.toFixed(3)}), the first lattice point.`,
                2,
                k,
            );
            yield emit(
                `Evaluate ${name} at (${x.toFixed(3)}, ${y.toFixed(3)}) = ${values[k]!.toFixed(6)}.`,
                3,
                k,
            );
        }
        sum += values[k]!;
        yield emit(
            `Add ${values[k]!.toFixed(6)} to the running sum, now ${sum.toFixed(6)} after ${k + 1} point(s).`,
            4,
            k,
        );
    }
    const estimate = sum / q;
    yield emit(
        `Divide the sum ${sum.toFixed(6)} by q = ${q} to get the estimate ${estimate.toFixed(6)}.`,
        5,
        q - 1,
        true,
    );
    yield emit(
        `Compare with the exact integral ${exact.toFixed(6)}: absolute error ${Math.abs(estimate - exact).toExponential(3)}.`,
        6,
        q - 1,
        true,
    );
    yield emit(
        `Done: estimate ${estimate.toFixed(6)}, exact ${exact.toFixed(6)}, error ${Math.abs(estimate - exact).toExponential(3)}.`,
        7,
        q - 1,
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of drawing random points, a lattice rule picks points from a regular arithmetic pattern that fills the square evenly. Korobov's pattern is generated by one number a: the x coordinate walks k/q around the square while the y coordinate jumps by a steps each time, wrapping around. Averaging the function over these q points approximates the integral, and a good a avoids points clustering on a few lines.",
        invariants: [
            "Every point coordinate lies in the half-open interval from 0 to 1.",
            "The point set depends only on q, a, and the dimension.",
            "The estimate is exactly the average of the q function values.",
        ],
        correctness:
            "The lattice rule is a equal-weight quadrature with error bounded by the variation of the function and the discrepancy of the point set. For a function with absolutely convergent Fourier series, the integration error is the sum of the nonzero Fourier coefficients evaluated at the dual lattice, which vanish for frequencies orthogonal to the generating vector. A generator coprime to q makes the points a cyclic group of order q, so the rule integrates every one-dimensional periodic frequency exactly except those in the dual lattice, giving the O(log q / q) style convergence observed for smooth functions.",
        complexityRationale:
            "Generating q points in s dimensions costs q times s modular multiplications, and evaluating the integrand once per point adds O(q) work, so time is O(q * s). Storing the points and their values takes O(q) space.",
        uses: [
            "Numerical integration of smooth functions in moderate dimension",
            "Quasi-Monte Carlo simulation with deterministic point sets",
            "Comparing lattice rules with Sobol, Halton, and sparse-grid quadrature",
        ],
        references: [
            "Korobov, The Approximate Computation of Multiple Integrals, 1959",
            "Sloan and Joe, Lattice Methods for Multiple Integration, 1994",
            "Niederreiter, Random Number Generation and Quasi-Monte Carlo Methods, 1992",
        ],
        workedExample:
            "With q = 32 and a = 13, the first points are (0, 0), (1/32, 13/32), (2/32, 26/32), (3/32, 7/32) because 39 mod 32 is 7. Averaging exp(x + y) over all 32 points gives an estimate of the integral of exp(x + y) on the unit square, which is exactly (e - 1) squared, about 2.9525.",
    },
    id: "korobov-lattice-quadrature",
    name: "Korobov Lattice Quadrature",
    category: "numerical-optimization",
    complexity: { time: "O(q * s)", space: "O(q)" },
    defaultInput: { points: 32, generator: 13, func: "exp-sum" },
    visualType: "point",
    run,
    pseudocode: [
        "choose a point count q and a generator a coprime to q",
        "for each point index k from 0 to q minus 1",
        "set coordinates to the fractional parts of k times powers of a divided by q",
        "evaluate the integrand at the point",
        "add the value to the running sum",
        "after q points, divide the sum by q to estimate the integral",
        "compare the estimate with the exact value",
        "done: report the estimate, exact value, and error",
    ],
};

export default module;
