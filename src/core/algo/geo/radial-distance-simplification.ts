/**
 * radial-distance-simplification.ts - Radial Distance Simplification
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Thins a polyline with the simplest possible rule: walk the points in order,
 * and keep a point only when it is at least `tolerance` away from the last
 * point that was kept. The first point is always kept and the last point is
 * kept even if it falls inside the tolerance, so the polyline never loses its
 * endpoints.
 *
 * This is the radial-distance filter used in GPS logging and embedded
 * trackers, where the goal is to cut storage without ever moving a retained
 * vertex.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n) for the output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Original points are nodes in a row, joined by the input polyline.
 *   - The point under consideration is YELLOW (comparing).
 *   - Kept points and the simplified polyline are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The kept points are a subsequence of the input.
 *   - The first and last input points are always kept.
 *   - Every consecutive kept pair, except possibly the final forced one, is at
 *     least `tolerance` apart.
 */
import type {
    AlgorithmModule,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Pt = [number, number];

function toNumber(value: unknown): number {
    return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function parseInput(input: unknown): { points: Pt[]; tolerance: number } {
    const task = (input as { points?: unknown; tolerance?: unknown } | null) ?? {};
    const raw = Array.isArray(task.points) ? task.points : [];
    const points: Pt[] = [];
    for (const entry of raw) {
        if (Array.isArray(entry) && entry.length >= 2) {
            points.push([toNumber(entry[0]), toNumber(entry[1])]);
        }
    }
    const tolerance = Math.max(toNumber(task.tolerance) || 2.5, 1e-6);
    if (points.length < 2) {
        return {
            points: [
                [0, 0],
                [1, 0.2],
                [2, 0.1],
                [3, 0.3],
                [4, 0.2],
                [5, 0.4],
                [6, 0.3],
                [7, 0.5],
                [8, 0.4],
                [9, 0.6],
                [9.5, 0.55],
            ],
            tolerance,
        };
    }
    return { points, tolerance };
}

/**
 * Radial distance simplification generator.
 *
 * @param input `{ points: number[][], tolerance?: number }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { points, tolerance } = parseInput(input);
    const scale = 55;
    const kept: number[] = [0];
    let cursor = 0;
    let step = 0;

    const snapshot = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const keptSet = new Set(kept);
        const entities: VisualEntity[] = points.map((point, index) => ({
            id: `p-${index}`,
            type: "node",
            label: `${index}`,
            value: point,
            state: index === cursor ? "comparing" : keptSet.has(index) ? "sorted" : "unvisited",
            x: point[0] * scale,
            y: -point[1] * scale,
            width: 0,
            height: 0,
            metadata: { x: point[0], y: point[1], index },
        }));
        const edges: VisualEdge[] = [];
        for (let index = 0; index < points.length - 1; index += 1) {
            edges.push({
                id: `pe-${index}`,
                sourceId: `p-${index}`,
                targetId: `p-${index + 1}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
        for (let index = 0; index < kept.length - 1; index += 1) {
            const from = kept[index] ?? 0;
            const to = kept[index + 1] ?? 0;
            edges.push({
                id: `se-${index}`,
                sourceId: `p-${from}`,
                targetId: `p-${to}`,
                label: "",
                state: "sorted",
                directed: false,
            });
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta,
        };
    };

    yield snapshot(0, `Start: keep the first point; tolerance = ${tolerance}.`, {
        tolerance,
        kept: 1,
    });

    for (let index = 1; index < points.length; index += 1) {
        cursor = index;
        const current = points[index] ?? [0, 0];
        const anchor = points[kept[kept.length - 1] ?? 0] ?? [0, 0];
        const d = Math.hypot(current[0] - anchor[0], current[1] - anchor[1]);
        yield snapshot(1, `Consider point ${index}.`, { index, kept: kept.length });
        yield snapshot(
            2,
            `Distance to the last kept point ${kept[kept.length - 1]} is ${d.toFixed(4)}.`,
            { index, distance: Number(d.toFixed(6)), anchor: kept[kept.length - 1] ?? 0 },
        );
        yield snapshot(
            3,
            `Compare d = ${d.toFixed(4)} with tolerance ${tolerance.toFixed(4)}.`,
            { index, distance: Number(d.toFixed(6)), tolerance },
        );
        if (d >= tolerance) {
            kept.push(index);
            yield snapshot(
                4,
                `Keep point ${index}; it becomes the new anchor.`,
                { index, kept: kept.length },
            );
        } else {
            yield snapshot(5, `Drop point ${index}; it is too close to the anchor.`, {
                index,
                kept: kept.length,
            });
        }
    }

    const lastIndex = points.length - 1;
    if (kept[kept.length - 1] !== lastIndex) {
        kept.push(lastIndex);
    }
    cursor = lastIndex;
    yield snapshot(6, `Always keep the last point ${lastIndex}.`, {
        index: lastIndex,
        kept: kept.length,
    });
    cursor = -1;
    yield snapshot(7, `Done: ${kept.length} of ${points.length} points kept.`, {
        kept: kept.length,
        original: points.length,
    });
}

/** The radial distance simplification module, registered with the engine. */
const module: AlgorithmModule = {
    id: "radial-distance-simplification",
    name: "Radial Distance Simplification",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        points: [
            [0, 0],
            [1, 0.2],
            [2, 0.1],
            [3, 0.3],
            [4, 0.2],
            [5, 0.4],
            [6, 0.3],
            [7, 0.5],
            [8, 0.4],
            [9, 0.6],
            [9.5, 0.55],
        ],
        tolerance: 2.5,
    },
    visualType: "point",
    run,
    pseudocode: [
        "start with the first point kept",
        "for each next point p",
        "  d <- distance from p to the last kept point",
        "  if d >= tolerance then",
        "    keep p and make it the new anchor",
        "  else drop p",
        "always keep the last point",
        "done: the simplified polyline",
    ],
    education: {
        intuition:
            "Most GPS tracks contain long runs of points that barely move. Radial distance simplification asks a single question of each point: are you far enough from the last point I kept? If not, you add nothing but storage. The rule never averages or moves a vertex, so every retained coordinate is an original measurement.",
        invariants: [
            "The kept indices are strictly increasing and form a subsequence of the input.",
            "The first point is kept before the loop starts.",
            "The last point is kept when the loop ends.",
        ],
        correctness:
            "By induction, every kept point was either the first point or at distance at least the tolerance from the previous kept point. Dropped points were closer than the tolerance to the anchor that was active at that moment. Because the anchor only changes when a point is kept, each dropped point is still closer than the tolerance to the last kept point that precedes it. The final forced keep may violate the spacing rule, which is why the last point is exempt.",
        complexityRationale:
            "One pass over the points, one distance computation per point, and a single growing list of kept indices give linear time. The output can be as large as the input, so the space is linear in the worst case.",
        uses: [
            "Compressing GPS and sensor tracks on embedded devices",
            "Preprocessing polylines before map rendering",
            "Reducing stroke samples in handwriting and gesture recognition",
        ],
        references: [
            "Tobler, 'Numerical Map Generalization and Twentieth Century Computer Cartography' (1979)",
            "McMaster and Shea, Generalization in Digital Cartography (1992)",
            "Douglas and Peucker, 'Algorithms for the Reduction of the Number of Points Required to Represent a Digitized Line' (1973)",
        ],
        workedExample:
            "With tolerance 2.5 and points (0,0), (1,0.2), (2,0.1), (3,0.3), the first two are dropped because they are within 2.5 of (0,0). The point (3,0.3) is at distance 3.015 and is kept. The walk then restarts from (3,0.3), and the final point (9.5,0.55) is force-kept even though it is close to (9,0.6).",
    },
};

export default module;
