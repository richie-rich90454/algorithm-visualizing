/**
 * fabrik-inverse-kinematics.ts – FABRIK Inverse Kinematics
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * FABRIK (Forward And Backward Reaching Inverse Kinematics) positions a chain
 * of joints so the end effector reaches a target while every segment keeps
 * its length. Each iteration runs a backward pass from the target and a
 * forward pass from the fixed base, which converges quickly for reachable
 * targets.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · joints)
 *   Space: O(joints)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The base joint is GREEN (sorted).
 *   - The end effector is YELLOW (comparing).
 *   - Joints moved by the current pass are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every segment keeps its length after a complete iteration.
 *   - The base returns to its original position on the forward pass.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualEdge, VisualFrame } from "@/types";

/** Default chain and target. */
const DEFAULT_LENGTHS = [40, 40, 40, 40];
const DEFAULT_TARGET = { x: 110, y: 70 };
const DEFAULT_ITERATIONS = 12;
const TOLERANCE = 0.5;

/** A joint position in the plane. */
interface Point {
    x: number;
    y: number;
}

/** Euclidean distance. */
function distance(a: Point, b: Point): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Unit vector from `from` toward `to`, with a stable fallback.
 *
 * @param from Start point.
 * @param to End point.
 * @returns A unit vector.
 */
function direction(from: Point, to: Point): Point {
    const length = distance(from, to);
    if (length < 1e-12) {
        return { x: 1, y: 0 };
    }
    return { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
}

/**
 * Node entities for the joints.
 *
 * @param joints Current joint positions.
 * @param states Optional visual overrides keyed by joint index.
 * @returns Node entities.
 */
function makeJoints(joints: Point[], states: Map<number, EntityState>): VisualEntity[] {
    return joints.map((joint, index) => ({
        id: `joint-${index}`,
        type: "node" as const,
        label: String(index),
        value: [joint.x, joint.y],
        state: states.get(index) ?? (index === 0 ? "sorted" : index === joints.length - 1 ? "comparing" : "idle"),
        x: joint.x,
        y: -joint.y,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * Edge entities linking consecutive joints.
 *
 * @param joints Current joint positions.
 * @returns One edge per segment.
 */
function makeEdges(joints: Point[]): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (let index = 0; index + 1 < joints.length; index += 1) {
        edges.push({
            id: `segment-${index}`,
            sourceId: `joint-${index}`,
            targetId: `joint-${index + 1}`,
            label: "",
            state: "path",
            directed: false,
        });
    }
    return edges;
}

/**
 * The FABRIK generator.
 *
 * @param input `{ lengths, target, start, iterations }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            lengths?: number[];
            target?: Point;
            start?: Point[];
            iterations?: number;
        } | null) ?? {};
    const lengths = task.lengths ?? DEFAULT_LENGTHS;
    const target = task.target ?? DEFAULT_TARGET;
    const iterations = Math.max(1, Math.min(30, task.iterations ?? DEFAULT_ITERATIONS));
    const joints: Point[] = task.start
        ? task.start.map((point) => ({ x: point.x, y: point.y }))
        : [{ x: 0, y: 0 }];
    for (let index = 0; index < lengths.length; index += 1) {
        const previous = joints[index] ?? { x: 0, y: 0 };
        joints.push({ x: previous.x + (lengths[index] ?? 0), y: previous.y });
    }
    const root: Point = { ...(joints[0] ?? { x: 0, y: 0 }) };
    const totalLength = lengths.reduce((sum, length) => sum + length, 0);

    let step = 0;
    let frames = 0;
    const MAX_FRAMES = 160;

    const emit = function* (
        line: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
        force = false,
    ): Generator<VisualFrame, void, unknown> {
        if (!force && frames >= MAX_FRAMES) {
            return;
        }
        frames += 1;
        yield {
            stepNumber: step,
            entities: makeJoints(joints, states),
            edges: makeEdges(joints),
            description,
            codeLineNumber: line,
            layout: "point",
            meta,
        };
        step += 1;
    };

    yield* emit(0, `Chain of ${lengths.length} segments, total reach ${totalLength}, target (${target.x}, ${target.y}).`, new Map(), {
        joints: joints.length,
    });

    const reachable = distance(root, target) <= totalLength;
    yield* emit(
        1,
        reachable
            ? "Target is within reach: skip the stretch branch."
            : "Target is out of reach: stretch the chain toward it.",
        new Map(),
        { reachable },
    );

    if (!reachable) {
        for (let index = 1; index < joints.length; index += 1) {
            const previous = joints[index - 1] ?? root;
            const dir = direction(previous, target);
            joints[index] = {
                x: previous.x + dir.x * (lengths[index - 1] ?? 0),
                y: previous.y + dir.y * (lengths[index - 1] ?? 0),
            };
        }
        yield* emit(1, "Chain fully stretched toward the target.", new Map(), { reachable });
    } else {
        for (let iteration = 0; iteration < iterations; iteration += 1) {
            const last = joints.length - 1;
            joints[last] = { ...target };
            yield* emit(2, `Iteration ${iteration + 1}: put the end effector on the target.`, new Map([[last, "comparing"]]), {
                iteration,
            });

            for (let index = last - 1; index >= 0; index -= 1) {
                const next = joints[index + 1] ?? target;
                const current = joints[index] ?? root;
                const dir = direction(next, current);
                joints[index] = {
                    x: next.x + dir.x * (lengths[index] ?? 0),
                    y: next.y + dir.y * (lengths[index] ?? 0),
                };
                yield* emit(
                    3,
                    `Backward pass: joint ${index} at length ${lengths[index]} from joint ${index + 1}.`,
                    new Map([[index, "active"]]),
                    { iteration, joint: index },
                );
            }

            joints[0] = { ...root };
            yield* emit(4, `Clamp the base joint back to (${root.x}, ${root.y}).`, new Map([[0, "sorted"]]), {
                iteration,
            });

            for (let index = 1; index < joints.length; index += 1) {
                const previous = joints[index - 1] ?? root;
                const current = joints[index] ?? target;
                const dir = direction(previous, current);
                joints[index] = {
                    x: previous.x + dir.x * (lengths[index - 1] ?? 0),
                    y: previous.y + dir.y * (lengths[index - 1] ?? 0),
                };
                yield* emit(
                    5,
                    `Forward pass: joint ${index} at length ${lengths[index - 1]} from joint ${index - 1}.`,
                    new Map([[index, "active"]]),
                    { iteration, joint: index },
                );
            }

            const error = distance(joints[joints.length - 1] ?? target, target);
            yield* emit(6, `End-effector error ${error.toFixed(3)} (tolerance ${TOLERANCE}).`, new Map(), {
                iteration,
                error,
                converged: error <= TOLERANCE,
            });
            if (error <= TOLERANCE) {
                break;
            }
            yield* emit(7, "Not close enough: repeat the backward and forward passes.", new Map(), { iteration });
        }
    }

    yield* emit(
        8,
        `Final chain ends at (${(joints[joints.length - 1]?.x ?? 0).toFixed(2)}, ${(joints[joints.length - 1]?.y ?? 0).toFixed(2)}).`,
        new Map(),
        { joints: joints.length },
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "FABRIK treats the chain as a rubber band. Pulling the end effector onto the target from the tip backward preserves every segment length but drags the base away. Pushing the base back to its true position from the root forward preserves the lengths again and brings the tip close to the target. Repeating the two passes converges quickly.",
        invariants: [
            "After each complete iteration every segment has its original length.",
            "The base joint is fixed at its original position after the forward pass.",
            "Each pass only rotates segments; it never scales them.",
            "The end-effector error never increases over a complete iteration for a reachable target.",
        ],
        correctness:
            "The backward pass places each joint at exactly its segment length from its successor, and the forward pass does the same from its predecessor, so lengths are preserved by construction. For a reachable target FABRIK is known to converge to a configuration with the end effector at the target, because the two passes are alternating projections onto the length constraints and the error contracts. An unreachable target is handled by the stretch branch, which is optimal in the sense that the end effector lies on the ray toward the target at maximum reach.",
        complexityRationale:
            "Each pass visits every joint once, so one iteration costs O(joints) and the loop runs a fixed number of iterations, giving O(iterations · joints) time. The joint array and the optional frame metadata use O(joints) space.",
        uses: [
            "Animating robotic arms and virtual characters",
            "Procedural tentacles, tails, and chain rigs",
            "Fast IK where angle constraints are applied afterward",
        ],
        references: [
            "Aristidou and Lasenby, FABRIK: A fast, iterative solver for the inverse kinematics problem, Graphical Models, 2011",
            "Siciliano and Khatib, Springer Handbook of Robotics, 2016",
        ],
        workedExample:
            "A straight four-segment chain of length 40 points along +x and wants to reach (110, 70). The first backward pass anchors the tip at the target and folds the chain back; the forward pass re-anchors the base. After a handful of iterations the tip is within 0.5 units of the target while all four segments still measure 40.",
    },
    id: "fabrik-inverse-kinematics",
    name: "FABRIK Inverse Kinematics",
    category: "geometry",
    complexity: { time: "O(iterations·joints)", space: "O(joints)" },
    defaultInput: {
        lengths: DEFAULT_LENGTHS,
        target: DEFAULT_TARGET,
        iterations: DEFAULT_ITERATIONS,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "set up the joint chain, segment lengths, and target",
        "if the target is farther than the chain can reach, stretch toward it",
        "otherwise set the end effector on the target",
        "walk backward: place each joint at its segment length from the next",
        "clamp the base joint back to the origin",
        "walk forward: place each joint at its segment length from the previous",
        "if the end effector is close enough, stop",
        "otherwise repeat the backward and forward passes",
        "return the final joint positions",
    ],
};

export default module;
