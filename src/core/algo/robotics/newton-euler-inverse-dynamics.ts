/**
 * newton-euler-inverse-dynamics.ts - Recursive Newton-Euler for a Planar Arm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Inverse dynamics asks: given a motion (angles q, rates qd, accelerations
 * qdd), what torque must each joint supply? The Newton-Euler recursion answers
 * it in two passes over the chain.
 *
 * The outward pass propagates kinematics from the base to the tip. For link i
 * the angular velocity and acceleration accumulate from the joints, and the
 * acceleration of a point is the base acceleration plus the tangential term
 * alpha x r and the centripetal term w x (w x r):
 *
 *   w_i     = w_{i-1} + qd_i
 *   alpha_i = alpha_{i-1} + qdd_i
 *   a_i+1   = a_i + alpha_i x r_i + w_i x (w_i x r_i)
 *   a_com   = a_i + alpha_i x c_i + w_i x (w_i x c_i)
 *
 * The base acceleration is initialized to minus gravity, which folds the
 * weight of every link into the same formula as an inertial force.
 *
 * The inward pass propagates forces and moments from the tip back. Each link
 * contributes its own inertial force and moment, and the net moment about
 * joint i adds the distal force and moment transferred along the link:
 *
 *   F_i = m_i a_com_i                 N_i = I_i alpha_i
 *   f_i = F_i + f_i+1                 n_i = N_i + n_i+1 + c_i x F_i + r_i x f_i+1
 *   tau_i = n_i
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L) for L links, a constant number of 2D operations per link
 *   Space: O(L) for the per-link kinematic and dynamic records
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Joints are nodes in the plane and links are directed edges.
 *   - Each center of mass is a node attached to its joint.
 *   - The link being processed is YELLOW (comparing); finished links are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - With qd = qdd = 0 the torque equals the gradient of potential energy.
 *   - The joint power tau·qd equals d(K + V)/dt along any trajectory.
 *   - The COM acceleration is the joint acceleration plus tangential and
 *     centripetal terms.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Link {
    length: number;
    com: number;
    mass: number;
    inertia: number;
}

interface Task {
    links: Link[];
    q: number[];
    qd: number[];
    qdd: number[];
    gravity: number;
}

const DEFAULT_TASK: Task = {
    links: [
        { length: 1, com: 0.5, mass: 2, inertia: 0.2 },
        { length: 0.8, com: 0.4, mass: 1.5, inertia: 0.1 },
        { length: 0.6, com: 0.3, mass: 1, inertia: 0.05 },
    ],
    q: [30, -20, 40],
    qd: [0.5, -0.3, 0.8],
    qdd: [1, 0.5, -0.7],
    gravity: 9.81,
};

function cloneDefaults(): Task {
    return {
        links: DEFAULT_TASK.links.map((link) => ({ ...link })),
        q: [...DEFAULT_TASK.q],
        qd: [...DEFAULT_TASK.qd],
        qdd: [...DEFAULT_TASK.qdd],
        gravity: DEFAULT_TASK.gravity,
    };
}

function normalize(input: unknown): Task {
    const raw = (input as Partial<Task> | null) ?? {};
    const links =
        Array.isArray(raw.links) && raw.links.length > 0
            ? raw.links.slice(0, 6).map((link) => ({
                  length: Math.max(0.05, Math.min(3, Number(link.length ?? 1))),
                  com: Math.max(0, Math.min(3, Number(link.com ?? 0.5))),
                  mass: Math.max(0.01, Math.min(50, Number(link.mass ?? 1))),
                  inertia: Math.max(0, Math.min(10, Number(link.inertia ?? 0.1))),
              }))
            : cloneDefaults().links;
    const count = links.length;
    const vector = (value: unknown, fallback: number[], limit: number): number[] => {
        const source = Array.isArray(value) ? value.map(Number) : fallback;
        return Array.from({ length: count }, (_, index) => {
            const entry = source[index];
            return Number.isFinite(entry) ? Math.max(-limit, Math.min(limit, entry as number)) : 0;
        });
    };
    return {
        links,
        q: vector(raw.q, DEFAULT_TASK.q, 360),
        qd: vector(raw.qd, DEFAULT_TASK.qd, 50),
        qdd: vector(raw.qdd, DEFAULT_TASK.qdd, 100),
        gravity: Number.isFinite(raw.gravity)
            ? Math.max(0, Math.min(50, Number(raw.gravity)))
            : DEFAULT_TASK.gravity,
    };
}

function perp(a: [number, number]): [number, number] {
    return [-a[1], a[0]];
}

function cross(a: [number, number], b: [number, number]): number {
    return a[0] * b[1] - a[1] * b[0];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = normalize(input);
    const n = task.links.length;
    const radians = task.q.map((angle) => (angle * Math.PI) / 180);

    const jointPositions: Array<[number, number]> = [[0, 0]];
    const comPositions: Array<[number, number]> = [];
    const linkVectors: Array<[number, number]> = [];
    const comVectors: Array<[number, number]> = [];
    const omegas: number[] = [];
    const alphas: number[] = [];
    const comAccelerations: Array<[number, number]> = [];
    const forces: Array<[number, number]> = [];
    const netMoments: number[] = [];
    const torques: number[] = new Array<number>(n).fill(0);

    let activeLink = -1;
    let activeJoint = -1;
    let step = 0;

    const screen = (point: [number, number]): { x: number; y: number } => ({
        x: 180 + 160 * point[0],
        y: 330 - 160 * point[1],
    });

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        jointPositions.forEach((point, index) => {
            const spot = screen(point);
            entities.push({
                id: `joint-${index}`,
                type: "node",
                label: index === 0 ? "base" : `j${index}`,
                value: [point[0], point[1]],
                state: (index === activeJoint
                    ? "comparing"
                    : index < activeJoint
                      ? "sorted"
                      : "idle") as EntityState,
                x: spot.x,
                y: spot.y,
                width: 0,
                height: 0,
                metadata: { index, px: point[0], py: point[1] },
            });
        });
        comPositions.forEach((point, index) => {
            const spot = screen(point);
            entities.push({
                id: `com-${index}`,
                type: "node",
                label: `c${index}`,
                value: [point[0], point[1]],
                state: (index === activeLink ? "highlight" : "idle") as EntityState,
                x: spot.x,
                y: spot.y,
                width: 0,
                height: 0,
                metadata: { link: index, px: point[0], py: point[1] },
            });
        });
        const edges: VisualEdge[] = [];
        for (let index = 0; index + 1 < jointPositions.length; index += 1) {
            edges.push({
                id: `link-${index}`,
                sourceId: `joint-${index}`,
                targetId: `joint-${index + 1}`,
                label: String(task.links[index]?.length ?? 0),
                state: (index <= activeLink ? "path" : "idle") as EntityState,
                directed: true,
            });
            edges.push({
                id: `com-edge-${index}`,
                sourceId: `joint-${index}`,
                targetId: `com-${index}`,
                label: "",
                state: "idle",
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
            meta: {
                omegas: [...omegas],
                alphas: [...alphas],
                comAccelerations: comAccelerations.map(([x, y]) => [x, y]),
                forces: forces.map(([x, y]) => [x, y]),
                netMoments: [...netMoments],
                torques: [...torques],
                ...extra,
            },
        };
    };

    yield frame(
        0,
        `Read ${n} link(s), joint angles [${task.q.join(", ")}] degrees, rates, and accelerations.`,
    );

    let a: [number, number] = [0, task.gravity];
    let w = 0;
    let alpha = 0;
    let phi = 0;
    yield frame(
        1,
        `Set the base velocity to zero and the base acceleration to -gravity (0, ${task.gravity}).`,
    );

    for (let i = 0; i < n; i += 1) {
        const link = task.links[i] as Link;
        activeLink = i;
        activeJoint = i;
        yield frame(2, `Outward pass, link ${i}: accumulate from joint ${i}.`);

        phi += radians[i] as number;
        w += task.qd[i] as number;
        alpha += task.qdd[i] as number;
        omegas[i] = w;
        alphas[i] = alpha;
        yield frame(
            3,
            `Angular velocity w = ${w.toFixed(4)}, angular acceleration alpha = ${alpha.toFixed(4)}.`,
            {
                omega: w,
                alpha,
            },
        );

        const direction: [number, number] = [Math.cos(phi), Math.sin(phi)];
        const r: [number, number] = [link.length * direction[0], link.length * direction[1]];
        const rcom: [number, number] = [link.com * direction[0], link.com * direction[1]];
        linkVectors[i] = r;
        comVectors[i] = rcom;

        const tangential = perp(r);
        const nextA: [number, number] = [
            a[0] + alpha * tangential[0] - w * w * r[0],
            a[1] + alpha * tangential[1] - w * w * r[1],
        ];
        yield frame(
            4,
            `Advance the joint acceleration: a = a + alpha x r + w x (w x r) = (${nextA[0].toFixed(3)}, ${nextA[1].toFixed(3)}).`,
            {
                jointAcceleration: nextA,
            },
        );

        const comTangential = perp(rcom);
        const aCom: [number, number] = [
            a[0] + alpha * comTangential[0] - w * w * rcom[0],
            a[1] + alpha * comTangential[1] - w * w * rcom[1],
        ];
        comAccelerations[i] = aCom;
        comPositions[i] = [jointPositions[i]![0] + rcom[0], jointPositions[i]![1] + rcom[1]];
        jointPositions[i + 1] = [jointPositions[i]![0] + r[0], jointPositions[i]![1] + r[1]];
        a = nextA;
        yield frame(
            5,
            `COM acceleration of link ${i}: (${aCom[0].toFixed(3)}, ${aCom[1].toFixed(3)}) including gravity.`,
            {
                comAcceleration: aCom,
            },
        );
    }

    let forceNext: [number, number] = [0, 0];
    let momentNext = 0;
    for (let i = n - 1; i >= 0; i -= 1) {
        const link = task.links[i] as Link;
        activeLink = i;
        activeJoint = i;
        yield frame(
            6,
            `Inward pass, link ${i}: start from the force and moment of the distal side.`,
        );

        const aCom = comAccelerations[i] as [number, number];
        const force: [number, number] = [link.mass * aCom[0], link.mass * aCom[1]];
        const inertialMoment = link.inertia * (alphas[i] as number);
        forces[i] = force;
        yield frame(
            7,
            `F = m a_com = (${force[0].toFixed(3)}, ${force[1].toFixed(3)}), N = I alpha = ${inertialMoment.toFixed(3)}.`,
            {
                force,
                inertialMoment,
            },
        );

        const r = linkVectors[i] as [number, number];
        const rcom = comVectors[i] as [number, number];
        const moment = inertialMoment + momentNext + cross(rcom, force) + cross(r, forceNext);
        yield frame(8, `Net moment = N + N_next + c x F + r x f_next = ${moment.toFixed(4)}.`, {
            moment,
            distalForce: forceNext,
            distalMoment: momentNext,
        });

        torques[i] = moment;
        netMoments[i] = moment;
        yield frame(9, `Joint ${i} torque = ${moment.toFixed(4)}.`, { torque: moment });

        forceNext = [force[0] + forceNext[0], force[1] + forceNext[1]];
        momentNext = moment;
    }

    activeLink = -1;
    activeJoint = -1;
    yield frame(10, `Done: torques [${torques.map((value) => value.toFixed(3)).join(", ")}].`);
}

const module: AlgorithmModule = {
    id: "newton-euler-inverse-dynamics",
    name: "Newton-Euler Inverse Dynamics",
    category: "robotics",
    complexity: { time: "O(L)", space: "O(L)" },
    defaultInput: cloneDefaults(),
    visualType: "point",
    run,
    pseudocode: [
        "read the link masses, inertias, lengths, and COM offsets",
        "set the base velocity to zero and the base acceleration to -gravity",
        "for each link i from the base outward",
        "   angular velocity w += qd_i and angular acceleration alpha += qdd_i",
        "   advance the joint acceleration along the link",
        "   compute the COM acceleration of link i",
        "for each link i from the tip inward",
        "   force F = m a_com and moment N = I alpha",
        "   add the distal force and moment, and the moments c x F and r x f_next",
        "   the joint torque is the z component of the net moment",
        "done: report every joint torque",
    ],
    education: {
        intuition:
            "Every link is a rigid body, so it obeys Newton's laws twice: once for translation and once for rotation. The outward pass answers where each link is and how it accelerates; the inward pass answers what force and moment the link below must supply to make that motion happen. Working from the tip back is natural because the free end has no load, so each joint's torque is the sum of everything distal to it. Initializing the base with minus gravity is a trick that turns weight into just another acceleration.",
        invariants: [
            "Angular velocity and acceleration of link i are the sums of the first i+1 joint values.",
            "The joint position advances exactly by the link vector at each step.",
            "The net moment at joint i balances link i plus every distal force and moment.",
            "Torque i does not depend on any joint proximal to i.",
        ],
        correctness:
            "The outward recursion is the derivative of the forward kinematics: differentiating p_i+1 = p_i + r_i(t) twice gives a_i+1 = a_i + alpha x r + w x (w x r), and the same identity applied at the center of mass gives a_com. Adding minus gravity to the base makes a_com the true inertial acceleration in a frame that accelerates upward. For the inward pass, the Euler equation for a rigid body is f = m a_com and n = I alpha + w x (I w), the latter vanishing in the plane. Summing the distal wrench transported to joint i, n_i = N_i + c_i x F_i + n_i+1 + r_i x f_i+1, and the joint can only apply the z component, so tau_i = n_i is exactly the generalized force of joint i.",
        complexityRationale:
            "Each link is visited once in each direction with a constant number of two-dimensional vector operations, so the time is O(L). One record per link stores its vectors, accelerations, forces, and moments, giving O(L) space.",
        uses: [
            "Torque control and computed-torque controllers on robot arms",
            "Simulating articulated bodies in physics engines",
            "Trajectory optimization, where inverse dynamics evaluates the cost",
            "Teaching the two-pass structure before the 3D spatial-algebra form",
        ],
        references: [
            'J. Y. S. Luh, M. W. Walker, R. P. C. Paul, "On-Line Computational Scheme for Mechanical Manipulators", Journal of Dynamic Systems, Measurement, and Control, 1980',
            "R. Featherstone, Rigid Body Dynamics Algorithms, Springer, 2008",
            "J. J. Craig, Introduction to Robotics: Mechanics and Control, Chapter 6",
        ],
        workedExample:
            "Hold the three-link arm still at q = (0, 0, 0) pointing horizontally. Every link has a_com = (0, 9.81), so F_i = (0, m_i 9.81). The moment at joint 0 is the sum of c_i x F_i and distal terms, which for a horizontal chain is positive for each weight, so the holding torque is positive and grows with the total mass times the distances. Setting qd and qdd to zero makes the result exactly the gradient of the potential energy.",
    },
};

export default module;
