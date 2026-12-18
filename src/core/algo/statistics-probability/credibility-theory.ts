/**
 * credibility-theory.ts - Buhlmann Credibility
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Credibility theory decides how far a group's own experience should be
 * trusted when setting its rate. The Buhlmann estimate is a weighted average of
 * the group mean and the collective mean:
 *
 *     estimate = Z * groupMean + (1 - Z) * collectiveMean,
 *     Z = n / (n + k),   k = EPV / VHM.
 *
 * EPV is the expected process variance within groups (how noisy one group is),
 * and VHM is the variance of hypothetical means between groups (how different
 * the groups really are). A group with many observations or a small k gets a
 * credibility Z near one and keeps its own mean; a small group falls back on
 * the portfolio. The same balance appears in empirical Bayes shrinkage.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(total observations + groups)
 *   Space: O(groups)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per group shows its current credibility estimate; an extra bar
 *     shows the collective mean.
 *   - The group being processed is yellow; finished groups are green.
 *   - meta carries the raw claims and all intermediate quantities.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Group {
    name: string;
    claims: number[];
}

interface GroupSummary {
    name: string;
    n: number;
    mean: number;
    sampleVariance: number;
    z: number;
    estimate: number;
}

/** Mean of an array, or zero when empty. */
function meanOf(values: number[]): number {
    if (values.length === 0) {
        return 0;
    }
    return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Unbiased sample variance, or zero for fewer than two observations. */
function varianceOf(values: number[]): number {
    if (values.length < 2) {
        return 0;
    }
    const mean = meanOf(values);
    const sum = values.reduce((acc, value) => acc + (value - mean) * (value - mean), 0);
    return sum / (values.length - 1);
}

/** Bars for the groups plus the collective mean. */
function makeEntities(
    summaries: GroupSummary[],
    collective: number,
    active: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = summaries.map((summary, index) => {
        let state: EntityState = "idle";
        if (done) {
            state = "sorted";
        } else if (index === active) {
            state = "comparing";
        }
        return {
            id: `group-${index}`,
            type: "bar",
            label: `${summary.name}: ${summary.estimate.toFixed(3)} (Z=${summary.z.toFixed(3)})`,
            value: summary.estimate,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index,
                name: summary.name,
                n: summary.n,
                mean: summary.mean,
                sampleVariance: summary.sampleVariance,
                z: summary.z,
                estimate: summary.estimate,
            },
        };
    });
    entities.push({
        id: "collective",
        type: "bar",
        label: `collective: ${collective.toFixed(3)}`,
        value: collective,
        state: done ? "sorted" : "highlight",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index: -1, name: "collective", mean: collective },
    });
    return entities;
}

/** The credibility generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { groups?: Group[] } | null) ?? {};
    const groups: Group[] =
        Array.isArray(task.groups) && task.groups.length > 0
            ? task.groups.map((group) => ({
                  name: String(group.name ?? "group"),
                  claims: (group.claims ?? []).map((value) => Number(value) || 0),
              }))
            : [
                  { name: "Auto", claims: [3, 5, 4, 6] },
                  { name: "Home", claims: [6, 7, 5, 8] },
                  { name: "Marine", claims: [2, 3, 4, 2] },
                  { name: "Liability", claims: [8, 9, 7, 10] },
              ];

    const summaries: GroupSummary[] = groups.map((group) => ({
        name: group.name,
        n: group.claims.length,
        mean: meanOf(group.claims),
        sampleVariance: varianceOf(group.claims),
        z: 0,
        estimate: meanOf(group.claims),
    }));
    const totalExposure = summaries.reduce((sum, summary) => sum + summary.n, 0);
    const collective =
        totalExposure > 0
            ? summaries.reduce((sum, summary) => sum + summary.n * summary.mean, 0) / totalExposure
            : 0;

    let step = 0;
    const frame = (
        description: string,
        line: number,
        active: number,
        done: boolean,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeEntities(summaries, collective, active, done),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            collective,
            summaries: summaries.map((summary) => ({ ...summary })),
            ...extra,
        },
    });

    yield frame(
        `Read ${groups.length} groups with ${totalExposure} observations in total.`,
        0,
        -1,
        false,
        { claims: groups.map((group) => group.claims.slice()) },
    );
    step += 1;

    yield frame(`Collective mean over all exposure is ${collective.toFixed(4)}.`, 1, -1, false);
    step += 1;

    const degreesOfFreedom = summaries.reduce(
        (sum, summary) => sum + Math.max(0, summary.n - 1),
        0,
    );
    const epv =
        degreesOfFreedom > 0
            ? summaries.reduce(
                  (sum, summary) => sum + Math.max(0, summary.n - 1) * summary.sampleVariance,
                  0,
              ) / degreesOfFreedom
            : 0;
    yield frame(`Expected process variance within groups is ${epv.toFixed(4)}.`, 2, -1, false, {
        epv,
    });
    step += 1;

    const betweenNumerator =
        summaries.reduce((sum, summary) => sum + summary.n * (summary.mean - collective) ** 2, 0) -
        (summaries.length - 1) * epv;
    const betweenDenominator =
        totalExposure -
        summaries.reduce((sum, summary) => sum + summary.n * summary.n, 0) /
            Math.max(1, totalExposure);
    const vhm = betweenDenominator > 0 ? Math.max(0, betweenNumerator / betweenDenominator) : 0;
    yield frame(
        `Variance of hypothetical means between groups is ${vhm.toFixed(4)}.`,
        3,
        -1,
        false,
        { epv, vhm },
    );
    step += 1;

    const k = vhm > 0 ? epv / vhm : Infinity;
    yield frame(
        vhm > 0
            ? `Credibility constant k = EPV / VHM = ${k.toFixed(4)}.`
            : `VHM is zero, so every group is fully credible or fully pooled.`,
        4,
        -1,
        false,
        { epv, vhm, k: Number.isFinite(k) ? k : -1 },
    );
    step += 1;

    for (let index = 0; index < summaries.length; index += 1) {
        const summary = summaries[index];
        if (!summary) {
            continue;
        }
        summary.z = Number.isFinite(k) ? (summary.n > 0 ? summary.n / (summary.n + k) : 0) : 1;
        yield frame(
            `${summary.name}: n = ${summary.n}, so Z = ${summary.z.toFixed(4)}.`,
            5,
            index,
            false,
            { epv, vhm, k: Number.isFinite(k) ? k : -1 },
        );
        step += 1;

        summary.estimate = summary.z * summary.mean + (1 - summary.z) * collective;
        yield frame(
            `${summary.name}: ${summary.z.toFixed(3)} * ${summary.mean.toFixed(3)} + ${(1 - summary.z).toFixed(3)} * ${collective.toFixed(3)} = ${summary.estimate.toFixed(4)}.`,
            6,
            index,
            false,
            { epv, vhm, k: Number.isFinite(k) ? k : -1 },
        );
        step += 1;
    }

    yield frame(
        `Done: ${summaries.length} credibility estimates around a collective mean of ${collective.toFixed(4)}.`,
        7,
        -1,
        true,
        {
            epv,
            vhm,
            k: Number.isFinite(k) ? k : -1,
            claims: groups.map((group) => group.claims.slice()),
            estimates: summaries.map((summary) => summary.estimate),
        },
    );
}

/** The credibility theory module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A small group's average is noisy, while the whole portfolio's average is stable but ignores the group. Credibility picks a point in between: the more data a group has, and the more the groups genuinely differ, the more its own average is trusted. The weight Z behaves like the fraction of the group's variance that is real signal rather than noise.",
        invariants: [
            "The credibility factor Z lies between zero and one.",
            "Each estimate is a convex combination of the group mean and the collective mean.",
            "The weights across the portfolio reproduce the collective mean exactly.",
            "Increasing a group's exposure never decreases its Z.",
        ],
        correctness:
            "Buhlmann's estimator is the best linear approximation to the Bayesian posterior mean under the assumptions that group means vary around the collective mean with variance VHM and observations vary around their group mean with variance EPV. Minimizing the expected squared error over linear estimators gives the weight n / (n + EPV/VHM), which is exactly Z. The convex-combination form then keeps every estimate between the two inputs.",
        complexityRationale:
            "Computing each group's mean and variance scans its claims once, so the total work is linear in the number of observations, and only one summary per group is stored.",
        uses: [
            "Setting insurance premiums for small groups",
            "Shrinkage estimation in hierarchical models",
            "Combining per-site measurements with a global average",
        ],
        references: [
            "Buhlmann, Experience Rating and Credibility, ASTIN Bulletin 1967",
            "Klugman, Panjer, and Willmot, Loss Models: From Data to Decisions, Chapter 17",
        ],
        workedExample:
            "Four groups each with four claims have means 4.5, 6.5, 2.75, and 8.5 and a collective mean of 5.5625. The within-group variance is about 1.48 and the between-group variance about 5.81, so k is near 0.25. With n equal to four, Z is about 0.94, so each estimate sits close to its own group mean but is pulled slightly toward the collective mean.",
    },
    id: "credibility-theory",
    name: "Buhlmann Credibility",
    category: "statistics-probability",
    complexity: { time: "O(total observations + groups)", space: "O(groups)" },
    defaultInput: {
        groups: [
            { name: "Auto", claims: [3, 5, 4, 6] },
            { name: "Home", claims: [6, 7, 5, 8] },
            { name: "Marine", claims: [2, 3, 4, 2] },
            { name: "Liability", claims: [8, 9, 7, 10] },
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the exposure and claim average for each group",
        "compute the collective mean over all exposure",
        "compute the expected process variance within groups",
        "compute the variance of hypothetical means between groups",
        "set the credibility constant k = EPV / VHM",
        "for each group compute Z = n / (n + k)",
        "blend Z * group mean + (1 - Z) * collective mean",
        "done: report every credibility estimate",
    ],
};

export default module;
