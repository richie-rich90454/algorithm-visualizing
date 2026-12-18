import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function C(
    r: number,
    c: number,
    label: string,
    value: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${r}-${c}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: r, col: c },
    };
}

/**
 * Evaluate the Legendre polynomial P_n and P_(n-1) at x by recurrence.
 *
 * @param n Degree.
 * @param x Evaluation point.
 * @returns The pair [P_n(x), P_(n-1)(x)].
 */
function legendre(n: number, x: number): [number, number] {
    let previous = 1;
    let current = x;
    for (let k = 2; k <= n; k += 1) {
        const next = ((2 * k - 1) * x * current - (k - 1) * previous) / k;
        previous = current;
        current = next;
    }
    return [current, previous];
}

/**
 * gauss-legendre-quadrature – n-point Gauss-Legendre integration on [-1, 1].
 * Nodes are Legendre roots found by Newton's method; weights are 2 / ((1 - x^2) P'_n(x)^2).
 * Default integrand f(x) = 4 / (1 + x^2) approximates pi.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { points?: number } | null) ?? {};
    const n = Math.max(
        1,
        Math.min(
            8,
            typeof t.points === "number" && Number.isFinite(t.points) ? Math.trunc(t.points) : 6,
        ),
    );
    const f = (x: number): number => 2 / (1 + x * x);

    const nodes: number[] = Array.from({ length: n }, (_, i) =>
        Math.cos((Math.PI * (i + 0.75)) / (n + 0.5)),
    );
    const weights: number[] = [];
    let integral = 0;
    let iterations = 0;
    let step = 0;

    const frame = (
        line: number,
        description: string,
        state: EntityState,
        active: number,
    ): VisualFrame => ({
        stepNumber: step,
        entities: [
            ...nodes.map((value, index) =>
                C(
                    0,
                    index,
                    `x${index} = ${value.toFixed(6)}`,
                    value,
                    index === active ? state : "idle",
                ),
            ),
            ...nodes.map((_, index) =>
                C(
                    1,
                    index,
                    `w${index} = ${(weights[index] ?? 0).toFixed(6)}`,
                    weights[index] ?? 0,
                    "idle",
                ),
            ),
        ],
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { nodes: [...nodes], weights: [...weights], integral, iterations },
    });

    yield frame(0, `Initialize ${n} node guesses with the cosine formula.`, "highlight", -1);
    step += 1;

    for (let index = 0; index < n; index += 1) {
        let x = nodes[index] as number;
        let previous = Infinity;
        let round = 0;
        while (Math.abs(x - previous) > 1e-14 && round < 60) {
            previous = x;
            const [polynomial, lower] = legendre(n, x);
            yield frame(
                1,
                `Evaluate P${n}(${x.toFixed(6)}) = ${polynomial.toFixed(6)}.`,
                "comparing",
                index,
            );
            step += 1;

            const derivative = (n * (x * polynomial - lower)) / (x * x - 1);
            x = previous - polynomial / derivative;
            nodes[index] = x;
            round += 1;
            iterations += 1;

            yield frame(
                2,
                `Newton step moves node ${index} to ${x.toFixed(6)}.`,
                "comparing",
                index,
            );
            step += 1;
        }
        yield frame(
            3,
            `Node ${index} converged to ${(nodes[index] as number).toFixed(6)}.`,
            "sorted",
            index,
        );
        step += 1;
    }

    for (let index = 0; index < n; index += 1) {
        const x = nodes[index] as number;
        const [polynomial, lower] = legendre(n, x);
        const derivative = (n * (x * polynomial - lower)) / (x * x - 1);
        weights[index] = 2 / ((1 - x * x) * derivative * derivative);
        yield frame(
            4,
            `Weight ${index} = ${(weights[index] as number).toFixed(6)}.`,
            "sorted",
            index,
        );
        step += 1;
    }

    for (let index = 0; index < n; index += 1) {
        const contribution = (weights[index] as number) * f(nodes[index] as number);
        integral += contribution;
        yield frame(
            5,
            `Add w${index} * f(x${index}) = ${contribution.toFixed(6)}; total ${integral.toFixed(6)}.`,
            "highlight",
            index,
        );
        step += 1;
    }

    yield frame(
        6,
        `Done: integral of 2/(1 + x^2) is about ${integral.toFixed(6)} (pi is ${Math.PI.toFixed(6)}).`,
        "sorted",
        -1,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Gauss-Legendre quadrature picks the nodes where the Legendre polynomial vanishes and weights that make the rule exact for polynomials of degree up to 2n - 1. The nodes are found by Newton's method and the weights come from the derivative at those nodes.",
        invariants: [
            "Every node remains inside the open interval (-1, 1).",
            "The nodes are the roots of the degree-n Legendre polynomial.",
            "The weights are positive and sum to 2.",
        ],
        correctness:
            "Legendre polynomials are orthogonal with respect to the constant weight on [-1, 1], and their roots are simple and lie in (-1, 1). Choosing those roots as nodes makes the quadrature exact for all polynomials of degree below 2n because the error term, a multiple of the 2n-th Legendre polynomial, integrates to zero against any lower-degree polynomial. Newton's method converges to each root from the cosine initial guesses, so the computed rule is the intended one.",
        complexityRationale:
            "Each of n nodes needs a few Newton steps costing O(n) per Legendre evaluation, so node finding is O(n^2) with a small constant. Weights reuse the same recurrence, and the final accumulation is O(n). Space is O(n).",
        uses: [
            "Numerical integration in engineering and physics",
            "Finite element quadrature",
            "Approximating pi through 2/(1 + x^2)",
        ],
        references: [
            "Abramowitz and Stegun, Handbook of Mathematical Functions, Chapter 25",
            "Press, Teukolsky, Vetterling and Flannery, Numerical Recipes, Section 4.5",
        ],
        workedExample:
            "With 6 points, the nodes are the roots of the sixth Legendre polynomial and the weights sum to 2. The weighted sum of 2/(1 + x^2) reproduces pi to several decimal places.",
    },
    id: "gauss-legendre-quadrature",
    name: "Gauss-Legendre Quadrature",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { points: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the node guesses with the cosine formula",
        "evaluate the Legendre polynomial and its derivative",
        "refine each node with a Newton step",
        "stop when a node stops changing",
        "compute the weights from the derivative",
        "accumulate weight times f(node)",
        "done: return the quadrature estimate",
    ],
};
export default module;
