/**
 * passing-bablok-regression.ts - Passing-Bablok Regression
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Passing-Bablok regression fits a line when both variables carry measurement
 * error, which ordinary least squares cannot handle without bias. It computes
 * the slope between every pair of points with distinct x values, takes the
 * median of those slopes as the slope estimate, and takes the median of the
 * intercept candidates y - slope * x. Because both estimates are medians they
 * resist outliers, and the method makes no distributional assumption beyond
 * that the errors are independent. It is widely used to compare two
 * measurement devices.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 log n) for n points (pairwise slopes plus sorting)
 *   Space: O(n^2) for the slope list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per measurement pair, positioned by its x and y values.
 *   - The pair being turned into a slope is connected by a yellow edge.
 *   - The final frame adds the fitted line as an edge between its endpoints.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface PassingInput {
    points?: number[][];
}

function median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) {
        return sorted[mid] ?? 0;
    }
    return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function pointEntity(index: number, x: number, y: number): VisualEntity {
    return {
        id: `p-${index}`,
        type: "node",
        label: `(${x}, ${y})`,
        value: { x, y },
        state: "idle",
        x: 40 + x * 80,
        y: 300 - y * 18,
        width: 0,
        height: 0,
        metadata: { index, x, y },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PassingInput | null) ?? {};
    const points: number[][] = task.points ?? [
        [1, 2.1],
        [2, 3.9],
        [3, 6.2],
        [3, 5.0],
        [4, 7.8],
        [5, 10.1],
        [6, 12.2],
    ];
    const n = points.length;
    const xs = points.map((p) => p[0] ?? 0);
    const ys = points.map((p) => p[1] ?? 0);
    const baseEntities = (): VisualEntity[] => xs.map((x, i) => pointEntity(i, x, ys[i] ?? 0));
    const slopes: number[] = [];
    let step = 0;
    if (n === 0) {
        yield {
            stepNumber: 0,
            entities: [],
            edges: [],
            description: "No paired measurements were given, so there is nothing to fit.",
            codeLineNumber: 0,
            layout: "point",
            meta: { points: 0, pairs: 0, slopes: [] },
        };
        return;
    }

    const snap = (
        description: string,
        line: number,
        edges: VisualFrame["edges"],
        extra: Record<string, string | number | boolean | number[] | number[][]>,
        entities: VisualEntity[] = baseEntities(),
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges,
        description,
        codeLineNumber: line,
        layout: "point",
        meta: {
            points: n,
            pairs: slopes.length,
            slopes: [...slopes],
            ...extra,
        },
    });

    yield snap(`Read ${n} paired measurements.`, 0, [], {});
    step += 1;

    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            const dx = (xs[j] ?? 0) - (xs[i] ?? 0);
            if (dx === 0) {
                continue;
            }
            const slope = ((ys[j] ?? 0) - (ys[i] ?? 0)) / dx;
            slopes.push(slope);
            yield snap(
                `Pair (${i}, ${j}): slope ${slope.toFixed(4)} from x = ${xs[i]} and x = ${xs[j]}.`,
                1,
                [
                    {
                        id: `pair-${i}-${j}`,
                        sourceId: `p-${i}`,
                        targetId: `p-${j}`,
                        label: slope.toFixed(4),
                        state: "comparing",
                        directed: false,
                    },
                ],
                { pair: `${i}-${j}`, slope },
            );
            step += 1;
        }
    }

    const sorted = [...slopes].sort((a, b) => a - b);
    yield snap(`Sort the ${slopes.length} pairwise slopes.`, 2, [], { sortedSlopes: sorted });
    step += 1;

    const slope = median(slopes);
    yield snap(`Median slope b = ${slope.toFixed(6)}.`, 3, [], { slope });
    step += 1;

    const intercepts = xs.map((x, i) => (ys[i] ?? 0) - slope * x);
    yield snap(
        `Intercept candidates y - b x: ${intercepts.map((c) => c.toFixed(4)).join(", ")}.`,
        4,
        [],
        {
            intercepts,
        },
    );
    step += 1;

    const intercept = median(intercepts);
    yield snap(
        `Median intercept a = ${intercept.toFixed(6)}, so the line is y = ${intercept.toFixed(4)} + ${slope.toFixed(4)} x.`,
        5,
        [],
        {
            slope,
            intercept,
        },
    );
    step += 1;

    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const leftY = intercept + slope * minX;
    const rightY = intercept + slope * maxX;
    const lineEntities: VisualEntity[] = [
        {
            id: "fit-left",
            type: "node",
            label: `y=${leftY.toFixed(3)}`,
            value: { x: minX, y: leftY },
            state: "highlight",
            x: 40 + minX * 80,
            y: 300 - leftY * 18,
            width: 0,
            height: 0,
            metadata: { endpoint: "left", x: minX, y: leftY },
        },
        {
            id: "fit-right",
            type: "node",
            label: `y=${rightY.toFixed(3)}`,
            value: { x: maxX, y: rightY },
            state: "highlight",
            x: 40 + maxX * 80,
            y: 300 - rightY * 18,
            width: 0,
            height: 0,
            metadata: { endpoint: "right", x: maxX, y: rightY },
        },
    ];
    yield snap(
        `Done: fitted line y = ${intercept.toFixed(4)} + ${slope.toFixed(4)} x.`,
        6,
        [
            {
                id: "fit-line",
                sourceId: "fit-left",
                targetId: "fit-right",
                label: `b = ${slope.toFixed(4)}`,
                state: "path",
                directed: false,
            },
        ],
        { slope, intercept, final: true },
        [...baseEntities(), ...lineEntities],
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "When you compare two instruments, neither reading is the truth, so regressing one on the other understates the slope. Passing-Bablok instead asks for the slope implied by every pair of points and takes the median, which treats the two axes symmetrically and ignores a few wild pairs. The intercept is then the median vertical offset of the points from that slope.",
        invariants: [
            "The estimate is unchanged when the roles of x and y are swapped, apart from inverting the slope.",
            "At least half of the pairwise slopes lie on each side of the estimate.",
            "At least half of the intercept candidates lie on each side of the intercept.",
        ],
        correctness:
            "Each pairwise slope is an exact slope of the line through two observations, so it is a plausible estimate whenever those two points are clean. The median is the point that splits the multiset of pairwise slopes in half, which makes it robust to up to half of the pairs being arbitrary. The same argument applies to the intercept candidates after the slope is fixed. Pairing points with equal x is skipped because their slope is undefined, which is the only degenerate case.",
        complexityRationale:
            "There are n(n-1)/2 pairs, so building the slope list costs O(n^2) time and space. Sorting the slopes and the intercepts costs O(n^2 log n) and O(n log n) respectively, so the total is O(n^2 log n) time and O(n^2) space.",
        uses: [
            "Method comparison studies between two analyzers",
            "Robust calibration when both variables have error",
            "Clinical chemistry and laboratory medicine",
        ],
        references: [
            "Passing and Bablok, A New Biometrical Procedure for Testing the Equality of Measurements, J. Clin. Chem. Clin. Biochem. 1983",
            "Bland and Altman, Statistical Methods for Assessing Agreement Between Two Methods of Clinical Measurement, The Lancet 1986",
        ],
        workedExample:
            "For the three points (0, 0), (1, 2), and (2, 5) the pairwise slopes are 2, 2.5, and 3. The median slope is 2.5, and the intercept candidates are 0, -0.5, and 0, whose median is 0. The fitted line is y = 2.5 x, which sits between the least-squares slope of 2.5 in this symmetric case and is not dragged by any single pair.",
    },
    id: "passing-bablok-regression",
    name: "Passing-Bablok Regression",
    category: "statistics-probability",
    complexity: { time: "O(n^2 log n)", space: "O(n^2)" },
    defaultInput: {
        points: [
            [1, 2.1],
            [2, 3.9],
            [3, 6.2],
            [3, 5.0],
            [4, 7.8],
            [5, 10.1],
            [6, 12.2],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the paired measurements x and y",
        "for every pair with different x compute the slope between them",
        "sort all pairwise slopes",
        "take the median slope as the estimate",
        "compute each intercept candidate y minus slope times x",
        "take the median intercept",
        "done: return the robust line and its residual spread",
    ],
};

export default module;
