/**
 * de-gua-theorem.ts - de Gua's Theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In a tetrahedron OABC whose corner at O has three mutually perpendicular
 * edges, the face opposite O satisfies the 3D Pythagorean identity
 *
 *   area(ABC)^2 = area(OAB)^2 + area(OBC)^2 + area(OCA)^2
 *
 * Placing O at the origin and the other vertices on the axes turns each
 * right face into a triangle with legs of two edge lengths, and the slanted
 * face into the triangle whose squared area is computed from a cross product.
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
 *   - O, A, B, C are nodes and the six tetrahedron edges are drawn.
 *   - The face currently being measured is BLUE (active).
 *   - The final comparison is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - For a = b = c = 1 the identity reads 3/4 = 3/4.
 *   - The theorem is the tetrahedral analogue of the Pythagorean theorem.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Vec3 = [number, number, number];

const sub = (u: Vec3, v: Vec3): Vec3 => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
const cross = (u: Vec3, v: Vec3): Vec3 => [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
];
const norm = (u: Vec3): number => Math.sqrt(u[0] * u[0] + u[1] * u[1] + u[2] * u[2]);

function project(p: Vec3): [number, number] {
    const scale = 55;
    return [(p[0] - p[1]) * 0.866 * scale + 420, ((p[0] + p[1]) * 0.5 - p[2]) * scale + 310];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number; b?: number; c?: number } | null) ?? {};
    const positive = (value: unknown, fallback: number): number =>
        typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
    const a = positive(task.a, 3);
    const b = positive(task.b, 4);
    const c = positive(task.c, 5);

    const O: Vec3 = [0, 0, 0];
    const A: Vec3 = [a, 0, 0];
    const B: Vec3 = [0, b, 0];
    const C: Vec3 = [0, 0, c];

    const positions: Record<string, Vec3> = { O, A, B, C };
    const edges: Array<[string, string]> = [
        ["O", "A"],
        ["O", "B"],
        ["O", "C"],
        ["A", "B"],
        ["B", "C"],
        ["C", "A"],
    ];

    const areaOAB = (a * b) / 2;
    const areaOBC = (b * c) / 2;
    const areaOCA = (c * a) / 2;
    const abc = cross(sub(B, A), sub(C, A));
    const areaABC = norm(abc) / 2;
    const lhs = areaOAB * areaOAB + areaOBC * areaOBC + areaOCA * areaOCA;
    const rhs = areaABC * areaABC;

    let step = 0;
    const frame = (
        line: number,
        states: Map<string, EntityState>,
        edgeStates: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = (Object.keys(positions) as Array<keyof typeof positions>).map(
            (id) => {
                const [x, y] = project(positions[id] as Vec3);
                return {
                    id,
                    type: "node" as const,
                    label: id,
                    value: positions[id] as Vec3,
                    state: states.get(id) ?? "unvisited",
                    x,
                    y,
                    width: 0,
                    height: 0,
                    metadata: { x: (positions[id] as Vec3)[0], y: (positions[id] as Vec3)[1], z: (positions[id] as Vec3)[2] },
                };
            },
        );
        const visualEdges: VisualEdge[] = edges.map(([source, target]) => ({
            id: `e-${source}-${target}`,
            sourceId: source,
            targetId: target,
            label: "",
            state: edgeStates.get(`${source}-${target}`) ?? edgeStates.get(`${target}-${source}`) ?? "idle",
            directed: false,
        }));
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta,
        };
    };

    const face = (names: string[], state: EntityState): Map<string, EntityState> => {
        const map = new Map<string, EntityState>();
        for (const name of names) map.set(name, state);
        return map;
    };

    yield frame(
        0,
        new Map(),
        new Map(),
        `Right tetrahedron with legs ${a}, ${b}, ${c} from the corner O.`,
        { a, b, c },
    );

    yield frame(
        1,
        new Map([
            ["O", "active"],
            ["A", "active"],
            ["B", "active"],
        ]),
        face(["O-A", "O-B", "A-B"], "active"),
        `area(OAB) = |OA x OB| / 2 = ${a} * ${b} / 2 = ${areaOAB}.`,
        { areaOAB },
    );

    yield frame(
        2,
        new Map([
            ["O", "active"],
            ["B", "active"],
            ["C", "active"],
        ]),
        face(["O-B", "O-C", "B-C"], "active"),
        `area(OBC) = |OB x OC| / 2 = ${b} * ${c} / 2 = ${areaOBC}.`,
        { areaOBC },
    );

    yield frame(
        3,
        new Map([
            ["O", "active"],
            ["C", "active"],
            ["A", "active"],
        ]),
        face(["O-C", "O-A", "C-A"], "active"),
        `area(OCA) = |OC x OA| / 2 = ${c} * ${a} / 2 = ${areaOCA}.`,
        { areaOCA },
    );

    yield frame(
        4,
        new Map([
            ["A", "comparing"],
            ["B", "comparing"],
            ["C", "comparing"],
        ]),
        new Map(),
        `Sum of the squared right-face areas: ${areaOAB}^2 + ${areaOBC}^2 + ${areaOCA}^2 = ${lhs}.`,
        { lhs },
    );

    yield frame(
        5,
        new Map([
            ["A", "active"],
            ["B", "active"],
            ["C", "active"],
        ]),
        face(["A-B", "B-C", "C-A"], "active"),
        `area(ABC) = |(B - A) x (C - A)| / 2 = ${areaABC.toFixed(6)}, squared ${rhs.toFixed(6)}.`,
        { areaABC, rhs },
    );

    yield frame(
        6,
        new Map([
            ["A", "sorted"],
            ["B", "sorted"],
            ["C", "sorted"],
        ]),
        face(["A-B", "B-C", "C-A"], "sorted"),
        `de Gua: ${lhs.toFixed(6)} = ${rhs.toFixed(6)}; both sides match.`,
        { lhs, rhs, difference: lhs - rhs },
    );

    yield frame(
        7,
        new Map([
            ["O", "sorted"],
            ["A", "sorted"],
            ["B", "sorted"],
            ["C", "sorted"],
        ]),
        face(["A-B", "B-C", "C-A"], "sorted"),
        `Done: the face opposite O has area ${areaABC.toFixed(6)}.`,
        { answer: areaABC, identity: lhs },
    );
}

const module: AlgorithmModule = {
    id: "de-gua-theorem",
    name: "de Gua's Theorem",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { a: 3, b: 4, c: 5 },
    visualType: "point",
    run,
    pseudocode: [
        "set up O at the origin and A, B, C on the three axes",
        "areaOAB <- |OA x OB| / 2",
        "areaOBC <- |OB x OC| / 2",
        "areaOCA <- |OC x OA| / 2",
        "lhs <- areaOAB^2 + areaOBC^2 + areaOCA^2",
        "rhs <- |(B - A) x (C - A)|^2 / 4",
        "de Gua: lhs equals rhs for a tri-rectangular corner",
        "done: the face opposite O is the Pythagorean hypotenuse",
    ],
    education: {
        intuition:
            "In a right triangle the two legs determine the hypotenuse. In a tetrahedron with a right trihedral corner the three right-angled faces play the role of legs, and the slanted face is the hypotenuse. Areas, not lengths, are what add - but only after squaring.",
        invariants: [
            "The three edges from O are pairwise perpendicular.",
            "Each right face is half the product of its two legs.",
            "The identity holds for every choice of positive leg lengths.",
        ],
        correctness:
            "Place O at the origin and the vertices on the axes. Then area(OAB) = ab/2 and similarly for the other two right faces. The slanted face has area |(B-A) x (C-A)|/2. Expanding the cross product gives components bc, ca, ab, so its squared area is (b^2c^2 + c^2a^2 + a^2b^2)/4, which is exactly the sum of the squared right-face areas (ab/2)^2 + (bc/2)^2 + (ca/2)^2. This is the algebraic content of the theorem.",
        complexityRationale:
            "A fixed number of multiplications, one cross product, and one square root are performed, so time and space are constant.",
        uses: [
            "Teaching the n-dimensional Pythagorean theorem",
            "Computing areas of faces in 3D meshes",
            "A build-up to the general de Gua identity in higher dimensions",
        ],
        references: [
            "de Gua de Malves, 'Demonstrations elementaires de mathematiques', 1783",
            "Coxeter and Greitzer, Geometry Revisited",
        ],
        workedExample:
            "For a = 3, b = 4, c = 5 the right faces have areas 6, 10, and 7.5, whose squares sum to 36 + 100 + 56.25 = 192.25. The slanted face has side lengths 5, sqrt(41), and sqrt(34), and its area computed from the cross product is sqrt(192.25) = 13.8647, whose square matches exactly.",
    },
};

export default module;
