/**
 * cyclic-coordinate-descent-ik.ts - Cyclic Coordinate Descent IK
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Inverse kinematics asks for joint angles that place the end effector on a
 * target. Cyclic coordinate descent solves it one joint at a time: starting at
 * the last joint and walking back to the base, each joint rotates so that the
 * vector from that joint to the end effector points at the target. Rotating one
 * joint moves only the distal part of the chain, so the distance to the target
 * cannot increase during that rotation. Repeating the sweep converges quickly
 * for reachable targets and is trivial to implement.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(I * L^2) for I sweeps over L joints, each followed by an O(L) pass
 *   Space: O(L) for the joint angles and positions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Joints are nodes and links are edges in the plane, with y pointing up.
 *   - The joint being rotated is YELLOW (comparing); the target is PURPLE
 *     (pivot); the end effector is a node labeled with the current error.
 *   - meta carries the angles in degrees, the joint positions, and the error.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - One joint rotation never increases the end-effector distance.
 *   - For a reachable target the error tends to zero.
 *   - The result depends only on the input, never on wall-clock time.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Task {
    lengths: number[];
    angles: number[];
    target: { x: number; y: number };
    tolerance: number;
    maxIterations: number;
}

const DEFAULT_TASK: Task = {
    lengths: [100, 100],
    angles: [10, 10],
    target: { x: 120, y: 80 },
    tolerance: 0.5,
    maxIterations: 24,
};

const BASE = { x: 240, y: 320 };

function cloneDefaults(): Task {
    return {
        lengths: [...DEFAULT_TASK.lengths],
        angles: [...DEFAULT_TASK.angles],
        target: { ...DEFAULT_TASK.target },
        tolerance: DEFAULT_TASK.tolerance,
        maxIterations: DEFAULT_TASK.maxIterations,
    };
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const lengths = Array.isArray(task.lengths)
        ? task.lengths
              .map(Number)
              .filter((value) => Number.isFinite(value) && value > 0)
              .slice(0, 6)
        : [];
    const angles = Array.isArray(task.angles) ? task.angles.map(Number) : [];
    const target = task.target as { x?: unknown; y?: unknown } | undefined;
    return {
        lengths: lengths.length > 0 ? lengths : [...DEFAULT_TASK.lengths],
        angles: lengths.map((_length, index) =>
            Number.isFinite(angles[index])
                ? Number(angles[index])
                : (DEFAULT_TASK.angles[index] ?? 0),
        ),
        target:
            target && Number.isFinite(Number(target.x)) && Number.isFinite(Number(target.y))
                ? { x: Number(target.x), y: Number(target.y) }
                : { ...DEFAULT_TASK.target },
        tolerance:
            Number.isFinite(Number(task.tolerance)) && Number(task.tolerance) > 0
                ? Number(task.tolerance)
                : DEFAULT_TASK.tolerance,
        maxIterations:
            Number.isFinite(Number(task.maxIterations)) && Number(task.maxIterations) > 0
                ? Math.min(200, Math.floor(Number(task.maxIterations)))
                : DEFAULT_TASK.maxIterations,
    };
}

const degrees = (radians: number): number => (radians * 180) / Math.PI;

function wrap(angle: number): number {
    let value = angle;
    while (value > Math.PI) value -= 2 * Math.PI;
    while (value <= -Math.PI) value += 2 * Math.PI;
    return value;
}

function forward(lengths: number[], angles: number[]): Array<[number, number]> {
    const joints: Array<[number, number]> = [[0, 0]];
    let phi = 0;
    for (let index = 0; index < lengths.length; index += 1) {
        phi += angles[index] ?? 0;
        const [x, y] = joints[index] as [number, number];
        joints.push([
            x + (lengths[index] as number) * Math.cos(phi),
            y + (lengths[index] as number) * Math.sin(phi),
        ]);
    }
    return joints;
}

const round4 = (value: number): number => Number(value.toFixed(4));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { lengths, angles, target, tolerance, maxIterations } = normalize(input);
    const chain = [...angles];
    const history: number[] = [];
    let currentJoint = -1;
    let iteration = 0;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const joints = forward(lengths, chain);
        const effector = joints[joints.length - 1] as [number, number];
        const error = Math.hypot(effector[0] - target.x, effector[1] - target.y);
        history.push(error);
        const entities: VisualEntity[] = joints.map(([x, y], index) => {
            const isEnd = index === joints.length - 1;
            const state: EntityState =
                index === currentJoint
                    ? "comparing"
                    : isEnd
                      ? error <= tolerance
                          ? "sorted"
                          : "active"
                      : "idle";
            return {
                id: `joint-${index}`,
                type: "node",
                label: isEnd ? `end ${error.toFixed(2)}` : `j${index}`,
                value: index,
                state,
                x: BASE.x + x,
                y: BASE.y - y,
                width: 0,
                height: 0,
                metadata: { index, x: round4(x), y: round4(y) },
            };
        });
        entities.push({
            id: "target",
            type: "node",
            label: "target",
            value: "target",
            state: "pivot",
            x: BASE.x + target.x,
            y: BASE.y - target.y,
            width: 0,
            height: 0,
            metadata: { x: target.x, y: target.y },
        });
        const edges: VisualEdge[] = [];
        for (let index = 0; index < lengths.length; index += 1) {
            edges.push({
                id: `link-${index}`,
                sourceId: `joint-${index}`,
                targetId: `joint-${index + 1}`,
                label: String(lengths[index]),
                state: index <= currentJoint ? "sorted" : "idle",
                directed: false,
            });
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                angles: chain.map((angle) => round4(degrees(angle))),
                joints: joints.map(([x, y]) => [round4(x), round4(y)]),
                effector: [round4(effector[0]), round4(effector[1])],
                target: { x: target.x, y: target.y },
                error: round4(error),
                tolerance,
                iteration,
                ...extra,
            },
        };
    };

    yield frame(
        `Read ${lengths.length} link(s), target (${target.x}, ${target.y}), tolerance ${tolerance}.`,
        0,
    );
    const initial = forward(lengths, chain);
    const initialEnd = initial[initial.length - 1] as [number, number];
    yield frame(
        `Initial forward kinematics puts the end effector at (${round4(initialEnd[0])}, ${round4(initialEnd[1])}).`,
        1,
    );

    let converged = Math.hypot(initialEnd[0] - target.x, initialEnd[1] - target.y) <= tolerance;
    for (iteration = 1; iteration <= maxIterations && !converged; iteration += 1) {
        yield frame(
            `Sweep ${iteration}: joint angles are [${chain.map((a) => round4(degrees(a))).join(", ")}] degrees.`,
            2,
        );
        for (let joint = lengths.length - 1; joint >= 0 && !converged; joint -= 1) {
            currentJoint = joint;
            yield frame(`Visit joint ${joint}, walking from the end toward the base.`, 2);
            const joints = forward(lengths, chain);
            const pivot = joints[joint] as [number, number];
            const end = joints[joints.length - 1] as [number, number];
            const toEnd = { x: end[0] - pivot[0], y: end[1] - pivot[1] };
            const toTarget = { x: target.x - pivot[0], y: target.y - pivot[1] };
            yield frame(
                `Joint ${joint}: vector to the end is (${round4(toEnd.x)}, ${round4(toEnd.y)}), vector to the target is (${round4(toTarget.x)}, ${round4(toTarget.y)}).`,
                3,
            );
            const delta = wrap(Math.atan2(toTarget.y, toTarget.x) - Math.atan2(toEnd.y, toEnd.x));
            chain[joint] = (chain[joint] ?? 0) + delta;
            yield frame(`Rotate joint ${joint} by ${round4(degrees(delta))} degrees.`, 4);
            const after = forward(lengths, chain);
            const tail = after[after.length - 1] as [number, number];
            const error = Math.hypot(tail[0] - target.x, tail[1] - target.y);
            converged = error <= tolerance;
            yield frame(`Forward kinematics after the rotation: error ${round4(error)}.`, 5, {
                converged,
            });
        }
    }

    currentJoint = -1;
    const finalJoints = forward(lengths, chain);
    const finalEnd = finalJoints[finalJoints.length - 1] as [number, number];
    const finalError = Math.hypot(finalEnd[0] - target.x, finalEnd[1] - target.y);
    yield frame(
        `Done after ${Math.min(iteration - 1, maxIterations)} sweep(s): angles [${chain.map((a) => round4(degrees(a))).join(", ")}], error ${round4(finalError)}.`,
        6,
        { converged: finalError <= tolerance, finalError: round4(finalError) },
    );
}

const module: AlgorithmModule = {
    id: "cyclic-coordinate-descent-ik",
    name: "Cyclic Coordinate Descent IK",
    category: "robotics",
    complexity: { time: "O(I*L^2)", space: "O(L)" },
    defaultInput: cloneDefaults(),
    visualType: "graph",
    run,
    pseudocode: [
        "read link lengths, initial joint angles, target, and tolerance",
        "compute joint positions by forward kinematics",
        "repeat until the end effector is close enough or the iteration budget runs out; for i = last joint down to the first joint:",
        "  let v be the vector from joint i to the end effector and u the vector from joint i to the target",
        "  rotate joint i by the signed angle from v to u",
        "  recompute the forward kinematics after the rotation",
        "done: report the final angles and the end-effector error",
    ],
    education: {
        intuition:
            "A single revolute joint can only move the end effector along a circle centered at that joint. The point on that circle closest to the target is the one where the joint-to-effector ray points straight at the target. So rotating the joint by the angle between those two rays is the best possible move for that joint. Cycling from the wrist back to the shoulder repeats this locally optimal move and converges globally.",
        invariants: [
            "The link lengths never change; only joint angles are updated.",
            "One joint rotation never increases the end-effector distance to the target.",
            "The joint positions always equal the forward kinematics of the current angles.",
        ],
        correctness:
            "Fix a joint i and let p be its position. Rotating joint i moves the end effector on a circle of radius |e - p| around p, because all distal links are rigid. The distance to the target is minimized when e - p is parallel to t - p, which is exactly the rotation applied. Hence each step is the minimizer over that joint's angle and cannot increase the error. The error is bounded below by zero and decreases whenever the vectors are not already aligned, so the sweep sequence converges; for a target inside the workspace it reaches the tolerance.",
        complexityRationale:
            "Each joint visit performs a forward pass over L links, so one sweep costs O(L^2) and I sweeps cost O(I * L^2). Angles and positions are stored per joint, giving O(L) space.",
        uses: [
            "Animating procedural character limbs toward a goal",
            "Fast approximate IK for robot end-effector positioning",
            "Interactive posing tools where exact Jacobian IK is overkill",
            "Teaching the difference between local and global IK methods",
        ],
        references: [
            "L.-C. T. Wang and C. C. Chen, A Combined Optimization Method for Solving the Inverse Kinematics Problem of Mechanical Manipulators, IEEE Transactions on Robotics and Automation 7 (1991)",
            "A. Aristidou and J. Lasenby, FABRIK: A Fast, Iterative Solver for the Inverse Kinematics Problem, Graphical Models 73 (2011)",
            "S. R. Buss, Introduction to Inverse Kinematics with Jacobian Transpose, Pseudoinverse and Damped Least Squares Methods, technical report (2004)",
        ],
        workedExample:
            "With two unit links at angles 10 and 10 degrees the end effector sits near (1.97, 0.34). If the target is (1.2, 0.8), the wrist joint first turns the second link toward it, then the shoulder turns the whole arm, and the error drops with every rotation. Because each rotation is the exact best move for one joint, a handful of sweeps brings the error below half a unit.",
    },
};

export default module;
