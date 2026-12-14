/**
 * efron-stein-inequality.ts - The Efron-Stein Variance Bound
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Efron-Stein bounds the variance of a function of independent random
 * variables by how much the function can move when one variable is resampled.
 * For each variable it measures the squared deviation of the function from its
 * conditional mean given all the others, then sums those contributions. For an
 * additive function the bound is exact; interactions make it strictly loose.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * 2^n) for n binary variables
 *   Space: O(2^n) to hold the function values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show group conditional means for the current variable.
 *   - Bars then show the accumulated per-variable terms.
 *   - The final frame compares the exact variance with the bound.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(values: number[], active: number, prefix: string): VisualEntity[] {
    return values.map((value, index) => ({
        id: `${prefix}-${index}`,
        type: "bar" as const,
        label: `${prefix}${index}=${value.toFixed(4)}`,
        value,
        state: (index === active ? "highlight" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** The Efron-Stein generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; interaction?: boolean } | null) ?? {};
    const n = Math.max(1, Math.min(8, typeof task.n === "number" ? Math.floor(task.n) : 4));
    const interaction = task.interaction ?? true;
    const total = 2 ** n;

    const bitsOf = (assignment: number): number[] => {
        const bits: number[] = [];
        for (let i = 0; i < n; i += 1) {
            bits.push((assignment >> i) & 1);
        }
        return bits;
    };
    const valueOf = (bits: number[]): number => {
        let sum = 0;
        for (const bit of bits) {
            sum += bit;
        }
        if (interaction && bits.length >= 2) {
            sum += (bits[0] ?? 0) * (bits[1] ?? 0);
        }
        return sum;
    };

    const values = new Array<number>(total).fill(0);
    for (let assignment = 0; assignment < total; assignment += 1) {
        values[assignment] = valueOf(bitsOf(assignment));
    }

    let step = 0;
    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Enumerated all ${total} assignments of ${n} independent binary variables.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { phase: "enumerate", n, interaction, total },
    };
    step += 1;

    const mean = values.reduce((sum, value) => sum + value, 0) / total;
    const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / total;
    yield {
        stepNumber: step,
        entities: makeBars([mean, variance], 1, "stat"),
        edges: [],
        description: `The function has mean ${mean.toFixed(4)} and exact variance ${variance.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { phase: "moments", mean: Number(mean.toFixed(6)), variance: Number(variance.toFixed(6)) },
    };
    step += 1;

    const terms: number[] = [];
    for (let i = 0; i < n; i += 1) {
        const groupCount = 2 ** (n - 1);
        const sums = new Array<number>(groupCount).fill(0);
        const counts = new Array<number>(groupCount).fill(0);
        const groupOf = new Array<number>(total).fill(0);
        for (let assignment = 0; assignment < total; assignment += 1) {
            const raw = assignment & ~(1 << i);
            // Drop bit i so the group index is dense in 0..2^(n-1)-1;
            // otherwise sparse writes leave holes in the arrays.
            const group = (raw & ((1 << i) - 1)) | ((raw >> (i + 1)) << i);
            groupOf[assignment] = group;
            sums[group] = (sums[group] ?? 0) + (values[assignment] ?? 0);
            counts[group] = (counts[group] ?? 0) + 1;
        }
        const groupMeans = sums.map((sum, group) => (counts[group] ? sum / (counts[group] ?? 1) : 0));

        yield {
            stepNumber: step,
            entities: makeBars(groupMeans, -1, "group"),
            edges: [],
            description: `Variable ${i}: assignments split into ${groupCount} groups that agree on the other ${n - 1} variables.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { phase: "group", variable: i, groupCount },
        };
        step += 1;

        let widest = 0;
        let widestSpread = -1;
        for (let group = 0; group < groupCount; group += 1) {
            const members = groupOf.map((value, assignment) => (value === group ? assignment : -1)).filter((a) => a >= 0);
            const spread = Math.abs((values[members[0] ?? 0] ?? 0) - (values[members[1] ?? 0] ?? 0));
            if (spread > widestSpread) {
                widestSpread = spread;
                widest = group;
            }
        }
        yield {
            stepNumber: step,
            entities: makeBars(groupMeans, widest, "group"),
            edges: [],
            description: `Variable ${i}: conditional mean of each group; group ${widest} has the widest spread ${widestSpread.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                phase: "conditional",
                variable: i,
                groupMeans: groupMeans.map((value) => Number(value.toFixed(6))),
                widest,
            },
        };
        step += 1;

        let term = 0;
        for (let assignment = 0; assignment < total; assignment += 1) {
            const diff = (values[assignment] ?? 0) - (groupMeans[groupOf[assignment] ?? 0] ?? 0);
            term += diff * diff;
        }
        term /= total;
        terms.push(term);
        yield {
            stepNumber: step,
            entities: makeBars(terms, terms.length - 1, "term"),
            edges: [],
            description: `Variable ${i} contributes ${term.toFixed(4)} to the bound; running total ${terms.reduce((sum, value) => sum + value, 0).toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { phase: "term", variable: i, term: Number(term.toFixed(6)), terms: terms.map((value) => Number(value.toFixed(6))) },
        };
        step += 1;
    }

    const bound = terms.reduce((sum, value) => sum + value, 0);
    yield {
        stepNumber: step,
        entities: makeBars([...terms, bound], terms.length, "term"),
        edges: [],
        description: `Summed the ${n} contributions to obtain the Efron-Stein bound ${bound.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { phase: "bound", bound: Number(bound.toFixed(6)), terms: terms.map((value) => Number(value.toFixed(6))) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([variance, bound], 1, "compare"),
        edges: [],
        description: `Finished: exact variance ${variance.toFixed(4)} is ${bound >= variance ? "at most" : "above"} the bound ${bound.toFixed(4)}${interaction ? " with the interaction term" : " and the additive function makes them equal"}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            phase: "done",
            n,
            interaction,
            variance: Number(variance.toFixed(6)),
            bound: Number(bound.toFixed(6)),
            terms: terms.map((value) => Number(value.toFixed(6))),
        },
    };
}

/** The Efron-Stein inequality module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If a function barely changes when you reshuffle one input, that input cannot contribute much to the function's variability. If it swings wildly, it contributes a lot. Efron-Stein adds up those per-input swings, measured against the best guess you could make with the other inputs fixed. Interactions make the swings overlap, which is why the sum can overshoot the true variance.",
        invariants: [
            "Each term is an average of squared deviations from a conditional mean, so it is nonnegative.",
            "For an additive function every term equals the variance of its own component and the sum is exact.",
            "The bound is always at least the exact variance.",
        ],
        correctness:
            "The Efron-Stein inequality follows from the ANOVA decomposition of a function of independent variables: the total variance is the sum of the variances of the orthogonal components, and each term E[(f - E[f | X_-i])^2] is the variance of the component that depends on X_i. Each such term therefore captures one component's variance plus the variance of every interaction involving X_i, and interactions are counted at least once. Summing over i covers all components, giving Var(f) <= sum of terms, with equality exactly when there are no interactions.",
        complexityRationale:
            "Enumerating 2^n assignments and evaluating f costs O(n 2^n) for the values alone. Each variable then scans all assignments to build groups and terms, adding another O(n 2^n). The function value table needs O(2^n) space.",
        uses: [
            "Bounding the variance of complex estimators before proving concentration",
            "Deciding which input a randomized algorithm is most sensitive to",
            "A building block for McDiarmid-style concentration arguments",
        ],
        references: [
            "B. Efron and C. Stein, The Jackknife Estimate of Variance, Annals of Statistics, 1981",
            "S. Boucheron, G. Lugosi, and P. Massart, Concentration Inequalities, 2013",
        ],
        workedExample:
            "Let n = 2 with binary inputs and f = x1 + x2. The values are 0, 1, 1, 2, so the mean is 1 and the variance is 0.5. Fixing x2, f changes by at most one as x1 flips, and the average squared change is 0.25 for each variable. The two terms sum to 0.5, exactly the variance. Adding x1 x2 raises the variance but the terms grow even faster, so the bound stays above it.",
    },
    id: "efron-stein-inequality",
    name: "Efron-Stein Inequality",
    category: "statistics-probability",
    complexity: { time: "O(n * 2^n)", space: "O(2^n)" },
    defaultInput: { n: 4, interaction: true },
    visualType: "array",
    run,
    pseudocode: [
        "enumerate every assignment of the n independent binary variables",
        "compute the mean and variance of f over all assignments",
        "for each variable i group assignments that agree off i",
        "compute the conditional mean of f within each group",
        "add the group-weighted squared deviation to the term for i",
        "sum the terms to obtain the Efron-Stein bound",
        "done: compare the bound with the exact variance",
    ],
};

export default module;
