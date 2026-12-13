/**
 * theil-index.ts - Theil's Entropy Inequality Index with Group Decomposition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Theil's index measures how unequally a total is spread over a population.
 * Each member contributes its income share times the log ratio of its income
 * to the mean, so shares above the mean push the index up and shares below it
 * pull it down. Unlike the Gini coefficient it is additively decomposable: the
 * total splits exactly into a between-group term (how far group means sit from
 * the overall mean) and a within-group term (inequality inside each group).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + g * log g) for n incomes and g groups
 *   Space: O(n) for the incomes, labels, and displayed bars
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per positive income, colored by its group while groups are
 *     processed.
 *   - meta records the running total index and the between and within terms.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface TheilInput {
    incomes?: number[];
    groups?: number[];
}

/** Build one bar per income; members of the highlighted group stand out. */
function makeBars(incomes: number[], groups: number[], active: number, activeGroup: number | null): VisualEntity[] {
    return incomes.map((value, index) => {
        let state: EntityState = "idle";
        if (activeGroup !== null) {
            state = groups[index] === activeGroup ? "highlight" : "idle";
        } else if (index === active) {
            state = "active";
        } else if (index < active) {
            state = "visited";
        }
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `${value.toFixed(1)} (g${groups[index] ?? 0})`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, value, group: groups[index] ?? 0 },
        };
    });
}

/** Theil index generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TheilInput | null) ?? {};
    const rawIncomes = Array.isArray(task.incomes) ? task.incomes : [10, 20, 20, 40, 60, 90];
    const rawGroups = Array.isArray(task.groups) ? task.groups : [0, 0, 0, 1, 1, 1];
    const incomes: number[] = [];
    const groups: number[] = [];
    for (let i = 0; i < rawIncomes.length; i += 1) {
        const value = rawIncomes[i];
        if (typeof value === "number" && Number.isFinite(value) && value > 0) {
            incomes.push(value);
            groups.push(typeof rawGroups[i] === "number" ? rawGroups[i]! : 0);
        }
    }
    const n = incomes.length;
    const total = incomes.reduce((sum, value) => sum + value, 0);
    const mean = n > 0 ? total / n : 0;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(incomes, groups, -1, null),
        edges: [],
        description: `Read ${n} positive incomes in ${new Set(groups).size} groups.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, total, groups: [...groups] },
    };
    step += 1;

    if (n === 0 || total <= 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "No positive incomes, so every index is zero.",
            codeLineNumber: 6,
            layout: "array",
            meta: { n, total: 0, theil: 0, between: 0, within: 0 },
        };
        return;
    }

    yield {
        stepNumber: step,
        entities: makeBars(incomes, groups, -1, null),
        edges: [],
        description: `Overall mean income is ${mean.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { n, total, mean },
    };
    step += 1;

    let theil = 0;
    for (let i = 0; i < n; i += 1) {
        const value = incomes[i] ?? 0;
        const share = value / total;
        const contribution = share * Math.log(value / mean);
        theil += contribution;
        yield {
            stepNumber: step,
            entities: makeBars(incomes, groups, i, null),
            edges: [],
            description: `Income ${value.toFixed(1)} has share ${share.toFixed(4)}; adding ${contribution.toFixed(6)} gives T = ${theil.toFixed(6)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { index: i, share, contribution, theil },
        };
        step += 1;
    }

    const labels = [...new Set(groups)].sort((a, b) => a - b);
    const stats = labels.map((group) => {
        const members = incomes.filter((_value, index) => groups[index] === group);
        const sum = members.reduce((acc, value) => acc + value, 0);
        const groupMean = members.length > 0 ? sum / members.length : 0;
        return { group, count: members.length, sum, mean: groupMean, share: sum / total };
    });

    for (const entry of stats) {
        yield {
            stepNumber: step,
            entities: makeBars(incomes, groups, -1, entry.group),
            edges: [],
            description: `Group ${entry.group}: ${entry.count} members, share ${entry.share.toFixed(4)}, mean ${entry.mean.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { group: entry.group, count: entry.count, groupMean: entry.mean, share: entry.share },
        };
        step += 1;
    }

    let between = 0;
    for (const entry of stats) {
        const term = entry.share * Math.log(entry.mean / mean);
        between += term;
        yield {
            stepNumber: step,
            entities: makeBars(incomes, groups, -1, entry.group),
            edges: [],
            description: `Between term for group ${entry.group}: ${entry.share.toFixed(4)} * ln(${entry.mean.toFixed(4)} / ${mean.toFixed(4)}) = ${term.toFixed(6)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { group: entry.group, betweenTerm: term, between },
        };
        step += 1;
    }

    let within = 0;
    for (const entry of stats) {
        const members = incomes.filter((_value, index) => groups[index] === entry.group);
        let groupTheil = 0;
        for (const value of members) {
            const share = entry.sum > 0 ? value / entry.sum : 0;
            groupTheil += share * Math.log(value / entry.mean);
        }
        const term = entry.share * groupTheil;
        within += term;
        yield {
            stepNumber: step,
            entities: makeBars(incomes, groups, -1, entry.group),
            edges: [],
            description: `Within term for group ${entry.group}: share ${entry.share.toFixed(4)} * T_g ${groupTheil.toFixed(6)} = ${term.toFixed(6)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { group: entry.group, groupTheil, withinTerm: term, within },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(incomes, groups, -1, null),
        edges: [],
        description: `Between ${between.toFixed(6)} plus within ${within.toFixed(6)} equals ${(between + within).toFixed(6)}; direct total is ${theil.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { theil, between, within, gap: Math.abs(theil - between - within) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(incomes, groups, n, null),
        edges: [],
        description: `Done: Theil index ${theil.toFixed(6)} decomposed into between ${between.toFixed(6)} and within ${within.toFixed(6)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { n, theil, between, within },
    };
}

/** Theil index module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of income as a probability distribution over people. Theil's index is the Kullback-Leibler divergence between that distribution and a perfectly equal one, so it is zero when everyone has the same income and grows as mass concentrates. Because entropy splits across groups, the same index can be decomposed into a part explained by group means and a part left inside groups.",
        invariants: [
            "Every contribution is share times ln(share * n), and the contributions sum to the index.",
            "The index is nonnegative and equals zero exactly when every income equals the mean.",
            "The between and within terms always add back to the total index.",
        ],
        correctness:
            "Writing s_i = x_i / total, the total is sum of s_i ln(x_i / mean). Grouping the sum by group g gives sum over g of s_g ln(mean_g / mean) plus sum over g of s_g times the within-group sum of (x_i / sum_g) ln(x_i / mean_g). The first bracket is the between term and the second is the within term, so the decomposition is an identity, not an approximation; the final frame checks it numerically.",
        complexityRationale:
            "One pass over the incomes accumulates the total, and one pass per group accumulates the between and within terms. With g groups the work is O(n + g log g) including sorting the group labels, and the arrays kept are O(n).",
        uses: [
            "Income and wealth inequality comparisons that can be split by region",
            "Measuring concentration of traffic or revenue across segments",
            "Evaluating how evenly a model distributes predictions over classes",
        ],
        references: [
            "H. Theil, Economics and Information Theory, 1967",
            "Shorrocks, The Class of Additively Decomposable Inequality Measures, Econometrica 1980",
        ],
        workedExample:
            "For incomes [10, 20, 30] with mean 20 the shares are 1/6, 1/3, 1/2 and the contributions are (1/6)ln(1/2) + (1/3)ln(1) + (1/2)ln(3/2), which sum to about 0.0295. Splitting [10, 20] from [30] gives a between term of about 0.0263 and a within term of about 0.0032, matching the total.",
    },
    id: "theil-index",
    name: "Theil Index Decomposition",
    category: "statistics-probability",
    complexity: { time: "O(n + g log g)", space: "O(n)" },
    defaultInput: { incomes: [10, 20, 20, 40, 60, 90], groups: [0, 0, 0, 1, 1, 1] },
    visualType: "array",
    run,
    pseudocode: [
        "read the positive incomes and their group labels",
        "compute the overall mean income",
        "for each income, add its share times ln(income / mean) to the total",
        "for each group, compute its count, income share, and mean",
        "add share times ln(group mean / overall mean) to the between term",
        "compute the within-group index and weight it by the share",
        "add the between and within terms and check they match the total",
        "done: report the total, between, and within indices",
    ],
};

export default module;
