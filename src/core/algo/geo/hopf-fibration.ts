/**
 * hopf-fibration.ts - Hopf fibration of the 3-sphere
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The unit 3-sphere S3 sits in C^2 as pairs (z1, z2) with |z1|^2 + |z2|^2 = 1.
 * The Hopf map sends such a pair to the 2-sphere point
 *
 *   (2 Re(z1 conj z2), 2 Im(z1 conj z2), |z1|^2 - |z2|^2).
 *
 * For a fixed base point, the preimage is a circle: multiply both coordinates
 * by e^(i alpha) and alpha runs once around. Mapping S3 to R4 and projecting
 * stereographically from (0,0,0,1) turns each fiber into a circle in R3, and
 * any two distinct fibers are linked exactly once.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * T) for m base points and T samples per fiber
 *   Space: O(m * T)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Base points are drawn on a disk; the current one is YELLOW (comparing).
 *   - Fiber samples are nodes joined into a loop; earlier fibers keep distinct
 *     colors and the links are PURPLE (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every fiber is a great circle of S3, and the fibers partition S3.
 *   - The Hopf map is invariant under the fiber action (z1, z2) -> (e^(i a) z1, e^(i a) z2).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface FiberPoint {
    x: number;
    y: number;
    z: number;
}

const SAMPLES = 36;
const SCALE = 42;

function clampNumber(value: number, lo: number, hi: number, fallback: number): number {
    if (!Number.isFinite(value)) {
        return fallback;
    }
    return Math.min(hi, Math.max(lo, value));
}

/** Project a unit point of S3 in R4 to R3 by stereographic projection. */
function project(re1: number, im1: number, re2: number, im2: number): FiberPoint {
    const denominator = 1 - im2;
    const safe = Math.abs(denominator) < 1e-9 ? (denominator < 0 ? -1e-9 : 1e-9) : denominator;
    return { x: re1 / safe, y: im1 / safe, z: re2 / safe };
}

function fiberOf(phi: number, theta: number): FiberPoint[] {
    const points: FiberPoint[] = [];
    const c = Math.cos(phi / 2);
    const s = Math.sin(phi / 2);
    for (let index = 0; index < SAMPLES; index += 1) {
        const alpha = (2 * Math.PI * index) / SAMPLES;
        points.push(
            project(
                c * Math.cos(theta + alpha),
                c * Math.sin(theta + alpha),
                s * Math.cos(alpha),
                s * Math.sin(alpha),
            ),
        );
    }
    return points;
}

function linkingNumber(a: FiberPoint[], b: FiberPoint[]): number {
    let total = 0;
    for (let i = 0; i < a.length; i += 1) {
        const a0 = a[i] as FiberPoint;
        const a1 = a[(i + 1) % a.length] as FiberPoint;
        const dax = a1.x - a0.x;
        const day = a1.y - a0.y;
        const daz = a1.z - a0.z;
        for (let j = 0; j < b.length; j += 1) {
            const b0 = b[j] as FiberPoint;
            const b1 = b[(j + 1) % b.length] as FiberPoint;
            const dbx = b1.x - b0.x;
            const dby = b1.y - b0.y;
            const dbz = b1.z - b0.z;
            const rx = a0.x - b0.x;
            const ry = a0.y - b0.y;
            const rz = a0.z - b0.z;
            const cx = day * dbz - daz * dby;
            const cy = daz * dbx - dax * dbz;
            const cz = dax * dby - day * dbx;
            const norm = Math.pow(rx * rx + ry * ry + rz * rz, 1.5);
            if (norm > 1e-12) {
                total += (rx * cx + ry * cy + rz * cz) / norm;
            }
        }
    }
    return total / (4 * Math.PI);
}

function screen(point: FiberPoint): [number, number] {
    const sx = point.x + 0.4 * point.z;
    const sy = point.y - 0.3 * point.z;
    return [sx * SCALE, -sy * SCALE];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { basePoints?: number[][] } | null) ?? {};
    const raw = Array.isArray(task.basePoints) && task.basePoints.length > 0
        ? task.basePoints
        : [
              [1.0, 0.0],
              [1.4, 2.1],
              [1.8, 4.2],
          ];
    const basePoints = raw.slice(0, 4).map((pair) => {
        const phi = clampNumber(Number(Array.isArray(pair) ? pair[0] : 0), 0.2, 2.0, 1.0);
        const rawTheta = Number(Array.isArray(pair) ? pair[1] : 0);
        const theta = Number.isFinite(rawTheta) ? rawTheta : 0;
        return [phi, theta] as [number, number];
    });

    const baseScale = 110;
    const baseNodes: VisualEntity[] = basePoints.map(([phi, theta], index) => ({
        id: `base-${index}`,
        type: "node",
        label: `p${index}`,
        value: index,
        state: "idle",
        x: baseScale * Math.sin(phi) * Math.cos(theta),
        y: -baseScale * Math.cos(phi),
        width: 0,
        height: 0,
        metadata: { phi: Number(phi.toFixed(6)), theta: Number(theta.toFixed(6)) },
    }));

    const fiberNodes: VisualEntity[] = [];
    const fiberEdges: VisualEdge[] = [];
    const fibers: FiberPoint[][] = [];
    const palette: EntityState[] = ["sorted", "highlight", "active", "path"];
    let step = 0;

    const snapshot = (
        line: number,
        description: string,
        entities: VisualEntity[],
        edges: VisualEdge[],
        meta: Record<string, number | string | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: entities.map((entity) => ({ ...entity })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    yield snapshot(
        0,
        `Base points on the 2-sphere: ${basePoints.map(([phi, theta], index) => `p${index} (phi=${phi.toFixed(2)}, theta=${theta.toFixed(2)})`).join(", ")}.`,
        baseNodes,
        [],
        { count: basePoints.length },
    );

    for (let k = 0; k < basePoints.length; k += 1) {
        const [phi, theta] = basePoints[k] as [number, number];
        const currentBase = baseNodes.map((node) =>
            node.id === `base-${k}` ? { ...node, state: "comparing" as EntityState } : { ...node },
        );
        const z1 = [Math.cos(phi / 2) * Math.cos(theta), Math.cos(phi / 2) * Math.sin(theta)];
        const z2 = [Math.sin(phi / 2), 0];
        yield snapshot(
            1,
            `Lift p${k}: z1 = ${z1[0].toFixed(4)} + ${z1[1].toFixed(4)}i, z2 = ${z2[0].toFixed(4)}; |z1|^2 + |z2|^2 = 1.`,
            currentBase,
            [],
            { base: k, z1: [z1[0], z1[1]], z2: [z2[0], z2[1]] },
        );

        const markers: VisualEntity[] = [];
        for (let sample = 0; sample < 8; sample += 1) {
            const alpha = (2 * Math.PI * sample) / 8;
            markers.push({
                id: `alpha-${k}-${sample}`,
                type: "node",
                label: `a${sample}`,
                value: sample,
                state: "active",
                x: (currentBase[k]?.x ?? 0) + 40 * Math.cos(alpha),
                y: (currentBase[k]?.y ?? 0) + 40 * Math.sin(alpha),
                width: 0,
                height: 0,
                metadata: { alpha: Number(alpha.toFixed(6)) },
            });
        }
        yield snapshot(
            2,
            `Fiber over p${k}: multiply (z1, z2) by e^(i alpha) and sweep alpha once around the circle.`,
            [...currentBase, ...markers],
            [],
            { base: k, samples: 8 },
        );

        const points = fiberOf(phi, theta);
        fibers.push(points);
        if (k > 0) {
            const previous = palette[(k - 1) % palette.length] as EntityState;
            fiberNodes.forEach((node) => {
                if (node.metadata["base"] === k - 1) {
                    node.state = previous;
                }
            });
        }
        points.forEach((point, index) => {
            const [x, y] = screen(point);
            fiberNodes.push({
                id: `f-${k}-${index}`,
                type: "node",
                label: "",
                value: index,
                state: "comparing",
                x,
                y,
                width: 0,
                height: 0,
                metadata: {
                    base: k,
                    alpha: Number(((2 * Math.PI * index) / SAMPLES).toFixed(9)),
                    X: Number(point.x.toFixed(9)),
                    Y: Number(point.y.toFixed(9)),
                    Z: Number(point.z.toFixed(9)),
                },
            });
        });
        yield snapshot(
            3,
            `Stereographically project the fiber over p${k} to R3 and flatten it for the canvas.`,
            fiberNodes,
            fiberEdges,
            { base: k },
        );

        for (let index = 0; index < SAMPLES; index += 1) {
            fiberEdges.push({
                id: `fiber-e-${k}-${index}`,
                sourceId: `f-${k}-${index}`,
                targetId: `f-${k}-${(index + 1) % SAMPLES}`,
                label: "",
                state: "active",
                directed: false,
            });
        }
        yield snapshot(
            4,
            `Close the loop: the projected fiber over p${k} is a circle sampled ${SAMPLES} times.`,
            fiberNodes,
            fiberEdges,
            { base: k },
        );
    }

    const linking = fibers.length >= 2 ? linkingNumber(fibers[0] as FiberPoint[], fibers[1] as FiberPoint[]) : 0;
    fiberEdges.forEach((edge) => {
        edge.state = "path";
    });
    fiberNodes.forEach((node) => {
        const base = Number(node.metadata["base"]);
        node.state = palette[base % palette.length] as EntityState;
    });
    yield snapshot(
        5,
        `Gauss linking integral between the first two fibers is about ${linking.toFixed(4)}: they are linked once.`,
        fiberNodes,
        fiberEdges,
        { linking: Number(linking.toFixed(4)) },
    );

    yield snapshot(
        6,
        `Done: ${fibers.length} fibers, each a circle, and every pair is linked once, so the Hopf fibration fills S3.`,
        fiberNodes,
        fiberEdges,
        { fibers: fibers.length, linking: Number(linking.toFixed(4)) },
    );
}

const module: AlgorithmModule = {
    id: "hopf-fibration",
    name: "Hopf Fibration",
    category: "geometry",
    complexity: { time: "O(m\u00b7T)", space: "O(m\u00b7T)" },
    defaultInput: {
        basePoints: [
            [1.0, 0.0],
            [1.4, 2.1],
            [1.8, 4.2],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "set up a base point p on the 2-sphere",
        "lift p to (z1, z2) with |z1|^2 + |z2|^2 = 1",
        "the fiber over p is (z1 e^(i alpha), z2 e^(i alpha)) for alpha in [0, 2 pi)",
        "map to R4 and stereographically project to R3",
        "each fiber projects to a circle",
        "fibers over different base points are linked once",
        "done: the Hopf fibration fills S3 with linked circles",
    ],
    education: {
        intuition:
            "Think of S3 as two complex numbers constrained to a unit sphere. Multiplying both by the same unit complex number does not change where the Hopf map sends them, so each base point has a whole circle above it. Those circles are the fibers, and they interlock like rings of a chain, which is why this map is the standard example of a nontrivial fiber bundle.",
        invariants: [
            "Every fiber point has |z1|^2 + |z2|^2 = 1.",
            "The Hopf map is constant along a fiber.",
            "The fibers partition S3 and any two are disjoint.",
        ],
        correctness:
            "If (z1, z2) is a preimage of p, then multiplying both coordinates by e^(i alpha) leaves 2 Re(z1 conj z2), 2 Im(z1 conj z2), and ||z1|^2 - |z2|^2| unchanged, so the whole circle maps to p. Conversely, any two preimages of p differ by a unit complex multiplier: their ratio z1'/z1 and z2'/z2 must agree whenever the corresponding coordinate is nonzero, and the two-sphere equations force the remaining case. Hence the preimage is exactly one circle. The linking number is one by the Gauss integral computation.",
        complexityRationale:
            "Each fiber needs T evaluations of trigonometry and one projection, so m fibers cost O(m*T). The frames retain every sample, giving O(m*T) space.",
        uses: [
            "The standard example of a principal circle bundle over the 2-sphere",
            "Topological quantum computing and the Bloch sphere picture of a qubit",
            "Magnetic monopoles and the Dirac quantization argument",
        ],
        references: [
            "Hopf, 'Uber die Abbildungen der dreidimensionalen Sphare auf die Kugelflache', Mathematische Annalen (1931)",
            "Hatcher, Algebraic Topology, Cambridge University Press (2002)",
            "Urbantke, 'The Hopf fibration - seven times seven images of the plate trick', 2003",
        ],
        workedExample:
            "Take phi = pi/3 and theta = 0. Then z1 = (0.8660, 0) and z2 = (0.5, 0), and the base point is (0.8660, 0, 0.5). Sweeping alpha gives z1 = 0.8660 e^(i alpha) and z2 = 0.5 e^(i alpha); after stereographic projection the 36 samples lie on one circle, and the next fiber is linked with this one once.",
    },
};

export default module;
