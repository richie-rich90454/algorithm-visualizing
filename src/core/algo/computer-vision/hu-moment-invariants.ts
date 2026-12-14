/**
 * hu-moment-invariants.ts - Hu's Seven Moment Invariants
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Treat a shape as a set of points and summarize it by its moments. The raw
 * moments m_pq = sum x^p y^q are shifted to the centroid to give central
 * moments mu_pq, then divided by a power of the total mass so that the result
 * no longer depends on scale:
 *
 *   eta_pq = mu_pq / mu00^(1 + (p + q) / 2)
 *
 * Seven combinations of the low-order eta values, published by Hu in 1962,
 * stay unchanged when the shape is translated or rotated. Uniform scaling
 * multiplies each one by a known power of the size factor (and cancels
 * entirely for an image, whose mass grows with area). The seventh changes
 * sign under a reflection, which is why it can distinguish a shape from its
 * mirror image.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P) for P points, since only moments up to order three are needed
 *   Space: O(P) for the shape and O(1) for the moments
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per shape point at its (row, col).
 *   - The point being accumulated is YELLOW (comparing).
 *   - Seven summary cells under the shape show h1..h7 as they are computed.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

const DEFAULT_POINTS: Point[] = [
    [0, 0],
    [3, 0],
    [1, 2],
    [1, 1],
    [2, 1],
];

function normalize(input: unknown): Point[] {
    const task = (input as { points?: unknown } | null) ?? {};
    const raw = Array.isArray(task.points) && task.points.length > 0 ? task.points : DEFAULT_POINTS;
    const points: Point[] = [];
    for (const entry of raw) {
        if (!Array.isArray(entry)) continue;
        const x = Number(entry[0]);
        const y = Number(entry[1]);
        if (Number.isFinite(x) && Number.isFinite(y)) points.push([x, y]);
        if (points.length >= 40) break;
    }
    return points.length > 0 ? points : DEFAULT_POINTS.map((point) => [...point] as Point);
}

const round = (value: number): number => Number(value.toFixed(9));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const points = normalize(input);
    const minX = Math.min(...points.map((point) => point[0]));
    const minY = Math.min(...points.map((point) => point[1]));
    const width = Math.max(...points.map((point) => point[0])) - minX + 1;
    const height = Math.max(...points.map((point) => point[1])) - minY + 1;

    // Order index (p, q) for every moment up to total degree three.
    const orders: Array<[number, number]> = [
        [0, 0], [1, 0], [0, 1], [2, 0], [1, 1], [0, 2],
        [3, 0], [2, 1], [1, 2], [0, 3],
    ];
    const raw = new Array<number>(orders.length).fill(0);
    const central = new Array<number>(orders.length).fill(0);
    const eta = new Array<number>(orders.length).fill(0);
    const invariants = new Array<number>(7).fill(0);
    let revealed = 0;
    let centroidX = 0;
    let centroidY = 0;
    let active = -1;
    let step = 0;

    const key = (p: number, q: number): number => orders.findIndex(([a, b]) => a === p && b === q);
    const get = (array: number[], p: number, q: number): number => array[key(p, q)] ?? 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = points.map((point, index) => {
            let state: EntityState = index <= active ? "sorted" : "idle";
            if (index === active) state = "comparing";
            return {
                id: `pt-${index}`,
                type: "cell",
                label: `(${point[0]},${point[1]})`,
                value: index,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: point[1] - minY, col: point[0] - minX },
            };
        });
        for (let k = 0; k < 7; k += 1) {
            const done = k < revealed;
            entities.push({
                id: `inv-${k}`,
                type: "cell",
                label: done ? `h${k + 1}=${invariants[k]?.toExponential(3)}` : `h${k + 1}`,
                value: done ? (invariants[k] as number) : 0,
                state: done ? "sorted" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: height + 1, col: k },
            });
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                points: points.length,
                raw: orders.map(([p, q], index) => `m${p}${q}=${raw[index]}`),
                centroid: [round(centroidX), round(centroidY)],
                central: orders.map(([p, q], index) => `mu${p}${q}=${central[index]}`),
                eta: orders.map(([p, q], index) => `eta${p}${q}=${eta[index]}`),
                invariants: invariants.slice(),
                revealed,
                ...extra,
            },
        };
    };

    yield frame(`Input: ${points.length} point(s); the bounding box is ${width} by ${height}.`, 0);

    for (let index = 0; index < points.length; index += 1) {
        active = index;
        const [x, y] = points[index] as Point;
        orders.forEach(([p, q], order) => {
            raw[order] = (raw[order] ?? 0) + x ** p * y ** q;
        });
        yield frame(`Add point (${x}, ${y}) to every raw moment m_pq.`, 1, { point: index });
    }

    centroidX = (raw[key(1, 0)] ?? 0) / (raw[key(0, 0)] || 1);
    centroidY = (raw[key(0, 1)] ?? 0) / (raw[key(0, 0)] || 1);
    yield frame(`Centroid = (${round(centroidX)}, ${round(centroidY)}).`, 2);

    active = -1;
    for (let index = 0; index < points.length; index += 1) {
        active = index;
        const [x, y] = points[index] as Point;
        const dx = x - centroidX;
        const dy = y - centroidY;
        orders.forEach(([p, q], order) => {
            central[order] = (central[order] ?? 0) + dx ** p * dy ** q;
        });
        yield frame(`Accumulate the central moment of (${x}, ${y}) about the centroid.`, 3, {
            point: index,
        });
    }

    active = -1;
    const mass = central[key(0, 0)] || 1;
    orders.forEach(([p, q], order) => {
        eta[order] = (central[order] ?? 0) / mass ** (1 + (p + q) / 2);
    });
    yield frame("Normalize every central moment by a power of the total mass.", 4, {
        eta20: round(get(eta, 2, 0)),
        eta02: round(get(eta, 0, 2)),
    });

    const e20 = get(eta, 2, 0);
    const e02 = get(eta, 0, 2);
    const e11 = get(eta, 1, 1);
    const e30 = get(eta, 3, 0);
    const e21 = get(eta, 2, 1);
    const e12 = get(eta, 1, 2);
    const e03 = get(eta, 0, 3);

    invariants[0] = e20 + e02;
    revealed = 1;
    yield frame(`h1 = eta20 + eta02 = ${round(invariants[0] as number)}.`, 5);

    invariants[1] = (e20 - e02) ** 2 + 4 * e11 ** 2;
    revealed = 2;
    yield frame(`h2 = (eta20 - eta02)^2 + 4 eta11^2 = ${round(invariants[1] as number)}.`, 6);

    invariants[2] = (e30 - 3 * e12) ** 2 + (3 * e21 - e03) ** 2;
    revealed = 3;
    yield frame(`h3 = (eta30 - 3 eta12)^2 + (3 eta21 - eta03)^2 = ${round(invariants[2] as number)}.`, 7);

    invariants[3] = (e30 + e12) ** 2 + (e21 + e03) ** 2;
    revealed = 4;
    yield frame(`h4 = (eta30 + eta12)^2 + (eta21 + eta03)^2 = ${round(invariants[3] as number)}.`, 8);

    invariants[4] =
        (e30 - 3 * e12) * (e30 + e12) * ((e30 + e12) ** 2 - 3 * (e21 + e03) ** 2) +
        (3 * e21 - e03) * (e21 + e03) * (3 * (e30 + e12) ** 2 - (e21 + e03) ** 2);
    invariants[5] =
        (e20 - e02) * ((e30 + e12) ** 2 - (e21 + e03) ** 2) + 4 * e11 * (e30 + e12) * (e21 + e03);
    revealed = 6;
    yield frame(`h5 = ${round(invariants[4] as number)} and h6 = ${round(invariants[5] as number)}.`, 9);

    invariants[6] =
        (3 * e21 - e03) * (e30 + e12) * ((e30 + e12) ** 2 - 3 * (e21 + e03) ** 2) -
        (e30 - 3 * e12) * (e21 + e03) * (3 * (e30 + e12) ** 2 - (e21 + e03) ** 2);
    revealed = 7;
    yield frame(`h7 = ${round(invariants[6] as number)}; a reflection flips its sign.`, 10);

    yield frame(`Done: the seven invariants are [${invariants.map(round).join(", ")}].`, 11, {
        h1: round(invariants[0] as number),
        h2: round(invariants[1] as number),
        h3: round(invariants[2] as number),
        h4: round(invariants[3] as number),
        h5: round(invariants[4] as number),
        h6: round(invariants[5] as number),
        h7: round(invariants[6] as number),
    });
}

const module: AlgorithmModule = {
    id: "hu-moment-invariants",
    name: "Hu Moment Invariants",
    category: "computer-vision",
    complexity: { time: "O(P)", space: "O(P)" },
    defaultInput: { points: DEFAULT_POINTS },
    visualType: "grid",
    run,
    pseudocode: [
        "input: shape S as a set of points (x, y)",
        "accumulate raw moments m_pq = sum x^p y^q",
        "centroid (xbar, ybar) = (m10/m00, m01/m00)",
        "central moments mu_pq = sum (x-xbar)^p (y-ybar)^q",
        "normalize eta_pq = mu_pq / mu00^(1+(p+q)/2)",
        "h1 = eta20 + eta02",
        "h2 = (eta20 - eta02)^2 + 4 eta11^2",
        "h3 = (eta30 - 3 eta12)^2 + (3 eta21 - eta03)^2",
        "h4 = (eta30 + eta12)^2 + (eta21 + eta03)^2",
        "h5, h6 = mixed invariants of order three and two",
        "h7 = skew invariant, sign flips under reflection",
        "done: report the seven invariants",
    ],
    education: {
        intuition:
            "A shape's moments are weighted averages of its points: the first moments locate the center, the second moments describe how it spreads, and the third describe its skew. Mixing those numbers in the right proportions cancels the effect of moving or turning the shape, leaving a short fingerprint that recognizes a shape regardless of where it sits. The seventh combination is odd under mirroring, so it can tell a left hand from a right hand.",
        invariants: [
            "The total mass mu00 is the number of points and stays positive.",
            "The centroid is the exact first-order center: the central first moments vanish.",
            "Each eta_pq is unchanged by translation and rotation.",
            "h1 through h6 are unchanged by rotation, h7 changes only its sign under reflection, and scaling multiplies each h by a fixed power of the size factor.",
        ],
        correctness:
            "Translation invariance is immediate because central moments subtract the centroid, and the first central moments are exactly zero. For a rotation, the central moments transform as a symmetric tensor of order p+q, and each Hu invariant is a rotational scalar built from that tensor, so it is unchanged; the seventh invariant is a pseudoscalar, which is why reflection reverses it. For scaling, mu_pq gains a factor s^(p+q) while mu00 is unchanged for a fixed point set, so eta_pq gains s^(p+q) and each h gains the corresponding even power. When the shape is a binary image, scaling also multiplies the number of points by s^2, so mu00 gains s^2 and the eta values become fully scale invariant. The test observes each of these laws to floating-point precision.",
        complexityRationale:
            "Each pass over the points updates ten moments with a constant number of multiplications, so accumulating raw and central moments is O(P). The normalization and the seven invariants use constant work. Storing the shape for display takes O(P) space, while the moments themselves are constant.",
        uses: [
            "Shape recognition and content-based image retrieval",
            "Optical character recognition of printed and handwritten glyphs",
            "Logo detection and medical shape analysis",
        ],
        references: [
            "M. K. Hu, Visual Pattern Recognition by Moment Invariants, IRE Transactions on Information Theory, 1962",
            "R. C. Gonzalez, R. E. Woods, Digital Image Processing, Chapter on shape descriptors",
            "J. Flusser, T. Suk, B. Zitova, Moments and Moment Invariants in Pattern Recognition, Wiley, 2009",
        ],
        workedExample:
            "For the four corner points of a square at (1,1), (1,-1), (-1,1), (-1,-1), the mass is 4 and the second central moments are mu20 = mu02 = 4 with mu11 = 0. Normalizing gives eta20 = eta02 = 0.25, so h1 = 0.5, while h2 = 0 because the two axes are equal. Every odd invariant also vanishes because the shape is symmetric, and rotating the square leaves all of them unchanged.",
    },
};

export default module;
