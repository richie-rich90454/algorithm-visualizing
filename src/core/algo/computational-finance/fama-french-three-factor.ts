/**
 * fama-french-three-factor.ts - Fama-French Three-Factor Regression
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Explains an asset's excess return with three common factors: the market
 * excess return, a size factor (small minus big, SMB), and a value factor
 * (high minus low book-to-market, HML):
 *
 *   r = alpha + b_mkt * mkt + b_smb * smb + b_hml * hml + e
 *
 * The coefficients are the ordinary least squares solution of the normal
 * equations XtX beta = Xty, where each row of X is [1, mkt, smb, hml]. The
 * intercept alpha is the average return unexplained by the factors, and each
 * beta is the asset's exposure to that factor. R^2 reports the share of the
 * return variance the three factors explain.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * p^2 + p^3) for T observations and p = 4 parameters
 *   Space: O(T + p^2) for the data, the normal equations, and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is the augmented matrix [XtX | Xty], four rows by five columns.
 *   - The pivot row is YELLOW (comparing); the pivot column is PINK
 *     (highlight); rows already reduced are BLUE (visited).
 *   - meta carries the observations, the normal equations, the coefficients,
 *     the residual sum of squares, and R^2.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Observation {
    mkt: number;
    smb: number;
    hml: number;
    r: number;
}

interface Task {
    observations?: Observation[];
}

const DEFAULT_OBSERVATIONS: Observation[] = [
    { mkt: 0.02, smb: 0.01, hml: -0.01, r: 0.031 },
    { mkt: -0.01, smb: 0.02, hml: 0.0, r: -0.003 },
    { mkt: 0.03, smb: -0.01, hml: 0.02, r: 0.052 },
    { mkt: 0.0, smb: 0.03, hml: 0.01, r: 0.017 },
    { mkt: -0.02, smb: 0.0, hml: -0.02, r: -0.036 },
    { mkt: 0.01, smb: 0.01, hml: 0.03, r: 0.041 },
    { mkt: 0.04, smb: -0.02, hml: 0.0, r: 0.046 },
    { mkt: -0.03, smb: 0.01, hml: 0.01, r: -0.041 },
];

const PARAMETERS = 4;

function normalize(input: unknown): Observation[] {
    const task = (input as Task | null) ?? {};
    const raw = Array.isArray(task.observations) ? task.observations : [];
    const observations: Observation[] = [];
    for (const entry of raw) {
        if (!entry || typeof entry !== "object") continue;
        const row = entry as { mkt?: unknown; smb?: unknown; hml?: unknown; r?: unknown };
        const values = [row.mkt, row.smb, row.hml, row.r].map(Number);
        if (!values.every((value) => Number.isFinite(value))) continue;
        observations.push({ mkt: values[0]!, smb: values[1]!, hml: values[2]!, r: values[3]! });
        if (observations.length >= 12) break;
    }
    return observations.length >= 2 ? observations : DEFAULT_OBSERVATIONS.map((row) => ({ ...row }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const observations = normalize(input);
    const xtx: number[][] = Array.from({ length: PARAMETERS }, () => new Array<number>(PARAMETERS).fill(0));
    const xty = new Array<number>(PARAMETERS).fill(0);
    const beta = new Array<number>(PARAMETERS).fill(0);
    const solved = new Array<boolean>(PARAMETERS).fill(false);
    const matrix: number[][] = Array.from({ length: PARAMETERS }, () => new Array<number>(PARAMETERS + 1).fill(0));

    let step = 0;
    let activeRow = -1;
    let activeCol = -1;
    let phase = "accumulate";

    const snap = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < PARAMETERS; row += 1) {
            for (let col = 0; col <= PARAMETERS; col += 1) {
                const source = phase === "accumulate" ? (col < PARAMETERS ? xtx[row]![col]! : xty[row]!) : matrix[row]![col]!;
                let state: EntityState = "idle";
                if (row === activeRow) state = "comparing";
                else if (col === activeCol) state = "highlight";
                else if (phase === "solve" && row < activeCol) state = "visited";
                entities.push({
                    id: `m-${row}-${col}`,
                    type: "cell",
                    label: Number(source.toFixed(6)).toString(),
                    value: Number(source.toFixed(6)),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, augmented: col === PARAMETERS },
                });
            }
        }
        const predictions = observations.map(
            (row) => beta[0]! + beta[1]! * row.mkt + beta[2]! * row.smb + beta[3]! * row.hml,
        );
        const mean = observations.reduce((sum, row) => sum + row.r, 0) / observations.length;
        const sse = observations.reduce((sum, row, index) => sum + (row.r - predictions[index]!) ** 2, 0);
        const sst = observations.reduce((sum, row) => sum + (row.r - mean) ** 2, 0);
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: PARAMETERS,
                cols: PARAMETERS + 1,
                phase,
                activeRow,
                activeCol,
                observations: observations.map((row) => [row.mkt, row.smb, row.hml, row.r]),
                xtx: xtx.map((row) => [...row]),
                xty: [...xty],
                beta: beta.map((value) => Number(value.toFixed(9))),
                alpha: Number((beta[0] ?? 0).toFixed(9)),
                loadings: beta.slice(1).map((value) => Number(value.toFixed(9))),
                sse: Number(sse.toFixed(9)),
                sst: Number(sst.toFixed(9)),
                r2: Number((sst > 0 ? 1 - sse / sst : 1).toFixed(9)),
                singular: solved.filter((value) => !value).length > 0 && phase === "done",
                ...extra,
            },
        };
    };

    yield snap(
        `Read ${observations.length} observation(s) of r, mkt, smb, hml; the model has ${PARAMETERS} parameters.`,
        0,
    );

    for (let index = 0; index < observations.length; index += 1) {
        const row = observations[index]!;
        activeRow = index % PARAMETERS;
        const x = [1, row.mkt, row.smb, row.hml];
        yield snap(
            `Observation ${index}: x = [1, ${row.mkt}, ${row.smb}, ${row.hml}] with return ${row.r}.`,
            1,
            { observation: index },
        );
        for (let i = 0; i < PARAMETERS; i += 1) {
            for (let j = 0; j < PARAMETERS; j += 1) xtx[i]![j]! += x[i]! * x[j]!;
            xty[i]! += x[i]! * row.r;
        }
        yield snap(`Add x x^T to XtX and x r to Xty; the running sums use ${index + 1} row(s).`, 2, {
            observation: index,
        });
    }

    activeRow = -1;
    phase = "solve";
    for (let row = 0; row < PARAMETERS; row += 1) {
        for (let col = 0; col < PARAMETERS; col += 1) matrix[row]![col] = xtx[row]![col]!;
        matrix[row]![PARAMETERS] = xty[row]!;
    }
    yield snap("Form the augmented matrix [XtX | Xty] and start Gauss-Jordan elimination.", 3);

    for (let col = 0; col < PARAMETERS; col += 1) {
        activeCol = col;
        let pivot = col;
        for (let row = col + 1; row < PARAMETERS; row += 1) {
            if (Math.abs(matrix[row]![col]!) > Math.abs(matrix[pivot]![col]!)) pivot = row;
        }
        if (pivot !== col) {
            const temporary = matrix[col]!;
            matrix[col] = matrix[pivot]!;
            matrix[pivot] = temporary;
        }
        const value = matrix[col]![col]!;
        if (Math.abs(value) < 1e-12) {
            activeRow = col;
            yield snap(`Column ${col} is singular: no usable pivot, so this coefficient stays zero.`, 4, {
                pivot: col,
                pivotValue: value,
            });
            continue;
        }
        activeRow = col;
        for (let j = col; j <= PARAMETERS; j += 1) matrix[col]![j]! /= value;
        yield snap(
            `Column ${col}: pivot row ${col} with value ${value.toFixed(6)}; normalize it to a leading one.`,
            4,
            { pivot: col, pivotValue: value },
        );

        for (let row = 0; row < PARAMETERS; row += 1) {
            if (row === col) continue;
            const factor = matrix[row]![col]!;
            activeRow = row;
            for (let j = col; j <= PARAMETERS; j += 1) matrix[row]![j]! -= factor * matrix[col]![j]!;
            yield snap(
                `Eliminate column ${col} from row ${row} with factor ${factor.toFixed(6)}.`,
                5,
                { pivot: col, row: row, factor: Number(factor.toFixed(6)) },
            );
        }
        solved[col] = true;
    }

    for (let index = 0; index < PARAMETERS; index += 1) beta[index] = solved[index] ? matrix[index]![PARAMETERS]! : 0;
    activeRow = -1;
    activeCol = -1;
    phase = "coefficients";
    yield snap(
        `Coefficients: alpha ${beta[0]!.toFixed(6)}, market ${beta[1]!.toFixed(6)}, SMB ${beta[2]!.toFixed(6)}, HML ${beta[3]!.toFixed(6)}.`,
        6,
    );

    const predictions = observations.map(
        (row) => beta[0]! + beta[1]! * row.mkt + beta[2]! * row.smb + beta[3]! * row.hml,
    );
    const mean = observations.reduce((sum, row) => sum + row.r, 0) / observations.length;
    const sse = observations.reduce((sum, row, index) => sum + (row.r - predictions[index]!) ** 2, 0);
    const sst = observations.reduce((sum, row) => sum + (row.r - mean) ** 2, 0);
    const r2 = sst > 0 ? 1 - sse / sst : 1;
    yield snap(`SSE ${sse.toFixed(9)}, SST ${sst.toFixed(9)}, R^2 = 1 - SSE / SST = ${r2.toFixed(6)}.`, 7);

    phase = "done";
    yield snap(`Done: three factors explain ${(r2 * 100).toFixed(2)}% of the return variance.`, 8, {
        r2: Number(r2.toFixed(9)),
    });
}

const module: AlgorithmModule = {
    id: "fama-french-three-factor",
    name: "Fama-French Three-Factor Model",
    category: "computational-finance",
    complexity: { time: "O(T · p^2 + p^3)", space: "O(T + p^2)" },
    defaultInput: { observations: DEFAULT_OBSERVATIONS },
    visualType: "grid",
    run,
    pseudocode: [
        "input: excess returns r and factors mkt, smb, hml",
        "for each observation, form the row x = [1, mkt, smb, hml]",
        "accumulate XtX <- XtX + x x^T and Xty <- Xty + x r",
        "solve XtX beta = Xty by Gauss-Jordan elimination",
        "for each column c, swap in the largest pivot and normalize the row",
        "eliminate column c from every other row",
        "read alpha, b_mkt, b_smb, b_hml from beta",
        "compute SSE and SST, then R^2 = 1 - SSE / SST",
        "done: report the coefficients and R^2",
    ],
    education: {
        intuition:
            "A stock's return moves with the whole market, but it also tilts toward small companies or toward cheap ones. The three-factor model measures all three tilts at once by fitting a plane through the return data: each slope says how much the asset moves when that factor moves, holding the others fixed. The intercept is what is left over, and the fit quality tells you whether these three forces are enough.",
        invariants: [
            "The coefficients solve the normal equations: every column of X is orthogonal to the residual.",
            "The residual sum of squares is minimized over all coefficient vectors.",
            "R^2 lies between 0 and 1 for data with nonzero variance.",
            "The intercept absorbs the sample mean, so the residuals sum to zero.",
        ],
        correctness:
            "The least squares objective is a convex quadratic in beta, so its unique minimizer solves the gradient equation XtX beta = Xty. Gauss-Jordan elimination with partial pivoting transforms the augmented system into reduced row echelon form, whose last column is that solution whenever the pivots are nonzero; a zero pivot means a dependent column, and the corresponding coefficient is not identified. R^2 is a ratio of sums of squares, so it is invariant to how beta was found: the test recomputes it and the orthogonality condition directly from the reported coefficients.",
        complexityRationale:
            "Each of the T observations updates p^2 entries of XtX and p of Xty, and elimination on a p by p+1 matrix costs p^3. With p fixed at four this is linear in the number of observations. Storing the data and the normal equations needs O(T + p^2), and each frame copies that state.",
        uses: [
            "Performance attribution of equity portfolios",
            "Estimating cost of capital and expected returns",
            "Style analysis of mutual funds and factor ETFs",
            "Risk decomposition into market, size, and value exposures",
        ],
        references: [
            "E. Fama and K. French, Common Risk Factors in the Returns on Stocks and Bonds, Journal of Financial Economics, 1993",
            "E. Fama and K. French, The Cross-Section of Expected Stock Returns, Journal of Finance, 1992",
            "J. Cochrane, Asset Pricing, Chapter 12",
            "G. Strang, Introduction to Linear Algebra, least squares chapter",
        ],
        workedExample:
            "Suppose every return is exactly 0.01 + 1.2 mkt - 0.5 smb + 0.8 hml. Solving the normal equations recovers alpha = 0.01 and loadings 1.2, -0.5, 0.8, and the residual is zero so R^2 = 1. With noisy data the loadings shift a little and R^2 drops below one, but the normal equations still hold exactly.",
    },
};

export default module;
