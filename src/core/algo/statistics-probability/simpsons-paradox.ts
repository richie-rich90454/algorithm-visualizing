/**
 * simpsons-paradox.ts - Simpson's Paradox Aggregation Reversal
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A treatment can beat another in every subgroup and still lose when the
 * subgroups are pooled, or the reverse. The cause is an imbalance in how many
 * patients each treatment has in each subgroup combined with very different
 * baseline rates. This module computes subgroup rates, pools the raw counts,
 * and checks whether the direction of the comparison flips between the two
 * views.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(g) for g subgroups
 *   Space: O(g) for the displayed rates
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show each treatment's success rate per subgroup and overall.
 *   - The pooled bars appear after the subgroup bars and are compared last.
 *   - meta records the rates, pooled totals, and whether the sign reversed.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface TreatmentCounts {
    success?: number;
    total?: number;
}

interface Subgroup {
    name?: string;
    treatmentA?: TreatmentCounts;
    treatmentB?: TreatmentCounts;
}

interface SimpsonInput {
    groups?: Subgroup[];
}

interface GroupRate {
    name: string;
    aSuccess: number;
    aTotal: number;
    bSuccess: number;
    bTotal: number;
    aRate: number;
    bRate: number;
}

function sanitize(counts: TreatmentCounts | undefined): { success: number; total: number } {
    const total = Math.max(0, Math.floor(counts?.total ?? 0));
    const success = Math.max(0, Math.min(total, Math.floor(counts?.success ?? 0)));
    return { success, total };
}

function rate(success: number, total: number): number {
    return total > 0 ? success / total : 0;
}

function makeBars(groups: GroupRate[], overallA: number, overallB: number, active: string): VisualEntity[] {
    const bars: VisualEntity[] = [];
    for (const group of groups) {
        for (const treatment of ["A", "B"] as const) {
            const value = treatment === "A" ? group.aRate : group.bRate;
            const success = treatment === "A" ? group.aSuccess : group.bSuccess;
            const total = treatment === "A" ? group.aTotal : group.bTotal;
            const key = `${group.name}-${treatment}`;
            bars.push({
                id: `bar-${key}`,
                type: "bar" as const,
                label: `${group.name} ${treatment}:${value.toFixed(2)}`,
                value,
                state: (active === key ? "comparing" : value > 0 ? "visited" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { group: group.name, treatment, rate: value, success, total },
            });
        }
    }
    for (const treatment of ["A", "B"] as const) {
        const value = treatment === "A" ? overallA : overallB;
        const key = `overall-${treatment}`;
        bars.push({
            id: `bar-${key}`,
            type: "bar" as const,
            label: `Overall ${treatment}:${value.toFixed(2)}`,
            value,
            state: (active === key ? "comparing" : "visited") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { group: "Overall", treatment, rate: value },
        });
    }
    return bars;
}

/** The Simpson's paradox generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SimpsonInput | null) ?? {};
    const source = Array.isArray(task.groups) && task.groups.length > 0
        ? task.groups
        : [
              {
                  name: "Small stones",
                  treatmentA: { success: 81, total: 87 },
                  treatmentB: { success: 234, total: 270 },
              },
              {
                  name: "Large stones",
                  treatmentA: { success: 192, total: 263 },
                  treatmentB: { success: 55, total: 80 },
              },
          ];

    const groups: GroupRate[] = source.map((group, index) => {
        const a = sanitize(group.treatmentA);
        const b = sanitize(group.treatmentB);
        return {
            name: group.name ?? `Group ${index + 1}`,
            aSuccess: a.success,
            aTotal: a.total,
            bSuccess: b.success,
            bTotal: b.total,
            aRate: rate(a.success, a.total),
            bRate: rate(b.success, b.total),
        };
    });

    const totalA = groups.reduce((acc, group) => acc + group.aTotal, 0);
    const totalB = groups.reduce((acc, group) => acc + group.bTotal, 0);
    const successA = groups.reduce((acc, group) => acc + group.aSuccess, 0);
    const successB = groups.reduce((acc, group) => acc + group.bSuccess, 0);
    const overallA = rate(successA, totalA);
    const overallB = rate(successB, totalB);

    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(groups, 0, 0, ""),
        edges: [],
        description: `Read ${groups.length} subgroups with success counts for treatments A and B.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { groups: groups.map((group) => group.name) },
    };
    step += 1;

    for (const group of groups) {
        yield {
            stepNumber: step,
            entities: makeBars(groups, 0, 0, `${group.name}-A`),
            edges: [],
            description: `Subgroup ${group.name}: A succeeds ${group.aSuccess} of ${group.aTotal} (${group.aRate.toFixed(3)}), B succeeds ${group.bSuccess} of ${group.bTotal} (${group.bRate.toFixed(3)}).`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                group: group.name,
                aRate: group.aRate,
                bRate: group.bRate,
                aTotal: group.aTotal,
                bTotal: group.bTotal,
            },
        };
        step += 1;

        const leader = group.aRate >= group.bRate ? "A" : "B";
        yield {
            stepNumber: step,
            entities: makeBars(groups, 0, 0, `${group.name}-${leader}`),
            edges: [],
            description: `Inside ${group.name}, treatment ${leader} has the higher success rate.`,
            codeLineNumber: 2,
            layout: "array",
            meta: {
                group: group.name,
                aRate: group.aRate,
                bRate: group.bRate,
                leader,
                difference: group.aRate - group.bRate,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(groups, 0, 0, "overall-A"),
        edges: [],
        description: `Pooling raw counts: A ${successA}/${totalA}, B ${successB}/${totalB}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { successA, totalA, successB, totalB },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(groups, overallA, 0, "overall-A"),
        edges: [],
        description: `Overall rate for A is ${overallA.toFixed(3)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { overallA, successA, totalA },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(groups, overallA, overallB, "overall-B"),
        edges: [],
        description: `Overall rate for B is ${overallB.toFixed(3)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { overallA, overallB, successB, totalB },
    };
    step += 1;

    const overallLeader = overallA >= overallB ? "A" : "B";
    yield {
        stepNumber: step,
        entities: makeBars(groups, overallA, overallB, `overall-${overallLeader}`),
        edges: [],
        description: `Overall, treatment ${overallLeader} leads with ${Math.max(overallA, overallB).toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { overallA, overallB, overallLeader, difference: overallA - overallB },
    };
    step += 1;

    const overallSign = Math.sign(overallA - overallB);
    const subgroupSigns = groups.map((group) => Math.sign(group.aRate - group.bRate));
    const reversal = overallSign !== 0 && subgroupSigns.some((sign) => sign !== 0 && sign !== overallSign);

    yield {
        stepNumber: step,
        entities: makeBars(groups, overallA, overallB, ""),
        edges: [],
        description: reversal
            ? `The comparison reverses: subgroup signs [${subgroupSigns.join(", ")}] differ from the overall sign ${overallSign}.`
            : `No reversal: subgroup signs [${subgroupSigns.join(", ")}] agree with the overall sign ${overallSign}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { reversal, overallSign, subgroupSigns },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(groups, overallA, overallB, ""),
        edges: [],
        description: reversal
            ? `Done: Simpson's paradox appears because A is ${overallA.toFixed(3)} and B is ${overallB.toFixed(3)} overall.`
            : `Done: no Simpson's paradox for these rates.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { reversal, overallA, overallB },
    };
}

/** The Simpson's paradox module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Averages hide how the data was mixed. If one treatment is mostly used on easy cases and the other mostly on hard cases, the overall average can favor the treatment that is actually worse within every group. Looking at each subgroup separately removes that mix-up, and when the two views disagree you have Simpson's paradox.",
        invariants: [
            "Each subgroup rate equals its success count divided by its total count.",
            "Each overall rate equals the total successes divided by the total count for that treatment.",
            "The overall rate is the subgroup rates weighted by the subgroup totals.",
        ],
        correctness:
            "By definition the pooled rate is sum of successes over sum of totals. Splitting each sum by subgroup gives sum over g of n_g times rate_g divided by sum over g of n_g, so the overall rate is exactly the size-weighted average of the subgroup rates. A reversal is therefore possible whenever the two treatments have very different subgroup sizes and the rates differ across subgroups. The module reports the sign of A minus B in each subgroup and overall, so its reversal flag is true exactly when those signs disagree.",
        complexityRationale:
            "One pass computes the subgroup rates and two more accumulate the pooled counts, so the work is linear in the number of subgroups. The displayed bars hold two entries per subgroup plus two overall entries.",
        uses: [
            "Medical trials where severity is unevenly distributed between arms",
            "A/B tests with unequal traffic splits across platforms",
            "Any aggregate metric that can mask a confounder",
        ],
        references: [
            "Simpson, The Interpretation of Interaction in Contingency Tables, Journal of the Royal Statistical Society B 1951",
            "Blyth, On Simpson's Paradox and the Sure-Thing Principle, Journal of the American Statistical Association 1972",
        ],
        workedExample:
            "In the classic kidney-stone data, treatment A removes stones in 81/87 small cases and 192/263 large cases, while B removes 234/270 small and 55/80 large. A wins in both subgroups, but B is better overall because B was used mostly on the easier small cases: A is 273/350 and B is 289/350.",
    },
    id: "simpsons-paradox",
    name: "Simpson's Paradox",
    category: "statistics-probability",
    complexity: { time: "O(g)", space: "O(g)" },
    defaultInput: {
        groups: [
            {
                name: "Small stones",
                treatmentA: { success: 81, total: 87 },
                treatmentB: { success: 234, total: 270 },
            },
            {
                name: "Large stones",
                treatmentA: { success: 192, total: 263 },
                treatmentB: { success: 55, total: 80 },
            },
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the success counts and totals for each treatment in each subgroup",
        "for each subgroup compute each treatment's success rate",
        "compare the two treatments inside the subgroup",
        "pool successes and totals across subgroups for each treatment",
        "compute the overall success rate for each treatment",
        "compare the two treatments overall",
        "check whether the comparison reverses between the subgroup and pooled views",
        "done: report the rates and whether Simpson's paradox appears",
    ],
};

export default module;
