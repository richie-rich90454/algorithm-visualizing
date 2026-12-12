/**
 * hausman-test.ts - Hausman Specification Test for Panel Effects
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For a balanced panel with one regressor, the fixed-effects estimator
 * demeans each entity and uses only within-entity variation, while the
 * random-effects estimator quasi-demeans and also uses between-entity
 * variation. If the entity effect is uncorrelated with the regressor both are
 * consistent, but if it is correlated only the fixed-effects estimator is.
 * Hausman compares the two estimates against the variance of their difference,
 * yielding a chi-squared statistic that rejects the random-effects model when
 * the estimates disagree by more than sampling noise explains.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N) for N = entities * periods observations
 *   Space: O(N) for the copied observations
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per observation; the group being processed is highlighted.
 *   - Meta carries the within, between, quasi-demeaned, and Hausman values.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface HausmanInput {
    x?: number[][];
    y?: number[][];
}

interface Panel {
    x: number[];
    y: number[];
    group: number[];
    entities: number;
    periods: number;
    groupMeanX: number[];
    groupMeanY: number[];
}

/** Flatten a rectangular panel and compute entity means. */
function readPanel(input: HausmanInput): Panel {
    const x =
        Array.isArray(input.x) && input.x.length >= 2
            ? input.x
            : [
                  [1, 2, 1.5, 2.5],
                  [2, 3, 2.5, 3.5],
                  [3, 4, 3.5, 4.5],
              ];
    const y =
        Array.isArray(input.y) && input.y.length === x.length
            ? input.y
            : [
                  [2.1, 4.2, 3.0, 5.1],
                  [3.0, 5.1, 4.0, 6.2],
                  [5.2, 6.1, 6.0, 7.1],
              ];
    const entities = x.length;
    const periods = x[0]?.length ?? 0;
    const flatX: number[] = [];
    const flatY: number[] = [];
    const group: number[] = [];
    const groupMeanX: number[] = [];
    const groupMeanY: number[] = [];
    for (let i = 0; i < entities; i += 1) {
        let sx = 0;
        let sy = 0;
        for (let t = 0; t < periods; t += 1) {
            const xi = x[i]?.[t] ?? 0;
            const yi = y[i]?.[t] ?? 0;
            flatX.push(xi);
            flatY.push(yi);
            group.push(i);
            sx += xi;
            sy += yi;
        }
        groupMeanX.push(sx / periods);
        groupMeanY.push(sy / periods);
    }
    return { x: flatX, y: flatY, group, entities, periods, groupMeanX, groupMeanY };
}

/** Build one bar per observation with the current group highlighted. */
function makeBars(panel: Panel, activeGroup: number): VisualEntity[] {
    return panel.y.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `y${panel.group[index]! + 1},${(index % panel.periods) + 1}=${value.toFixed(2)}`,
        value,
        state: panel.group[index] === activeGroup ? ("highlight" as const) : ("idle" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, group: panel.group[index] ?? 0 },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const panel = readPanel((input as HausmanInput | null) ?? {});
    const { x, y, group, entities, periods, groupMeanX, groupMeanY } = panel;
    const total = x.length;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(panel, -1),
        edges: [],
        description: `Pooled panel with ${entities} entities and ${periods} periods (${total} observations).`,
        codeLineNumber: 0,
        layout: "array",
        meta: { entities, periods, observations: total },
    };
    step += 1;

    let sxxWithin = 0;
    let sxyWithin = 0;
    for (let i = 0; i < entities; i += 1) {
        for (let index = 0; index < total; index += 1) {
            if (group[index] !== i) {
                continue;
            }
            const dx = (x[index] ?? 0) - (groupMeanX[i] ?? 0);
            const dy = (y[index] ?? 0) - (groupMeanY[i] ?? 0);
            sxxWithin += dx * dx;
            sxyWithin += dx * dy;
        }
        yield {
            stepNumber: step,
            entities: makeBars(panel, i),
            edges: [],
            description: `Demean entity ${i + 1}: running within sums Sxx=${sxxWithin.toFixed(4)}, Sxy=${sxyWithin.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { group: i, sxxWithin, sxyWithin },
        };
        step += 1;
    }
    const betaFe = sxxWithin === 0 ? 0 : sxyWithin / sxxWithin;
    yield {
        stepNumber: step,
        entities: makeBars(panel, -1),
        edges: [],
        description: `Fixed-effects slope ${betaFe.toFixed(6)} from the within sums.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { betaFe, sxxWithin, sxyWithin },
    };
    step += 1;

    let sse = 0;
    for (let index = 0; index < total; index += 1) {
        const dx = (x[index] ?? 0) - (groupMeanX[group[index] ?? 0] ?? 0);
        const dy = (y[index] ?? 0) - (groupMeanY[group[index] ?? 0] ?? 0);
        const residual = dy - betaFe * dx;
        sse += residual * residual;
    }
    const sigma2 = total - entities - 1 > 0 ? sse / (total - entities - 1) : 0;
    yield {
        stepNumber: step,
        entities: makeBars(panel, -1),
        edges: [],
        description: `Within residual variance ${sigma2.toFixed(6)} from squared errors divided by ${total - entities - 1} degrees of freedom.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { betaFe, sse, sigma2, degreesOfFreedom: total - entities - 1 },
    };
    step += 1;

    const meanXbar = groupMeanX.reduce((a, b) => a + b, 0) / entities;
    const meanYbar = groupMeanY.reduce((a, b) => a + b, 0) / entities;
    let sxxBetween = 0;
    let sxyBetween = 0;
    for (let i = 0; i < entities; i += 1) {
        sxxBetween += ((groupMeanX[i] ?? 0) - meanXbar) ** 2;
        sxyBetween += ((groupMeanX[i] ?? 0) - meanXbar) * ((groupMeanY[i] ?? 0) - meanYbar);
    }
    const betaBetween = sxxBetween === 0 ? 0 : sxyBetween / sxxBetween;
    let sseBetween = 0;
    for (let i = 0; i < entities; i += 1) {
        const residual =
            (groupMeanY[i] ?? 0) - meanYbar - betaBetween * ((groupMeanX[i] ?? 0) - meanXbar);
        sseBetween += residual * residual;
    }
    const sigma2Between = entities > 2 ? sseBetween / (entities - 2) : 0;
    const sigma2Alpha = Math.max(0, sigma2Between - sigma2 / periods);
    const theta = sigma2 > 0 ? 1 - Math.sqrt(sigma2 / (periods * sigma2Alpha + sigma2)) : 0;
    yield {
        stepNumber: step,
        entities: makeBars(panel, -1),
        edges: [],
        description: `Between variance ${sigma2Between.toFixed(6)}, entity variance ${sigma2Alpha.toFixed(6)}, quasi-demeaning factor ${theta.toFixed(6)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { sigma2Between, sigma2Alpha, theta, betaBetween },
    };
    step += 1;

    let sxxStar = 0;
    let sxyStar = 0;
    for (let index = 0; index < total; index += 1) {
        const i = group[index] ?? 0;
        const xs = (x[index] ?? 0) - theta * (groupMeanX[i] ?? 0);
        const ys = (y[index] ?? 0) - theta * (groupMeanY[i] ?? 0);
        sxxStar += xs * xs;
        sxyStar += xs * ys;
    }
    const betaRe = sxxStar === 0 ? 0 : sxyStar / sxxStar;
    yield {
        stepNumber: step,
        entities: makeBars(panel, -1),
        edges: [],
        description: `Random-effects slope ${betaRe.toFixed(6)} after quasi-demeaning with factor ${theta.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { betaFe, betaRe, theta, sxxStar },
    };
    step += 1;

    const varFe = sxxWithin === 0 ? 0 : sigma2 / sxxWithin;
    const varRe = sxxStar === 0 ? 0 : sigma2 / sxxStar;
    const difference = varFe - varRe;
    const statistic = difference > 1e-15 ? (betaFe - betaRe) ** 2 / difference : 0;
    yield {
        stepNumber: step,
        entities: makeBars(panel, -1),
        edges: [],
        description: `Hausman statistic ${statistic.toFixed(6)} from the squared slope gap over the variance difference.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { betaFe, betaRe, varFe, varRe, difference, statistic },
    };
    step += 1;

    const criticalValue = 3.841;
    const reject = statistic > criticalValue;
    yield {
        stepNumber: step,
        entities: makeBars(panel, -1),
        edges: [],
        description: `Done: H=${statistic.toFixed(4)} versus 5 percent chi-squared one critical value ${criticalValue}; ${reject ? "reject" : "keep"} the random-effects model.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { statistic, criticalValue, reject, betaFe, betaRe, theta },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A panel has two sources of variation: how each entity changes over time and how entities differ from each other. Fixed effects throw away the between-entity part on the assumption that unobserved entity traits may be correlated with the regressor. Random effects keep it, assuming those traits are pure noise. Hausman asks a sharp question: do the two estimates agree? If the entity effect is really uncorrelated, both are consistent and differ only by noise. If it is correlated, only fixed effects is consistent, so a large gap is evidence against random effects.",
        invariants: [
            "Within-entity deviations sum to zero for every entity.",
            "The quasi-demeaning factor theta lies between zero and one.",
            "The random-effects slope interpolates between the between and within slopes as theta moves from one to zero.",
        ],
        correctness:
            "Under the null that the entity effect is uncorrelated with the regressor, both estimators are consistent and their difference converges to zero, while under the alternative only the within estimator is. The difference has asymptotic covariance equal to the fixed-effects covariance minus the random-effects covariance, so the quadratic form with the inverse difference is asymptotically chi-squared with one degree of freedom in this single-regressor panel. A statistic above the critical value therefore indicates that the random-effects assumption is untenable.",
        complexityRationale:
            "Each estimator is a ratio of two sums over the N observations, and the variance components add a pass over the entity means, so the total work is linear in the panel size. The flattened copy of the panel is the only nonconstant storage.",
        uses: [
            "Choosing between fixed and random effects in panel econometrics",
            "Detecting omitted entity-level confounders in longitudinal studies",
            "Model specification checks before fitting a mixed model",
        ],
        references: [
            "Hausman, Specification Tests in Econometrics, Econometrica, 1978",
            "Wooldridge, Econometric Analysis of Cross Section and Panel Data, MIT Press, 2010",
        ],
        workedExample:
            "With three entities whose regressor grows together with their level of the outcome, the within slope is about 0.70 while the quasi-demeaned slope is pulled toward the between slope and reaches about 1.40. The variance of the fixed-effects estimate exceeds the random-effects variance by a small margin, so the squared gap of about 0.49 over that margin gives a statistic near 23, far beyond 3.841, and random effects is rejected in favor of fixed effects.",
    },
    id: "hausman-test",
    name: "Hausman Specification Test",
    category: "statistics-probability",
    complexity: { time: "O(N)", space: "O(N)" },
    defaultInput: {
        x: [
            [1, 2, 1.5, 2.5],
            [2, 3, 2.5, 3.5],
            [3, 4, 3.5, 4.5],
        ],
        y: [
            [1.1, 1.4, 1.45, 1.85],
            [2.9, 4.25, 3.2, 4.55],
            [6.55, 6.9, 7.2, 7.4],
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "pool every observation and note the entity and period structure",
        "demean each entity to get the within estimator",
        "estimate the within residual variance",
        "estimate the between variance and the quasi-demeaning factor",
        "quasi-demean and fit the random-effects estimator",
        "compare the two estimates through their variance difference",
        "done: report the Hausman statistic and the specification decision",
    ],
};

export default module;
