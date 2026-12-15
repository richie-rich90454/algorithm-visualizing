/**
 * solid-angle-tetrahedron.ts - Solid Angle of a Triangle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Computes the solid angle that a triangle ABC subtends at an observer O:
 *
 *   a = A - O, b = B - O, c = C - O
 *   tan(omega / 2) = a . (b x c) /
 *                    (|a||b||c| + (a.b)|c| + (a.c)|b| + (b.c)|a|)
 *
 * This is the Van Oosterom-Strackee formula. The solid angle is the area of
 * the triangle's projection onto the unit sphere around O, measured in
 * steradians, and it ranges from 0 to 2*pi.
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
 *   - The observer O and the triangle ABC are nodes in a 3D sketch.
 *   - The vectors being combined are BLUE (active).
 *   - The computed solid angle is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The octant triangle at O gives exactly pi/2 steradians.
 *   - Scaling the triangle from O leaves the solid angle unchanged.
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

function sub(u: Vec3, v: Vec3): Vec3 {
    return [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
}

function dot(u: Vec3, v: Vec3): number {
    return u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
}

function cross(u: Vec3, v: Vec3): Vec3 {
    return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
}

function norm(u: Vec3): number {
    return Math.sqrt(dot(u, u));
}

/** Simple oblique projection of a 3D point onto the 2D canvas. */
function project(p: Vec3): [number, number] {
    const scale = 60;
    const x = (p[0] - p[1]) * 0.866 * scale + 420;
    const y = ((p[0] + p[1]) * 0.5 - p[2]) * scale + 300;
    return [x, y];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { triangle?: unknown; observer?: unknown } | null) ?? {};
    const triangle =
        Array.isArray(task.triangle) && task.triangle.length === 3 && task.triangle.every(isVec3)
            ? (task.triangle as Vec3[])
            : ([
                  [2, 0, 0],
                  [0, 2, 0],
                  [0, 0, 2],
              ] as Vec3[]);
    const observer = isVec3(task.observer) ? task.observer : ([0, 0, 0] as Vec3);
    const [A, B, C] = triangle as [Vec3, Vec3, Vec3];

    const a = sub(A, observer);
    const b = sub(B, observer);
    const c = sub(C, observer);
    const la = norm(a);
    const lb = norm(b);
    const lc = norm(c);
    const ab = dot(a, b);
    const ac = dot(a, c);
    const bc = dot(b, c);
    const triple = dot(a, cross(b, c));
    const denominator = la * lb * lc + ab * lc + ac * lb + bc * la;
    let omega = 2 * Math.atan2(Math.abs(triple), denominator);
    if (omega < 0) omega += 2 * Math.PI;

    const points: Array<{ id: string; label: string; position: Vec3 }> = [
        { id: "O", label: "O", position: observer },
        { id: "A", label: "A", position: A },
        { id: "B", label: "B", position: B },
        { id: "C", label: "C", position: C },
    ];

    const makeNodes = (states: Map<string, EntityState>): VisualEntity[] =>
        points.map((point) => {
            const [x, y] = project(point.position);
            return {
                id: point.id,
                type: "node" as const,
                label: point.label,
                value: point.position,
                state: states.get(point.id) ?? "unvisited",
                x,
                y,
                width: 0,
                height: 0,
                metadata: { x: point.position[0], y: point.position[1], z: point.position[2] },
            };
        });

    const makeEdges = (states: Map<string, EntityState> = new Map()): VisualEdge[] => {
        const pairs: Array<[string, string, string]> = [
            ["A", "B", "side AB"],
            ["B", "C", "side BC"],
            ["C", "A", "side CA"],
            ["O", "A", "vector a"],
            ["O", "B", "vector b"],
            ["O", "C", "vector c"],
        ];
        return pairs.map(([source, target, label]) => ({
            id: `e-${source}-${target}`,
            sourceId: source,
            targetId: target,
            label,
            state: states.get(`${source}-${target}`) ?? "idle",
            directed: source === "O",
        }));
    };

    let step = 0;
    const frame = (
        line: number,
        nodeStates: Map<string, EntityState>,
        edgeStates: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeNodes(nodeStates),
        edges: makeEdges(edgeStates),
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    yield frame(
        0,
        new Map(points.map((point) => [point.id, "idle"] as [string, EntityState])),
        new Map(),
        `Observer O at (${observer.join(", ")}) and triangle A, B, C.`,
        { observer, triangle },
    );

    yield frame(
        1,
        new Map([
            ["A", "active"],
            ["B", "active"],
            ["C", "active"],
        ]),
        new Map([
            ["O-A", "active"],
            ["O-B", "active"],
            ["O-C", "active"],
        ]),
        `Vectors a = A - O, b = B - O, c = C - O.`,
        { a, b, c },
    );

    yield frame(
        2,
        new Map([
            ["A", "comparing"],
            ["B", "comparing"],
            ["C", "comparing"],
        ]),
        new Map(),
        `Lengths |a| = ${la.toFixed(4)}, |b| = ${lb.toFixed(4)}, |c| = ${lc.toFixed(4)}.`,
        { la, lb, lc },
    );

    yield frame(
        3,
        new Map([
            ["A", "comparing"],
            ["B", "comparing"],
            ["C", "comparing"],
        ]),
        new Map([
            ["O-A", "active"],
            ["O-B", "active"],
        ]),
        `Dot products a.b = ${ab.toFixed(4)}, a.c = ${ac.toFixed(4)}, b.c = ${bc.toFixed(4)}.`,
        { ab, ac, bc },
    );

    yield frame(
        4,
        new Map([
            ["A", "active"],
            ["B", "active"],
            ["C", "active"],
        ]),
        new Map([
            ["A-B", "active"],
            ["B-C", "active"],
            ["C-A", "active"],
        ]),
        `Triple product a . (b x c) = ${triple.toFixed(4)}.`,
        { triple },
    );

    yield frame(
        5,
        new Map(points.map((point) => [point.id, "comparing"] as [string, EntityState])),
        new Map(),
        `Denominator = |a||b||c| + (a.b)|c| + (a.c)|b| + (b.c)|a| = ${denominator.toFixed(4)}.`,
        { denominator },
    );

    yield frame(
        6,
        new Map(points.map((point) => [point.id, "sorted"] as [string, EntityState])),
        new Map([
            ["A-B", "sorted"],
            ["B-C", "sorted"],
            ["C-A", "sorted"],
        ]),
        `omega = 2 * atan2(${Math.abs(triple).toFixed(4)}, ${denominator.toFixed(4)}) = ${omega.toFixed(6)} sr.`,
        { omega },
    );

    yield frame(
        7,
        new Map(points.map((point) => [point.id, "sorted"] as [string, EntityState])),
        new Map([
            ["A-B", "sorted"],
            ["B-C", "sorted"],
            ["C-A", "sorted"],
        ]),
        `Done: the triangle subtends ${omega.toFixed(6)} steradians at O.`,
        { answer: omega },
    );
}

const module: AlgorithmModule = {
    id: "solid-angle-triangle",
    name: "Solid Angle of a Triangle",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        triangle: [
            [2, 0, 0],
            [0, 2, 0],
            [0, 0, 2],
        ],
        observer: [0, 0, 0],
    },
    visualType: "point",
    run,
    pseudocode: [
        "set up observer O and triangle vertices A, B, C",
        "a <- A - O, b <- B - O, c <- C - O",
        "la <- |a|, lb <- |b|, lc <- |c|",
        "ab <- a.b, ac <- a.c, bc <- b.c",
        "triple <- a . (b x c)",
        "denominator <- la*lb*lc + ab*lc + ac*lb + bc*la",
        "omega <- 2 * atan2(triple, denominator)",
        "done: omega is the solid angle in steradians",
    ],
    education: {
        intuition:
            "Imagine standing at O and projecting the triangle onto a unit sphere around you. The solid angle is the area of that spherical image. The Van Oosterom-Strackee formula computes it from the three vectors to the vertices using only dot and triple products, so no spherical trigonometry is needed explicitly.",
        invariants: [
            "The vectors a, b, c all start at the observer.",
            "The denominator is positive whenever the triangle does not wrap around O.",
            "Moving the triangle farther away while scaling it leaves omega unchanged.",
        ],
        correctness:
            "The half-angle tangent formula follows from the spherical excess of the triangle cut out on the unit sphere: writing the spherical triangle's angles in terms of the plane angles between a, b, c and applying the tangent half-angle identity yields exactly the triple product over the four-term denominator. Taking atan2 selects the correct branch in (0, 2*pi), so the returned value is the spherical area.",
        complexityRationale:
            "The computation uses a fixed number of vector operations and one atan2 call, so both time and space are constant.",
        uses: [
            "Form factors in radiosity rendering",
            "Estimating visibility and occlusion in 3D scenes",
            "Electromagnetic and acoustic flux through a triangular aperture",
        ],
        references: [
            "Van Oosterom and Strackee, 'The solid angle of a plane triangle', IEEE Transactions on Biomedical Engineering, 1983",
            "Eriksson, 'On the measure of solid angles', Mathematics Magazine, 1990",
        ],
        workedExample:
            "For the triangle (2,0,0), (0,2,0), (0,0,2) seen from the origin, a, b, c are the vertices themselves. Each length is 2, all dot products are 0, and the triple product is 8. The denominator is 8, so omega = 2 * atan2(8, 8) = 2 * pi/4 = pi/2, exactly one eighth of the full sphere.",
    },
};

export default module;
