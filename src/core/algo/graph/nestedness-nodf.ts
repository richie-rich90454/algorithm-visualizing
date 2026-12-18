/**
 * nestedness-nodf.ts – Nestedness via NODF
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A bipartite network is nested when the neighbors of a low-degree vertex are
 * almost a subset of the neighbors of a higher-degree vertex. NODF (Nestedness
 * metric based on Overlap and Decreasing Fill) makes this precise. Rows and
 * columns are sorted by decreasing degree, and every pair whose degrees
 * strictly decrease contributes the overlap divided by the smaller degree.
 * The average contribution over all such pairs, as a percentage, is NODF.
 * A perfectly nested staircase scores 100.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R · C · (R + C)) for pairwise overlaps on R rows and C columns
 *   Space: O(R · C) for the incidence sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The row and column being compared are YELLOW (comparing).
 *   - Shared neighbors are GREEN (path); everything else stays GRAY.
 *   - The final bipartite graph turns GREEN when NODF is reported.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - NODF lies in [0, 100]; 100 means perfectly nested.
 *   - Pairs with equal degree contribute nothing under decreasing fill.
 *   - Sorting by degree is what makes the metric independent of input order.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Meta = Record<string, number | string | boolean | Array<number | string>>;

interface NestedInput {
    left?: Record<string, string[]>;
    right?: string[];
}

const DEFAULT_LEFT: Record<string, string[]> = {
    L1: ["a", "b", "c", "d"],
    L2: ["a", "b", "c"],
    L3: ["a", "b"],
    L4: ["a"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as NestedInput | null) ?? {};
    const left = task.left ?? DEFAULT_LEFT;
    const rows = Object.keys(left).sort();
    const columns = [...new Set([...(task.right ?? []), ...Object.values(left).flat()])].sort();
    const rowSets = new Map(rows.map((row) => [row, new Set(left[row] ?? [])]));
    const columnSets = new Map(
        columns.map((column) => [
            column,
            new Set(rows.filter((row) => rowSets.get(row)?.has(column))),
        ]),
    );

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Meta,
        rowPair: [string, string] | null = null,
        columnPair: [string, string] | null = null,
        shared: string[] = [],
    ): VisualFrame => {
        const entities: VisualEntity[] = [
            ...rows.map((row) => {
                let state: EntityState = "unvisited";
                if (rowPair?.includes(row)) state = "comparing";
                else if (shared.includes(row)) state = "path";
                return {
                    id: `row-${row}`,
                    type: "node" as const,
                    label: `R:${row}`,
                    value: row,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { side: "row" },
                };
            }),
            ...columns.map((column) => {
                let state: EntityState = "unvisited";
                if (columnPair?.includes(column)) state = "comparing";
                else if (shared.includes(column)) state = "path";
                return {
                    id: `col-${column}`,
                    type: "node" as const,
                    label: `C:${column}`,
                    value: column,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { side: "column" },
                };
            }),
        ];
        const edges: VisualEdge[] = [];
        for (const row of rows) {
            for (const column of [...(rowSets.get(row) ?? [])].sort()) {
                const active =
                    (Boolean(rowPair?.includes(row)) && shared.includes(column)) ||
                    (Boolean(columnPair?.includes(column)) && shared.includes(row));
                edges.push({
                    id: `edge-${row}-${column}`,
                    sourceId: `row-${row}`,
                    targetId: `col-${column}`,
                    label: "",
                    state: active ? "active" : "idle",
                    directed: false,
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    yield snap(`Incidence matrix: ${rows.length} rows and ${columns.length} columns.`, 0, {
        rows: rows.length,
        columns: columns.length,
    });

    const rowOrder = [...rows].sort(
        (a, b) => (rowSets.get(b)?.size ?? 0) - (rowSets.get(a)?.size ?? 0) || a.localeCompare(b),
    );
    const columnOrder = [...columns].sort(
        (a, b) =>
            (columnSets.get(b)?.size ?? 0) - (columnSets.get(a)?.size ?? 0) || a.localeCompare(b),
    );
    yield snap("Sort rows and columns by decreasing degree.", 1, {
        rowOrder,
        columnOrder,
        rowDegrees: rowOrder.map((row) => rowSets.get(row)?.size ?? 0),
        columnDegrees: columnOrder.map((column) => columnSets.get(column)?.size ?? 0),
    });

    let numerator = 0;
    let denominator = 0;

    for (let i = 0; i < rowOrder.length; i += 1) {
        for (let j = i + 1; j < rowOrder.length; j += 1) {
            const a = rowOrder[i] as string;
            const b = rowOrder[j] as string;
            const sizeB = rowSets.get(b)?.size ?? 0;
            if (sizeB === 0 || (rowSets.get(a)?.size ?? 0) <= sizeB) continue;
            const shared = [...(rowSets.get(a) ?? [])].filter((c) => rowSets.get(b)?.has(c));
            const contribution = (shared.length / sizeB) * 100;
            numerator += contribution;
            denominator += 1;
            yield snap(
                `Rows ${a}, ${b}: ${shared.length}/${sizeB} shared → ${contribution.toFixed(1)}.`,
                2,
                { pair: `${a}-${b}`, shared: shared.length, contribution },
                [a, b],
                null,
                shared,
            );
        }
    }

    for (let i = 0; i < columnOrder.length; i += 1) {
        for (let j = i + 1; j < columnOrder.length; j += 1) {
            const a = columnOrder[i] as string;
            const b = columnOrder[j] as string;
            const sizeB = columnSets.get(b)?.size ?? 0;
            if (sizeB === 0 || (columnSets.get(a)?.size ?? 0) <= sizeB) continue;
            const shared = [...(columnSets.get(a) ?? [])].filter((r) => columnSets.get(b)?.has(r));
            const contribution = (shared.length / sizeB) * 100;
            numerator += contribution;
            denominator += 1;
            yield snap(
                `Columns ${a}, ${b}: ${shared.length}/${sizeB} shared → ${contribution.toFixed(1)}.`,
                3,
                { pair: `${a}-${b}`, shared: shared.length, contribution },
                null,
                [a, b],
            );
        }
    }

    const nodf = denominator > 0 ? numerator / denominator : 0;
    yield snap(`NODF = ${numerator.toFixed(2)} / ${denominator} pairs = ${nodf.toFixed(2)}.`, 4, {
        nodf,
        pairs: denominator,
        numerator,
    });

    const entities: VisualEntity[] = [
        ...rows.map((row) => ({
            id: `row-${row}`,
            type: "node" as const,
            label: `R:${row}`,
            value: row,
            state: "sorted" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { side: "row" },
        })),
        ...columns.map((column) => ({
            id: `col-${column}`,
            type: "node" as const,
            label: `C:${column}`,
            value: column,
            state: "sorted" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { side: "column" },
        })),
    ];
    const edges: VisualEdge[] = [];
    for (const row of rows) {
        for (const column of [...(rowSets.get(row) ?? [])].sort()) {
            edges.push({
                id: `edge-${row}-${column}`,
                sourceId: `row-${row}`,
                targetId: `col-${column}`,
                label: "",
                state: "sorted",
                directed: false,
            });
        }
    }
    yield {
        stepNumber: step,
        entities,
        edges,
        description: `Done: NODF = ${nodf.toFixed(2)} on ${denominator} decreasing-fill pairs.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: { nodf, pairs: denominator },
    };
}

const module: AlgorithmModule = {
    id: "nestedness-nodf",
    name: "Nestedness (NODF)",
    category: "graph",
    complexity: { time: "O(R · C · (R + C))", space: "O(R · C)" },
    defaultInput: { left: DEFAULT_LEFT },
    visualType: "graph",
    run,
    pseudocode: [
        "build the incidence matrix of the bipartite graph",
        "sort rows and columns by decreasing degree",
        "for each row pair with decreasing fill, add overlap / smaller degree",
        "for each column pair with decreasing fill, add overlap / smaller degree",
        "divide the total by the number of contributing pairs",
        "done: report NODF as a percentage",
    ],
    education: {
        intuition:
            "In a nested network, specialists interact with a subset of the partners of generalists. Sorting vertices by degree lines up that subset structure, so comparing each pair reduces to counting how much of the smaller neighborhood the larger one contains. Averaging those overlaps over all decreasing-fill pairs gives one number between 0 and 100.",
        invariants: [
            "Row and column degrees are nonincreasing after sorting.",
            "Only pairs with strictly decreasing degree enter the average.",
            "Each pair contributes overlap divided by the smaller degree, at most 100.",
        ],
        correctness:
            "For a perfectly nested matrix the larger of any two sorted rows contains the smaller, so every decreasing-fill pair contributes exactly 100 and NODF is 100. Conversely, if some entry lies outside the nested staircase, the offending row pair has a strictly smaller overlap than the smaller degree, pulling the average below 100. The metric therefore reports 100 exactly for perfect nesting and decreases with violations.",
        complexityRationale:
            "There are O(R^2) row pairs and O(C^2) column pairs. Computing each overlap by scanning the smaller neighborhood costs O(R) or O(C), giving O(R^2 · C + C^2 · R) time and O(R · C) space for the incidence sets.",
        uses: [
            "Measuring nestedness of plant-pollinator and host-parasite networks",
            "Comparing ecological assembly patterns across sites",
            "Assessing structure in bipartite recommendation and membership data",
        ],
        references: [
            "Almeida-Neto, Guimarães, Guimarães, Loyola, and Ulrich, A consistent metric for nestedness analysis in ecological systems: reconciling concept and measurement, Oikos 2008",
            "Atmar and Patterson, The measure of order and disorder in the distribution of species in fragmented habitat, Oecologia 1993",
        ],
        workedExample:
            "The staircase L1 = {a,b,c,d}, L2 = {a,b,c}, L3 = {a,b}, L4 = {a} has row degrees 4, 3, 2, 1 and column degrees 4, 3, 2, 1. Every decreasing-fill pair overlaps completely with the smaller set, so every contribution is 100 and NODF is 100.",
    },
};

export default module;
