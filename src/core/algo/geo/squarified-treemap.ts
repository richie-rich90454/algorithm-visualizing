/**
 * squarified-treemap.ts – Squarified treemap layout
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A treemap packs weighted items into a rectangle, giving each item an area
 * proportional to its weight. Naive slicing produces long slivers, so the
 * squarified algorithm (Bruls, Huizing, van Wijk) grows a row along the
 * shorter side of the remaining rectangle and keeps adding items only while
 * the worst aspect ratio in the row improves. When the row is finished it is
 * placed, and the leftover rectangle is filled recursively.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n + n · rows) – sort plus worst-ratio trials
 *   Space: O(n) – items and placed rectangles
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Placed rectangles are GREEN cells labeled with their item index.
 *   - The row under construction is YELLOW (comparing).
 *   - The remaining free rectangle is GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every rectangle's area is its weight's share of the whole rectangle.
 *   - Squarified rows keep aspect ratios far closer to 1 than slicing.
 *   - Rectangles are disjoint and stay inside the target rectangle.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type Item = { index: number; weight: number; area: number };
type Rect = { x: number; y: number; w: number; h: number };

const WIDTH = 600;
const HEIGHT = 400;
const DEFAULT_WEIGHTS = [6, 6, 4, 3, 2, 2, 1];

/** Worst aspect ratio of a candidate row along a side of length `side`. */
function worst(row: Item[], side: number): number {
    const total = row.reduce((sum, item) => sum + item.area, 0);
    const side2 = side * side;
    let result = 1;
    for (const item of row) {
        if (item.area <= 0) continue;
        const ratio = Math.max((side2 * item.area) / (total * total), (total * total) / (side2 * item.area));
        result = Math.max(result, ratio);
    }
    return result;
}

/** Place a row of items as rectangles inside `rect`. */
function rowRects(row: Item[], rect: Rect): Rect[] {
    const total = row.reduce((sum, item) => sum + item.area, 0);
    if (total <= 0) return row.map(() => ({ x: rect.x, y: rect.y, w: 0, h: 0 }));
    if (rect.w >= rect.h) {
        const width = total / rect.h;
        let y = rect.y;
        return row.map((item) => {
            const height = (item.area / total) * rect.h;
            const result = { x: rect.x, y, w: width, h: height };
            y += height;
            return result;
        });
    }
    const height = total / rect.w;
    let x = rect.x;
    return row.map((item) => {
        const width = (item.area / total) * rect.w;
        const result = { x, y: rect.y, w: width, h: height };
        x += width;
        return result;
    });
}

function cell(id: string, rect: Rect, label: string, state: VisualEntity["state"], metadata: Record<string, number>): VisualEntity {
    return {
        id,
        type: "cell",
        label,
        value: label,
        state,
        x: rect.x,
        y: rect.y,
        width: rect.w,
        height: rect.h,
        metadata,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { weights?: number[]; width?: number; height?: number } | null) ?? {};
    const raw = Array.isArray(task.weights) && task.weights.length > 0 ? task.weights : DEFAULT_WEIGHTS;
    const width = typeof task.width === "number" && task.width > 0 ? task.width : WIDTH;
    const height = typeof task.height === "number" && task.height > 0 ? task.height : HEIGHT;
    const totalWeight = raw.reduce((sum, value) => sum + Math.max(0, value), 0) || 1;

    let step = 0;
    const placed: VisualEntity[] = [];
    let remaining: Rect = { x: 0, y: 0, w: width, h: height };

    const remainingEntity = (state: VisualEntity["state"] = "unvisited"): VisualEntity[] =>
        remaining.w > 0 && remaining.h > 0
            ? [cell("remaining", remaining, "", state, { x: remaining.x, y: remaining.y, w: remaining.w, h: remaining.h })]
            : [];

    const snapshot = (row: VisualEntity[] = []) => ({
        entities: [...placed.map((item) => ({ ...item })), ...row, ...remainingEntity()],
        edges: [],
    });

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `${raw.length} items must fill a ${width} by ${height} rectangle.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { weights: raw.map((value) => Math.max(0, value)), width, height },
    };
    step += 1;

    const items: Item[] = raw.map((weight, index) => ({
        index,
        weight: Math.max(0, weight),
        area: (Math.max(0, weight) / totalWeight) * width * height,
    }));

    yield {
        stepNumber: step,
        ...snapshot(),
        description: "Scaled every weight into a pixel area that sums to the rectangle.",
        codeLineNumber: 1,
        layout: "point",
        meta: { totalArea: width * height },
    };
    step += 1;

    items.sort((a, b) => b.area - a.area || a.index - b.index);

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `Sorted by area: [${items.map((item) => item.index).join(", ")}].`,
        codeLineNumber: 2,
        layout: "point",
        meta: { order: items.map((item) => item.index) },
    };
    step += 1;

    const queue = [...items];

    while (queue.length > 0) {
        if (remaining.w <= 1e-9 || remaining.h <= 1e-9) {
            for (const item of queue) {
                placed.push(
                    cell(`rect-${item.index}`, { x: remaining.x, y: remaining.y, w: 0, h: 0 }, String(item.index), "sorted", {
                        index: item.index,
                        weight: item.weight,
                        x: remaining.x,
                        y: remaining.y,
                        w: 0,
                        h: 0,
                    }),
                );
            }
            queue.length = 0;
            break;
        }
        const row: Item[] = [queue.shift()!];
        const side = Math.min(remaining.w, remaining.h);
        let best = worst(row, side);

        const rowSnapshot = (state: VisualEntity["state"]) =>
            rowRects(row, remaining).map((rect, i) =>
                cell(`rect-${row[i]!.index}`, rect, String(row[i]!.index), state, {
                    index: row[i]!.index,
                    weight: row[i]!.weight,
                    x: rect.x,
                    y: rect.y,
                    w: rect.w,
                    h: rect.h,
                }),
            );

        yield {
            stepNumber: step,
            ...snapshot(rowSnapshot("comparing")),
            description: `Started a row with item ${row[0]!.index}; worst aspect ratio ${best.toFixed(3)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { row: row.map((item) => item.index), worst: best },
        };
        step += 1;

        while (queue.length > 0) {
            const candidate = queue[0]!;
            const trial = [...row, candidate];
            const trialWorst = worst(trial, side);

            yield {
                stepNumber: step,
                ...snapshot(
                    rowRects(trial, remaining).map((rect, i) =>
                        cell(`rect-${trial[i]!.index}`, rect, String(trial[i]!.index), "comparing", {
                            index: trial[i]!.index,
                            weight: trial[i]!.weight,
                            x: rect.x,
                            y: rect.y,
                            w: rect.w,
                            h: rect.h,
                        }),
                    ),
                ),
                description: `Adding item ${candidate.index} would change the worst ratio from ${best.toFixed(3)} to ${trialWorst.toFixed(3)}.`,
                codeLineNumber: 4,
                layout: "point",
                meta: { candidate: candidate.index, before: best, after: trialWorst },
            };
            step += 1;

            if (trialWorst > best) break;
            row.push(queue.shift()!);
            best = trialWorst;
        }

        const rects = rowRects(row, remaining);
        row.forEach((item, i) => {
            const rect = rects[i]!;
            placed.push(
                cell(`rect-${item.index}`, rect, String(item.index), "sorted", {
                    index: item.index,
                    weight: item.weight,
                    x: rect.x,
                    y: rect.y,
                    w: rect.w,
                    h: rect.h,
                }),
            );
        });

        if (remaining.w >= remaining.h) {
            const rowWidth = row.reduce((sum, item) => sum + item.area, 0) / remaining.h;
            remaining = {
                x: remaining.x + rowWidth,
                y: remaining.y,
                w: Math.max(0, remaining.w - rowWidth),
                h: remaining.h,
            };
        } else {
            const rowHeight = row.reduce((sum, item) => sum + item.area, 0) / remaining.w;
            remaining = {
                x: remaining.x,
                y: remaining.y + rowHeight,
                w: remaining.w,
                h: Math.max(0, remaining.h - rowHeight),
            };
        }

        yield {
            stepNumber: step,
            ...snapshot(),
            description: `Placed row [${row.map((item) => item.index).join(", ")}] and shrank the free rectangle.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { row: row.map((item) => item.index), placedCount: placed.length },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `Done: ${placed.length} rectangles tile the target with areas proportional to their weights.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { rectangles: placed.length },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Give each item a slice of a rectangle in proportion to its weight, but choose the slices so they stay close to square. The squarified algorithm does this greedily: it fixes a row against the shorter side and stops adding items exactly when the next one would make the row skinnier. The leftover rectangle is filled the same way.",
        invariants: [
            "Placed rectangles are disjoint and inside the target.",
            "The remaining rectangle's area equals the total area of unplaced items.",
            "Each item's area is its weight divided by the total weight times the whole area.",
        ],
        correctness:
            "Normalizing the weights to areas makes the remaining rectangle's area equal the sum of the remaining item areas, so the loop is always consistent. A row is placed only after every item in it has been assigned a rectangle whose area is its share of the row, and the row consumes exactly its area from the rectangle. By induction over rows the final collection has the right areas, and the shrinking rectangle guarantees the packing stays inside and disjoint.",
        complexityRationale:
            "Sorting costs O(n log n). Each candidate insertion recomputes the worst ratio over the current row, so the trial work is O(n) per item in the worst case and O(n · rows) overall. The item and rectangle lists use O(n) space.",
        uses: [
            "Disk-usage and file-system browsers",
            "Financial and hierarchical data dashboards",
            "Portfolio and budget breakdowns where area encodes magnitude",
        ],
        references: [
            "Bruls, Huizing, and van Wijk, Squarified Treemaps, Eurographics/IEEE Joint Visualization Symposium (2000)",
            "Shneiderman, Tree Visualization with Tree-Maps, ACM Transactions on Graphics 11 (1992)",
        ],
        workedExample:
            "Weights 6, 6, 4, 3, 2, 2, 1 in a 600 by 400 box sum to 24, so each unit of weight is 10,000 px². The first row takes the two 6s: their combined area is 120,000 px², and along the short side of 400 they form a 300 by 400 strip, or two 300 by 200 rectangles with aspect ratio 1.5.",
    },

    id: "squarified-treemap",
    name: "Squarified Treemap",
    category: "geometry",
    complexity: { time: "O(n log n + n · rows)", space: "O(n)" },
    defaultInput: { weights: DEFAULT_WEIGHTS, width: WIDTH, height: HEIGHT },
    visualType: "point",
    run,
    pseudocode: [
        "start from the item weights and the target rectangle",
        "scale the weights so their areas fill the rectangle",
        "sort the items from largest to smallest",
        "grow a row along the shorter side while the worst aspect ratio improves",
        "compare the worst aspect ratio with and without the next item",
        "place the finished row and recurse on the remaining rectangle",
        "done: every item is a rectangle with area proportional to its weight",
    ],
};

export default module;
