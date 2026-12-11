/**
 * nelson-siegel-yield-curve.ts - Nelson-Siegel Yield Curve
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Fits the Nelson-Siegel factor model to observed yields. Each maturity gets
 * three loadings: a level, a slope that decays with the maturity, and a
 * curvature hump. With the decay fixed, the model is linear in its three
 * factors, so ordinary least squares reduces to a 3 by 3 linear system. The
 * module forms that system, solves it by Gaussian elimination, and reports the
 * factors and the residual sum of squares.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n maturities plus constant 3 by 3 elimination
 *   Space: O(n) for the displayed yields and fitted values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each maturity is a bar whose height is the observed yield.
 *   - The maturity being loaded or fitted is YELLOW; processed bars are GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    maturities?: number[];
    yields?: number[];
    lambda?: number;
}

/** The three Nelson-Siegel loadings at a maturity. */
function loadings(maturity: number, lambda: number): [number, number, number] {
    const scaled = maturity / lambda;
    const decay = Math.exp(-scaled);
    const slope = scaled < 1e-9 ? 1 : (1 - decay) / scaled;
    return [1, slope, slope - decay];
}

/** Solve a 3 by 3 system with partial pivoting; zero rows yield a zero factor. */
function solve3(matrix: number[][], rhs: number[]): number[] {
    const m = matrix.map((row, i) => [row[0] ?? 0, row[1] ?? 0, row[2] ?? 0, rhs[i] ?? 0]);
    for (let col = 0; col < 3; col += 1) {
        let pivot = col;
        for (let r = col + 1; r < 3; r += 1) {
            if (Math.abs(m[r]?.[col] ?? 0) > Math.abs(m[pivot]?.[col] ?? 0)) pivot = r;
        }
        if (Math.abs(m[pivot]?.[col] ?? 0) < 1e-12) continue;
        if (pivot !== col) {
            const tmp = m[col];
            m[col] = m[pivot] as number[];
            m[pivot] = tmp as number[];
        }
        const pv = m[col]?.[col] ?? 0;
        for (let r = col + 1; r < 3; r += 1) {
            const factor = (m[r]?.[col] ?? 0) / pv;
            for (let c = col; c < 4; c += 1) {
                (m[r] as number[])[c] = (m[r]?.[c] ?? 0) - factor * (m[col]?.[c] ?? 0);
            }
        }
    }
    const x = [0, 0, 0];
    for (let r = 2; r >= 0; r -= 1) {
        const pv = m[r]?.[r] ?? 0;
        let sum = m[r]?.[3] ?? 0;
        for (let c = r + 1; c < 3; c += 1) sum -= (m[r]?.[c] ?? 0) * (x[c] ?? 0);
        x[r] = Math.abs(pv) < 1e-12 ? 0 : sum / pv;
    }
    return x;
}

/** One bar per observed yield; processed bars are green, the current one yellow. */
function makeBars(
    yields: number[],
    fitted: number[],
    current: number,
    done: boolean,
): VisualEntity[] {
    return yields.map((value, index) => {
        const state: EntityState =
            done || index < current ? "sorted" : index === current ? "comparing" : "idle";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: value.toFixed(4),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, observed: value, fitted: fitted[index] ?? 0 },
        };
    });
}

/** The Nelson-Siegel generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const maturities =
        Array.isArray(task.maturities) && task.maturities.length >= 3
            ? task.maturities.map((m) => Math.max(0.01, Number(m)))
            : [0.5, 1, 2, 3, 5, 7, 10];
    const yields =
        Array.isArray(task.yields) && task.yields.length === maturities.length
            ? task.yields.map((y) => Number(y))
            : maturities.map(
                  (m) => 0.02 + 0.03 * (1 - Math.exp(-m / 2)) + 0.01 * (m / 2) * Math.exp(-m / 2),
              );
    const lambda = Number.isFinite(task.lambda) ? Math.max(0.05, Number(task.lambda)) : 1.5;
    const n = maturities.length;

    const rows = maturities.map((m) => loadings(m, lambda));
    const normal = [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
    ];
    const rhs = [0, 0, 0];

    let step = 0;
    const fitted: number[] = new Array<number>(n).fill(0);
    const frame = (
        current: number,
        done: boolean,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(yields, fitted, current, done),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            n,
            lambda,
            beta0: 0,
            beta1: 0,
            beta2: 0,
            rss: 0,
            fitted: [...fitted],
            ...extra,
        },
    });

    yield frame(-1, false, `Fitting ${n} observed yields with decay lambda ${lambda}.`, 0);
    step += 1;

    for (let i = 0; i < n; i += 1) {
        const [level, slope, curvature] = rows[i] ?? [1, 1, 0];
        yield frame(
            i,
            false,
            `Maturity ${maturities[i]}: level ${level.toFixed(4)}, slope ${slope.toFixed(4)}, curvature ${curvature.toFixed(4)}.`,
            1,
        );
        step += 1;
    }

    for (let i = 0; i < n; i += 1) {
        const l = rows[i] ?? [1, 1, 0];
        for (let r = 0; r < 3; r += 1) {
            for (let c = 0; c < 3; c += 1) {
                (normal[r] as number[])[c] = (normal[r]?.[c] ?? 0) + (l[r] ?? 0) * (l[c] ?? 0);
            }
            rhs[r] = (rhs[r] ?? 0) + (l[r] ?? 0) * (yields[i] ?? 0);
        }
    }
    yield frame(
        n,
        true,
        `Normal matrix accumulated: [${normal.map((row) => row.map((v) => v.toFixed(4)).join(", ")).join("; ")}].`,
        2,
    );
    step += 1;
    yield frame(
        n,
        true,
        `Right-hand side accumulated: [${rhs.map((v) => v.toFixed(5)).join(", ")}].`,
        3,
    );
    step += 1;

    const beta = solve3(normal, rhs);
    yield frame(
        n,
        true,
        `Solved factors: level ${beta[0]?.toFixed(6)}, slope ${beta[1]?.toFixed(6)}, curvature ${beta[2]?.toFixed(6)}.`,
        4,
    );
    step += 1;

    let rss = 0;
    for (let i = 0; i < n; i += 1) {
        const l = rows[i] ?? [1, 1, 0];
        const value =
            (beta[0] ?? 0) * (l[0] ?? 0) +
            (beta[1] ?? 0) * (l[1] ?? 0) +
            (beta[2] ?? 0) * (l[2] ?? 0);
        fitted[i] = value;
        const residual = (yields[i] ?? 0) - value;
        rss += residual * residual;
        yield frame(
            i + 1,
            false,
            `Maturity ${maturities[i]}: fitted ${value.toFixed(5)}, observed ${(yields[i] ?? 0).toFixed(5)}, residual ${residual.toFixed(5)}.`,
            5,
        );
        step += 1;
    }

    yield frame(n, true, `Residual sum of squares: ${rss.toFixed(8)}.`, 6);
    step += 1;
    yield frame(
        n,
        true,
        `Final: level ${(beta[0] ?? 0).toFixed(6)}, slope ${(beta[1] ?? 0).toFixed(6)}, curvature ${(beta[2] ?? 0).toFixed(6)}, RSS ${rss.toFixed(8)}.`,
        7,
        { beta0: beta[0] ?? 0, beta1: beta[1] ?? 0, beta2: beta[2] ?? 0, rss },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Yield curves tend to have three recognizable shapes: a level that shifts the whole curve, a slope that falls off as maturity grows, and a hump around the middle maturities. Nelson and Siegel wrote those three shapes as fixed functions of maturity multiplied by three unknown factors. Fitting the curve is then just choosing the factors that best match the observed yields, which is a small linear least-squares problem.",
        invariants: [
            "The level loading is one at every maturity.",
            "The slope loading decreases from one at zero maturity toward zero at long maturities.",
            "The fitted yield is a linear combination of the three loadings for any choice of factors.",
        ],
        correctness:
            "Least squares minimizes the sum of squared residuals, whose gradient vanishes exactly when the normal equations A beta = b hold, with A the sum of loading outer products and b the sum of loading times observed yield. Gaussian elimination with partial pivoting solves that system whenever A is nonsingular. Substituting the solution into the loading formula gives the fitted yield, and the residuals reported are the differences between observation and fit.",
        complexityRationale:
            "Each maturity contributes constant work to the loadings and to the normal equations, so building the system is O(n). The elimination is a fixed 3 by 3 operation. Storing the yields, fitted values, and bars is O(n).",
        uses: [
            "Constructing a smooth discount curve from bond or swap quotes",
            "Summarizing a yield curve by level, slope, and curvature factors",
            "Scenario analysis where the three factors are shocked independently",
        ],
        references: [
            "Nelson and Siegel, Parsimonious Modeling of Yield Curves, Journal of Business, 1987",
            "Diebold and Li, Forecasting the Term Structure of Government Bond Yields, Journal of Econometrics, 2006",
            "Golub and Van Loan, Matrix Computations, Gaussian elimination with partial pivoting",
        ],
        workedExample:
            "Three maturities 1, 5, and 10 with yields 3, 4, and 5 percent and lambda 2 produce three loading rows. Accumulating their outer products gives the normal matrix, and solving against the weighted yields returns a level near the long yield, a positive slope, and a small curvature. The fitted values reproduce the three observations closely and the residual sum of squares is small.",
    },
    id: "nelson-siegel-yield-curve",
    name: "Nelson-Siegel Yield Curve",
    category: "computational-finance",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        maturities: [0.5, 1, 2, 3, 5, 7, 10],
        yields: [0.041, 0.042, 0.043, 0.044, 0.046, 0.047, 0.048],
        lambda: 1.5,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read maturities, observed yields, and decay lambda",
        "for each maturity compute level, slope, and curvature loadings",
        "form the 3 by 3 normal matrix A as the sum of loading outer products",
        "form the right-hand side b as the sum of loading times observed yield",
        "solve A beta = b by Gaussian elimination with partial pivoting",
        "for each maturity set the fitted yield to beta0 + beta1 slope + beta2 curvature",
        "accumulate the squared residual between fitted and observed",
        "done: report the three factors, lambda, and the residual sum of squares",
    ],
};

export default module;
