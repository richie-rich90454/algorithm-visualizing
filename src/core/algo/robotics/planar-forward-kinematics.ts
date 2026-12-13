/**
 * planar-forward-kinematics.ts - Planar Forward Kinematics
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A serial arm is a chain of links. Given each link length l_i and joint angle
 * theta_i, forward kinematics asks where the end effector ends up. In the
 * plane the answer is a running sum: the orientation after link i is the sum
 * of the first i angles, and each link contributes l_i (cos, sin) of that
 * orientation to the position:
 *
 *   phi_i = phi_{i-1} + theta_i
 *   p_i   = p_{i-1} + l_i (cos phi_i, sin phi_i)
 *
 * The final p is the end effector and |p| is the reach.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L) for L links
 *   Space: O(L) for the joint list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Joints are nodes and links are edges in the plane, with y pointing up.
 *   - The joint being computed is YELLOW (comparing); finished links are
 *     GREEN (sorted) and pending links stay GRAY (idle).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Link {
    length: number;
    angle: number;
}

interface Task {
    links: Link[];
}

const DEFAULT_LINKS: Link[] = [
    { length: 100, angle: 30 },
    { length: 80, angle: -45 },
    { length: 60, angle: 20 },
];

const BASE = { x: 220, y: 320 };

function cloneDefaults(): Link[] {
    return DEFAULT_LINKS.map((link) => ({ ...link }));
}

function normalize(input: unknown): Link[] {
    const task = (input as { links?: unknown } | null) ?? {};
    if (!Array.isArray(task.links) || task.links.length === 0) return cloneDefaults();
    const links: Link[] = [];
    for (const entry of task.links.slice(0, 6) as Array<{ length?: unknown; angle?: unknown }>) {
        const length = Number(entry.length);
        const angle = Number(entry.angle);
        if (!Number.isFinite(length) || !Number.isFinite(angle)) continue;
        links.push({
            length: Math.max(1, Math.min(300, length)),
            angle: Math.max(-360, Math.min(360, angle)),
        });
    }
    return links.length > 0 ? links : cloneDefaults();
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const links = normalize(input);
    const joints: Array<[number, number]> = [[0, 0]];
    const orientations: number[] = [];
    let phi = 0;
    let x = 0;
    let y = 0;
    let current = -1;
    let step = 0;

    const screen = (px: number, py: number): { x: number; y: number } => ({
        x: BASE.x + px,
        y: BASE.y - py,
    });

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = joints.map(([px, py], index) => {
            const spot = screen(px, py);
            let state: EntityState = "idle";
            if (index === current) state = "comparing";
            else if (index < current) state = "sorted";
            else if (index === joints.length - 1 && current >= joints.length - 1) state = "pivot";
            return {
                id: `joint-${index}`,
                type: "node",
                label: index === 0 ? "base" : `j${index}`,
                value: [px, py],
                state,
                x: spot.x,
                y: spot.y,
                width: 0,
                height: 0,
                metadata: { index, px, py },
            };
        });
        const edges: VisualEdge[] = links.slice(0, Math.max(0, joints.length - 1)).map((_link, index) => ({
            id: `link-${index}`,
            sourceId: `joint-${index}`,
            targetId: `joint-${index + 1}`,
            label: String(links[index]?.length ?? 0),
            state: (index < current ? "path" : "idle") as EntityState,
            directed: true,
        }));
        const end = joints[joints.length - 1] ?? [0, 0];
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                joints: joints.map(([px, py]) => [px, py]),
                orientations: [...orientations],
                endEffector: [end[0], end[1]],
                reach: Math.hypot(end[0] ?? 0, end[1] ?? 0),
                totalLength: links.reduce((sum, link) => sum + link.length, 0),
                current,
                ...extra,
            },
        };
    };

    yield frame(`Read ${links.length} link(s) with lengths [${links.map((link) => link.length).join(", ")}] and angles [${links.map((link) => link.angle).join(", ")}].`, 0);
    yield frame("Start at the base with orientation 0 and position (0, 0).", 1);

    for (let index = 0; index < links.length; index += 1) {
        const link = links[index] as Link;
        current = index;
        yield frame(`Process link ${index}: length ${link.length}, joint angle ${link.angle} degrees.`, 2);

        phi += link.angle;
        orientations.push(phi);
        yield frame(`Orientation becomes ${phi} degrees (the sum of angles so far).`, 3, { phi });

        const radians = (phi * Math.PI) / 180;
        x += link.length * Math.cos(radians);
        y += link.length * Math.sin(radians);
        yield frame(
            `Advance by ${link.length}·(cos ${phi}°, sin ${phi}°) → (${x.toFixed(3)}, ${y.toFixed(3)}).`,
            4,
            { phi, x, y },
        );

        joints.push([x, y]);
        current = joints.length - 1;
        yield frame(`Record joint ${joints.length - 1} at (${x.toFixed(3)}, ${y.toFixed(3)}).`, 5);
    }

    current = joints.length - 1;
    yield frame(
        `End effector is at (${x.toFixed(3)}, ${y.toFixed(3)}), a reach of ${Math.hypot(x, y).toFixed(3)}.`,
        6,
    );
    yield frame(
        `Done: reach ${Math.hypot(x, y).toFixed(3)} is at most the total length ${links.reduce((sum, link) => sum + link.length, 0)}.`,
        7,
        { reach: Math.hypot(x, y) },
    );
}

const module: AlgorithmModule = {
    id: "planar-forward-kinematics",
    name: "Planar Forward Kinematics",
    category: "robotics",
    complexity: { time: "O(L)", space: "O(L)" },
    defaultInput: { links: cloneDefaults() },
    visualType: "point",
    run,
    pseudocode: [
        "read the link lengths and joint angles",
        "set orientation phi <- 0 and position p <- base",
        "for each link i",
        "phi <- phi + theta_i",
        "p <- p + l_i (cos phi, sin phi)",
        "record joint i at p",
        "report the end-effector position and reach",
        "done: reach is at most the sum of the link lengths",
    ],
    education: {
        intuition:
            "Each joint rotates everything downstream, so a link's direction is the sum of all angles before it. Forward kinematics is just walking the chain: turn by the joint angle, step by the link length, and repeat. The end effector is wherever the walk stops, and the reach is its distance from the base.",
        invariants: [
            "The distance between consecutive joints equals that link's length.",
            "The orientation after link i equals the sum of the first i joint angles.",
            "The reach is at most the total link length, with equality only when every link points the same way.",
            "The joint list grows by exactly one entry per processed link.",
        ],
        correctness:
            "Induction on the number of links. At the base the orientation is zero and the position is the origin, matching the empty chain. Assume the first i links end at p with orientation phi. Link i+1 rotates the frame by theta_{i+1}, so its direction is phi + theta_{i+1}, and translating by l_{i+1} times the unit vector of that direction gives the next joint. This is exactly the composition of rotation and translation that the homogeneous transform of the chain represents, so the final position is the true end-effector location. The triangle inequality then bounds the reach by the sum of lengths.",
        complexityRationale:
            "One pass over the links does a constant amount of trigonometry and arithmetic per link, so the time is linear. The joint list stores one point per link plus the base, giving O(L) space.",
        uses: [
            "Computing tool pose from joint encoders on a robot arm",
            "Collision checking of a manipulator's swept volume",
            "Teaching the chain rule of transforms before inverse kinematics",
            "Generating reachable-workspace samples",
        ],
        references: [
            "J. J. Craig, Introduction to Robotics: Mechanics and Control, Chapter 3",
            "J. Denavit and R. S. Hartenberg, A Kinematic Notation for Lower-Pair Mechanisms, Journal of Applied Mechanics, 1955",
            "M. Spong, S. Hutchinson, M. Vidyasagar, Robot Modeling and Control, Chapter 3",
        ],
        workedExample:
            "With links 100 at 30°, 80 at -45°, and 60 at 20°, the orientations are 30°, -15°, and 5°. The positions accumulate to about (86.6, 50.0), then (163.9, 29.3), then (223.6, 34.5), so the end effector is roughly 226 units from the base while the arm is 240 units long.",
    },
};

export default module;
