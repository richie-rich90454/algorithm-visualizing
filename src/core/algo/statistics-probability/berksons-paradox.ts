/**
 * berksons-paradox.ts - Berkson's Paradox
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Berkson's paradox is the observation that two traits that are independent in
 * a population can look negatively associated inside a selected subgroup. It
 * happens whenever selection depends on either trait: among the people who
 * pass the filter, having one trait makes it less likely that you needed the
 * other to pass. Collider stratification is the general form.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) for a two by two table
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The four cells of the table are drawn in a two by two grid.
 *   - Selected cells are highlighted and the rest are dimmed.
 *   - meta carries the marginals, the joint rate, and the covariance.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    counts?: number[][];
}

const FALLBACK = [
    [25, 25],
    [25, 25],
];

function sanitize(counts: unknown): number[][] | null {
    if (!Array.isArray(counts) || counts.length !== 2) {
        return null;
    }
    const rows: number[][] = [];
    for (const row of counts) {
        if (!Array.isArray(row) || row.length !== 2) {
            return null;
        }
        rows.push(row.map((value) => Math.max(0, Number(value) || 0)));
    }
    return rows.reduce((acc, row) => acc + row.reduce((a, v) => a + v, 0), 0) > 0 ? rows : null;
}

function covariance(counts: number[][]): number {
    const total = counts.reduce((acc, row) => acc + row.reduce((a, v) => a + v, 0), 0);
    if (total === 0) {
        return 0;
    }
    const pA = ((counts[1]?.[0] ?? 0) + (counts[1]?.[1] ?? 0)) / total;
    const pB = ((counts[0]?.[1] ?? 0) + (counts[1]?.[1] ?? 0)) / total;
    const pAB = (counts[1]?.[1] ?? 0) / total;
    return pAB - pA * pB;
}

function makeCells(
    display: number[][],
    selected: boolean[][],
    states: EntityState[][],
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < 2; row += 1) {
        for (let col = 0; col < 2; col += 1) {
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: `A=${row}, B=${col}: ${display[row]?.[col] ?? 0}`,
                value: display[row]?.[col] ?? 0,
                state: states[row]?.[col] ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, selected: selected[row]?.[col] ?? false },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const counts = sanitize(task.counts) ?? FALLBACK;
    const selected = [
        [false, true],
        [true, true],
    ];
    const survivors = counts.map((row, r) => row.map((value, c) => (selected[r]?.[c] ? value : 0)));
    const survivorTotal = survivors.reduce((acc, row) => acc + row.reduce((a, v) => a + v, 0), 0);
    const pA =
        survivorTotal > 0
            ? ((survivors[1]?.[0] ?? 0) + (survivors[1]?.[1] ?? 0)) / survivorTotal
            : 0;
    const pB =
        survivorTotal > 0
            ? ((survivors[0]?.[1] ?? 0) + (survivors[1]?.[1] ?? 0)) / survivorTotal
            : 0;
    const pAB = survivorTotal > 0 ? (survivors[1]?.[1] ?? 0) / survivorTotal : 0;
    const conditional = pAB - pA * pB;
    const unconditional = covariance(counts);
    const denominator = Math.sqrt(pA * (1 - pA) * pB * (1 - pB));
    const correlation = denominator > 0 ? conditional / denominator : 0;
    const plain: EntityState[][] = [
        ["idle", "idle"],
        ["idle", "idle"],
    ];
    const marked: EntityState[][] = [
        ["unvisited", "highlight"],
        ["highlight", "highlight"],
    ];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(counts, selected, plain),
        edges: [],
        description: "Start with two independent binary traits A and B in the full population.",
        codeLineNumber: 0,
        layout: "grid",
        meta: { counts, populationCovariance: unconditional },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(counts, selected, marked),
        edges: [],
        description: "Apply a selection rule that keeps every combination except A=0, B=0.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { counts, selected },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(survivors, selected, marked),
        edges: [],
        description: `Recount the cells after selection: ${survivors.flat().join(", ")} survivors.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { survivors, survivorTotal },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(survivors, selected, marked),
        edges: [],
        description: `Marginal rates among survivors: P(A=1) = ${pA.toFixed(3)}, P(B=1) = ${pB.toFixed(3)}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { pA, pB },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(survivors, selected, marked),
        edges: [],
        description: `Joint rate among survivors: P(A=1, B=1) = ${pAB.toFixed(3)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { pAB },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(survivors, selected, marked),
        edges: [],
        description: `Covariance = ${pAB.toFixed(3)} - ${pA.toFixed(3)} * ${pB.toFixed(3)} = ${conditional.toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { pA, pB, pAB, covariance: conditional, correlation },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(survivors, selected, marked),
        edges: [],
        description: `Compare with the full-population covariance ${unconditional.toFixed(3)}: selection changed the sign.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { unconditional, conditional, correlation },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(survivors, selected, marked),
        edges: [],
        description:
            "Done: conditioning on the collider created a negative association between independent traits.",
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            pA,
            pB,
            pAB,
            covariance: conditional,
            correlation,
            populationCovariance: unconditional,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine admission depends on either talent or charm. Both are independent in the population, but among admitted people a talented person needs less charm to get in, so talent and charm look negatively related. The filter is a collider: it is caused by both traits, and conditioning on it induces dependence between its causes.",
        invariants: [
            "In the full population the covariance of two independent traits is zero.",
            "Selection never changes the joint counts, only which cells are visible.",
            "The conditional covariance equals the joint rate minus the product of the conditional marginals.",
        ],
        correctness:
            "Let S be the selection event. By definition P(A, B | S) = P(A, B, S) / P(S). When S is a function of A and B, the numerator removes exactly the cells that fail the rule, so the conditional joint differs from the product of the conditional marginals even though the unconditional joint factors. Expanding P(A=1, B=1 | S) - P(A=1 | S) P(B=1 | S) gives the reported covariance, which is negative whenever selection requires at least one trait.",
        complexityRationale:
            "The table has four cells, so every sum, marginal, and covariance is a constant number of operations. No data structure grows with the input.",
        uses: [
            "Explaining spurious correlations in observational studies",
            "Warning about collider bias in causal diagrams",
            "Teaching why hospitalized samples differ from the population",
        ],
        references: [
            "Berkson, Limitations of the Application of Fourfold Table Analysis to Hospital Data, Biometrics Bulletin, 1946",
            "Pearl, Causality: Models, Reasoning, and Inference, Cambridge University Press, 2009",
            "Elwert and Winship, Endogenous Selection Bias, Annual Review of Sociology, 2014",
        ],
        workedExample:
            "With 25 people in each cell, both traits have rate one half and the covariance is zero. Keeping everyone except the A=0, B=0 group leaves 75 people, where each trait has rate two thirds but the joint rate is only one third, so the covariance is 1/3 - 4/9 = -1/9.",
    },
    id: "berksons-paradox",
    name: "Berkson's Paradox",
    category: "statistics-probability",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { counts: FALLBACK },
    visualType: "grid",
    run,
    pseudocode: [
        "start with two independent binary traits A and B",
        "apply a selection rule that keeps some combinations",
        "recount each cell after selection",
        "compute the marginal rates of A and B among the survivors",
        "compute the joint rate of A and B among the survivors",
        "set the covariance to the joint rate minus the product of the marginals",
        "compare it with the zero covariance of the full population",
        "done: selection alone created the negative association",
    ],
};

export default module;
