/**
 * frenet-serret-frame.ts – Discrete tangent, normal, and curvature along a polyline.
 *
 * For every interior vertex the tangent is the normalized chord between its
 * neighbors. The signed turn between the incoming and outgoing edges gives the
 * direction of the normal, and the Menger curvature 2*Area/(a*b*c) gives its
 * magnitude. Together (tangent, normal, curvature) form the discrete
 * Frenet–Serret frame of a planar curve.
 *
 * Time: O(n). Space: O(n).
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

function norm(v: Pt): number {
    return Math.hypot(v[0], v[1]);
}

function unit(v: Pt): Pt {
    const len = norm(v);
    return len < 1e-12 ? [0, 0] : [v[0] / len, v[1] / len];
}

function cross(u: Pt, v: Pt): number {
    return u[0] * v[1] - u[1] * v[0];
}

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
    const task = (input as { points?: Pt[] } | null) ?? {};
    const points: Pt[] = task.points ?? [
        [0, 0],
        [2, 1],
        [4, 0],
        [5, 2],
        [4, 4],
        [2, 3],
        [0, 4],
        [-1, 2],
    ];
    const n = points.length;

    let step = 0;
    const emit = (
        codeLineNumber: number,
        description: string,
        current: number,
        extra: Record<string, number | string | boolean> = {},
        helpers: { tangent?: Pt; normal?: Pt } = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = points.map((p, i) =>
            node(`v-${i}`, p, i === current ? "active" : "idle", `P${i}`),
        );
        const edges: VisualEdge[] = [];
        for (let i = 0; i + 1 < n; i += 1) {
            edges.push({
                id: `seg-${i}`,
                sourceId: `v-${i}`,
                targetId: `v-${i + 1}`,
                label: "",
                state: i === current || i + 1 === current ? "active" : "idle",
                directed: false,
            });
        }
        if (helpers.tangent && current >= 0) {
            const p = points[current] as Pt;
            const t: Pt = [p[0] + helpers.tangent[0] * 1.5, p[1] + helpers.tangent[1] * 1.5];
            entities.push(node(`t-${current}`, t, "highlight", "T"));
            edges.push({
                id: `et-${current}`,
                sourceId: `v-${current}`,
                targetId: `t-${current}`,
                label: "T",
                state: "active",
                directed: true,
            });
        }
        if (helpers.normal && current >= 0) {
            const p = points[current] as Pt;
            const nn: Pt = [p[0] + helpers.normal[0] * 1.5, p[1] + helpers.normal[1] * 1.5];
            entities.push(node(`n-${current}`, nn, "pivot", "N"));
            edges.push({
                id: `en-${current}`,
                sourceId: `v-${current}`,
                targetId: `n-${current}`,
                label: "N",
                state: "comparing",
                directed: true,
            });
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "point",
            meta: { vertex: current, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Start from an ordered polyline with ${n} points.`, -1);

    for (let i = 1; i + 1 < n; i += 1) {
        const prev = points[i - 1] as Pt;
        const cur = points[i] as Pt;
        const next = points[i + 1] as Pt;
        yield emit(1, `Process interior vertex P${i} with neighbors P${i - 1} and P${i + 1}.`, i);
        const tangent = unit([next[0] - prev[0], next[1] - prev[1]]);
        yield emit(2, `Tangent from the neighbor chord: (${tangent[0].toFixed(3)}, ${tangent[1].toFixed(3)}).`, i, {
            tx: tangent[0],
            ty: tangent[1],
        }, { tangent });
        const incoming: Pt = [cur[0] - prev[0], cur[1] - prev[1]];
        const outgoing: Pt = [next[0] - cur[0], next[1] - cur[1]];
        const turn = Math.atan2(cross(incoming, outgoing), incoming[0] * outgoing[0] + incoming[1] * outgoing[1]);
        yield emit(3, `Signed turn from incoming to outgoing edge: ${turn.toFixed(3)} rad.`, i, {
            turn,
        }, { tangent });
        const a = norm(incoming);
        const b = norm(outgoing);
        const c = norm([next[0] - prev[0], next[1] - prev[1]]);
        const curvature = a > 1e-12 && b > 1e-12 && c > 1e-12 ? (2 * Math.abs(cross(incoming, outgoing))) / (a * b * c) : 0;
        yield emit(4, `Menger curvature = 2*Area/(a*b*c) = ${curvature.toFixed(4)}.`, i, {
            curvature,
        }, { tangent });
        const side = cross(incoming, outgoing) >= 0 ? 1 : -1;
        const normal: Pt = [-tangent[1] * side, tangent[0] * side];
        yield emit(5, `Normal is the tangent rotated toward the turn: (${normal[0].toFixed(3)}, ${normal[1].toFixed(3)}).`, i, {
            tx: tangent[0],
            ty: tangent[1],
            nx: normal[0],
            ny: normal[1],
        }, { tangent, normal });
    }

    yield emit(6, "Done: every interior vertex now carries a tangent, normal, and curvature.", -1);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A smooth curve has a moving frame: a unit tangent, a unit normal turned toward the bend, and a curvature telling how fast the tangent rotates. On a polyline the same quantities come from finite differences. The chord between the neighbors approximates the tangent, the signed turn between consecutive edges orients the normal, and the circumcircle of three consecutive points gives the curvature.",
        invariants: [
            "The tangent is a unit vector whenever the neighbor chord has positive length.",
            "The normal is perpendicular to the tangent and points to the side the curve turns toward.",
            "The curvature is nonnegative and equals the reciprocal of the circumradius of each consecutive triple.",
        ],
        correctness:
            "Three consecutive points define a unique circle unless they are collinear. Its radius is R = a*b*c/(4*Area), so the curvature 1/R equals 4*Area/(a*b*c), exactly the Menger formula used here. As the points get denser this circumcircle converges to the osculating circle, so the estimate converges to the true curvature. The tangent from the neighbor chord is the central difference of the curve, which converges to the derivative, and rotating it by the sign of the turn puts the normal on the concave side.",
        complexityRationale:
            "Each interior vertex is visited once and does a constant number of arithmetic operations, so the time is O(n). The frames store a fixed amount per vertex, so the space is O(n).",
        uses: [
            "Path smoothing and motion planning for vehicles",
            "Stroke rendering and pen-width control along curves",
            "Feature extraction from digitized outlines",
        ],
        references: [
            "Frenet, Sur les courbes à double courbure, Journal de Mathématiques Pures et Appliquées 1847",
            "do Carmo, Differential Geometry of Curves and Surfaces, Prentice Hall",
            "Léger, Menger curvature and rectifiability, Annals of Mathematics 1999",
        ],
        workedExample:
            "On a circle of radius 4 sampled at twelve points, each consecutive triple has edges of roughly equal length and the turn between edges is about 30 degrees. The Menger formula returns a curvature close to 1/4 = 0.25, and the normal points at the center, as expected for a circle.",
    },
    id: "frenet-serret-frame",
    name: "Frenet–Serret Frame",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        points: [
            [0, 0],
            [2, 1],
            [4, 0],
            [5, 2],
            [4, 4],
            [2, 3],
            [0, 4],
            [-1, 2],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "start from an ordered polyline of points",
        "for each interior vertex with a neighbor before and after",
        "approximate the tangent from the chord between the neighbors",
        "measure the signed turn between the incoming and outgoing edges",
        "divide four times the triangle area by the three edge lengths to get curvature",
        "rotate the tangent toward the turn to get the normal",
        "done: attach (tangent, normal, curvature) to every interior vertex",
    ],
};

export default module;
