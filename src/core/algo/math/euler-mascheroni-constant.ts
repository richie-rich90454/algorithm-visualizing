/**
 * euler-mascheroni-constant.ts – Euler-Mascheroni Constant
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The limit of H(n) - ln(n) as n grows is Euler's constant
 * gamma = 0.5772156649..., where H(n) is the n-th harmonic number. The raw
 * difference closes in like 1/(2n), which is slow. The Euler-Maclaurin tail
 * correction subtracts 1/(2n) and adds 1/(12n^2), turning a crawl into a very
 * accurate estimate for small n.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one harmonic step per iteration
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The four bars show H(k), ln(k), the raw difference, and the estimate.
 *   - The bar being updated is YELLOW (comparing).
 *   - The corrected estimate is GREEN (sorted) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - H(k) - ln(k) decreases toward gamma but always stays above it.
 *   - The correction is the first two terms of the Euler-Maclaurin series.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the four bars for the current state.
 *
 * @param values The four numeric values.
 * @param labels Their labels.
 * @param states Optional index → state overrides.
 * @returns Bar entities.
 */
function makeBars(
    values: number[],
    labels: string[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: labels[index] ?? String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Euler-Mascheroni generator.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = typeof task.n === "number" ? Math.floor(task.n) : 20;
    const n = requested >= 2 && requested <= 200 ? requested : 20;

    let step = 0;
    let harmonic = 0;

    const frame = (
        k: number,
        states: Map<number, EntityState>,
        description: string,
        line: number,
    ): VisualFrame => {
        const logK = k > 0 ? Math.log(k) : 0;
        const rawDifference = k > 0 ? harmonic - logK : 0;
        const corrected = k > 0 ? rawDifference - 1 / (2 * k) + 1 / (12 * k * k) : 0;
        return {
            stepNumber: step,
            entities: makeBars(
                [harmonic, logK, rawDifference, corrected],
                [
                    `H=${harmonic.toFixed(6)}`,
                    `ln=${logK.toFixed(6)}`,
                    `D=${rawDifference.toFixed(6)}`,
                    `gamma~${corrected.toFixed(6)}`,
                ],
                states,
            ),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                k,
                harmonic,
                logK,
                rawDifference,
                estimate: corrected,
            },
        };
    };

    yield frame(0, new Map(), "Start with the harmonic sum H = 0.", 0);
    step += 1;

    for (let k = 1; k <= n; k += 1) {
        harmonic += 1 / k;
        yield frame(k, new Map([[0, "comparing"]]), `Add 1/${k}: H = ${harmonic.toFixed(6)}.`, 1);
        step += 1;

        const logK = Math.log(k);
        yield frame(k, new Map([[1, "comparing"]]), `Natural logarithm ln(${k}) = ${logK.toFixed(6)}.`, 2);
        step += 1;

        const rawDifference = harmonic - logK;
        yield frame(
            k,
            new Map([[2, "comparing"]]),
            `Raw difference H - ln(k) = ${rawDifference.toFixed(6)}.`,
            3,
        );
        step += 1;

        const corrected = rawDifference - 1 / (2 * k) + 1 / (12 * k * k);
        yield frame(
            k,
            new Map([[3, "comparing"]]),
            `Corrected: gamma ~ ${corrected.toFixed(8)} after k = ${k}.`,
            4,
        );
        step += 1;
    }

    const estimate = harmonic - Math.log(n) - 1 / (2 * n) + 1 / (12 * n * n);
    yield frame(n, new Map([[3, "sorted"]]), `Final estimate: gamma ~ ${estimate.toFixed(10)}.`, 5);
}

/** The Euler-Mascheroni Constant module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The harmonic sum H(n) grows like ln(n) plus a fixed offset. That offset is Euler's constant. Subtracting ln(n) exposes it, and a couple of Euler-Maclaurin tail terms remove most of the leftover error.",
        invariants: [
            "H(k) is the exact sum of 1/1 through 1/k.",
            "H(k) - ln(k) stays positive and decreases toward gamma.",
            "The corrected estimate is closer to gamma than the raw difference for every k >= 1.",
        ],
        correctness:
            "Euler-Maclaurin applied to the sum of 1/j gives H(n) = ln(n) + gamma + 1/(2n) - 1/(12n^2) + O(1/n^4). Rearranging yields gamma = H(n) - ln(n) - 1/(2n) + 1/(12n^2) + O(1/n^4), which is exactly the corrected value, so its error is O(1/n^4). The raw difference omits the positive 1/(2n) term, which is why it approaches gamma from above.",
        complexityRationale:
            "Each iteration adds one reciprocal and evaluates one logarithm, so n iterations cost O(n) time. Only a fixed set of scalars is stored, so auxiliary space is O(1).",
        uses: [
            "Analyzing harmonic sums and the growth of sieves",
            "Estimating the digamma and gamma functions",
            "Numerical constants in asymptotic expansions",
        ],
        references: [
            "Euler, De progressionibus harmonicis observationes, 1734",
            "Finch, Mathematical Constants, Cambridge University Press",
            "DLMF, NIST Digital Library of Mathematical Functions, Section 5.11",
        ],
        workedExample:
            "At k = 10, H = 2.928968 and ln(10) = 2.302585, so D = 0.626383. Subtracting 1/(20) and adding 1/(1200) gives 0.577217, within 2e-6 of gamma = 0.577216.",
    },
    id: "euler-mascheroni-constant",
    name: "Euler-Mascheroni Constant",
    category: "math",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { n: 20 },
    visualType: "array",
    run,
    pseudocode: [
        "start with harmonic sum H = 0",
        "for k = 1 to n, add 1/k to H",
        "compute ln k",
        "form the raw difference D = H - ln k",
        "correct the tail: gamma ~ D - 1/(2k) + 1/(12k^2)",
        "done: report the last corrected estimate",
    ],
};

export default module;
