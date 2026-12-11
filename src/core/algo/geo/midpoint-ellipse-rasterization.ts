/**
 * midpoint-ellipse-rasterization.ts – Midpoint (Bresenham-style) ellipse rasterization.
 *
 * Starting at the top of the ellipse (0, ry) the algorithm walks the boundary in
 * two regions. While the tangent slope is shallow it advances x and uses an
 * integer decision parameter to decide whether y must drop; once the slope is
 * steep it advances y instead. Every accepted point is mirrored into all four
 * quadrants, so one decision paints four pixels.
 *
 * Time: O(rx + ry) boundary steps. Space: O(rx + ry) plotted points.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

function node(id: string, p: Pt, state: EntityState, label: string): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [p[0], p[1]],
        state,
        x: p[0],
        y: p[1],
        width: 0,
        height: 0,
        metadata: {},
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { cx?: number; cy?: number; rx?: number; ry?: number } | null) ?? {};
    const cx = task.cx ?? 0;
    const cy = task.cy ?? 0;
    const rx = Math.max(1, Math.round(task.rx ?? 8));
    const ry = Math.max(1, Math.round(task.ry ?? 5));

    const plotted: Pt[] = [];
    const seen = new Set<string>();
    const plot = (x: number, y: number): void => {
        const mirrors: Pt[] = [
            [x, y],
            [-x, y],
            [x, -y],
            [-x, -y],
        ];
        for (const [dx, dy] of mirrors) {
            const key = `${dx},${dy}`;
            if (!seen.has(key)) {
                seen.add(key);
                plotted.push([cx + dx, cy + dy]);
            }
        }
    };

    let step = 0;
    const emit = (
        codeLineNumber: number,
        description: string,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: plotted.map((p, index) =>
                node(`p-${index}`, p, index >= plotted.length - 4 ? "active" : "sorted", `${p[0]},${p[1]}`),
            ),
            edges: [],
            description,
            codeLineNumber,
            layout: "point",
            meta: {
                points: plotted.flatMap((p) => [p[0], p[1]]),
                pointCount: plotted.length,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Ellipse centered at (${cx}, ${cy}) with radii rx=${rx}, ry=${ry}.`);

    let x = 0;
    let y = ry;
    const rx2 = rx * rx;
    const ry2 = ry * ry;
    let d1 = ry2 - rx2 * ry + 0.25 * rx2;
    yield emit(1, "Region 1: the tangent slope is shallow, so advance x.");

    while (2 * ry2 * x < 2 * rx2 * y) {
        plot(x, y);
        yield emit(2, `Plot the four symmetric points for (${x}, ${y}).`);
        if (d1 < 0) {
            d1 += ry2 * (2 * x + 3);
            x += 1;
        } else {
            d1 += ry2 * (2 * x + 3) + rx2 * (-2 * y + 2);
            x += 1;
            y -= 1;
        }
        yield emit(3, `Decision d1=${d1.toFixed(2)}; now testing (${x}, ${y}).`);
    }

    let d2 = ry2 * (x + 0.5) * (x + 0.5) + rx2 * (y - 1) * (y - 1) - rx2 * ry2;
    yield emit(4, "Region 2: the tangent slope is steep, so advance y.");

    while (y >= 0) {
        plot(x, y);
        yield emit(5, `Plot (${x}, ${y}) and its mirrors in region 2.`);
        if (d2 > 0) {
            d2 += rx2 * (-2 * y + 3);
            y -= 1;
        } else {
            d2 += ry2 * (2 * x + 2) + rx2 * (-2 * y + 3);
            x += 1;
            y -= 1;
        }
    }

    yield emit(6, `Done: ${plotted.length} boundary points trace the ellipse outline.`);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An ellipse is the set of points whose scaled distance from the center equals one. Walking from the top of the curve, the tangent starts nearly horizontal and ends nearly vertical, so the rasterizer splits the walk into a shallow region where x is the driving axis and a steep region where y is. A decision parameter compares the true curve with the midpoint between two candidate pixels, choosing the closer one without any division.",
        invariants: [
            "Every plotted point is the mirror image of a decision made in the first quadrant.",
            "In region 1 the loop maintains 2*ry^2*x < 2*rx^2*y, so the tangent slope stays below one in magnitude.",
            "The decision parameter keeps the sign of the implicit ellipse function at the next midpoint.",
        ],
        correctness:
            "The implicit function f(x, y) = ry^2*x^2 + rx^2*y^2 - rx^2*ry^2 is negative inside the ellipse and positive outside. At each step the algorithm evaluates f at the midpoint between the two candidate pixels. A negative value means the curve passes closer to the pixel that keeps y, so y stays; a nonnegative value means the curve is closer to the pixel below, so y drops. Because f changes sign exactly once across the boundary and the midpoint test picks the side with the smaller error, the painted pixels stay within half a pixel of the true ellipse. Mirroring the first-quadrant decisions fills the remaining three quadrants exactly.",
        complexityRationale:
            "Region 1 performs one iteration per increase of x, and region 2 one iteration per decrease of y, so the loop count is bounded by rx + ry. Each iteration does constant work. Storing the deduplicated boundary points takes O(rx + ry) space.",
        uses: [
            "Drawing ellipse primitives in canvas and GUI toolkits",
            "Rasterizing circular apertures and lens outlines in imaging",
            "Plotting confidence ellipses for covariance data",
        ],
        references: [
            "Foley, van Dam, Feiner, Hughes, Computer Graphics: Principles and Practice, Addison-Wesley",
            "Hearn and Baker, Computer Graphics with OpenGL, Pearson",
            "Bresenham, A linear algorithm for incremental digital display of circular arcs, CACM 1977",
        ],
        workedExample:
            "For rx = 8 and ry = 5 the walk starts at (0, 5). The first midpoint test keeps y = 5 while x grows, then the decision value turns positive and y drops to 4, 3, and so on. Region 2 takes over near x = 7, y = 2 and finishes at the rightmost point (8, 0). Mirroring every decision produces the full 32-pixel outline.",
    },
    id: "midpoint-ellipse-rasterization",
    name: "Midpoint Ellipse Rasterization",
    category: "geometry",
    complexity: { time: "O(rx + ry)", space: "O(rx + ry)" },
    defaultInput: { cx: 0, cy: 0, rx: 8, ry: 5 },
    visualType: "point",
    run,
    pseudocode: [
        "start at the top of the ellipse: x = 0, y = ry",
        "region 1: while the tangent slope is shallow, advance x",
        "plot the four symmetric points (±x, ±y)",
        "update the decision parameter and move x (and maybe y)",
        "region 2: switch when the tangent slope becomes steep",
        "plot and advance y (and maybe x) until y < 0",
        "done: the plotted points trace the ellipse outline",
    ],
};

export default module;
