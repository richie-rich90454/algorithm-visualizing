/**
 * stereo-matching-dp.ts - Stereo correspondence on a scanline by DP.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Left and right camera images see the same scene shifted by a disparity.
 * For a scanline, matching left pixel x to right pixel x-d costs the absolute
 * intensity difference, and neighboring disparities should not jump wildly.
 * With dp[x][d] the cheapest cost for the first x+1 left pixels ending at
 * disparity d:
 *
 *   dp[x][d] = |L[x] - R[x-d]|
 *              + min over p of dp[x-1][p] + lambda * |d - p|.
 *
 * The smoothness term lambda penalizes disparity changes. The final disparity
 * map is recovered from stored argmin predecessors. This is the dynamic
 * programming formulation of the classic scanline stereo algorithm.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * D^2) for n left pixels and D+1 disparities
 *   Space: O(n * D)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 labels the disparities.
 *   - Rows 1..n are dp[x][d] for each left pixel x.
 *   - The cell being computed is YELLOW (comparing), the previous disparity is
 *     BLUE (active), and a new best is PINK (highlight).
 *   - The final disparity path is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - With lambda = 0 every pixel picks its independently cheapest disparity.
 *   - A larger lambda produces smoother, flatter disparity maps.
 *   - If no disparity is valid the answer is -1 (no correspondence).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    left?: number[];
    right?: number[];
    maxDisparity?: number;
    smoothness?: number;
}

interface Marks {
    header?: Map<number, EntityState>;
    dp?: Map<string, EntityState>;
}

function makeEntities(
    dp: number[][],
    disparities: number,
    leftCount: number,
    marks: Marks = {},
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let d = 0; d <= disparities; d += 1) {
        entities.push({
            id: `hdr-${d}`,
            type: "cell",
            label: `d=${d}`,
            value: d,
            state: marks.header?.get(d) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: d, kind: "header" },
        });
    }
    for (let x = 0; x < leftCount; x += 1) {
        const row = dp[x];
        if (!row) {
            continue;
        }
        for (let d = 0; d <= disparities; d += 1) {
            const value = row[d] ?? Infinity;
            const present = Number.isFinite(value);
            entities.push({
                id: `dp-${x}-${d}`,
                type: "cell",
                label: present ? String(Math.round(value)) : ".",
                value: present ? value : ".",
                state: marks.dp?.get(`${x},${d}`) ?? (present ? "visited" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: x + 1, col: d, kind: "dp" },
            });
        }
    }
    return entities;
}

/**
 * The stereo matching generator.
 *
 * @param input `{ left, right, maxDisparity, smoothness }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const left = (task.left ?? [20, 20, 30, 40, 50, 60, 70]).slice(0, 10).map((v) => Math.max(0, Math.min(255, Math.floor(Number(v)))));
    const right = (task.right ?? [20, 30, 40, 50, 60, 70]).slice(0, 10).map((v) => Math.max(0, Math.min(255, Math.floor(Number(v)))));
    const disparities = Math.max(0, Math.min(6, Math.floor(Number(task.maxDisparity ?? 3))));
    const smoothness = Math.max(0, Math.min(20, Number(task.smoothness ?? 2)));
    const n = left.length;
    const m = right.length;

    const dp: number[][] = Array.from({ length: n }, () => new Array<number>(disparities + 1).fill(Infinity));
    const parent: number[][] = Array.from({ length: n }, () => new Array<number>(disparities + 1).fill(-1));
    const match = (x: number, d: number): number => {
        const y = x - d;
        if (y < 0 || y >= m) {
            return Infinity;
        }
        return Math.abs((left[x] ?? 0) - (right[y] ?? 0));
    };

    const rows = n + 1;
    const cols = disparities + 1;

    let step = 0;
    const frame = (
        codeLine: number,
        description: string,
        marks: Marks = {},
        meta: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(dp, disparities, n, marks),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid",
        meta: { rows, cols, left: left.length, right: right.length, maxDisparity: disparities, smoothness, ...meta },
    });

    yield frame(0, `Stereo scanline: ${n} left pixel(s), ${m} right pixel(s), disparities 0..${disparities}, smoothness ${smoothness}.`, {}, {
        answer: n === 0 ? 0 : -1,
    });

    if (n === 0) {
        yield frame(7, "No left pixels: the disparity cost is 0.", {}, { answer: 0 });
        return;
    }

    for (let d = 0; d <= disparities; d += 1) {
        const cost = match(0, d);
        if (!Number.isFinite(cost)) {
            continue;
        }
        dp[0]![d] = cost;
        yield frame(1, `Base pixel 0 at disparity ${d}: |L[0] - R[${0 - d}]| = ${cost}.`, {
            header: new Map<number, EntityState>([[d, "active"]]),
            dp: new Map<string, EntityState>([[`0,${d}`, "highlight"]]),
        }, { x: 0, disparity: d, match: cost });
    }

    for (let x = 1; x < n; x += 1) {
        yield frame(2, `Left pixel ${x}: fill every valid disparity.`, {
            dp: new Map<string, EntityState>(Array.from({ length: disparities + 1 }, (_, d) => [`${x},${d}`, "comparing"] as [string, EntityState])),
        }, { x });

        for (let d = 0; d <= disparities; d += 1) {
            const cost = match(x, d);
            if (!Number.isFinite(cost)) {
                continue;
            }
            yield frame(3, `Disparity ${d}: right pixel ${x - d} gives match cost ${cost}.`, {
                header: new Map<number, EntityState>([[d, "active"]]),
                dp: new Map<string, EntityState>([[`${x},${d}`, "comparing"]]),
            }, { x, disparity: d, match: cost });

            let best = Infinity;
            let bestPrev = -1;
            for (let p = 0; p <= disparities; p += 1) {
                const prev = dp[x - 1]?.[p] ?? Infinity;
                if (!Number.isFinite(prev)) {
                    continue;
                }
                const smooth = smoothness * Math.abs(d - p);
                const candidate = prev + smooth;
                yield frame(4, `From disparity ${p}: ${Math.round(prev)} + ${smooth} = ${Math.round(candidate)}.`, {
                    dp: new Map<string, EntityState>([
                        [`${x - 1},${p}`, "active"],
                        [`${x},${d}`, "comparing"],
                    ]),
                }, { x, disparity: d, previous: p, smoothnessCost: smooth, candidate });
                if (candidate < best) {
                    best = candidate;
                    bestPrev = p;
                    yield frame(5, `New best for (${x}, ${d}): ${Math.round(cost)} + ${Math.round(best)} = ${Math.round(cost + best)}.`, {
                        dp: new Map<string, EntityState>([[`${x},${d}`, "highlight"]]),
                    }, { x, disparity: d, best, previous: p });
                }
            }

            if (bestPrev >= 0) {
                dp[x]![d] = cost + best;
                parent[x]![d] = bestPrev;
            }
        }

        const row = dp[x] ?? [];
        let minValue = Infinity;
        let minD = -1;
        for (let d = 0; d <= disparities; d += 1) {
            const value = row[d] ?? Infinity;
            if (value < minValue) {
                minValue = value;
                minD = d;
            }
        }
        yield frame(6, Number.isFinite(minValue) ? `Row ${x}: minimum is ${Math.round(minValue)} at disparity ${minD}.` : `Row ${x}: no valid disparity.`, {
            dp: new Map<string, EntityState>(minD >= 0 ? [[`${x},${minD}`, "sorted"]] : []),
        }, { x, minDisparity: minD, minCost: Number.isFinite(minValue) ? minValue : -1 });
    }

    const lastRow = dp[n - 1] ?? [];
    let bestD = -1;
    let bestCost = Infinity;
    for (let d = 0; d <= disparities; d += 1) {
        const value = lastRow[d] ?? Infinity;
        if (value < bestCost) {
            bestCost = value;
            bestD = d;
        }
    }

    const pathMarks = new Map<string, EntityState>();
    const path: number[] = [];
    let d = bestD;
    for (let x = n - 1; x >= 0 && d >= 0; x -= 1) {
        pathMarks.set(`${x},${d}`, "sorted");
        path.unshift(d);
        d = parent[x]?.[d] ?? -1;
    }

    const answer = Number.isFinite(bestCost) ? bestCost : -1;
    yield frame(
        7,
        answer >= 0
            ? `Minimum cost ${Math.round(answer)} with disparity path ${path.join(" ")}.`
            : "No disparity path exists for this scanline.",
        { dp: pathMarks },
        { answer, disparityMap: path.join(" ") },
    );
}

const module: AlgorithmModule = {
    id: "stereo-matching-dp",
    name: "Stereo Matching (Scanline DP)",
    category: "dynamic-programming",
    complexity: { time: "O(n·D²)", space: "O(n·D)" },
    defaultInput: {
        left: [20, 20, 30, 40, 50, 60, 70],
        right: [20, 30, 40, 50, 60, 70],
        maxDisparity: 3,
        smoothness: 2,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[x][d] <- infinity for every left pixel x and disparity d",
        "base: dp[0][d] <- |L[0] - R[-d]| when right index -d is valid",
        "for each left pixel x from 1 to n-1 in order",
        "for each disparity d with a valid right pixel x-d: match <- |L[x] - R[x-d]|",
        "for each previous disparity p: candidate <- dp[x-1][p] + smoothness * |d - p|",
        "dp[x][d] <- match + min over p of candidate; store the best p",
        "keep the minimum over all disparities once the last pixel is filled",
        "answer <- min over d of dp[n-1][d]; backtrace the disparity map from the stored parents",
    ],
    education: {
        intuition:
            "Matching two camera scanlines is a chain of decisions: each left pixel picks a disparity, which fixes the right pixel it compares against. A good match has similar intensities, and neighboring pixels usually have similar disparities. The DP balances those two goals. It fills a table of best cost per left pixel and disparity, where each cell looks at every previous disparity and adds a penalty proportional to the jump.",
        invariants: [
            "dp[x][d] is the minimum total cost for left pixels 0..x with disparity d at pixel x.",
            "A cell exists only when right pixel x-d is inside the right scanline.",
            "The transition adds |L[x] - R[x-d]| plus lambda * |d - p| to a finite predecessor.",
            "The stored parent is the argmin predecessor for that cell.",
        ],
        correctness:
            "Any disparity assignment for the first x+1 pixels ends in some disparity d and has a predecessor p at pixel x-1. Its cost is the cost of that prefix plus the match at x and the smoothness term. The DP takes the minimum over every p, so by induction dp[x][d] is optimal for each ending disparity. Taking the minimum over the last row gives the best assignment, and parents reconstruct it.",
        complexityRationale:
            "There are n*(D+1) cells and each scans D+1 predecessors, so the work is O(n*D^2). The table and parent matrix hold O(n*D) entries, and every frame copies the table for display.",
        uses: [
            "Depth estimation from stereo camera pairs",
            "3D reconstruction and autonomous driving",
            "View synthesis and image-based rendering",
            "Scanline seam finding and image stitching",
        ],
        references: [
            "Ohta, Y. and Kanade, T., 'Stereo by intra- and inter-scanline search using dynamic programming', IEEE Transactions on Pattern Analysis and Machine Intelligence 7(2), 1985",
            "Scharstein, D. and Szeliski, R., 'A taxonomy and evaluation of dense two-frame stereo correspondence algorithms', International Journal of Computer Vision 47, 2002",
            "Cormen, T. H. et al., Introduction to Algorithms, 4th ed., MIT Press, Chapter 14 (Dynamic Programming)",
        ],
        workedExample:
            "With left = [20, 20, 30, 40] and right = [20, 30, 40], the first pixel can only use disparity 0 and costs 0. At the second pixel, disparity 1 compares 20 with 20 for a match cost of 0, but adds a smoothness penalty of 2 for switching from 0 to 1; disparity 0 compares 20 with 30 for cost 10. The DP keeps disparity 1, and the rest of the scanline follows it at zero match cost, for a total of 2.",
    },
};

export default module;
