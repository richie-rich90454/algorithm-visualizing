/**
 * manova-wilks-lambda.ts - One-Way MANOVA with Wilks' Lambda
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * MANOVA tests whether several groups differ on a vector of outcomes at once.
 * It splits the total scatter into a within-group matrix E and a between-group
 * matrix H. Wilks' lambda is the ratio of the within determinant to the total
 * determinant; small values mean the group means explain most of the scatter.
 * A chi-square approximation turns lambda into a test statistic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N * p^2 + p^3) for N observations in p dimensions
 *   Space: O(p^2) for the scatter matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Bars show the entries of E, then H, then lambda itself.
 *   - The matrix being accumulated is highlighted.
 *   - Meta records group means, the grand mean, both scatter matrices, the
 *     determinants, lambda, and the chi-square approximation.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface ManovaInput {
    groups?: number[][][];
}

const DEFAULT_GROUPS: number[][][] = [
    [
        [1, 2],
        [1.4, 2.2],
        [0.8, 1.7],
        [1.2, 2.4],
    ],
    [
        [5, 4],
        [5.5, 4.2],
        [4.6, 3.7],
        [5.2, 4.5],
    ],
    [
        [9, 1],
        [9.5, 1.2],
        [8.6, 0.8],
        [9.2, 1.4],
    ],
];

function meanVector(vectors: number[][]): number[] {
    if (vectors.length === 0) {
        return [];
    }
    const dims = vectors[0]?.length ?? 0;
    return Array.from({ length: dims }, (_dim, d) => vectors.reduce((total, vector) => total + (vector[d] ?? 0), 0) / vectors.length);
}

function zeroMatrix(size: number): number[][] {
    return Array.from({ length: size }, () => new Array<number>(size).fill(0));
}

function determinant(matrix: number[][]): number {
    const size = matrix.length;
    const work = matrix.map((row) => row.slice());
    let result = 1;
    for (let i = 0; i < size; i += 1) {
        let pivot = i;
        for (let r = i + 1; r < size; r += 1) {
            if (Math.abs(work[r]?.[i] ?? 0) > Math.abs(work[pivot]?.[i] ?? 0)) {
                pivot = r;
            }
        }
        const pivotValue = work[pivot]?.[i] ?? 0;
        if (Math.abs(pivotValue) < 1e-12) {
            return 0;
        }
        if (pivot !== i) {
            const temporary = work[i]!;
            work[i] = work[pivot]!;
            work[pivot] = temporary;
            result = -result;
        }
        result *= work[i]?.[i] ?? 0;
        for (let r = i + 1; r < size; r += 1) {
            const factor = (work[r]?.[i] ?? 0) / (work[i]?.[i] ?? 1);
            for (let c = i; c < size; c += 1) {
                work[r]![c] = (work[r]?.[c] ?? 0) - factor * (work[i]?.[c] ?? 0);
            }
        }
    }
    return result;
}

function makeBars(E: number[][], H: number[][], lambda: number, activeRole: string, done: boolean): VisualEntity[] {
    const entries: Array<{ value: number; label: string; role: string }> = [];
    E.forEach((row, i) => row.forEach((value, j) => entries.push({ value, label: `E${i}${j}`, role: "within" })));
    H.forEach((row, i) => row.forEach((value, j) => entries.push({ value, label: `H${i}${j}`, role: "between" })));
    entries.push({ value: lambda, label: "lambda", role: "lambda" });
    return entries.map((entry, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${entry.label}=${entry.value.toFixed(4)}`,
        value: entry.value,
        state: done ? "sorted" : entry.role === activeRole ? "highlight" : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, role: entry.role },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ManovaInput | null) ?? {};
    const rawGroups = Array.isArray(task.groups) && task.groups.length > 0 ? task.groups : DEFAULT_GROUPS;
    const groups: number[][][] = rawGroups.map((group) => group.map((observation) => observation.map((value) => Number(value) || 0)));
    const k = groups.length;
    const dimensions = groups[0]?.[0]?.length ?? 0;
    const all = groups.flat();
    const N = all.length;
    const grand = meanVector(all);
    const groupMeans = groups.map((group) => meanVector(group));
    const E = zeroMatrix(dimensions);
    const H = zeroMatrix(dimensions);
    let lambda = 1;
    let chiSquare = 0;
    let df = dimensions * (k - 1);
    let step = 0;

    const emit = (line: number, description: string, activeRole: string, done: boolean, extra: Record<string, unknown> = {}): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(E, H, lambda, activeRole, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                groups: k,
                observations: N,
                dimensions,
                grand: [...grand],
                groupMeans: groupMeans.map((vector) => [...vector]),
                E: E.flat(),
                H: H.flat(),
                lambda,
                chiSquare,
                df,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `One-way MANOVA over ${k} groups, ${N} observations, and ${dimensions} dimensions.`, "mean", false);

    for (let g = 0; g < groups.length; g += 1) {
        const group = groups[g]!;
        const groupMean = groupMeans[g] ?? [];
        yield emit(1, `Group ${g + 1} has ${group.length} observations with mean ${groupMean.map((value) => value.toFixed(3)).join(", ")}.`, "within", false, { group: g });
        for (const observation of group) {
            for (let i = 0; i < dimensions; i += 1) {
                for (let j = 0; j < dimensions; j += 1) {
                    E[i]![j] = (E[i]?.[j] ?? 0) + ((observation[i] ?? 0) - (groupMean[i] ?? 0)) * ((observation[j] ?? 0) - (groupMean[j] ?? 0));
                }
            }
        }
        yield emit(2, `Added group ${g + 1} to the within-group scatter E.`, "within", false, { group: g });
        for (let i = 0; i < dimensions; i += 1) {
            for (let j = 0; j < dimensions; j += 1) {
                H[i]![j] = (H[i]?.[j] ?? 0) + group.length * ((groupMean[i] ?? 0) - (grand[i] ?? 0)) * ((groupMean[j] ?? 0) - (grand[j] ?? 0));
            }
        }
        yield emit(3, `Added group ${g + 1} to the between-group scatter H.`, "between", false, { group: g });
    }

    const total = E.map((row, i) => row.map((value, j) => value + (H[i]?.[j] ?? 0)));
    const detE = determinant(E);
    const detTotal = determinant(total);
    yield emit(4, `Determinants: det(E) = ${detE.toExponential(4)}, det(E + H) = ${detTotal.toExponential(4)}.`, "lambda", false, { detE, detTotal });

    lambda = detTotal !== 0 ? Math.max(0, detE / detTotal) : 0;
    yield emit(5, `Wilks' lambda is ${lambda.toFixed(6)}.`, "lambda", false);

    chiSquare = lambda > 0 ? Math.max(0, -(N - 1 - (dimensions + k) / 2) * Math.log(lambda)) : 0;
    df = dimensions * (k - 1);
    yield emit(6, `Chi-square approximation is ${chiSquare.toFixed(4)} with ${df} degrees of freedom.`, "lambda", false);

    yield emit(7, `Done: lambda ${lambda.toFixed(6)} summarizes separation across ${dimensions} dimensions.`, "lambda", true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An ANOVA asks whether group means differ on one number. MANOVA asks the same question for a whole vector of measurements, such as height and weight together, while respecting how the variables correlate. It compares the scatter left inside groups with the scatter explained between groups. Wilks' lambda is the share of total scatter not explained by the groups, so a lambda near zero means the groups separate cleanly and a lambda near one means they overlap.",
        invariants: [
            "E is symmetric positive semidefinite and H is symmetric positive semidefinite.",
            "E + H equals the total scatter of all observations about the grand mean.",
            "Wilks' lambda lies between zero and one whenever the determinants are nonnegative.",
            "Adding a group contributes exactly its own within scatter to E and its sample-size-weighted mean deviation to H.",
        ],
        correctness:
            "The total scatter decomposition sum (x - grand)(x - grand)^T = E + H follows by adding and subtracting each group mean. Wilks' lambda is the likelihood-ratio statistic for testing equality of multivariate normal group means with a common covariance, since det(E)/det(E+H) is the ratio of the maximized residual determinants under the null and alternative. The chi-square approximation uses the asymptotic distribution of -log lambda with p times k - 1 degrees of freedom.",
        complexityRationale:
            "Each observation updates a p by p outer product, O(N p^2) in total. Computing two determinants with Gaussian elimination costs O(p^3), and the scatter matrices occupy O(p^2) space.",
        uses: [
            "Comparing treatment groups on several correlated outcomes at once",
            "Quality control where a part is measured on multiple dimensions",
            "Neuroscience studies comparing brain measurements across conditions",
        ],
        references: [
            "Wilks, Certain Generalizations in the Analysis of Variance, Biometrika 1932",
            "Rencher and Christensen, Methods of Multivariate Analysis, Wiley 2012",
        ],
        workedExample:
            "Three groups in two dimensions. If each group is a tight cloud and the clouds sit far apart, E is small relative to H, the determinant of E + H is much larger than that of E, and lambda is close to zero. If the clouds overlap completely, H is nearly zero, E + H is nearly E, and lambda is close to one.",
    },
    id: "manova-wilks-lambda",
    name: "MANOVA (Wilks' Lambda)",
    category: "statistics-probability",
    complexity: { time: "O(N * p^2 + p^3)", space: "O(p^2)" },
    defaultInput: { groups: DEFAULT_GROUPS },
    visualType: "array",
    run,
    pseudocode: [
        "compute the grand mean and each group mean",
        "for each group g and observation x",
        "accumulate within scatter E += (x - mean_g)(x - mean_g)^T",
        "accumulate between scatter H += n_g (mean_g - grand)(mean_g - grand)^T",
        "compute the determinants of E and of E + H",
        "Wilks lambda = det(E) / det(E + H)",
        "chi-square = -(N - 1 - (p + k)/2) ln lambda with p(k - 1) degrees of freedom",
        "done: report lambda and the approximate statistic",
    ],
};

export default module;
