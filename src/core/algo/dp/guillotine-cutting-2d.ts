/**
 * guillotine-cutting-2d.ts - Two-dimensional guillotine cutting.
 *
 * A rectangular sheet is cut with edge-to-edge (guillotine) cuts into smaller
 * rectangles, each of which can be sold as a piece with a known value. The DP
 * solves every sub-rectangle:
 *
 *   best[w][h] = max( value(w, h),
 *                     max over x < w of best[x][h] + best[w-x][h],
 *                     max over y < h of best[w][y] + best[w][h-y] )
 *
 * The first term keeps the sub-rectangle whole, the second makes a vertical
 * cut, and the third makes a horizontal cut. Pieces may be reused, so the same
 * size can appear in several regions.
 *
 * Time O(W·H·(W+H)), space O(W·H) for the table.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Piece {
    w: number;
    h: number;
    value: number;
}

type Input = { width?: number; height?: number; pieces?: Piece[] };

function cells(
    best: number[][],
    width: number,
    height: number,
    computed: boolean[][],
    current: [number, number] | null,
    answer: boolean,
): VisualEntity[] {
    const out: VisualEntity[] = [];
    for (let h = 0; h <= height; h += 1) {
        for (let w = 0; w <= width; w += 1) {
            const value = best[w]?.[h] ?? 0;
            let state: EntityState = "idle";
            if (w === 0 || h === 0) state = "unvisited";
            else if (answer && w === width && h === height) state = "sorted";
            else if (current && current[0] === w && current[1] === h) state = "comparing";
            else if (computed[w]?.[h]) state = "visited";
            out.push({
                id: `cell-${h}-${w}`,
                type: "cell" as const,
                label: `${w}x${h}:${value}`,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: h, col: w, w, h },
            });
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const width = Math.max(
        1,
        Math.min(18, Math.floor(Number.isFinite(task.width) ? Number(task.width) : 4)),
    );
    const height = Math.max(
        1,
        Math.min(18, Math.floor(Number.isFinite(task.height) ? Number(task.height) : 3)),
    );
    const pieces = (
        task.pieces ?? [
            { w: 2, h: 1, value: 3 },
            { w: 3, h: 2, value: 5 },
            { w: 4, h: 3, value: 8 },
            { w: 1, h: 1, value: 1 },
            { w: 2, h: 2, value: 7 },
        ]
    ).filter((p) => p.w > 0 && p.h > 0 && Number.isFinite(p.value));

    const best: number[][] = Array.from({ length: width + 1 }, () =>
        new Array<number>(height + 1).fill(0),
    );
    const computed: boolean[][] = Array.from({ length: width + 1 }, () =>
        new Array<boolean>(height + 1).fill(false),
    );
    const valueOf = (w: number, h: number): number =>
        pieces.reduce((acc, p) => (p.w === w && p.h === h ? Math.max(acc, p.value) : acc), 0);

    let step = 0;
    const snapshot = (
        line: number,
        description: string,
        current: [number, number] | null,
        meta: Record<string, number | string>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(best, width, height, computed, current, false),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { width, height, ...meta },
    });

    yield snapshot(
        0,
        `Guillotine cutting of a ${width}x${height} sheet into ${pieces.length} piece types.`,
        null,
        {},
    );

    for (let w = 1; w <= width; w += 1) {
        for (let h = 1; h <= height; h += 1) {
            yield snapshot(
                1,
                `Sub-rectangle ${w}x${h}: solve it from smaller widths and heights.`,
                [w, h],
                { w, h },
            );

            let value = valueOf(w, h);
            let cut = "whole";
            yield snapshot(2, `${w}x${h} kept whole is worth ${value}.`, [w, h], { w, h, value });

            for (let x = 1; x < w; x += 1) {
                const candidate = (best[x]?.[h] ?? 0) + (best[w - x]?.[h] ?? 0);
                if (candidate > value) {
                    value = candidate;
                    cut = `vertical at ${x}`;
                }
                yield snapshot(
                    3,
                    `Vertical cut ${x} + ${w - x}: ${candidate} versus ${value}.`,
                    [w, h],
                    {
                        w,
                        h,
                        cut: x,
                        candidate,
                    },
                );
            }

            for (let y = 1; y < h; y += 1) {
                const candidate = (best[w]?.[y] ?? 0) + (best[w]?.[h - y] ?? 0);
                if (candidate > value) {
                    value = candidate;
                    cut = `horizontal at ${y}`;
                }
                yield snapshot(
                    4,
                    `Horizontal cut ${y} + ${h - y}: ${candidate} versus ${value}.`,
                    [w, h],
                    {
                        w,
                        h,
                        cut: y,
                        candidate,
                    },
                );
            }

            const row = best[w];
            if (row) row[h] = value;
            const flags = computed[w];
            if (flags) flags[h] = true;
            yield snapshot(1, `best[${w}][${h}] = ${value} using ${cut}.`, [w, h], { w, h, value });
        }
    }

    const answer = best[width]?.[height] ?? 0;
    yield {
        stepNumber: step,
        entities: cells(best, width, height, computed, null, true),
        edges: [],
        description: `Maximum guillotine value for ${width}x${height} is ${answer}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { width, height, answer },
    };
}

const module: AlgorithmModule = {
    id: "guillotine-cutting-2d",
    name: "Guillotine Cutting (2D)",
    category: "dynamic-programming",
    complexity: { time: "O(W·H·(W+H))", space: "O(W·H)" },
    defaultInput: {
        width: 4,
        height: 3,
        pieces: [
            { w: 2, h: 1, value: 3 },
            { w: 3, h: 2, value: 5 },
            { w: 4, h: 3, value: 8 },
            { w: 1, h: 1, value: 1 },
            { w: 2, h: 2, value: 7 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up best[w][h] for every sub-rectangle of the sheet",
        "for widths w from 1 to W and heights h from 1 to H: best[w][h] <- largest candidate",
        "start with the value of a single piece that fits exactly, or zero",
        "try every vertical cut x and combine best[x][h] with best[w-x][h]",
        "try every horizontal cut y and combine best[w][y] with best[w][h-y]",
        "report best[W][H] as the maximum guillotine value",
    ],
    education: {
        intuition:
            "Any guillotine cutting of a rectangle either sells it whole or makes one edge-to-edge cut that splits it into two independent smaller rectangles. That gives optimal substructure: the best value of a rectangle is the best over keeping it whole, every vertical split, and every horizontal split, each combining the best values of the two parts. Solving rectangles by increasing area reuses those smaller answers.",
        invariants: [
            "best[w][h] is the maximum value obtainable from a w-by-h rectangle.",
            "The table is filled in increasing width and height so both parts of every cut are already solved.",
            "Axes best[0][h] and best[w][0] are zero because an empty rectangle is worth nothing.",
            "Every candidate corresponds to a valid guillotine partition.",
        ],
        correctness:
            "Consider an optimal guillotine cutting of w-by-h. If it has no cut it is a single piece, captured by the first term. Otherwise its first cut is vertical or horizontal and splits the rectangle into two smaller ones whose values are at most the optimal values of those sizes. The recurrence tries that cut and both optimal sub-values, so it is at least as good as the optimum; it cannot exceed it because every candidate is a realizable cutting. Induction on area proves equality.",
        complexityRationale:
            "There are W*H sub-rectangles. Solving one tries W-1 vertical cuts and H-1 horizontal cuts with constant work each, for O(W*H*(W+H)) time. The table stores one number per sub-rectangle, so space is O(W*H).",
        uses: [
            "Cutting stock and trim-loss optimization in paper, glass, and steel",
            "Sheet-metal nesting and furniture panel cutting",
            "Rectangle packing when only guillotine cuts are allowed",
        ],
        references: [
            "Gilmore and Gomory, Multistage cutting stock problems of two and more dimensions, Operations Research, 1965",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 15 (rod cutting)",
        ],
        workedExample:
            "For a 4x3 sheet with 2x1 worth 3, 2x2 worth 7, 3x2 worth 5, 4x3 worth 8, and 1x1 worth 1: two 2x2 pieces cover 4x2 for 14, and the remaining 4x1 strip becomes two 2x1 pieces for 6, totaling 20. Cutting the whole 4x3 as one piece gives only 8, so the DP keeps 20.",
    },
};

export default module;
