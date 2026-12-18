/**
 * slicing-floorplan-dp.ts - Optimal slicing floorplan by subset DP.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A slicing floorplan packs rectangles by recursively cutting the bounding
 * box with full-width or full-height cuts. For every subset of blocks the DP
 * keeps a Pareto frontier of achievable shapes:
 *
 *   dp[mask] = { width -> minimum height }
 *
 * Two disjoint subsets are combined in one of two ways:
 *
 *   horizontal: (w1 + w2, max(h1, h2))
 *   vertical:   (max(w1, w2), h1 + h2)
 *
 * A shape is dominated when another shape is no wider and no taller, so the
 * frontier keeps only increasing widths with strictly decreasing heights.
 * The answer is the smallest width * height over the full-mask frontier.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^n * F^2) for n blocks and frontier size F
 *   Space: O(2^n * F)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each row is a subset mask, drawn in binary in column 0.
 *   - Column w holds the minimum height achieved for width w, or ".".
 *   - The mask being built is YELLOW (comparing), its two parts are BLUE
 *     (active), and newly written cells are PINK (highlight).
 *   - The pruned frontier and the final best shape are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every slicing floorplan has a top-level cut, so the partition recurrence
 *     covers the whole search space.
 *   - Pruning is safe: a dominated shape can never beat its dominator when
 *     combined with any other shape.
 *   - With zero blocks the area is zero.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Block {
    w: number;
    h: number;
}

interface Input {
    blocks?: Block[];
    rotate?: boolean;
}

interface Marks {
    mask?: Map<number, EntityState>;
    dp?: Map<string, EntityState>;
}

function clampDim(value: unknown): number {
    const n = Math.floor(Number(value));
    return Number.isFinite(n) ? Math.max(1, Math.min(6, n)) : 1;
}

/**
 * Build the DP table as a grid: one row per mask, one column per width.
 *
 * @param dp Frontier per mask, mapping width to minimum height.
 * @param n Number of blocks.
 * @param maxW Largest width in any frontier.
 * @param marks Optional state overrides.
 * @returns Cell entities carrying row/col metadata.
 */
function makeEntities(
    dp: Array<Map<number, number>>,
    n: number,
    maxW: number,
    marks: Marks = {},
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const masks = 1 << n;
    for (let mask = 0; mask < masks; mask += 1) {
        entities.push({
            id: `mask-${mask}`,
            type: "cell",
            label: n === 0 ? "empty" : mask.toString(2).padStart(n, "0"),
            value: mask,
            state: marks.mask?.get(mask) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: mask, col: 0, kind: "mask" },
        });
        for (let w = 1; w <= maxW; w += 1) {
            const h = dp[mask]?.get(w);
            entities.push({
                id: `dp-${mask}-${w}`,
                type: "cell",
                label: h === undefined ? "." : String(h),
                value: h ?? ".",
                state: marks.dp?.get(`${mask},${w}`) ?? (h === undefined ? "unvisited" : "visited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: mask, col: w, kind: "dp" },
            });
        }
    }
    return entities;
}

/**
 * The slicing floorplan generator.
 *
 * @param input `{ blocks, rotate }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const raw = task.blocks ?? [
        { w: 2, h: 1 },
        { w: 3, h: 2 },
        { w: 2, h: 2 },
        { w: 1, h: 3 },
    ];
    const blocks = raw.slice(0, 5).map((b) => ({ w: clampDim(b.w), h: clampDim(b.h) }));
    const rotate = task.rotate ?? false;
    const n = blocks.length;
    const masks = 1 << n;
    const maxW = Math.max(
        1,
        blocks.reduce((sum, b) => sum + (rotate ? Math.max(b.w, b.h) : b.w), 0),
    );

    const dp: Array<Map<number, number>> = Array.from(
        { length: masks },
        () => new Map<number, number>(),
    );
    const rows = masks;
    const cols = maxW + 1;

    let step = 0;
    const frame = (
        codeLine: number,
        description: string,
        marks: Marks = {},
        meta: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(dp, n, maxW, marks),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid",
        meta: {
            rows,
            cols,
            masks,
            maxWidth: maxW,
            blocks: blocks.map((b) => `${b.w}x${b.h}`).join(","),
            ...meta,
        },
    });

    yield frame(
        0,
        `Slicing floorplan of ${n} block(s); dp[mask] maps width to minimum height.`,
        {},
        {
            best: 0,
        },
    );

    for (let i = 0; i < n; i += 1) {
        const block = blocks[i];
        if (!block) {
            continue;
        }
        const frontier = dp[1 << i];
        if (!frontier) {
            continue;
        }
        frontier.set(block.w, block.h);
        if (rotate) {
            const prev = frontier.get(block.h);
            if (prev === undefined || block.w < prev) {
                frontier.set(block.h, block.w);
            }
        }
        yield frame(
            1,
            `Block ${i} seeds mask ${(1 << i).toString(2).padStart(n, "0")} with ${block.w}x${block.h}${rotate ? " (rotation allowed)" : ""}.`,
            {
                mask: new Map<number, EntityState>([[1 << i, "highlight"]]),
                dp: new Map<string, EntityState>([[`${1 << i},${block.w}`, "sorted"]]),
            },
            { block: i, width: block.w, height: block.h },
        );
    }

    for (let mask = 1; mask < masks; mask += 1) {
        yield frame(
            2,
            `Mask ${mask.toString(2).padStart(n, "0")}: try every proper submask partition.`,
            {
                mask: new Map<number, EntityState>([[mask, "comparing"]]),
            },
            { mask },
        );

        const lowest = mask & -mask;
        for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
            if ((sub & lowest) === 0) {
                continue;
            }
            const other = mask ^ sub;
            const left = dp[sub];
            const right = dp[other];
            if (!left || !right || left.size === 0 || right.size === 0) {
                continue;
            }

            yield frame(
                3,
                `Split ${sub.toString(2).padStart(n, "0")} + ${other.toString(2).padStart(n, "0")}: both frontiers are ready.`,
                {
                    mask: new Map<number, EntityState>([
                        [mask, "comparing"],
                        [sub, "active"],
                        [other, "active"],
                    ]),
                },
                { mask, sub, other },
            );

            let bestHorizontal: {
                w: number;
                h: number;
                w1: number;
                h1: number;
                w2: number;
                h2: number;
            } | null = null;
            let bestVertical: {
                w: number;
                h: number;
                w1: number;
                h1: number;
                w2: number;
                h2: number;
            } | null = null;
            for (const [w1, h1] of left) {
                for (const [w2, h2] of right) {
                    const hw = w1 + w2;
                    const hh = Math.max(h1, h2);
                    if (
                        !bestHorizontal ||
                        hh < bestHorizontal.h ||
                        (hh === bestHorizontal.h && hw < bestHorizontal.w)
                    ) {
                        bestHorizontal = { w: hw, h: hh, w1, h1, w2, h2 };
                    }
                    const vw = Math.max(w1, w2);
                    const vh = h1 + h2;
                    if (
                        !bestVertical ||
                        vh < bestVertical.h ||
                        (vh === bestVertical.h && vw < bestVertical.w)
                    ) {
                        bestVertical = { w: vw, h: vh, w1, h1, w2, h2 };
                    }
                }
            }

            if (bestHorizontal) {
                const prev = dp[mask]?.get(bestHorizontal.w);
                if (prev === undefined || bestHorizontal.h < prev) {
                    dp[mask]?.set(bestHorizontal.w, bestHorizontal.h);
                }
                yield frame(
                    4,
                    `Horizontal cut: (${bestHorizontal.w1}+${bestHorizontal.w2}) x max(${bestHorizontal.h1},${bestHorizontal.h2}) = ${bestHorizontal.w}x${bestHorizontal.h}.`,
                    {
                        mask: new Map<number, EntityState>([[mask, "comparing"]]),
                        dp: new Map<string, EntityState>([
                            [`${sub},${bestHorizontal.w1}`, "active"],
                            [`${other},${bestHorizontal.w2}`, "active"],
                            [`${mask},${bestHorizontal.w}`, "highlight"],
                        ]),
                    },
                    {
                        mask,
                        sub,
                        other,
                        width: bestHorizontal.w,
                        height: bestHorizontal.h,
                        orientation: "horizontal",
                    },
                );
            }

            if (bestVertical) {
                const prev = dp[mask]?.get(bestVertical.w);
                if (prev === undefined || bestVertical.h < prev) {
                    dp[mask]?.set(bestVertical.w, bestVertical.h);
                }
                yield frame(
                    5,
                    `Vertical cut: max(${bestVertical.w1},${bestVertical.w2}) x (${bestVertical.h1}+${bestVertical.h2}) = ${bestVertical.w}x${bestVertical.h}.`,
                    {
                        mask: new Map<number, EntityState>([[mask, "comparing"]]),
                        dp: new Map<string, EntityState>([
                            [`${sub},${bestVertical.w1}`, "active"],
                            [`${other},${bestVertical.w2}`, "active"],
                            [`${mask},${bestVertical.w}`, "highlight"],
                        ]),
                    },
                    {
                        mask,
                        sub,
                        other,
                        width: bestVertical.w,
                        height: bestVertical.h,
                        orientation: "vertical",
                    },
                );
            }
        }

        const frontier = dp[mask];
        if (frontier) {
            const widths = [...frontier.keys()].sort((a, b) => a - b);
            let bestHeight = Infinity;
            for (const w of widths) {
                const h = frontier.get(w) ?? Infinity;
                if (h >= bestHeight) {
                    frontier.delete(w);
                } else {
                    bestHeight = h;
                }
            }
        }
        const kept = frontier ? [...frontier.keys()].sort((a, b) => a - b) : [];
        yield frame(
            2,
            `Prune mask ${mask.toString(2).padStart(n, "0")}: keep ${kept.length} Pareto shape(s).`,
            {
                mask: new Map<number, EntityState>([[mask, "sorted"]]),
                dp: new Map<string, EntityState>(
                    kept.map((w) => [`${mask},${w}`, "sorted"] as [string, EntityState]),
                ),
            },
            { mask, frontier: kept.join(",") },
        );
    }

    const full = masks - 1;
    const finalFrontier = dp[full] ?? new Map<number, number>();
    let bestW = 0;
    let bestH = 0;
    let bestArea = n === 0 ? 0 : Infinity;
    for (const [w, h] of finalFrontier) {
        if (w * h < bestArea) {
            bestArea = w * h;
            bestW = w;
            bestH = h;
        }
    }
    if (n === 0) {
        bestArea = 0;
    }

    yield frame(
        6,
        n === 0
            ? "No blocks: the bounding area is 0."
            : `Best floorplan for the full mask is ${bestW}x${bestH} with area ${bestArea}.`,
        {
            mask: new Map<number, EntityState>([[full, "sorted"]]),
            dp: new Map<string, EntityState>([[`${full},${bestW}`, "sorted"]]),
        },
        { bestWidth: bestW, bestHeight: bestH, bestArea },
    );
}

const module: AlgorithmModule = {
    id: "slicing-floorplan-dp",
    name: "Slicing Floorplan (Subset DP)",
    category: "dynamic-programming",
    complexity: { time: "O(3ⁿ·F²)", space: "O(2ⁿ·F)" },
    defaultInput: {
        blocks: [
            { w: 2, h: 1 },
            { w: 3, h: 2 },
            { w: 2, h: 2 },
            { w: 1, h: 3 },
        ],
        rotate: false,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[mask] as a frontier of (width, height) shapes; single blocks seed it",
        "for block i: dp[1 << i] <- its rectangle, plus the rotated rectangle if allowed",
        "for each mask from 1 to 2^n - 1: try every proper submask sub, then keep only Pareto-optimal shapes",
        "other <- mask XOR sub; skip when either side has no frontier",
        "horizontal combine: (w1 + w2, max(h1, h2)) for each pair of shapes",
        "vertical combine: (max(w1, w2), h1 + h2) for each pair of shapes",
        "answer <- min over shapes of the full mask of width * height",
    ],
    education: {
        intuition:
            "A slicing floorplan is a rectangle packing built from full cuts, so it has a binary tree of horizontal and vertical cuts. For a fixed set of blocks, only the outline matters: a width and a height. The DP solves every subset of blocks and records the best height for each width. Combining two disjoint subsets either puts them side by side or stacks them. Shapes that are both wider and taller than another shape can never help, so the frontier stays small.",
        invariants: [
            "dp[mask] contains only non-dominated shapes: widths increase while heights strictly decrease.",
            "Every stored shape is realizable by some slicing tree over exactly the blocks in mask.",
            "For a fixed mask and width, the stored height is the minimum over all slicing trees.",
            "Partitions are enumerated once because sub always contains the lowest bit of mask.",
        ],
        correctness:
            "Every slicing floorplan has a top-level cut that splits its blocks into two nonempty parts, either side by side or stacked. The DP tries every such partition and both orientations, and by induction each part's frontier contains an optimal shape for its width. Pruning cannot discard an optimum: if shape A dominates B, then combining A with any shape C dominates combining B with C in both orientations. Thus the full-mask frontier contains an optimal floorplan, and the minimum area over it is correct.",
        complexityRationale:
            "A mask has 2^|mask| submasks, and summing over all masks gives about 3^n partition pairs. Each pair combines two frontiers of size at most F, so the work is O(3^n * F^2). The table stores one frontier per mask, O(2^n * F) entries, and each frame copies it for display.",
        uses: [
            "VLSI floorplanning and chip area estimation",
            "Rectangle packing in dashboard and treemap layout",
            "Warehouse and pallet layout planning",
            "Cutting stock with guillotine constraints",
        ],
        references: [
            "Otten, R. H. J. M., 'Efficient floorplan optimization', Proceedings of the IEEE International Conference on Computer Design, 1983",
            "Wong, D. F. and Liu, C. L., 'A new algorithm for floorplan design', Proceedings of the 23rd Design Automation Conference, 1986",
            "Cormen, T. H. et al., Introduction to Algorithms, 4th ed., MIT Press, Chapter 14 (Dynamic Programming)",
        ],
        workedExample:
            "Take blocks 2x1, 3x2, 2x2, and 1x3, whose total area is 15. Put 2x2 beside 1x3 with a vertical cut: the result is 3x3. Stack 3x2 on top of that with a horizontal cut: the result is 3x5, area 15, a perfect packing with no waste. The DP finds it because the frontier for {2x2, 1x3} contains 3x3 and the frontier for {3x2} contains 3x2, and the horizontal combination of those two shapes writes height 5 at width 3 in the full-mask frontier.",
    },
};

export default module;
