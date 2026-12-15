/**
 * ray-cylinder-intersection.ts - Ray-Cylinder Intersection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds the first intersection of a ray o + t d with a finite cylinder of
 * base center B, axis vector A, and radius r. The side surface is handled by
 * projecting the ray and the cylinder center into the plane perpendicular to
 * the axis, which turns the problem into ray-circle intersection:
 *
 *   m = o - B,  n = A / |A|
 *   mPerp = m - (m.n) n,  dPerp = d - (d.n) n
 *   qa t^2 + qb t + qc = 0
 *   qa = dPerp.dPerp, qb = 2 dPerp.mPerp, qc = mPerp.mPerp - r^2
 *
 * A side hit is valid only when the axial coordinate m.n + t (d.n) lies in
 * [0, |A|]. The two caps are planes clipped to the disk of radius r.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cylinder is drawn as two rings of nodes joined by struts.
 *   - The axis, radius, and ray are labeled edges.
 *   - The primitive being solved is BLUE (active), the first hit GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - t is measured in world units because the direction is normalized.
 *   - A ray parallel to the axis has no side roots but can still hit a cap.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Vec3 = [number, number, number];

function isVec3(value: unknown): value is Vec3 {
    return (
        Array.isArray(value) &&
        value.length === 3 &&
        value.every((entry) => typeof entry === "number" && Number.isFinite(entry))
    );
}

const add = (u: Vec3, v: Vec3): Vec3 => [u[0] + v[0], u[1] + v[1], u[2] + v[2]];
const sub = (u: Vec3, v: Vec3): Vec3 => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
const scale = (u: Vec3, s: number): Vec3 => [u[0] * s, u[1] * s, u[2] * s];
const dot = (u: Vec3, v: Vec3): number => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
const cross = (u: Vec3, v: Vec3): Vec3 => [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
];
const norm = (u: Vec3): number => Math.sqrt(dot(u, u));
const normalize = (u: Vec3): Vec3 => {
    const length = norm(u);
    return length === 0 ? [0, 0, 0] : scale(u, 1 / length);
};

function project(p: Vec3): [number, number] {
    const s = 42;
    return [(p[0] - p[1]) * 0.866 * s + 420, ((p[0] + p[1]) * 0.5 - p[2]) * s + 320];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            origin?: unknown;
            direction?: unknown;
            base?: unknown;
            axis?: unknown;
            radius?: unknown;
        } | null) ?? {};
    const origin = isVec3(task.origin) ? task.origin : ([-3, 0.5, 2] as Vec3);
    const directionInput = isVec3(task.direction) ? task.direction : ([1, 0, 0] as Vec3);
    const base = isVec3(task.base) ? task.base : ([0, 0, 0] as Vec3);
    const axis = isVec3(task.axis) ? task.axis : ([0, 0, 4] as Vec3);
    const radius =
        typeof task.radius === "number" && Number.isFinite(task.radius) && task.radius > 0
            ? task.radius
            : 1;

    const direction = normalize(directionInput);
    const axisLength = norm(axis);
    const n = normalize(axis);
    const height = axisLength;

    const m = sub(origin, base);
    const md = dot(m, n);
    const dd = dot(direction, n);
    const mPerp = sub(m, scale(n, md));
    const dPerp = sub(direction, scale(n, dd));

    const qa = dot(dPerp, dPerp);
    const qb = 2 * dot(dPerp, mPerp);
    const qc = dot(mPerp, mPerp) - radius * radius;
    const discriminant = qb * qb - 4 * qa * qc;

    const sideRoots: number[] = [];
    if (qa > 1e-12 && discriminant >= 0) {
        const root = Math.sqrt(discriminant);
        sideRoots.push((-qb - root) / (2 * qa), (-qb + root) / (2 * qa));
    }

    interface Hit {
        t: number;
        kind: "side" | "cap";
        point: Vec3;
    }
    const hits: Hit[] = [];
    for (const t of sideRoots) {
        if (t <= 0) continue;
        const axial = md + t * dd;
        if (axial < -1e-12 || axial > height + 1e-12) continue;
        hits.push({ t, kind: "side", point: add(origin, scale(direction, t)) });
    }
    const caps: Array<{ level: number; name: string }> = [
        { level: 0, name: "base cap" },
        { level: height, name: "top cap" },
    ];
    for (const cap of caps) {
        if (Math.abs(dd) < 1e-12) continue;
        const t = (cap.level - md) / dd;
        if (t <= 0) continue;
        const radial = norm(add(mPerp, scale(dPerp, t)));
        if (radial > radius + 1e-12) continue;
        hits.push({ t, kind: "cap", point: add(origin, scale(direction, t)) });
    }
    hits.sort((left, right) => left.t - right.t);
    const first = hits[0];

    // A basis of the plane perpendicular to the axis, for drawing the rings.
    const helper: Vec3 = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = normalize(cross(n, helper));
    const v = cross(n, u);
    const ring = (center: Vec3, count: number): Vec3[] =>
        Array.from({ length: count }, (_, index) => {
            const angle = (2 * Math.PI * index) / count;
            return add(center, add(scale(u, radius * Math.cos(angle)), scale(v, radius * Math.sin(angle))));
        });
    const baseRing = ring(base, 8);
    const topRing = ring(add(base, axis), 8);
    const rayEnd = add(origin, scale(direction, 3));

    const points = new Map<string, Vec3>();
    points.set("base", base);
    points.set("top", add(base, axis));
    points.set("rim", add(base, scale(u, radius)));
    points.set("o", origin);
    points.set("e", rayEnd);
    baseRing.forEach((point, index) => points.set(`b-${index}`, point));
    topRing.forEach((point, index) => points.set(`t-${index}`, point));

    let step = 0;
    const frame = (
        line: number,
        states: Map<string, EntityState>,
        edgeStates: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [...points.entries()].map(([id, point]) => {
            const [x, y] = project(point);
            return {
                id,
                type: "node" as const,
                label: id,
                value: point,
                state: states.get(id) ?? "unvisited",
                x,
                y,
                width: 0,
                height: 0,
                metadata: { x: point[0], y: point[1], z: point[2] },
            };
        });
        const edges: VisualEdge[] = [];
        const edge = (source: string, target: string, label: string): void => {
            edges.push({
                id: `e-${source}-${target}`,
                sourceId: source,
                targetId: target,
                label,
                state: edgeStates.get(`${source}-${target}`) ?? edgeStates.get(`${target}-${source}`) ?? "idle",
                directed: false,
            });
        };
        for (let index = 0; index < 8; index += 1) {
            edge(`b-${index}`, `b-${(index + 1) % 8}`, "");
            edge(`t-${index}`, `t-${(index + 1) % 8}`, "");
            edge(`b-${index}`, `t-${index}`, "");
        }
        edge("base", "top", "axis");
        edge("base", "rim", "radius");
        edge("o", "e", "ray");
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

    yield frame(
        0,
        new Map(),
        new Map(),
        `Ray from (${origin.join(", ")}) along (${directionInput.join(", ")}); cylinder radius ${radius} and height ${height}.`,
        { origin, direction: directionInput, base, axis, radius },
    );

    yield frame(
        1,
        new Map([
            ["base", "active"],
            ["top", "active"],
        ]),
        new Map([["base-top", "active"]]),
        `Axis unit vector n = (${n.map((value) => value.toFixed(3)).join(", ")}), height h = ${height.toFixed(3)}; direction normalized.`,
        { height, nx: n[0], ny: n[1], nz: n[2] },
    );

    yield frame(
        2,
        new Map([
            ["o", "active"],
            ["base", "active"],
        ]),
        new Map([["o-e", "active"]]),
        `Perpendicular parts: mPerp = (${mPerp.map((value) => value.toFixed(3)).join(", ")}), dPerp = (${dPerp.map((value) => value.toFixed(3)).join(", ")}).`,
        { md, dd, mPerp, dPerp },
    );

    yield frame(
        3,
        new Map([["rim", "active"]]),
        new Map([["base-rim", "active"]]),
        `Quadratic coefficients qa = ${qa.toFixed(4)}, qb = ${qb.toFixed(4)}, qc = ${qc.toFixed(4)}.`,
        { qa, qb, qc },
    );

    yield frame(
        4,
        new Map([["o", "comparing"]]),
        new Map([["o-e", "active"]]),
        `Discriminant = ${discriminant.toFixed(4)}; ${sideRoots.length} side root(s) before filtering.`,
        { discriminant, roots: sideRoots },
    );

    for (const t of sideRoots) {
        const axial = md + t * dd;
        const valid = t > 0 && axial >= -1e-12 && axial <= height + 1e-12;
        yield frame(
            5,
            new Map([["o", valid ? "sorted" : "error"]]),
            new Map([["o-e", valid ? "sorted" : "idle"]]),
            `Side root t = ${t.toFixed(4)}: axial coordinate ${axial.toFixed(4)} ${valid ? "lies inside [0, h]." : "is outside [0, h], so reject."}`,
            { t, axial, valid },
        );
    }

    yield frame(
        6,
        new Map([
            ["base", "active"],
            ["top", "active"],
        ]),
        new Map([
            ["base-top", "active"],
            ["o-e", "active"],
        ]),
        `Cap plane tests at axial 0 and ${height.toFixed(3)} keep only hits whose radial distance is at most ${radius}.`,
        { capHits: hits.filter((hit) => hit.kind === "cap").map((hit) => hit.t) },
    );

    const firstT = first ? first.t : -1;
    yield frame(
        7,
        new Map([
            ["o", first ? "sorted" : "error"],
            ["e", first ? "sorted" : "error"],
        ]),
        new Map([["o-e", first ? "sorted" : "error"]]),
        first
            ? `Done: first hit at t = ${firstT.toFixed(4)} on the ${first.kind} at (${first.point.map((value) => value.toFixed(3)).join(", ")}).`
            : "Done: the ray misses the cylinder.",
        {
            answer: firstT,
            hitKind: first ? first.kind : "miss",
            point: first ? first.point : null,
            allHits: hits.map((hit) => hit.t),
        },
    );
}

const module: AlgorithmModule = {
    id: "ray-cylinder-intersection",
    name: "Ray-Cylinder Intersection",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        origin: [-3, 0.5, 2],
        direction: [1, 0, 0],
        base: [0, 0, 0],
        axis: [0, 0, 4],
        radius: 1,
    },
    visualType: "point",
    run,
    pseudocode: [
        "set up ray o + t d, cylinder base B, axis A, radius r",
        "n <- A / |A|, h <- |A|, d <- d / |d|",
        "m <- o - B, mPerp <- m - (m.n) n, dPerp <- d - (d.n) n",
        "qa <- dPerp.dPerp, qb <- 2 dPerp.mPerp, qc <- mPerp.mPerp - r^2",
        "disc <- qb^2 - 4 qa qc; roots <- (-qb +/- sqrt(disc)) / (2 qa)",
        "keep roots with t > 0 and axial m.n + t (d.n) in [0, h]",
        "cap hits: t <- (0 - m.n)/(d.n) and t <- (h - m.n)/(d.n), radial <= r",
        "done: the smallest valid t is the first intersection",
    ],
    education: {
        intuition:
            "Slice everything with a plane perpendicular to the cylinder axis. The cylinder becomes a circle of radius r and the ray becomes a 2D ray, so the side intersections are just a quadratic. Each root still has to be checked against the cylinder's height, and the two flat caps are handled as clipped planes. The answer is the smallest positive t among the surviving candidates.",
        invariants: [
            "The direction is normalized, so t is a world-space distance.",
            "Side hits satisfy both the circle equation and 0 <= axial <= h.",
            "Cap hits satisfy both the plane equation and radial distance <= r.",
        ],
        correctness:
            "A point is on the side surface exactly when its perpendicular distance to the axis equals r and its axial coordinate is in [0, h]. Substituting o + t d gives the quadratic, and the axial filter keeps exactly the valid roots. A point is on a cap exactly when its axial coordinate is 0 or h and its radial distance is at most r, which is what the cap tests check. Taking the minimum positive t over both families therefore returns the first surface point along the ray.",
        complexityRationale:
            "The computation performs a constant number of vector operations, one quadratic solve, and a constant number of candidate checks, so both time and space are constant.",
        uses: [
            "Ray tracing primitives in rendering",
            "Collision queries in robotics and games",
            "Particle transport in cylindrical detectors",
        ],
        references: [
            "Glassner, An Introduction to Ray Tracing, 1989",
            "Ericson, Real-Time Collision Detection, 2004",
        ],
        workedExample:
            "With o = (-3, 0.5, 2), d = (1, 0, 0), B = origin, A = (0, 0, 4), and r = 1, the perpendicular part is the xy-plane. mPerp = (-3, 0.5) and dPerp = (1, 0), so qa = 1, qb = -6, qc = 9.25 - 1 = 8.25. The discriminant is 36 - 33 = 3, and the roots are (6 +/- 1.732)/2 = 2.134 and 3.866. Both have axial coordinate 2 inside [0, 4], so the first hit is at t = 2.134, point (-0.866, 0.5, 2).",
    },
};

export default module;
