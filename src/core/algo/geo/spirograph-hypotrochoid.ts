/**
 * spirograph-hypotrochoid.ts - A pen inside a rolling circle.
 *
 * A small circle of radius r rolls inside a fixed circle of radius R, and a pen
 * sits at distance d from the small circle's center. The traced curve is
 *
 *   x(θ) = (R - r) cos θ + d cos(((R - r) / r) θ)
 *   y(θ) = (R - r) sin θ - d sin(((R - r) / r) θ)
 *
 * With integer R and r the pattern closes after θ = 2π · r / gcd(R, r), which
 * is r / gcd(R, r) full turns of the rolling circle.
 *
 * Time O(steps), space O(steps).
 */
import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Input = { outer?: number; inner?: number; offset?: number; steps?: number };

const SCALE = 28;

function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y > 0) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x || 1;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const outer = Math.max(2, Math.min(9, Math.floor(task.outer ?? 5)));
    const inner = Math.max(1, Math.min(outer - 1, Math.floor(task.inner ?? 3)));
    const offset = Math.max(0, Math.min(8, task.offset ?? 5));
    const steps = Math.max(16, Math.min(360, Math.floor(task.steps ?? 120)));
    const turns = inner / gcd(outer, inner);
    const period = 2 * Math.PI * turns;

    const entities: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    const placed: number[] = [];
    let step = 0;

    const snapshot = (description: string, line: number, meta: Record<string, number | number[]>): VisualFrame => ({
        stepNumber: step,
        entities: entities.map((entity) => ({ ...entity })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    yield snapshot(`Pen inside a circle: R = ${outer}, r = ${inner}, d = ${offset}, closing after ${turns} turns.`, 0, {
        outer,
        inner,
        offset,
        turns,
    });
    step += 1;
    yield snapshot(`Sweep θ from 0 to ${period.toFixed(3)} in ${steps} samples.`, 1, { period, steps });
    step += 1;

    for (let i = 0; i < steps; i += 1) {
        const theta = (period * i) / steps;
        const ratio = (outer - inner) / inner;
        const x = (outer - inner) * Math.cos(theta) + offset * Math.cos(ratio * theta);
        const y = (outer - inner) * Math.sin(theta) - offset * Math.sin(ratio * theta);
        const radius = Math.hypot(x, y);

        entities.push({
            id: `p-${i}`,
            type: "node",
            label: String(i),
            value: [x, y],
            state: i === steps - 1 ? "active" : "sorted",
            x: x * SCALE,
            y: -y * SCALE,
            width: 0,
            height: 0,
            metadata: { index: i, theta, x, y, radius },
        });
        if (i > 0) {
            edges.push({
                id: `e-${i}`,
                sourceId: `p-${i - 1}`,
                targetId: `p-${i}`,
                label: "",
                state: "path",
                directed: false,
            });
        }
        placed.push(x, y);

        yield snapshot(`θ = ${theta.toFixed(3)}: point (${x.toFixed(3)}, ${y.toFixed(3)}).`, 4, {
            theta,
            x,
            y,
            points: placed.slice(),
        });
        step += 1;

        if (i === 1) {
            yield snapshot(`x = (R-r) cos θ + d cos(((R-r)/r) θ) = ${x.toFixed(3)}.`, 2, { theta, x, points: placed.slice() });
            step += 1;
        }
        if (i === 2) {
            yield snapshot(`y = (R-r) sin θ - d sin(((R-r)/r) θ) = ${y.toFixed(3)}.`, 3, { theta, y, points: placed.slice() });
            step += 1;
        }
    }

    edges.push({
        id: "e-close",
        sourceId: `p-${steps - 1}`,
        targetId: "p-0",
        label: "",
        state: "path",
        directed: false,
    });

    yield snapshot(`Closed hypotrochoid after ${turns} turns; the pen stays within ${(outer - inner + offset).toFixed(2)} of the center.`, 5, {
        outer,
        inner,
        offset,
        turns,
        points: placed.slice(),
    });
}

const module: AlgorithmModule = {
    id: "spirograph-hypotrochoid",
    name: "Spirograph (Hypotrochoid)",
    category: "geometry",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { outer: 5, inner: 3, offset: 5, steps: 120 },
    visualType: "point",
    run,
    pseudocode: [
        "choose radii R, r and pen offset d",
        "for each angle θ over one full period",
        "  x ← (R-r) cos θ + d cos(((R-r)/r) θ)",
        "  y ← (R-r) sin θ - d sin(((R-r)/r) θ)",
        "  append (x, y) and connect it to the previous point",
        "done: the curve closes after r / gcd(R, r) turns",
    ],
    education: {
        intuition:
            "Roll a small circle inside a large one and let a pen ride at a fixed offset from the small circle's center. The center travels around the big circle while the pen spins around the small one, and the two rotations add. When the ratio of radii is a simple fraction the pen retraces its path, producing the familiar spirograph rosette.",
        invariants: [
            "The pen never leaves the disk of radius (R - r) + d.",
            "The curve closes exactly when θ advances by 2π · r / gcd(R, r).",
            "The number of cusps or petals is controlled by R / gcd(R, r).",
        ],
        correctness:
            "The position is the sum of the small circle's center, (R - r)(cos θ, sin θ), and the pen offset rotated by the angle the small circle has rolled, ((R - r)/r) θ. This is the standard hypotrochoid derivation: rolling without slipping makes the contact arc R θ equal r φ, where φ is the rolling angle, so φ = (R / r) θ and the pen's angle relative to the center is φ - θ = ((R - r)/r) θ. The formula is therefore exact, and after θ = 2π r / g both cosine arguments are multiples of 2π, so the point returns to its start.",
        complexityRationale:
            "Each sample evaluates two sines and two cosines and appends one node and edge, so time and space are both O(steps).",
        uses: [
            "Mechanical drawing toys and ornamental pattern design",
            "Generating rosette and gear-tooth profiles",
            "Animation paths with smooth periodic motion",
        ],
        references: [
            "Weisstein, Hypotrochoid, MathWorld",
            "Lawrence, A Catalog of Special Plane Curves, Dover",
        ],
        workedExample:
            "With R = 5, r = 3, d = 5: the center radius is 2 and the spin ratio is 2/3. After three turns (θ = 6π) the curve closes. At θ = 0 the pen sits at (2 + 5, 0) = (7, 0), and at θ = π it sits at (2 cos π + 5 cos(2π/3), 2 sin π - 5 sin(2π/3)) = (-4.5, -4.330).",
    },
};

export default module;
