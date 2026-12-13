/**
 * product-of-experts.ts - Product of Experts
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A product of experts multiplies several probability densities and renormalizes
 * the result. Each expert can veto regions where it assigns low probability, so
 * the product is sharp where all experts agree. For Gaussian experts the
 * combination has a closed form: precisions add, and the weighted mean is the
 * sum of each mean times its precision. The final precision is the sum of the
 * per-expert precisions and the final variance is its reciprocal, which is
 * always smaller than the smallest expert variance.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(experts * gridPoints)
 *   Space: O(experts * gridPoints) for the density table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One row per expert and a final row for the product.
 *   - Every column is a point on the x grid and every cell holds a density.
 *   - The expert being folded in is highlighted; the product row updates live.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Expert {
    mean: number;
    variance: number;
}

interface PoeInput {
    experts?: Expert[];
    xMin?: number;
    xMax?: number;
    xCount?: number;
}

const DEFAULT_EXPERTS: Expert[] = [
    { mean: -1.5, variance: 2 },
    { mean: 0.5, variance: 1 },
    { mean: 2, variance: 0.5 },
];

function normalDensity(x: number, mean: number, variance: number): number {
    const safe = Math.max(1e-9, variance);
    return Math.exp(-0.5 * ((x - mean) * (x - mean)) / safe) / Math.sqrt(2 * Math.PI * safe);
}

function makeCells(
    experts: Expert[],
    xValues: number[],
    combinedMean: number,
    combinedVariance: number,
    hasProduct: boolean,
    activeRow: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    experts.forEach((expert, r) => {
        xValues.forEach((x, c) => {
            const density = normalDensity(x, expert.mean, expert.variance);
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (r === activeRow) {
                state = "highlight";
            }
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: density.toFixed(4),
                value: density,
                state,
                x: c,
                y: r,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, role: "expert", x: Number(x.toFixed(3)), expert: r },
            });
        });
    });
    const productRow = experts.length;
    xValues.forEach((x, c) => {
        const density = hasProduct ? normalDensity(x, combinedMean, combinedVariance) : 0;
        entities.push({
            id: `cell-${productRow}-${c}`,
            type: "cell" as const,
            label: density.toFixed(4),
            value: density,
            state: done ? "sorted" : "active",
            x: c,
            y: productRow,
            width: 0,
            height: 0,
            metadata: { row: productRow, col: c, role: "product", x: Number(x.toFixed(3)) },
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PoeInput | null) ?? {};
    const experts = Array.isArray(task.experts) && task.experts.length > 0
        ? task.experts.map((expert) => ({ mean: Number(expert.mean) || 0, variance: Math.max(1e-6, Number(expert.variance) || 1) }))
        : DEFAULT_EXPERTS;
    const xMin = typeof task.xMin === "number" ? task.xMin : -3;
    const xMax = typeof task.xMax === "number" ? task.xMax : 4;
    const xCount = Math.min(31, Math.max(5, Math.floor(task.xCount ?? 15)));
    const xValues = Array.from({ length: xCount }, (_value, index) => xMin + ((xMax - xMin) * index) / (xCount - 1));

    let precision = 0;
    let weightedMean = 0;
    let step = 0;

    const emit = (line: number, description: string, activeRow: number, done: boolean, count: number): VisualFrame => {
        const combinedVariance = precision > 0 ? 1 / precision : 0;
        const combinedMean = precision > 0 ? weightedMean / precision : 0;
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(experts, xValues, combinedMean, combinedVariance, precision > 0, activeRow, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                precision,
                weightedMean,
                combinedMean,
                combinedVariance,
                expertCount: count,
                xValues,
                done,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, "Starting with no experts: precision 0 and weighted mean 0.", -1, false, 0);

    for (let index = 0; index < experts.length; index += 1) {
        const expert = experts[index]!;
        yield emit(1, `Folding in expert ${index}: mean ${expert.mean}, variance ${expert.variance}.`, index, false, index);
        precision += 1 / expert.variance;
        yield emit(2, `Precision is now ${precision.toFixed(6)}.`, index, false, index + 1);
        weightedMean += expert.mean / expert.variance;
        yield emit(3, `Weighted mean is now ${weightedMean.toFixed(6)}.`, index, false, index + 1);
        const combinedMean = weightedMean / precision;
        yield emit(4, `Combined mean is ${combinedMean.toFixed(6)}.`, index, false, index + 1);
        const combinedVariance = 1 / precision;
        yield emit(5, `Combined variance is ${combinedVariance.toFixed(6)}, below every expert variance.`, index, false, index + 1);
        yield emit(6, `Evaluated ${experts.length} experts and the product on ${xCount} grid points.`, index, false, index + 1);
    }

    const finalMean = weightedMean / precision;
    const finalVariance = 1 / precision;
    yield emit(7, `Done: product is Gaussian with mean ${finalMean.toFixed(6)} and variance ${finalVariance.toFixed(6)}.`, -1, true, experts.length);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Multiplying densities is a way to combine opinions that is stricter than averaging. An expert that says a region is unlikely drives the product near zero there even if every other expert likes it, while regions all experts find plausible stay large. For Gaussians this behaves like intersecting soft constraints: the result is another Gaussian whose precision is the total of the individual precisions, so it is always sharper than any single expert.",
        invariants: [
            "The combined precision equals the sum of the expert precisions and is nonnegative.",
            "The combined variance is the reciprocal of the combined precision and never exceeds any expert variance.",
            "The combined mean is a precision-weighted average of the expert means, so it lies between the smallest and largest mean.",
        ],
        correctness:
            "Multiplying exp(-0.5 (x - m_i)^2 / v_i) over all experts gives exp(-0.5 [P x^2 - 2 W x + C]) where P is the sum of 1/v_i and W is the sum of m_i/v_i. Completing the square turns this into exp(-0.5 (x - W/P)^2 / (1/P)) times a constant. After normalization the constant disappears, leaving a Gaussian with mean W/P and variance 1/P.",
        complexityRationale:
            "Each expert is evaluated at every grid point once for display, giving O(experts * gridPoints) work. The moment updates themselves are O(1) per expert. The full density table is stored on every frame, which is the dominant space cost.",
        uses: [
            "Combining multiple learned generative models in a single density",
            "Ensembling probabilistic forecasts by multiplying predictive distributions",
            "Constraining a generative model with several independent experts, as in diffusion guidance",
        ],
        references: [
            "Hinton, Training Products of Experts by Minimizing Contrastive Divergence, Neural Computation 2002",
            "Welling, Product of Experts, in Encyclopedia of Machine Learning, 2010",
        ],
        workedExample:
            "Take experts centered at minus one with variance two, at zero with variance one, and at two with variance one half. The precisions are one half, one, and two, totaling three and a half, so the product variance is about 0.286. The weighted mean is minus 0.75 plus 0.5 plus 4, which is 3.75, and dividing by 3.5 gives a combined mean near 1.07, pulled toward the most confident expert.",
    },
    id: "product-of-experts",
    name: "Product of Experts",
    category: "ml-ai",
    complexity: { time: "O(experts * gridPoints)", space: "O(experts * gridPoints)" },
    defaultInput: { experts: DEFAULT_EXPERTS, xMin: -3, xMax: 4, xCount: 15 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize precision = 0 and weighted mean = 0",
        "for each expert with mean m and variance v",
        "precision = precision + 1 / v",
        "weighted mean = weighted mean + m / v",
        "combined mean = weighted mean / precision",
        "combined variance = 1 / precision",
        "evaluate every expert and the combined density on the x grid",
        "done: report the combined mean and variance",
    ],
};

export default module;
