/**
 * ray-aabb-slab-intersection.ts – Ray/AABB intersection by the slab method
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A ray meets an axis-aligned box if it meets every pair of parallel slabs
 * that bound the box. For each axis the ray enters one slab plane and leaves
 * the other, producing an interval [t_near, t_far]. Intersecting the two axis
 * intervals leaves the span of t where the ray is inside the box on every
 * axis at once. A nonempty span means a hit, and its lower end is the entry
 * distance.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) – two axes, constant arithmetic
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Box corners are GRAY nodes (unvisited).
 *   - The ray origin is BLUE (active) and its tip GREEN (sorted).
 *   - The slab being clipped is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The running interval always contains the true intersection span.
 *   - A hit is reported exactly when the final span is nonempty.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const DEFAULT_ORIGIN: Pt = [0, 0];
const DEFAULT_DIRECTION: Pt = [1, 0.6];
const DEFAULT_BOX = { min: [1, 1] as Pt, max: [4, 3] as Pt };

function node(id: string, p: Pt, label: string, state: EntityState): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: p,
        state,
        x: p[0] * 60,
        y: -p[1] * 60,
        width: 0,
        height: 0,
        metadata: { x: p[0], y: p[1] },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { origin?: Pt; direction?: Pt; box?: { min: Pt; max: Pt } } | null) ?? {};
    const origin: Pt = [task.origin?.[0] ?? 0, task.origin?.[1] ?? 0];
    const direction: Pt = [task.direction?.[0] ?? 1, task.direction?.[1] ?? 0.6];
    const box = task.box ?? DEFAULT_BOX;
    const [ox, oy] = origin;
    const [dx, dy] = direction;
    const mins: Pt = [Math.min(box.min[0], box.max[0]), Math.min(box.min[1], box.max[1])];
    const maxs: Pt = [Math.max(box.min[0], box.max[0]), Math.max(box.min[1], box.max[1])];

    let tMin = 0;
    let tMax = Infinity;
    let step = 0;

    const frame = (
        line: number,
        description: string,
        axis: number,
        tDraw: number,
        extra: Record<string, number | boolean | number[]> = {},
    ): VisualFrame => {
        const corners: Pt[] = [
            [mins[0], mins[1]],
            [maxs[0], mins[1]],
            [maxs[0], maxs[1]],
            [mins[0], maxs[1]],
        ];
        const entities: VisualEntity[] = corners.map((p, index) =>
            node(`c-${index}`, p, "", axis === -1 ? "unvisited" : "comparing"),
        );
        entities.push(node("origin", origin, "o", "active"));
        entities.push(node("tip", [ox + dx * tDraw, oy + dy * tDraw], "t", "sorted"));
        const edges = [
            {
                id: "ray",
                sourceId: "origin",
                targetId: "tip",
                label: "",
                state: "path" as EntityState,
                directed: true,
            },
            {
                id: "box-0",
                sourceId: "c-0",
                targetId: "c-1",
                label: "",
                state: "idle" as EntityState,
                directed: false,
            },
            {
                id: "box-1",
                sourceId: "c-1",
                targetId: "c-2",
                label: "",
                state: "idle" as EntityState,
                directed: false,
            },
            {
                id: "box-2",
                sourceId: "c-2",
                targetId: "c-3",
                label: "",
                state: "idle" as EntityState,
                directed: false,
            },
            {
                id: "box-3",
                sourceId: "c-3",
                targetId: "c-0",
                label: "",
                state: "idle" as EntityState,
                directed: false,
            },
        ];
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: { tMin, tMax, axis, ...extra },
        };
    };

    yield frame(0, "Start with t_min = 0 and t_max = infinity.", -1, 6);
    step += 1;

    for (let axis = 0; axis < 2; axis += 1) {
        const o = axis === 0 ? ox : oy;
        const d = axis === 0 ? dx : dy;
        const lo = axis === 0 ? mins[0] : mins[1];
        const hi = axis === 0 ? maxs[0] : maxs[1];

        let near: number;
        let far: number;
        if (Math.abs(d) < 1e-12) {
            if (o < lo || o > hi) {
                near = Infinity;
                far = -Infinity;
            } else {
                near = -Infinity;
                far = Infinity;
            }
        } else {
            const t1 = (lo - o) / d;
            const t2 = (hi - o) / d;
            near = Math.min(t1, t2);
            far = Math.max(t1, t2);
        }

        yield frame(
            1,
            `Axis ${axis === 0 ? "x" : "y"}: intersect the ray with slabs ${lo} and ${hi}.`,
            axis,
            Number.isFinite(tMax) ? Math.max(0, tMax) : 6,
            { near, far },
        );
        step += 1;

        yield frame(
            2,
            `Ordered the plane hits: t_near = ${near.toFixed(3)}, t_far = ${far.toFixed(3)}.`,
            axis,
            Number.isFinite(far) ? Math.max(0, far) : 6,
        );
        step += 1;

        tMin = Math.max(tMin, near);
        yield frame(
            3,
            `Shrank the lower bound to t_min = ${tMin.toFixed(3)}.`,
            axis,
            Math.max(0, Number.isFinite(tMin) ? tMin : 6),
        );
        step += 1;

        tMax = Math.min(tMax, far);
        yield frame(
            4,
            `Shrank the upper bound to t_max = ${Number.isFinite(tMax) ? tMax.toFixed(3) : "infinity"}.`,
            axis,
            Math.max(0, Number.isFinite(tMax) ? tMax : 6),
        );
        step += 1;
    }

    const hit = tMax >= tMin && tMax >= 0;
    yield frame(
        5,
        hit
            ? "t_max is at least t_min: the ray hits the box."
            : "t_max fell below t_min: the ray misses the box.",
        -1,
        hit ? Math.max(0, tMin) : 6,
        { hit },
    );
    step += 1;

    yield frame(
        6,
        hit
            ? `Done: the ray enters the box at t = ${Math.max(0, tMin).toFixed(3)}.`
            : "Done: the ray never enters the box.",
        -1,
        hit ? Math.max(0, tMin) : 6,
        { hit },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of the box as the overlap of two strips, one between the vertical sides and one between the horizontal sides. The ray crosses each strip during a time interval. The ray is inside the box exactly when it is inside both strips, so intersect the two intervals and see whether anything remains.",
        invariants: [
            "The running interval [t_min, t_max] always contains the true intersection span.",
            "Each axis update only removes t values that are outside that axis's slab.",
            "A parallel ray either lies inside its slab for all t or misses it entirely.",
        ],
        correctness:
            "A point is in the box if and only if it is in every slab. Intersecting the slab intervals therefore yields exactly the set of t for which the ray is in the box. Taking maxima of the lower bounds and minima of the upper bounds computes that intersection. The final span is nonempty precisely when the intersection is nonempty, and its lower end is the entry distance.",
        complexityRationale:
            "There are two axes and a constant amount of arithmetic per axis, so the time and the storage are both O(1).",
        uses: [
            "Ray casting against bounding boxes in a renderer",
            "Broad-phase collision queries in a physics engine",
            "Picking objects with a mouse ray",
        ],
        references: [
            "Kay and Kajiya, Ray Tracing Complex Scenes, SIGGRAPH 1986",
            "Williams et al., An Efficient and Robust Ray–Box Intersection Algorithm, 2005",
        ],
        workedExample:
            "With origin (0,0), direction (1,0.6), and box [1,4]×[1,3], the x slab gives t in [1,4] and the y slab gives t in [1.667,5]. The overlap is [1.667,4], so the ray enters at t = 1.667, the point (1.667,1).",
    },

    id: "ray-aabb-slab-intersection",
    name: "Ray–AABB Intersection (Slabs)",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { origin: DEFAULT_ORIGIN, direction: DEFAULT_DIRECTION, box: DEFAULT_BOX },
    visualType: "graph",
    run,
    pseudocode: [
        "start with t_min = 0 and t_max = infinity",
        "for each axis, intersect the ray with the two slab planes",
        "order the two plane hits so t_near is the smaller",
        "shrink the interval: t_min = max(t_min, t_near)",
        "and t_max = min(t_max, t_far)",
        "if t_max is still at least t_min the ray hits the box",
        "done: report the entry distance or a miss",
    ],
};

export default module;
