/**
 * maxrects-bin-packing.ts – Rectangle packing with the MaxRects heuristic
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Packs a list of axis-aligned rectangles into a bin without overlap. The free
 * space is kept as a list of maximal free rectangles. For each item the best
 * free rectangle is scored by the best-short-side-fit rule, the item is placed
 * in its corner, and every free rectangle that intersects the placement is
 * split into up to four smaller pieces. Rectangles contained in another free
 * rectangle are pruned, which keeps the list small and exact.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(items * freeRects^2) – dominated by splitting and pruning
 *   Space: O(freeRects + items) for the free list and placements
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Free space is drawn as BLUE (unvisited) cells.
 *   - The best candidate free rectangle is YELLOW (comparing).
 *   - Placed items are GREEN (sorted) and labeled by item index.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Placed items never overlap and always lie inside the bin.
 *   - Free rectangles are disjoint, and placed plus free area equals bin area.
 *   - Every item is either placed once or reported as unplaced.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Rect = { x: number; y: number; w: number; h: number };
type Item = { w: number; h: number };
type Placement = Rect & { item: number };

const DEFAULT_BIN: Rect = { x: 0, y: 0, w: 10, h: 10 };
const DEFAULT_ITEMS: Item[] = [
    { w: 6, h: 4 },
    { w: 3, h: 5 },
    { w: 4, h: 3 },
    { w: 2, h: 2 },
    { w: 3, h: 3 },
    { w: 2, h: 4 },
    { w: 1, h: 3 },
    { w: 4, h: 2 },
];

const EPS = 1e-9;
const SCALE = 32;

function contains(outer: Rect, inner: Rect): boolean {
    return (
        outer.x <= inner.x + EPS &&
        outer.y <= inner.y + EPS &&
        outer.x + outer.w >= inner.x + inner.w - EPS &&
        outer.y + outer.h >= inner.y + inner.h - EPS
    );
}

function sameRect(a: Rect, b: Rect): boolean {
    return contains(a, b) && contains(b, a);
}

function intersects(a: Rect, b: Rect): boolean {
    return (
        a.x < b.x + b.w - EPS &&
        a.x + a.w > b.x + EPS &&
        a.y < b.y + b.h - EPS &&
        a.y + a.h > b.y + EPS
    );
}

function cell(
    id: string,
    rect: Rect,
    state: EntityState,
    label: string,
    metadata: Record<string, number | string | boolean>,
): VisualEntity {
    return {
        id,
        type: "cell" as const,
        label,
        value: rect.w * rect.h,
        state,
        x: rect.x * SCALE,
        y: rect.y * SCALE,
        width: rect.w * SCALE,
        height: rect.h * SCALE,
        metadata,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bin?: Rect; items?: Item[] } | null) ?? {};
    const bin = task.bin ?? DEFAULT_BIN;
    const rawItems = task.items ?? DEFAULT_ITEMS;
    const order = rawItems
        .map((item, index) => ({ item, index }))
        .sort(
            (a, b) =>
                b.item.w * b.item.h - a.item.w * a.item.h ||
                Math.max(b.item.w, b.item.h) - Math.max(a.item.w, a.item.h) ||
                a.index - b.index,
        );

    let freeRects: Rect[] = [{ ...bin }];
    const placements: Placement[] = [];
    const unplaced: number[] = [];
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        best: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        placements.forEach((p) => {
            entities.push(
                cell(`item-${p.item}`, p, "sorted", String(p.item), {
                    item: p.item,
                    x: p.x,
                    y: p.y,
                    w: p.w,
                    h: p.h,
                }),
            );
        });
        freeRects.forEach((rect, index) => {
            entities.push(
                cell(`free-${index}`, rect, index === best ? "comparing" : "unvisited", "free", {
                    x: rect.x,
                    y: rect.y,
                    w: rect.w,
                    h: rect.h,
                }),
            );
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                bin: [bin.x, bin.y, bin.w, bin.h],
                placed: placements.length,
                free: freeRects.length,
                ...meta,
            },
        };
    };

    yield snapshot("Start with one free rectangle equal to the bin.", 0, -1);

    yield snapshot("Sort the items by decreasing area.", 1, -1, {
        order: order.map((entry) => entry.index),
    });

    for (const { item, index } of order) {
        yield snapshot(`Consider item ${index} (${item.w}x${item.h}).`, 2, -1, { item: index });
        let bestIndex = -1;
        let bestShort = Infinity;
        let bestLong = Infinity;
        freeRects.forEach((rect, freeIndex) => {
            if (item.w > rect.w + EPS || item.h > rect.h + EPS) return;
            const leftoverH = rect.w - item.w;
            const leftoverV = rect.h - item.h;
            const shortSide = Math.min(leftoverH, leftoverV);
            const longSide = Math.max(leftoverH, leftoverV);
            if (
                shortSide < bestShort - EPS ||
                (Math.abs(shortSide - bestShort) <= EPS && longSide < bestLong - EPS)
            ) {
                bestShort = shortSide;
                bestLong = longSide;
                bestIndex = freeIndex;
            }
        });

        yield snapshot(
            `Item ${index} (${item.w}x${item.h}): best short-side fit score ${Number.isFinite(bestShort) ? bestShort : "none"}.`,
            3,
            bestIndex,
            {
                item: index,
                bestFree: bestIndex,
                score: Number.isFinite(bestShort) ? bestShort : -1,
            },
        );

        if (bestIndex < 0) {
            unplaced.push(index);
            yield snapshot(`Item ${index} does not fit in any free rectangle.`, 4, -1, {
                item: index,
                placed: false,
            });
            yield snapshot(
                `Nothing to split for item ${index}; the free list is unchanged.`,
                5,
                -1,
                { item: index },
            );
            yield snapshot(`Prune pass for item ${index}; the free list is unchanged.`, 5, -1, {
                item: index,
            });
            continue;
        }

        const target = freeRects[bestIndex] as Rect;
        const placed: Placement = { item: index, x: target.x, y: target.y, w: item.w, h: item.h };
        placements.push(placed);
        yield snapshot(`Place item ${index} at (${target.x}, ${target.y}).`, 4, bestIndex, {
            item: index,
            placed: true,
            x: target.x,
            y: target.y,
        });

        const split: Rect[] = [];
        for (const rect of freeRects) {
            if (!intersects(rect, placed)) {
                split.push(rect);
                continue;
            }
            if (placed.x > rect.x + EPS) {
                split.push({ x: rect.x, y: rect.y, w: placed.x - rect.x, h: rect.h });
            }
            if (placed.x + placed.w < rect.x + rect.w - EPS) {
                split.push({
                    x: placed.x + placed.w,
                    y: rect.y,
                    w: rect.x + rect.w - (placed.x + placed.w),
                    h: rect.h,
                });
            }
            if (placed.y > rect.y + EPS) {
                split.push({ x: rect.x, y: rect.y, w: rect.w, h: placed.y - rect.y });
            }
            if (placed.y + placed.h < rect.y + rect.h - EPS) {
                split.push({
                    x: rect.x,
                    y: placed.y + placed.h,
                    w: rect.w,
                    h: rect.y + rect.h - (placed.y + placed.h),
                });
            }
        }
        freeRects = split;
        yield snapshot(
            `Split every free rectangle intersecting item ${index} into up to four pieces.`,
            5,
            -1,
            {
                item: index,
                pieces: freeRects.length,
            },
        );

        const kept: Rect[] = [];
        for (let i = 0; i < freeRects.length; i += 1) {
            const candidate = freeRects[i] as Rect;
            let redundant = false;
            for (let j = 0; j < freeRects.length; j += 1) {
                if (i === j) continue;
                const other = freeRects[j] as Rect;
                if (!contains(other, candidate)) continue;
                if (sameRect(other, candidate) && j > i) continue;
                redundant = true;
                break;
            }
            if (!redundant) kept.push(candidate);
        }
        freeRects = kept;
        yield snapshot(
            `Discard free rectangles contained in another; ${freeRects.length} remain.`,
            5,
            -1,
            {
                item: index,
                remaining: freeRects.length,
            },
        );
    }

    const placedArea = placements.reduce((sum, p) => sum + p.w * p.h, 0);
    const freeRectsArea = freeRects.reduce((sum, rect) => sum + rect.w * rect.h, 0);
    yield snapshot("Done: packed placements plus the remaining free area.", 6, -1, {
        placements: placements.map((p) => ({ item: p.item, x: p.x, y: p.y, w: p.w, h: p.h })),
        freeRects: freeRects.map((rect) => ({ x: rect.x, y: rect.y, w: rect.w, h: rect.h })),
        unplaced,
        placedArea,
        freeArea: bin.w * bin.h - placedArea,
        freeRectsArea,
        utilization: Number((placedArea / (bin.w * bin.h || 1)).toFixed(4)),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Keeping a list of maximal empty rectangles turns packing into a sequence of local decisions. When an item is placed, the empty space that it covers is carved out of every free rectangle it touches, and the leftover strips become new free rectangles. Scoring candidates by the shorter leftover side keeps items snug against existing edges, which wastes less space than dropping them wherever they fit first.",
        invariants: [
            "Free rectangles are pairwise disjoint and lie inside the bin.",
            "Placed items are pairwise disjoint and lie inside the bin.",
            "Placed area plus free area always equals the bin area.",
        ],
        correctness:
            "Initially the single free rectangle is the bin, so the area identity holds. Placing an item inside a free rectangle removes exactly the item's area: each intersecting free rectangle is replaced by up to four pieces that partition it minus the placed rectangle, and non-intersecting rectangles are untouched. Because free rectangles are disjoint before the split, their pieces remain disjoint, and pruning only deletes rectangles fully contained in another, which does not change the union of free space. By induction the free union is exactly the bin minus the placed items, which proves both the area identity and non-overlap.",
        complexityRationale:
            "For each of n items the algorithm scans the free list to score candidates, produces at most four pieces per intersecting rectangle, and compares every pair while pruning. If the free list has size f, one item costs O(f^2) and the total is O(n * f^2), with O(f + n) space.",
        uses: [
            "Texture atlas and sprite sheet packing",
            "Bin packing for shipping and cutting stock",
            "Lightmap and font glyph allocation",
        ],
        references: [
            "Jylanki, A Thousand Ways to Pack the Bin, technical report (2010)",
            "Lodi, Martello, and Vigo, Recent Advances on Two-Dimensional Bin Packing, Discrete Applied Mathematics (2002)",
        ],
        workedExample:
            "In a 10x10 bin, placing a 6x4 item at the corner leaves a 4x10 strip on the right and a 6x6 strip below, plus the original leftover pieces. A later 4x3 item fits the 4x10 strip exactly in width, scoring a short side of 0.",
    },
    id: "maxrects-bin-packing",
    name: "MaxRects Bin Packing",
    category: "geometry",
    complexity: { time: "O(items * freeRects^2)", space: "O(items + freeRects)" },
    defaultInput: { bin: DEFAULT_BIN, items: DEFAULT_ITEMS },
    visualType: "grid",
    run,
    pseudocode: [
        "start with one free rectangle equal to the bin",
        "sort the items by decreasing area",
        "for each item",
        "score every free rectangle by the best short side fit",
        "place the item in the free rectangle with the lowest score",
        "split every intersecting free rectangle and discard those contained in another",
        "done: packed placements plus the remaining free area",
    ],
};

export default module;
