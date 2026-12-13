/**
 * force-closure-grasp.ts - Force-Closure Grasp
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A grasp is force closure when friction at the contacts can resist any
 * external wrench (force plus torque). With point contacts and Coulomb
 * friction, each contact contributes a cone of possible forces:
 *
 *   angle(normal) - atan(mu)  <=  force direction  <=  angle(normal) + atan(mu)
 *
 * Converting a force f applied at point p into a planar wrench gives
 * (f_x, f_y, p_x f_y - p_y f_x). The grasp is force closure exactly when the
 * origin lies in the interior of the convex hull of all cone-edge wrenches.
 * This module tests that condition by searching for four wrenches with a
 * strictly positive combination summing to zero.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m^4) - every four-wrench subset solved as a 4x4 system
 *   Space: O(m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The active contact is YELLOW (comparing).
 *   - Friction-cone edges are BLUE (active).
 *   - A certified four-wrench set is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - More friction can only enlarge each cone, never lose force closure.
 *   - The certificate is a set of positive coefficients summing to one.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface Contact {
    point: Point;
    normal: Point;
}

function unit(v: Point): Point {
    const length = Math.hypot(v[0], v[1]) || 1;
    return [v[0] / length, v[1] / length];
}

function wrench(force: Point, point: Point): [number, number, number] {
    return [force[0], force[1], point[0] * force[1] - point[1] * force[0]];
}

function solve4(matrix: number[][], rhs: number[]): number[] | null {
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    const n = a.length;
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) pivot = row;
        }
        const pivotRow = a[pivot];
        const currentRow = a[col];
        if (!pivotRow || !currentRow) return null;
        if (Math.abs(pivotRow[col] ?? 0) < 1e-12) return null;
        a[pivot] = currentRow;
        a[col] = pivotRow;
        const lead = a[col]?.[col] ?? 1;
        for (let j = col; j <= n; j += 1) {
            const row = a[col];
            if (row) row[j] = (row[j] ?? 0) / lead;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = a[row]?.[col] ?? 0;
            if (factor === 0) continue;
            for (let j = col; j <= n; j += 1) {
                const target = a[row];
                if (target) target[j] = (target[j] ?? 0) - factor * (a[col]?.[j] ?? 0);
            }
        }
    }
    return a.map((row) => row[n] ?? 0);
}

function makeScene(
    polygon: Point[],
    contacts: Contact[],
    directions: Point[][],
    states: Map<string, EntityState>,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    const scale = 1.6;

    polygon.forEach(([x, y], index) => {
        entities.push({
            id: `v-${index}`,
            type: "node",
            label: `v${index}`,
            value: [x, y],
            state: states.get(`v-${index}`) ?? "unvisited",
            x: x * 40,
            y: -y * 40,
            width: 0,
            height: 0,
            metadata: { index },
        });
        const next = (index + 1) % polygon.length;
        const b = polygon[next];
        if (b) {
            edges.push({
                id: `poly-${index}`,
                sourceId: `v-${index}`,
                targetId: `v-${next}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    });

    contacts.forEach((contact, index) => {
        const [x, y] = contact.point;
        entities.push({
            id: `c-${index}`,
            type: "node",
            label: `c${index}`,
            value: [x, y],
            state: states.get(`c-${index}`) ?? "unvisited",
            x: x * 40,
            y: -y * 40,
            width: 0,
            height: 0,
            metadata: { index },
        });
        (directions[index] ?? []).forEach((direction, edge) => {
            const tip: Point = [x + direction[0] * scale, y + direction[1] * scale];
            entities.push({
                id: `t-${index}-${edge}`,
                type: "node",
                label: "",
                value: [tip[0], tip[1]],
                state: states.get(`t-${index}-${edge}`) ?? "active",
                x: tip[0] * 40,
                y: -tip[1] * 40,
                width: 0,
                height: 0,
                metadata: { contact: index, edge },
            });
            edges.push({
                id: `cone-${index}-${edge}`,
                sourceId: `c-${index}`,
                targetId: `t-${index}-${edge}`,
                label: "",
                state: states.get(`cone-${index}-${edge}`) ?? "active",
                directed: true,
            });
        });
    });

    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { polygon?: Point[]; contacts?: Contact[]; friction?: number } | null) ?? {};
    const polygon: Point[] = task.polygon ?? [
        [-2, -2],
        [2, -2],
        [2, 2],
        [-2, 2],
    ];
    const contacts: Contact[] = task.contacts ?? [
        { point: [0, -2], normal: [0, 1] },
        { point: [2, 0], normal: [-1, 0] },
        { point: [0, 2], normal: [0, -1] },
    ];
    const friction = Math.max(0, task.friction ?? 0.5);
    const coneAngle = Math.atan(friction);

    const directions: Point[][] = contacts.map((contact) => {
        const n = unit(contact.normal);
        const base = Math.atan2(n[1], n[0]);
        return [base - coneAngle, base + coneAngle].map((angle) => [
            Math.cos(angle),
            Math.sin(angle),
        ] as Point);
    });

    const wrenches: Array<{ value: [number, number, number]; contact: number; edge: number }> = [];
    contacts.forEach((contact, index) => {
        (directions[index] ?? []).forEach((direction, edge) => {
            wrenches.push({ value: wrench(direction, contact.point), contact: index, edge });
        });
    });

    let step = 0;
    yield {
        stepNumber: step,
        ...makeScene(polygon, contacts, directions, new Map()),
        description: `${contacts.length} contacts with friction coefficient ${friction}; build one cone per contact.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { contacts: contacts.length, friction },
    };
    step += 1;

    for (let index = 0; index < contacts.length; index += 1) {
        const contact = contacts[index];
        if (!contact) continue;
        yield {
            stepNumber: step,
            ...makeScene(
                polygon,
                contacts,
                directions,
                new Map<string, EntityState>([
                    [`c-${index}`, "comparing"],
                    [`t-${index}-0`, "active"],
                    [`t-${index}-1`, "active"],
                ]),
            ),
            description: `Contact ${index}: friction cone spans plus or minus atan(${friction}) around the inward normal.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { contact: index, coneAngle },
        };
        step += 1;

        const pair = wrenches
            .map((w, position) => ({ w, position }))
            .filter((entry) => entry.w.contact === index);
        yield {
            stepNumber: step,
            ...makeScene(
                polygon,
                contacts,
                directions,
                new Map<string, EntityState>([
                    [`c-${index}`, "comparing"],
                    ...pair.map((entry) => [`t-${index}-${entry.w.edge}`, "active"] as [string, EntityState]),
                ]),
            ),
            description: `Turn the two cone edges at contact ${index} into wrenches (force, torque).`,
            codeLineNumber: 2,
            layout: "point",
            meta: {
                contact: index,
                wrenches: pair.map((entry) => entry.w.value.map((v) => Number(v.toFixed(4)))),
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        ...makeScene(polygon, contacts, directions, new Map()),
        description: `Collected ${wrenches.length} wrench vectors; force closure needs the origin inside their hull.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { wrenchCount: wrenches.length },
    };
    step += 1;

    let certificate: number[] | null = null;
    const m = wrenches.length;
    for (let a = 0; a < m && certificate === null; a += 1) {
        for (let b = a + 1; b < m && certificate === null; b += 1) {
            for (let c = b + 1; c < m && certificate === null; c += 1) {
                for (let d = c + 1; d < m && certificate === null; d += 1) {
                    const subset = [a, b, c, d];
                    const matrix: number[][] = [[], [], [], []];
                    for (let row = 0; row < 3; row += 1) {
                        for (let col = 0; col < 4; col += 1) {
                            matrix[row]![col] = wrenches[subset[col] ?? 0]?.value[row] ?? 0;
                        }
                    }
                    matrix[3] = [1, 1, 1, 1];
                    const lambda = solve4(matrix, [0, 0, 0, 1]);

                    const activeContacts = new Set(subset.map((index) => wrenches[index]?.contact ?? 0));
                    const states = new Map<string, EntityState>();
                    for (const index of activeContacts) {
                        states.set(`c-${index}`, "comparing");
                        states.set(`t-${index}-0`, "sorted");
                        states.set(`t-${index}-1`, "sorted");
                    }

                    yield {
                        stepNumber: step,
                        ...makeScene(polygon, contacts, directions, states),
                        description: `Test wrench set (${subset.join(", ")}).`,
                        codeLineNumber: 4,
                        layout: "point",
                        meta: {
                            subset,
                            lambda: (lambda ?? []).map((value) => Number(value.toFixed(4))),
                        },
                    };
                    step += 1;

                    if (lambda && lambda.every((value) => value > 1e-9)) {
                        certificate = subset;
                        yield {
                            stepNumber: step,
                            ...makeScene(polygon, contacts, directions, states),
                            description: `Positive combination found: ${lambda.map((v) => v.toFixed(3)).join(", ")}.`,
                            codeLineNumber: 5,
                            layout: "point",
                            meta: {
                                subset,
                                lambda: lambda.map((value) => Number(value.toFixed(4))),
                            },
                        };
                        step += 1;
                    }
                }
            }
        }
    }

    yield {
        stepNumber: step,
        ...makeScene(
            polygon,
            contacts,
            directions,
            new Map(
                certificate
                    ? [...new Set(certificate.map((index) => wrenches[index]?.contact ?? 0))].map(
                          (index) => [`c-${index}`, "sorted"] as [string, EntityState],
                      )
                    : [],
            ),
        ),
        description: certificate
            ? `Force closure holds; certificate wrenches (${certificate.join(", ")}).`
            : "No positive wrench combination exists - the grasp is not force closure.",
        codeLineNumber: 6,
        layout: "point",
        meta: { forceClosure: certificate !== null, certificate: certificate ?? [] },
    };
}

const module: AlgorithmModule = {
    id: "force-closure-grasp",
    name: "Force-Closure Grasp",
    category: "geometry",
    complexity: { time: "O(m\u2074)", space: "O(m)" },
    defaultInput: {
        polygon: [
            [-2, -2],
            [2, -2],
            [2, 2],
            [-2, 2],
        ],
        contacts: [
            { point: [0, -2], normal: [0, 1] },
            { point: [2, 0], normal: [-1, 0] },
            { point: [0, 2], normal: [0, -1] },
        ],
        friction: 0.5,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the polygon, the contact points, and the friction coefficient",
        "at each contact build the friction cone around the inward normal",
        "turn each cone edge into a wrench (force, torque)",
        "collect all wrench vectors",
        "test every four-wrench subset for a strict positive combination summing to zero",
        "if one exists the grasp is force closure; remember the certificate",
        "done: report force closure and the contact normals",
    ],
    education: {
        intuition:
            "A grasp holds an object if the fingers can push it in every direction and twist. Each contact can push anywhere inside its friction cone, and each push becomes a wrench: a force plus the torque it creates about the origin. The grasp is force closure when positive combinations of those wrenches fill all of wrench space, which happens exactly when the origin lies strictly inside their convex hull.",
        invariants: [
            "Every cone edge is a physically realizable contact force direction.",
            "A positive combination of wrenches sums to zero means the contacts can balance each other.",
            "The coefficients are normalized to sum to one, so the point is a convex combination.",
        ],
        correctness:
            "The set of achievable wrenches is the positive cone generated by the cone-edge wrenches. That cone is the whole wrench space if and only if the origin is in the interior of their convex hull, because any target wrench is a positive combination and the hull captures the zero-sum balance. A strictly positive combination of four wrenches summing to zero with coefficients summing to one is exactly an interior point of a tetrahedron inside the hull, so finding one certifies force closure. Conversely an interior point has such a certificate by Caratheodory's theorem applied to a triangulation of the hull.",
        complexityRationale:
            "With m cone-edge wrenches there are C(m, 4) four-subsets, and each requires solving a constant-size 4x4 linear system, so the cost is O(m^4) with m = 2 times the number of contacts. Only the wrench list and one certificate are stored.",
        uses: [
            "Evaluating robot gripper and multi-finger hand designs",
            "Planning stable grasps for manipulation",
            "Contact-force analysis in virtual prototyping",
        ],
        references: [
            "Bicchi, On the Closure Properties of Robotic Grasping, International Journal of Robotics Research, 1995",
            "Murray, Li, Sastry, A Mathematical Introduction to Robotic Manipulation, 1994",
        ],
        workedExample:
            "Three frictional contacts on the sides of a square generate six wrenches. With friction 0.5 the tilted cone edges create both positive and negative torques, and a positive combination balances to zero. Removing friction collapses every wrench onto a line of zero torque, so no combination can resist a pure torque and the origin is only on the boundary.",
    },
};

export default module;
