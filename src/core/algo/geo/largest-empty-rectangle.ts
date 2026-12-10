/**
 * largest-empty-rectangle.ts – Largest Empty Axis-Aligned Rectangle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a set of obstacle points inside an axis-aligned box, find the
 * axis-aligned rectangle of largest area whose interior contains no point.
 *
 * The key observation is that some optimal rectangle can be widened until its
 * left and right sides hit either an obstacle or the box boundary. So we
 * enumerate every pair of x-coordinates (left, right) drawn from
 * {box edges} ∪ {point x's}. For a fixed pair, the tallest empty band spans
 * the largest gap between consecutive y-coordinates of the points whose x lies
 * strictly between left and right (with the box's bottom and top closing the
 * ends). The best band over all strips is the answer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3 log n) – O(n^2) strips, each sorting O(n) points
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Points are nodes; the current strip's best empty rectangle is drawn with
 *     four corner nodes and four edges (CYAN / comparing).
 *   - The overall best rectangle is GREEN (sorted) on the final frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Empty point set → the whole box is the answer.
 *   - The answer is monotone: adding an obstacle can only shrink it.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];
type Box = [number, number, number, number]; // minX, minY, maxX, maxY

/** Sorted unique copy of a numeric list. */
function uniqueSorted(values: number[]): number[] {
    return [...new Set(values)].sort((a, b) => a - b);
}

/** Four corner nodes plus four edges for a rectangle. */
function rectangleVisuals(
    rect: Box,
    state: EntityState,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const [x0, y0, x1, y1] = rect;
    const corners: Array<[number, number]> = [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
    ];
    const entities: VisualEntity[] = corners.map(([x, y], index) => ({
        id: `corner-${index}`,
        type: "node" as const,
        label: "",
        value: [x, y],
        state,
        x: x * 30,
        y: -y * 30,
        width: 0,
        height: 0,
        metadata: { corner: index },
    }));
    const edges: VisualEdge[] = corners.map((_, index) => ({
        id: `rect-edge-${index}`,
        sourceId: `corner-${index}`,
        targetId: `corner-${(index + 1) % 4}`,
        label: "",
        state,
        directed: false,
    }));
    return { entities, edges };
}

/**
 * The Largest Empty Rectangle generator.
 *
 * @param input `{ points, box? }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[]; box?: Box } | null) ?? {};
    const points: Pt[] = task.points ?? [
        [2, 2],
        [5, 2],
        [2, 6],
        [8, 6],
        [5, 8],
        [8, 2],
    ];

    let box: Box = task.box ?? [0, 0, 10, 10];
    if (!task.box && points.length > 0) {
        const xs = points.map((p) => p[0]);
        const ys = points.map((p) => p[1]);
        box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
        if (box[0] === box[2]) box[2] = box[0] + 1;
        if (box[1] === box[3]) box[3] = box[1] + 1;
    }

    const pointEntities: VisualEntity[] = points.map(([x, y], index) => ({
        id: `p-${index}`,
        type: "node" as const,
        label: String(index),
        value: [x, y],
        state: "unvisited",
        x: x * 30,
        y: -y * 30,
        width: 0,
        height: 0,
        metadata: { index },
    }));

    let step = 0;
    let strips = 0;
    let best: { area: number; rect: Box } = { area: 0, rect: [box[0], box[1], box[0], box[1]] };

    yield {
        stepNumber: step++,
        entities: pointEntities.map((e) => ({ ...e })),
        edges: [],
        description: `${points.length} obstacle point(s) inside the box [${box.join(", ")}].`,
        codeLineNumber: 0,
        layout: "point",
        meta: { points: points.length, box },
    };

    const xs = uniqueSorted([box[0], box[2], ...points.map((p) => p[0])]);
    yield {
        stepNumber: step++,
        entities: pointEntities.map((e) => ({ ...e })),
        edges: [],
        description: `Distinct x-coordinates plus box sides: [${xs.join(", ")}].`,
        codeLineNumber: 1,
        layout: "point",
        meta: { xs, box },
    };

    for (let a = 0; a < xs.length; a += 1) {
        for (let b = a + 1; b < xs.length; b += 1) {
            const left = xs[a] as number;
            const right = xs[b] as number;
            strips += 1;
            yield {
                stepNumber: step++,
                entities: pointEntities.map((e) => ({ ...e })),
                edges: [],
                description: `Strip pair left=${left}, right=${right}.`,
                codeLineNumber: 2,
                layout: "point",
                meta: { left, right, strips },
            };

            const innerYs = points
                .filter((p) => p[0] > left && p[0] < right)
                .map((p) => p[1]);
            const ys = uniqueSorted([box[1], box[3], ...innerYs]);

            let stripBest = { area: 0, rect: [left, box[1], right, box[1]] as Box };
            for (let k = 0; k + 1 < ys.length; k += 1) {
                const lo = ys[k] as number;
                const hi = ys[k + 1] as number;
                const area = (right - left) * (hi - lo);
                if (area > stripBest.area) {
                    stripBest = { area, rect: [left, lo, right, hi] };
                }
            }

            if (stripBest.area > best.area) {
                best = stripBest;
            }

            const visuals = rectangleVisuals(stripBest.rect, "comparing");
            yield {
                stepNumber: step++,
                entities: [...pointEntities.map((e) => ({ ...e })), ...visuals.entities],
                edges: visuals.edges,
                description: `Sorted inner y-values: [${ys.join(", ")}].`,
                codeLineNumber: 3,
                layout: "point",
                meta: { left, right, ys },
            };
            yield {
                stepNumber: step++,
                entities: [...pointEntities.map((e) => ({ ...e })), ...visuals.entities],
                edges: visuals.edges,
                description: `Tallest empty band in the strip: height ${(stripBest.rect[3] - stripBest.rect[1]).toFixed(2)}.`,
                codeLineNumber: 4,
                layout: "point",
                meta: { left, right, stripBest },
            };
            yield {
                stepNumber: step++,
                entities: [...pointEntities.map((e) => ({ ...e })), ...visuals.entities],
                edges: visuals.edges,
                description: `Keep the band if it beats the best area: ${best.area.toFixed(2)}.`,
                codeLineNumber: 5,
                layout: "point",
                meta: {
                    left,
                    right,
                    area: stripBest.area,
                    best: best.area,
                    strips,
                },
            };
        }
    }

    const finalVisuals = rectangleVisuals(best.rect, "sorted");
    yield {
        stepNumber: step,
        entities: [...pointEntities.map((e) => ({ ...e, state: "sorted" as EntityState })), ...finalVisuals.entities],
        edges: finalVisuals.edges,
        description: `Largest empty rectangle: [${best.rect.join(", ")}] with area ${best.area.toFixed(2)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: {
            area: best.area,
            rectangle: best.rect,
            width: best.rect[2] - best.rect[0],
            height: best.rect[3] - best.rect[1],
            strips,
        },
    };
}

/** The Largest Empty Rectangle module, registered with the engine. */
const module: AlgorithmModule = {
    id: "largest-empty-rectangle",
    name: "Largest Empty Rectangle",
    category: "geometry",
    complexity: { time: "O(n^3 log n)", space: "O(n)" },
    defaultInput: {
        points: [
            [2, 2],
            [5, 2],
            [2, 6],
            [8, 6],
            [5, 8],
            [8, 2],
        ],
        box: [0, 0, 10, 10],
    },
    visualType: "point",
    run,
    pseudocode: [
        "given obstacle points and a bounding box",
        "collect every distinct x-coordinate plus the box sides",
        "for each pair left < right of x-coordinates",
        "sort the y-values of obstacles strictly between left and right",
        "take the largest y-gap as the tallest empty band in this strip",
        "keep the band with the largest area over all strips",
        "done: report the best empty rectangle and its area",
    ],
    education: {
        intuition:
            "Imagine sliding a vertical strip across the box. Inside the strip, the tallest rectangle you can fit is the biggest vertical gap between obstacle y-values. Trying every strip whose sides are pinned at obstacles or box edges finds the globally largest empty rectangle, because any optimal rectangle can be widened until its sides hit something.",
        invariants: [
            "Every candidate band contains no obstacle in its interior: the gap lies strictly between consecutive obstacle y-values for points inside the strip, and points on the strip boundary are outside the open rectangle.",
            "For a fixed strip, the tallest band uses the largest gap between consecutive y-values.",
            "The running best area never decreases and is always realizable by some empty rectangle.",
        ],
        correctness:
            "Take an optimal empty rectangle R. Push its left side left and its right side right until each touches an obstacle or the box boundary; this only grows the area and keeps it empty, so some optimal rectangle has both x-sides in the enumerated coordinate set. For that pair, R's y-interval lies inside a gap between consecutive interior obstacle y-values, so the tallest band found is at least as large as R. Conversely every band is a valid empty rectangle, so the maximum over bands is at most the optimum. The two inequalities meet at the optimum.",
        complexityRationale:
            "There are O(n) distinct x-coordinates, hence O(n^2) strips. Each strip filters O(n) points and sorts their y-values, costing O(n log n), for O(n^3 log n) total. Only O(n) working memory is needed beyond the point list.",
        uses: [
            "Placing the largest sign, label, or tooltip in a crowded chart",
            "Facility siting and land allocation around existing structures",
            "Robot free-space analysis on occupancy grids",
        ],
        references: [
            "Namaad, Hsu, and Lee, On the Maximum Empty Rectangle Problem, Discrete Applied Mathematics (1984)",
            "Chazelle, Drysdale, and Lee, Computing the Largest Empty Rectangle, SIAM J. Computing (1986)",
        ],
        workedExample:
            "Box [0,10]×[0,10] with obstacles at (5,5) only. Strips left of 5 or right of 5 have full height 10, and width up to 5, giving area 50. The strip [0,10] is split by the obstacle into bands of height 5 and width 10, also area 50. The largest empty rectangle has area 50, for example [0,0,5,10].",
    },
};

export default module;
