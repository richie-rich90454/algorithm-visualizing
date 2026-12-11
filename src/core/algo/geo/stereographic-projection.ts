/**
 * stereographic-projection.ts – Project the unit sphere onto the plane from the north pole.
 *
 * A point p = (x, y, z) on the unit sphere is mapped to (x/(1-z), y/(1-z)).
 * The map is conformal and sends circles on the sphere to circles or lines in
 * the plane. The north pole itself has no finite image and is skipped.
 *
 * Time: O(n). Space: O(n).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt3 = [number, number, number];
type Pt = [number, number];

const POLE_EPS = 1e-9;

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
    const task = (input as { points?: Pt3[] } | null) ?? {};
    const points: Pt3[] = task.points ?? [
        [0.6, 0, 0.8],
        [0, 0.6, 0.8],
        [-0.6, 0, 0.8],
        [0, -0.6, 0.8],
        [0.8, 0, -0.6],
        [-0.8, 0, -0.6],
        [0, 0.8, -0.6],
        [0, -0.8, -0.6],
        [0, 0, 1],
    ];

    const projected: Pt[] = [];
    let skipped = 0;
    let step = 0;
    const emit = (
        codeLineNumber: number,
        description: string,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: projected.map((p, index) => node(`q-${index}`, p, index === projected.length - 1 ? "active" : "sorted", `Q${index}`)),
            edges: [],
            description,
            codeLineNumber,
            layout: "point",
            meta: { projectedCount: projected.length, skipped, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Start with ${points.length} points on the unit sphere and project from the north pole.`);
    for (let i = 0; i < points.length; i += 1) {
        const [x, y, z] = points[i] as Pt3;
        yield emit(1, `Point P${i} = (${x}, ${y}, ${z}).`, { point: i });
        const d = 1 - z;
        yield emit(2, `Denominator d = 1 - z = ${d}.`, { point: i, denominator: d });
        if (Math.abs(d) < POLE_EPS) {
            skipped += 1;
            yield emit(3, `P${i} is the projection pole, so it maps to infinity and is skipped.`, { point: i });
            continue;
        }
        const q: Pt = [x / d, y / d];
        projected.push(q);
        yield emit(4, `Project P${i} to the plane at (${q[0].toFixed(3)}, ${q[1].toFixed(3)}).`, {
            point: i,
            px: q[0],
            py: q[1],
        });
    }

    const first = projected[0];
    if (first) {
        const r2 = first[0] * first[0] + first[1] * first[1];
        const inv: Pt3 = [(2 * first[0]) / (1 + r2), (2 * first[1]) / (1 + r2), (r2 - 1) / (1 + r2)];
        yield emit(5, `Inverse of Q0 is (${inv[0].toFixed(3)}, ${inv[1].toFixed(3)}, ${inv[2].toFixed(3)}).`, {
            ix: inv[0],
            iy: inv[1],
            iz: inv[2],
        });
    }

    yield emit(6, `Done: ${projected.length} points projected, ${skipped} skipped at the pole.`);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Put a light at the north pole of a transparent sphere. Every other point of the sphere casts a shadow on the equatorial plane, and the shadow is the stereographic projection. Points near the pole fly off to infinity, while the south pole lands at the origin. The map is angle-preserving, which is why it is a favorite in complex analysis and cartography.",
        invariants: [
            "Every projected point lies in the plane and no projected coordinate is infinite.",
            "The north pole is the only point without a finite image.",
            "The inverse formula returns the original unit vector for every non-pole point.",
        ],
        correctness:
            "Let p = (x, y, z) be on the unit sphere and q = (X, Y) = (x, y)/(1-z). The line from the north pole (0,0,1) through p meets the plane z = 0 at exactly q, because the parametrization (1-t)*(0,0,1) + t*p has z = 1 - t(1-z), which is zero at t = 1/(1-z), giving x-y coordinates q. Conversely, given q, the intersection of the line from the pole through (X,Y,0) with the sphere is (2X, 2Y, X^2+Y^2-1)/(1+X^2+Y^2), which is the inverse formula used in the last frame. Substituting one into the other gives the identity on the sphere minus the pole.",
        complexityRationale:
            "Each point is projected with a constant number of arithmetic operations, so the time is O(n). The projected coordinates are stored, so the space is O(n).",
        uses: [
            "Conformal maps in complex analysis and the Riemann sphere",
            "Map projections and panorama viewers",
            "Circle-preserving flattening for geometry processing",
        ],
        references: [
            "Ahlfors, Complex Analysis, McGraw-Hill",
            "Needham, Visual Complex Analysis, Oxford University Press",
        ],
        workedExample:
            "The point (0.6, 0, 0.8) has d = 0.2 and projects to (3, 0). The point (0, 0, -1) (the south pole) has d = 2 and projects to the origin. The north pole (0, 0, 1) has d = 0 and is skipped. Applying the inverse formula to (3, 0) gives back (0.6, 0, 0.8).",
    },
    id: "stereographic-projection",
    name: "Stereographic Projection",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        points: [
            [0.6, 0, 0.8],
            [0, 0.6, 0.8],
            [-0.6, 0, 0.8],
            [0, -0.6, 0.8],
            [0.8, 0, -0.6],
            [-0.8, 0, -0.6],
            [0, 0.8, -0.6],
            [0, -0.8, -0.6],
            [0, 0, 1],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "start with points on the unit sphere, avoiding the projection pole",
        "for each point p = (x, y, z)",
        "compute the denominator d = 1 - z",
        "if d is near zero the point maps to infinity, so skip it",
        "project to the plane as (x/d, y/d)",
        "the inverse map is (2X, 2Y, X^2+Y^2-1) / (1+X^2+Y^2)",
        "done: circles on the sphere become circles or lines in the plane",
    ],
};

export default module;
