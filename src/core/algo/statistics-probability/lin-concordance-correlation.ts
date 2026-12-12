/**
 * lin-concordance-correlation.ts - Lin's Concordance Correlation Coefficient
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pearson's correlation measures how closely two variables follow a line, but
 * it is blind to any shift or scaling: a measurement that is always twice the
 * truth still correlates perfectly. Lin's concordance correlation coefficient
 * (CCC) measures agreement with the 45-degree identity line instead. It is
 * 2 * cov(X, Y) / (var(X) + var(Y) + (mean(X) - mean(Y))^2). The numerator
 * rewards covariance and the denominator penalizes both spread and any gap
 * between the means, so CCC is 1 only for perfect agreement.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n paired observations
 *   Space: O(n) for the drawn points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Each pair is a point at (x, y); the latest pair is highlighted.
 *   - meta records the running means, variances, covariance, and CCC.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface CccInput {
    xs?: number[];
    ys?: number[];
}

const DEFAULT_XS = [1, 2, 3, 4, 5, 6];
const DEFAULT_YS = [1.1, 1.9, 3.2, 3.8, 5.1, 5.9];

/** Scatter points for the pairs seen so far. */
function makePoints(xs: number[], ys: number[], active: number): {
    entities: VisualEntity[];
    edges: VisualEdge[];
} {
    const entities: VisualEntity[] = xs.map((x, index) => ({
        id: `pt-${index}`,
        type: "node" as const,
        label: `(${x}, ${ys[index] ?? 0})`,
        value: [x, ys[index] ?? 0],
        state: (index === active ? "active" : "visited") as EntityState,
        x,
        y: ys[index] ?? 0,
        width: 0,
        height: 0,
        metadata: { index, x, y: ys[index] ?? 0 },
    }));
    const edges: VisualEdge[] = [];
    for (let index = 1; index < xs.length; index += 1) {
        edges.push({
            id: `link-${index}`,
            sourceId: `pt-${index - 1}`,
            targetId: `pt-${index}`,
            label: "",
            state: "idle",
            directed: false,
        });
    }
    return { entities, edges };
}

/** The concordance correlation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CccInput | null) ?? {};
    const xsRaw = Array.isArray(task.xs) ? task.xs : DEFAULT_XS;
    const ysRaw = Array.isArray(task.ys) ? task.ys : DEFAULT_YS;
    const n = Math.min(xsRaw.length, ysRaw.length);
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < n; i += 1) {
        const x = Number(xsRaw[i]);
        const y = Number(ysRaw[i]);
        if (Number.isFinite(x) && Number.isFinite(y)) {
            xs.push(x);
            ys.push(y);
        }
    }

    let count = 0;
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    let step = 0;

    const stats = (): { meanX: number; meanY: number; varX: number; varY: number; cov: number; ccc: number } => {
        if (count === 0) {
            return { meanX: 0, meanY: 0, varX: 0, varY: 0, cov: 0, ccc: 0 };
        }
        const meanX = sx / count;
        const meanY = sy / count;
        const varX = Math.max(0, sxx / count - meanX * meanX);
        const varY = Math.max(0, syy / count - meanY * meanY);
        const cov = sxy / count - meanX * meanY;
        const denominator = varX + varY + (meanX - meanY) * (meanX - meanY);
        const ccc = denominator > 1e-15 ? (2 * cov) / denominator : 0;
        return { meanX, meanY, varX, varY, cov, ccc };
    };

    const emit = (
        line: number,
        description: string,
        active: number,
        extra: Record<string, number> = {},
    ): VisualFrame => {
        const view = makePoints(xs.slice(0, Math.max(count, 0)), ys.slice(0, Math.max(count, 0)), active);
        const s = stats();
        const frame: VisualFrame = {
            stepNumber: step,
            entities: view.entities,
            edges: view.edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: { n: count, ...s, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Concordance correlation over ${xs.length} paired observations, accumulators at zero.`, -1);
    yield emit(1, `Visiting ${xs.length} pairs and updating the running sums.`, -1);

    for (let i = 0; i < xs.length; i += 1) {
        const x = xs[i] ?? 0;
        const y = ys[i] ?? 0;
        count += 1;
        sx += x;
        sy += y;
        sxx += x * x;
        syy += y * y;
        sxy += x * y;
        yield emit(2, `Pair (${x}, ${y}): running CCC ${stats().ccc.toFixed(4)}.`, i, { xi: x, yi: y });
    }

    const final = stats();
    yield emit(3, `Means (${final.meanX.toFixed(4)}, ${final.meanY.toFixed(4)}), variances (${final.varX.toFixed(4)}, ${final.varY.toFixed(4)}), covariance ${final.cov.toFixed(4)}.`, -1);
    yield emit(4, `CCC = 2 * ${final.cov.toFixed(4)} / (${final.varX.toFixed(4)} + ${final.varY.toFixed(4)} + ${(final.meanX - final.meanY).toFixed(4)}^2) = ${final.ccc.toFixed(6)}.`, -1);
    yield emit(5, `Done: concordance correlation coefficient ${final.ccc.toFixed(6)}.`, -1);
}

/** The Lin concordance module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Correlation asks whether two quantities move together, not whether they agree. If one instrument reads exactly twice the other, the correlation is 1 while the readings disagree by a factor of two. Lin's coefficient rescales the covariance by the total spread plus the squared mean gap, so it behaves like a correlation that is penalized for any shift or scale difference from the identity line.",
        invariants: [
            "CCC is symmetric in X and Y.",
            "CCC has the same sign as the covariance and magnitude at most the absolute Pearson correlation.",
            "CCC equals 1 exactly when every pair lies on y = x.",
        ],
        correctness:
            "Write the mean squared deviation of X from Y as E[(X-Y)^2] = var(X) + var(Y) + (mean(X) - mean(Y))^2 - 2 cov(X, Y). The denominator in CCC is exactly the first three terms, so CCC = 1 - E[(X-Y)^2] / (var(X) + var(Y) + (mean(X) - mean(Y))^2). The ratio is nonnegative, hence CCC is at most 1, and it reaches 1 only when X and Y agree almost surely. The running sums reproduce each of these moments exactly in exact arithmetic.",
        complexityRationale:
            "One pass over the pairs accumulates five sums in constant work each, so the time is linear and the only extra memory is the point list used for drawing.",
        uses: [
            "Agreement between two measurement devices or assays",
            "Comparing a model's predictions with observations on the same scale",
            "Reliability studies where a shift or scaling bias matters",
        ],
        references: [
            "Lin, A Concordance Correlation Coefficient to Evaluate Reproducibility, Biometrics, 1989",
            "Lin, Hedayat, Sinha, and Yang, Statistical Methods in Assessing Agreement, Springer, 2002",
        ],
        workedExample:
            "For the pairs (1,1), (2,2), (3,3) the means, variances, and covariance all agree and CCC = 1. For (1,2), (2,4), (3,6) the correlation is 1 but the means differ and CCC is about 0.43, correctly flagging the scale mismatch.",
    },
    id: "lin-concordance-correlation",
    name: "Lin Concordance Correlation",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { xs: DEFAULT_XS, ys: DEFAULT_YS },
    visualType: "point",
    run,
    pseudocode: [
        "initialize n = 0 and the sums of x, y, x^2, y^2, and xy to zero",
        "for each paired observation (xi, yi)",
        "add xi, yi, xi^2, yi^2, and xi*yi to the running sums",
        "compute the means and the population variances and covariance",
        "combine them into CCC = 2*cov / (varX + varY + (meanX - meanY)^2)",
        "done: report the concordance correlation coefficient",
    ],
};

export default module;
