/**
 * zero-moment-point.ts - Zero Moment Point
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A walking robot is balanced when the ground reaction force acts inside the
 * support polygon, the region covered by its feet. The zero moment point
 * (ZMP) is where that force effectively acts. Ignoring angular momentum, the
 * cart-table model derives it from the center of mass p and its acceleration:
 *
 *   zmp_x = x - (z / g) · a_x
 *   zmp_y = y - (z / g) · a_y
 *
 * Accelerating forward shifts the ZMP backward, like a broom balancing on
 * your hand. The motion is dynamically stable exactly when every ZMP lies
 * inside the support polygon; the signed distance to its boundary is the
 * stability margin.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · S) for n samples and S support vertices
 *   Space: O(n + S)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Support vertices are nodes joined into a closed polygon.
 *   - Center-of-mass samples are nodes joined by the CoM path.
 *   - ZMP samples are nodes joined by the ZMP path once computed.
 *   - The current sample is YELLOW (comparing); ZMPs inside the polygon are
 *     GREEN (sorted), outside ones are RED (error), future ones are GRAY.
 *   - meta carries accelerations, ZMPs, margins, and the stability verdict.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Point = [number, number];
type Sample = [number, number, number];

interface Task {
    com: Sample[];
    support: Point[];
    dt: number;
    g: number;
}

const DEFAULT_SUPPORT: Point[] = [
    [-0.04, -0.04],
    [0.06, -0.04],
    [0.06, 0.045],
    [-0.04, 0.045],
];

function defaultCom(): Sample[] {
    return Array.from({ length: 21 }, (_, index) => {
        const t = index * 0.1;
        return [0.02 * t * t - 0.005 * t * t * t, 0.015 * t * t, 0.9];
    });
}

const round6 = (value: number): number => Number(value.toFixed(6));

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function normalize(input: unknown): Task {
    const task =
        (input as { com?: unknown; support?: unknown; dt?: unknown; g?: unknown } | null) ?? {};
    const com: Sample[] = [];
    if (Array.isArray(task.com)) {
        for (const entry of task.com.slice(0, 64)) {
            if (!Array.isArray(entry) || entry.length < 3) continue;
            const sample: Sample = [Number(entry[0]), Number(entry[1]), Number(entry[2])];
            if (sample.every((value) => Number.isFinite(value))) com.push(sample);
        }
    }
    const support: Point[] = [];
    if (Array.isArray(task.support)) {
        for (const entry of task.support.slice(0, 8)) {
            if (!Array.isArray(entry) || entry.length < 2) continue;
            const point: Point = [Number(entry[0]), Number(entry[1])];
            if (point.every((value) => Number.isFinite(value))) support.push(point);
        }
    }
    const dt = Number.isFinite(task.dt) ? clamp(Number(task.dt), 0.001, 1) : 0.1;
    const g = Number.isFinite(task.g) ? clamp(Number(task.g), 1, 100) : 9.81;
    return {
        com: com.length >= 3 ? com : defaultCom(),
        support:
            support.length >= 3 ? support : DEFAULT_SUPPORT.map((point) => [...point] as Point),
        dt,
        g,
    };
}

/** Central second difference inside, four-point one-sided formula at the ends. */
function accelerations(values: number[], dt: number): number[] {
    const n = values.length;
    const out = new Array<number>(n).fill(0);
    if (n < 3) return out;
    const h2 = dt * dt;
    for (let i = 0; i < n; i += 1) {
        if (n >= 4 && i === 0) {
            out[i] =
                (2 * (values[0] as number) -
                    5 * (values[1] as number) +
                    4 * (values[2] as number) -
                    (values[3] as number)) /
                h2;
        } else if (n >= 4 && i === n - 1) {
            out[i] =
                (2 * (values[n - 1] as number) -
                    5 * (values[n - 2] as number) +
                    4 * (values[n - 3] as number) -
                    (values[n - 4] as number)) /
                h2;
        } else if (i === 0) {
            out[i] =
                ((values[2] as number) - 2 * (values[1] as number) + (values[0] as number)) / h2;
        } else if (i === n - 1) {
            out[i] =
                ((values[n - 1] as number) -
                    2 * (values[n - 2] as number) +
                    (values[n - 3] as number)) /
                h2;
        } else {
            out[i] =
                ((values[i + 1] as number) -
                    2 * (values[i] as number) +
                    (values[i - 1] as number)) /
                h2;
        }
    }
    return out;
}

/** A point is inside a convex polygon when all edge cross products agree in sign. */
function insideConvex(polygon: Point[], point: Point): boolean {
    let sign = 0;
    for (let i = 0; i < polygon.length; i += 1) {
        const a = polygon[i] as Point;
        const b = polygon[(i + 1) % polygon.length] as Point;
        const cross = (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]);
        if (Math.abs(cross) < 1e-12) continue;
        const current = Math.sign(cross);
        if (sign === 0) sign = current;
        else if (current !== sign) return false;
    }
    return true;
}

function segmentDistance(a: Point, b: Point, point: Point): number {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const lengthSquared = dx * dx + dy * dy;
    const t =
        lengthSquared === 0
            ? 0
            : clamp(((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / lengthSquared, 0, 1);
    return Math.hypot(point[0] - (a[0] + dx * t), point[1] - (a[1] + dy * t));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { com, support, dt, g } = normalize(input);
    const n = com.length;
    const ax = accelerations(
        com.map((sample) => sample[0]),
        dt,
    );
    const ay = accelerations(
        com.map((sample) => sample[1]),
        dt,
    );
    const zmp: Array<Point | null> = com.map(() => null);
    const margins: Array<number | null> = com.map(() => null);
    const flags: Array<boolean | null> = com.map(() => null);
    let current = -1;
    let worstIndex = -1;
    let minMargin = Number.POSITIVE_INFINITY;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        support.forEach((point, index) => {
            entities.push({
                id: `support-${index}`,
                type: "node" as const,
                label: `s${index}`,
                value: [point[0], point[1]],
                state: "pivot",
                x: point[0],
                y: point[1],
                width: 0,
                height: 0,
                metadata: { kind: "support", index, x: point[0], y: point[1] },
            });
        });
        com.forEach((sample, index) => {
            const state: EntityState =
                index === current ? "comparing" : index < current ? "visited" : "unvisited";
            entities.push({
                id: `com-${index}`,
                type: "node" as const,
                label: `c${index}`,
                value: [sample[0], sample[1]],
                state,
                x: sample[0],
                y: sample[1],
                width: 0,
                height: 0,
                metadata: { kind: "com", index, x: sample[0], y: sample[1], z: sample[2] },
            });
        });
        com.forEach((sample, index) => {
            const placed = zmp[index];
            const flag = flags[index];
            let state: EntityState = "unvisited";
            if (index === current) state = "comparing";
            else if (placed) state = flag ? "sorted" : "error";
            entities.push({
                id: `zmp-${index}`,
                type: "node" as const,
                label: placed ? `z${index}` : "?",
                value: placed ? [placed[0], placed[1]] : [sample[0], sample[1]],
                state,
                x: placed ? placed[0] : sample[0],
                y: placed ? placed[1] : sample[1],
                width: 0,
                height: 0,
                metadata: {
                    kind: "zmp",
                    index,
                    x: placed ? placed[0] : sample[0],
                    y: placed ? placed[1] : sample[1],
                },
            });
        });
        const edges: VisualEdge[] = [];
        support.forEach((_point, index) => {
            edges.push({
                id: `support-edge-${index}`,
                sourceId: `support-${index}`,
                targetId: `support-${(index + 1) % support.length}`,
                label: "",
                state: "idle",
                directed: false,
            });
        });
        for (let index = 0; index + 1 < n; index += 1) {
            edges.push({
                id: `com-edge-${index}`,
                sourceId: `com-${index}`,
                targetId: `com-${index + 1}`,
                label: "",
                state: index < current ? "path" : "idle",
                directed: true,
            });
        }
        for (let index = 0; index + 1 < n; index += 1) {
            if (!zmp[index] || !zmp[index + 1]) continue;
            edges.push({
                id: `zmp-edge-${index}`,
                sourceId: `zmp-${index}`,
                targetId: `zmp-${index + 1}`,
                label: "",
                state: "path",
                directed: true,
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
                samples: n,
                dt,
                g,
                support: support.map((point) => [point[0], point[1]]),
                accelerations: com.map((_sample, index) => [
                    round6(ax[index] ?? 0),
                    round6(ay[index] ?? 0),
                ]),
                zmp: zmp.map((point) => (point ? [round6(point[0]), round6(point[1])] : null)),
                margins: margins.map((value) => (value === null ? null : round6(value))),
                inside: flags.map((value) => value),
                worstIndex,
                minMargin: Number.isFinite(minMargin) ? round6(minMargin) : 0,
                ...extra,
            },
        };
    };

    yield frame(
        `Read ${n} center-of-mass sample(s) every ${dt} s and a support polygon with ${support.length} vertices.`,
        0,
        { gravity: g },
    );

    for (let index = 0; index < n; index += 1) {
        current = index;
        const sample = com[index] as Sample;
        yield frame(
            `Sample ${index}: acceleration (${round6(ax[index] ?? 0)}, ${round6(ay[index] ?? 0)}) from finite differences.`,
            1,
            { index, ax: round6(ax[index] ?? 0), ay: round6(ay[index] ?? 0) },
        );

        const x = sample[0] - (sample[2] / g) * (ax[index] ?? 0);
        yield frame(
            `ZMP x = ${round6(sample[0])} - (${round6(sample[2])} / ${g}) · ${round6(ax[index] ?? 0)} = ${round6(x)}.`,
            2,
            {
                index,
                zmpX: round6(x),
            },
        );

        const y = sample[1] - (sample[2] / g) * (ay[index] ?? 0);
        yield frame(
            `ZMP y = ${round6(sample[1])} - (${round6(sample[2])} / ${g}) · ${round6(ay[index] ?? 0)} = ${round6(y)}.`,
            3,
            {
                index,
                zmpY: round6(y),
            },
        );

        zmp[index] = [x, y];
        const inside = insideConvex(support, [x, y]);
        flags[index] = inside;
        yield frame(
            `The ZMP (${round6(x)}, ${round6(y)}) is ${inside ? "inside" : "outside"} the support polygon.`,
            4,
            {
                index,
                inside,
            },
        );

        let best = Number.POSITIVE_INFINITY;
        for (let edge = 0; edge < support.length; edge += 1) {
            const a = support[edge] as Point;
            const b = support[(edge + 1) % support.length] as Point;
            best = Math.min(best, segmentDistance(a, b, [x, y]));
        }
        const margin = inside ? best : -best;
        margins[index] = margin;
        if (margin < minMargin) {
            minMargin = margin;
            worstIndex = index;
        }
        yield frame(
            `Signed margin to the boundary is ${round6(margin)} (${inside ? "stable" : "unstable"}).`,
            5,
            {
                index,
                margin: round6(margin),
            },
        );
    }

    current = -1;
    yield frame(`Worst sample is ${worstIndex} with margin ${round6(minMargin)}.`, 6, {
        worstIndex,
        minMargin: round6(minMargin),
    });
    yield frame(
        `Done: the motion is ${minMargin >= 0 ? "balanced" : "unbalanced"}; ${flags.filter((flag) => flag).length} of ${n} ZMP(s) lie inside the support.`,
        7,
        { stable: minMargin >= 0, insideCount: flags.filter((flag) => flag).length },
    );
}

const module: AlgorithmModule = {
    id: "zero-moment-point",
    name: "Zero Moment Point",
    category: "robotics",
    complexity: { time: "O(n·S)", space: "O(n + S)" },
    defaultInput: {
        com: defaultCom(),
        support: DEFAULT_SUPPORT.map((point) => [...point]),
        dt: 0.1,
        g: 9.81,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the center-of-mass samples over time and the foot support polygon",
        "for each sample, estimate the horizontal acceleration by finite differences",
        "  zmp_x <- x_com - (z_com / g) · a_x",
        "  zmp_y <- y_com - (z_com / g) · a_y",
        "  test whether the ZMP lies inside the support polygon",
        "  compute the signed margin to the polygon boundary",
        "record the sample with the smallest margin",
        "done: report whether the motion is balanced",
    ],
    education: {
        intuition:
            "A standing person is stable as long as gravity's line of action falls inside their feet. While walking, the body accelerates, and that acceleration shifts the effective point of ground force: speed up forward and the point moves backward, exactly like the base of a broom you are balancing. The ZMP tracks that point, and the robot is dynamically stable when it stays over the foot polygon, not just when the center of mass does.",
        invariants: [
            "The ZMP is computed from the center of mass and its acceleration, with z measured above the ground.",
            "A zero acceleration leaves the ZMP directly under the center of mass.",
            "The signed margin is the distance to the nearest support edge, negated when the ZMP is outside.",
            "The final verdict is balanced exactly when every signed margin is nonnegative.",
        ],
        correctness:
            "The cart-table model balances the ground reaction force against gravity plus the inertial force m·a at the center of mass. Taking moments about a ground point q, the moment vanishes when q equals p - (z/g)·a in the horizontal plane, which is the formula the loop applies to each sample. The inside test checks that q lies on the same side of every directed edge of the convex polygon, which is equivalent to membership, and the margin measures the nearest boundary distance with its sign. Hence the verdict is exactly whether all ground-force points lie in the support region.",
        complexityRationale:
            "Each sample does constant work for the finite differences and O(S) work to scan the support edges for the margin, so n samples cost O(n·S). The samples, ZMPs, margins, and support vertices each take at most O(n + S) space.",
        uses: [
            "Bipedal and humanoid walking pattern generation",
            "Stability checking of a planned center-of-mass trajectory",
            "Teaching the cart-table model before full multibody dynamics",
            "Footstep and support-polygon design",
        ],
        references: [
            "M. Vukobratović and B. Borovac, Zero-moment point: thirty five years of its life, International Journal of Humanoid Robotics, 2004",
            "P. Sardain and G. Bessonnet, Forces acting on a biped robot: center of pressure and zero moment point, IEEE Transactions on Systems, Man, and Cybernetics, 2004",
            "S. Kajita et al., Biped Walking Pattern Generation by using Preview Control of Zero-Moment Point, ICRA 2003",
        ],
        workedExample:
            "With z = 0.9 m, g = 9.81, and a forward acceleration of 0.04 m/s², the ZMP sits 0.9 · 0.04 / 9.81 ≈ 0.0037 m behind the center of mass. If the center of mass is at x = 0.04 and the support ends at x = 0.06, the margin is about 0.016 m; a slightly larger acceleration would push the ZMP past the edge and flip the sign.",
    },
};

export default module;
