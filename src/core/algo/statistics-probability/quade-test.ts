/**
 * quade-test.ts - Quade Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Quade test compares k treatments that are measured together in b
 * blocks. Within every block the treatments are ranked, and the spread of the
 * raw values in that block becomes a weight: blocks that separate the
 * treatments strongly count more. A weighted sum of centered ranks gives one
 * score per treatment, and an F statistic tests whether the treatment scores
 * differ from zero.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(b * k log k)
 *   Space: O(b * k)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A grid has one cell per block and treatment.
 *   - The block being ranked is yellow; finished blocks are green.
 *   - meta carries ranks, block weights, treatment scores, and the F value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface QuadeInput {
    blocks: number[][];
}

/** Average ranks for ties, ascending. */
function rankValues(values: number[]): number[] {
    const order = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value || a.index - b.index);
    const ranks = new Array(values.length).fill(0) as number[];
    let i = 0;
    while (i < order.length) {
        let j = i;
        while (j + 1 < order.length && (order[j + 1]?.value ?? 0) === (order[i]?.value ?? 0)) j += 1;
        const average = (i + j) / 2 + 1;
        for (let t = i; t <= j; t += 1) ranks[order[t]!.index] = average;
        i = j + 1;
    }
    return ranks;
}

function cell(row: number, col: number, label: string, value: number, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<QuadeInput> | null) ?? {};
    const blocks = Array.isArray(task.blocks) && task.blocks.length >= 2
        ? task.blocks.map((row) => row.map((value) => Number(value) || 0))
        : [[3, 1, 2], [4, 2, 6], [5, 8, 7], [2, 5, 9]];
    const b = blocks.length;
    const k = blocks[0]?.length ?? 1;
    const mid = (k + 1) / 2;

    let step = 0;
    yield {
        stepNumber: step,
        entities: blocks.flatMap((row, r) => row.map((value, c) => cell(r, c, value.toFixed(1), value, "idle"))),
        edges: [],
        description: `Read ${b} blocks of ${k} treatments and begin ranking within each block.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { blocks: b, treatments: k },
    };
    step += 1;

    const ranks: number[][] = [];
    const ranges: number[] = [];
    for (let r = 0; r < b; r += 1) {
        const row = blocks[r] as number[];
        const rowRanks = rankValues(row);
        ranks.push(rowRanks);
        ranges.push(Math.max(...row) - Math.min(...row));
        yield {
            stepNumber: step,
            entities: blocks.flatMap((values, rr) =>
                values.map((value, c) => {
                    if (rr < r) return cell(rr, c, `${value.toFixed(1)} r${ranks[rr]?.[c]}`, value, "sorted");
                    if (rr === r) return cell(rr, c, `${value.toFixed(1)} r${rowRanks[c]}`, value, "comparing");
                    return cell(rr, c, value.toFixed(1), value, "idle");
                }),
            ),
            edges: [],
            description: `Block ${r + 1} ranks ${rowRanks.join(", ")} with range ${(ranges[r] ?? 0).toFixed(2)}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { block: r, ranks: [...rowRanks], range: ranges[r] ?? 0 },
        };
        step += 1;
    }

    const weightRanks = rankValues(ranges);
    yield {
        stepNumber: step,
        entities: blocks.flatMap((values, r) =>
            values.map((value, c) => cell(r, c, `${value.toFixed(1)} r${ranks[r]?.[c]}`, value, "sorted")),
        ),
        edges: [],
        description: `Block ranges ${ranges.map((value) => value.toFixed(1)).join(", ")} receive weights ${weightRanks.join(", ")}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { ranges: [...ranges], weights: [...weightRanks] },
    };
    step += 1;

    const treatmentSums = new Array(k).fill(0) as number[];
    for (let r = 0; r < b; r += 1) {
        for (let c = 0; c < k; c += 1) {
            treatmentSums[c] = (treatmentSums[c] ?? 0) + (weightRanks[r] ?? 0) * ((ranks[r]?.[c] ?? 0) - mid);
        }
    }
    yield {
        stepNumber: step,
        entities: blocks.flatMap((values, r) =>
            values.map((value, c) => cell(r, c, `w${weightRanks[r]} r${ranks[r]?.[c]}`, value, "visited")),
        ),
        edges: [],
        description: `Weighted centered-rank sums per treatment: ${treatmentSums.map((value) => value.toFixed(3)).join(", ")}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { treatmentSums: [...treatmentSums] },
    };
    step += 1;

    let total = 0;
    for (let r = 0; r < b; r += 1) {
        for (let c = 0; c < k; c += 1) {
            total += (weightRanks[r] ?? 0) ** 2 * ((ranks[r]?.[c] ?? 0) - mid) ** 2;
        }
    }
    yield {
        stepNumber: step,
        entities: blocks.flatMap((values, r) =>
            values.map((value, c) => cell(r, c, `${(ranks[r]?.[c] ?? 0) - mid}`, value, "visited")),
        ),
        edges: [],
        description: `Weighted sum of squared centered ranks over all cells: A = ${total.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { a: total },
    };
    step += 1;

    const treatmentPart = treatmentSums.reduce((sum, value) => sum + value * value, 0) / b;
    yield {
        stepNumber: step,
        entities: blocks.flatMap((values, r) =>
            values.map((value, c) => cell(r, c, `S${c}`, value, "visited")),
        ),
        edges: [],
        description: `Squared treatment sums divided by b: B = ${treatmentPart.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { b: treatmentPart },
    };
    step += 1;

    const df1 = k - 1;
    const df2 = (k - 1) * (b - 1);
    const denominator = total - treatmentPart;
    const f = denominator > 1e-12 ? ((b - 1) * treatmentPart) / denominator : 0;
    yield {
        stepNumber: step,
        entities: blocks.flatMap((values, r) =>
            values.map((value, c) => cell(r, c, `T${c + 1}`, value, "highlight")),
        ),
        edges: [],
        description: `F = ${f.toFixed(4)} on ${df1} and ${df2} degrees of freedom.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { f, df1, df2, a: total, b: treatmentPart },
    };
    step += 1;

    const ranking = treatmentSums
        .map((value, index) => ({ value, index }))
        .sort((p, q) => q.value - p.value)
        .map((entry) => entry.index + 1);
    yield {
        stepNumber: step,
        entities: blocks.flatMap((values, r) =>
            values.map((value, c) => cell(r, c, `T${c + 1}`, value, "sorted")),
        ),
        edges: [],
        description: `Done: Quade F = ${f.toFixed(4)}; treatment ranking from largest score is ${ranking.join(" > ")}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { f, df1, df2, ranking, treatmentSums: [...treatmentSums] },
    };
}

const module: AlgorithmModule = {
    id: "quade-test",
    name: "Quade Test",
    category: "statistics-probability",
    complexity: { time: "O(b * k log k)", space: "O(b * k)" },
    defaultInput: { blocks: [[3, 1, 2], [4, 2, 6], [5, 8, 7], [2, 5, 9]] },
    visualType: "grid",
    run,
    pseudocode: [
        "read the treatment values arranged in b blocks of k treatments",
        "rank the treatments within each block from smallest to largest",
        "record each block range and replace it by its rank among the ranges",
        "for each treatment sum the centered rank times the block weight",
        "add the weighted squared centered ranks over all cells to get the total",
        "divide the squared treatment sums by the number of blocks",
        "form the F statistic from the total and that sum and report both degrees of freedom",
        "done: report the Quade statistic and the treatment ranking",
    ],
    education: {
        intuition:
            "Every block ranks the treatments against each other, but some blocks separate them by a lot and others barely at all. Quade uses the size of the block's spread as a weight, so informative blocks dominate the comparison. The weighted centered ranks then say whether a treatment is consistently high or low, and the F statistic turns that into a single number with a known null distribution.",
        invariants: [
            "Each block contributes the ranks 1 through k, with ties averaged.",
            "Block weights are the ranks of the block ranges, so the widest block gets weight b.",
            "The vector of weighted centered rank sums has mean zero because centered ranks sum to zero in every block.",
        ],
        correctness:
            "Under the null hypothesis all treatments are exchangeable within each block, so the vector of weighted centered rank sums has mean zero. Its total variation is the weighted sum of squared centered ranks A, and the treatment variation is B, the squared treatment sums divided by b. The statistic F = (b - 1) B / (A - B) is the ANOVA-style ratio of these two parts. When the null holds it follows an F distribution with k - 1 and (k - 1)(b - 1) degrees of freedom.",
        complexityRationale:
            "Ranking one block of k values costs O(k log k), and there are b blocks, so sorting dominates at O(b * k log k). The rank matrix, ranges, and scores each hold O(b * k) numbers.",
        uses: [
            "Comparing several treatments across repeated subjects",
            "Nonparametric analysis of sensory or clinical panel data",
            "Any randomized block design with ordinal outcomes",
        ],
        references: [
            "Quade, Using Weighted Rankings in the Analysis of Complete Blocks with Additive Block Effects, JASA, 1979",
            "Conover, Practical Nonparametric Statistics, 3rd edition, Chapter 5",
        ],
        workedExample:
            "With three treatments in four blocks, suppose the rank ranges get weights 1, 3, 2, 4. A treatment that ranks third, third, second, third accumulates a large positive weighted centered score, while a treatment that is always first accumulates a negative one. Large squared sums make B close to A, and the ratio F grows, pointing to a real difference between treatments.",
    },
};

export default module;
