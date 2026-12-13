/**
 * spin-image-descriptor.ts - Spin Image Descriptor
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A spin image summarizes the neighborhood of an oriented 3D point. The
 * tangent plane at p defines a local frame: the normal n and a 2D tangent
 * basis. Every neighbor q is projected into that frame:
 *
 *   beta  = n . (q - p)                       (height above the plane)
 *   alpha = sqrt(|q - p|^2 - beta^2)          (radial distance in the plane)
 *
 * The (alpha, beta) pairs are binned into a 2D histogram. The result is
 * rotation invariant around the normal and is a classic local shape
 * descriptor for matching and registration.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^2 + k * neighbors) - a k-point PCA plus one projection each
 *   Space: O(bins^2 + k)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The query point is YELLOW (comparing).
 *   - The plane normal is BLUE (active).
 *   - The bin just incremented is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Bins are indexed by (alpha, beta) and never by absolute position.
 *   - The descriptor is invariant to rotation about the normal.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point3 = [number, number, number];

function identity3(): number[][] {
    return [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
    ];
}

function multiply3(a: number[][], b: number[][]): number[][] {
    const out = identity3().map(() => [0, 0, 0]);
    for (let i = 0; i < 3; i += 1) {
        for (let j = 0; j < 3; j += 1) {
            let sum = 0;
            for (let k = 0; k < 3; k += 1) sum += (a[i]?.[k] ?? 0) * (b[k]?.[j] ?? 0);
            out[i]![j] = sum;
        }
    }
    return out;
}

function transpose3(a: number[][]): number[][] {
    return [0, 1, 2].map((i) => [0, 1, 2].map((j) => a[j]?.[i] ?? 0));
}

function smallestEigenvector(covariance: number[][]): Point3 {
    let a = covariance.map((row) => [...row]);
    let v = identity3();
    for (let sweep = 0; sweep < 40; sweep += 1) {
        let p = 0;
        let q = 1;
        let max = Math.abs(a[0]?.[1] ?? 0);
        if (Math.abs(a[0]?.[2] ?? 0) > max) {
            p = 0;
            q = 2;
            max = Math.abs(a[0]?.[2] ?? 0);
        }
        if (Math.abs(a[1]?.[2] ?? 0) > max) {
            p = 1;
            q = 2;
            max = Math.abs(a[1]?.[2] ?? 0);
        }
        if (max < 1e-12) break;
        const theta = ((a[q]?.[q] ?? 0) - (a[p]?.[p] ?? 0)) / (2 * (a[p]?.[q] ?? 1));
        const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        const rotation = identity3();
        rotation[p]![p] = c;
        rotation[p]![q] = s;
        rotation[q]![p] = -s;
        rotation[q]![q] = c;
        a = multiply3(multiply3(transpose3(rotation), a), rotation);
        v = multiply3(v, rotation);
    }
    let minIndex = 0;
    for (let i = 1; i < 3; i += 1) {
        if ((a[i]?.[i] ?? 0) < (a[minIndex]?.[minIndex] ?? 0)) minIndex = i;
    }
    const result: Point3 = [v[0]?.[minIndex] ?? 0, v[1]?.[minIndex] ?? 0, v[2]?.[minIndex] ?? 0];
    const length = Math.hypot(result[0], result[1], result[2]) || 1;
    return [result[0] / length, result[1] / length, result[2] / length];
}

function makeImage(
    bins: number,
    histogram: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < bins; row += 1) {
        for (let col = 0; col < bins; col += 1) {
            const count = histogram[row]?.[col] ?? 0;
            cells.push({
                id: `bin-${row}-${col}`,
                type: "cell" as const,
                label: String(count),
                value: count,
                state: states.get(`bin-${row}-${col}`) ?? (count > 0 ? "sorted" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            points?: Point3[];
            query?: number;
            bins?: number;
            binSize?: number;
            radius?: number;
        } | null) ?? {};
    const points: Point3[] = task.points ?? [
        [-1, -1, 1],
        [0, -1, 0.5],
        [1, -1, 1],
        [-1, 0, 0.5],
        [0, 0, 0],
        [1, 0, 0.5],
        [-1, 1, 1],
        [0, 1, 0.5],
        [1, 1, 1],
    ];
    const query = Math.min(points.length - 1, Math.max(0, Math.floor(task.query ?? 4)));
    const bins = Math.max(3, Math.min(10, Math.floor(task.bins ?? 5)));
    const binSize = Math.max(0.05, task.binSize ?? 0.6);
    const radius = Math.max(binSize, task.radius ?? 3);
    const center = points[query] ?? [0, 0, 0];
    const histogram: number[][] = Array.from({ length: bins }, () => new Array<number>(bins).fill(0));
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeImage(bins, histogram),
        edges: [],
        description: `Spin image for query ${query} from ${points.length} points, ${bins} bins of width ${binSize}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { query, bins, binSize, radius },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeImage(bins, histogram),
        edges: [],
        description: `Query point ${query} at (${center.join(", ")}).`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { query, center },
    };
    step += 1;

    const neighbors: number[] = [];
    for (let i = 0; i < points.length; i += 1) {
        if (i === query) continue;
        const q = points[i];
        if (!q) continue;
        const distance = Math.hypot(q[0] - center[0], q[1] - center[1], q[2] - center[2]);
        if (distance <= radius) neighbors.push(i);
    }

    const centroid: Point3 = [0, 0, 0];
    for (const index of neighbors) {
        const q = points[index];
        if (!q) continue;
        centroid[0] += q[0] - center[0];
        centroid[1] += q[1] - center[1];
        centroid[2] += q[2] - center[2];
    }
    const count = Math.max(1, neighbors.length);
    centroid[0] /= count;
    centroid[1] /= count;
    centroid[2] /= count;

    const covariance = identity3().map(() => [0, 0, 0]);
    for (const index of neighbors) {
        const q = points[index];
        if (!q) continue;
        const d: Point3 = [q[0] - center[0] - centroid[0], q[1] - center[1] - centroid[1], q[2] - center[2] - centroid[2]];
        for (let i = 0; i < 3; i += 1) {
            for (let j = 0; j < 3; j += 1) {
                covariance[i]![j] = (covariance[i]?.[j] ?? 0) + d[i]! * d[j]!;
            }
        }
    }
    const normal = smallestEigenvector(covariance);

    yield {
        stepNumber: step,
        entities: makeImage(bins, histogram),
        edges: [],
        description: `${neighbors.length} neighbors within radius ${radius}; the covariance matrix is built from their offsets.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { neighbors },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeImage(bins, histogram),
        edges: [],
        description: `Tangent-plane normal from the smallest eigenvector: (${normal.map((v) => v.toFixed(3)).join(", ")}).`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { normal: normal.map((v) => Number(v.toFixed(4))) },
    };
    step += 1;

    for (const index of neighbors) {
        const q = points[index];
        if (!q) continue;
        const d: Point3 = [q[0] - center[0], q[1] - center[1], q[2] - center[2]];
        const beta = normal[0] * d[0] + normal[1] * d[1] + normal[2] * d[2];
        const lengthSquared = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
        const alpha = Math.sqrt(Math.max(0, lengthSquared - beta * beta));

        yield {
            stepNumber: step,
            entities: makeImage(bins, histogram),
            edges: [],
            description: `Neighbor ${index}: offset (${d.map((v) => v.toFixed(2)).join(", ")}) projected onto the normal and the tangent plane.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { neighbor: index, offset: d.map((v) => Number(v.toFixed(3))) },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeImage(bins, histogram),
            edges: [],
            description: `Height beta = ${beta.toFixed(3)}, radius alpha = ${alpha.toFixed(3)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { neighbor: index, alpha: Number(alpha.toFixed(4)), beta: Number(beta.toFixed(4)) },
        };
        step += 1;

        const alphaBin = Math.min(bins - 1, Math.max(0, Math.floor(alpha / binSize)));
        const betaBin = Math.min(
            bins - 1,
            Math.max(0, Math.floor((beta + (bins * binSize) / 2) / binSize)),
        );
        histogram[alphaBin]![betaBin] = (histogram[alphaBin]?.[betaBin] ?? 0) + 1;

        yield {
            stepNumber: step,
            entities: makeImage(
                bins,
                histogram,
                new Map<string, EntityState>([[`bin-${alphaBin}-${betaBin}`, "sorted"]]),
            ),
            edges: [],
            description: `Increment bin (${alphaBin}, ${betaBin}) to ${histogram[alphaBin]?.[betaBin]}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { neighbor: index, alphaBin, betaBin },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeImage(bins, histogram),
        edges: [],
        description: `Spin image complete with ${histogram.flat().reduce((a, b) => a + b, 0)} projected points.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            histogram: histogram.map((row) => [...row]),
            normal: normal.map((v) => Number(v.toFixed(4))),
            neighbors,
        },
    };
}

const module: AlgorithmModule = {
    id: "spin-image-descriptor",
    name: "Spin Image Descriptor",
    category: "geometry",
    complexity: { time: "O(k\u00b2 + k\u00b7m)", space: "O(b\u00b2 + k)" },
    defaultInput: {
        points: [
            [-1, -1, 1],
            [0, -1, 0.5],
            [1, -1, 1],
            [-1, 0, 0.5],
            [0, 0, 0],
            [1, 0, 0.5],
            [-1, 1, 1],
            [0, 1, 0.5],
            [1, 1, 1],
        ],
        query: 4,
        bins: 5,
        binSize: 0.6,
        radius: 3,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the oriented point cloud, the query point, and the bin size",
        "select the query point p",
        "collect its neighbors and fit a tangent plane by PCA",
        "take the plane normal n as the local axis",
        "for each neighbor q project the offset onto the normal and the tangent plane",
        "height beta = n dot (q - p); radius alpha = sqrt(|q-p|^2 - beta^2)",
        "increment the spin-image bin at (alpha, beta)",
        "done: every query point has a 2D spin-image histogram",
    ],
    education: {
        intuition:
            "Imagine spinning the tangent plane at a surface point around its normal. Each neighbor sweeps a circle whose radius is its distance from the normal line and whose height is its signed distance along the normal. Recording where neighbors land in this (radius, height) grid gives a signature of the local shape that does not care how the object is rotated about the normal.",
        invariants: [
            "Bins depend only on the radial distance alpha and the height beta.",
            "Rotating the neighborhood about the normal leaves every (alpha, beta) unchanged.",
            "The normal is the direction of least variance of the neighbor offsets.",
        ],
        correctness:
            "The tangent frame is orthonormal, so the offset decomposes uniquely into a component beta along n and a perpendicular component of length alpha. Rotating the point set about n rotates the perpendicular component within the tangent plane but leaves its length and beta unchanged, so the histogram is invariant under that rotation. Summing the indicator of each (alpha, beta) bin therefore produces the spin image of the neighborhood as defined by Johnson and Hebert.",
        complexityRationale:
            "Finding neighbors takes O(k) distance tests. The covariance is a k-term sum of outer products, and the 3x3 Jacobi eigensolver uses a constant number of sweeps, so the setup is O(k^2) in the worst case and O(k) in practice. Projecting m neighbors is O(m), and the histogram uses O(bins^2) space.",
        uses: [
            "3D object recognition and surface matching",
            "Point cloud registration and correspondence search",
            "Local shape retrieval in reverse engineering",
        ],
        references: [
            "Johnson and Hebert, Using Spin Images for Efficient Object Recognition in Cluttered 3D Scenes, IEEE Transactions on Pattern Analysis and Machine Intelligence, 1999",
            "Rusu and Cousins, 3D is here: Point Cloud Library, ICRA 2011",
        ],
        workedExample:
            "On a flat neighborhood with normal (0, 0, 1), every neighbor has beta = 0, so the histogram fills a single height row at the bin nearest zero. The columns record how many neighbors sit in each radial ring, which is exactly the distance distribution around the query point.",
    },
};

export default module;
