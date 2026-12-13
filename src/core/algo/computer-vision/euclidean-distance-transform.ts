/**
 * euclidean-distance-transform.ts - Exact Euclidean Distance Transform
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For every pixel of a binary image, find the Euclidean distance to the
 * nearest background pixel. The exact algorithm of Felzenszwalb and
 * Huttenlocher is separable. It first transforms each column of
 *
 *   f(x, y) = 0 on background, infinity elsewhere
 *
 * into the squared vertical distance to the nearest background pixel in that
 * column, then transforms each row of the result. Because
 *
 *   min_{p,q} (x-p)^2 + (y-q)^2 = min_q [ (y-q)^2 + min_p (x-p)^2 ]
 *
 * the two one-dimensional passes give the exact squared Euclidean distance,
 * and a final square root gives the distance. Each 1D pass computes the lower
 * envelope of a set of parabolas in linear time.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W * H) for a W by H image
 *   Space: O(W * H) for the intermediate and final grids
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each cell is one pixel; background seeds show 0 and the rest show their
 *     running squared distance.
 *   - The column or row being transformed is YELLOW (comparing); finished
 *     lines are GREEN (sorted).
 *   - meta carries the current parabola envelope and the final distances.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

const DEFAULT_IMAGE: Image = [
    [1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1],
    [1, 1, 0, 0, 1, 1],
    [1, 1, 0, 0, 1, 1],
    [1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1],
];

const INF = 1e9;

interface Transform1D {
    d: number[];
    v: number[];
    z: number[];
}

/** 1D squared distance transform: d(q) = min_p (q-p)^2 + f(p). */
function transform1D(f: number[]): Transform1D {
    const n = f.length;
    const d = new Array<number>(n).fill(0);
    const v = new Array<number>(n).fill(0);
    const z = new Array<number>(n + 1).fill(0);
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < n; q += 1) {
        let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
        while (s <= z[k]!) {
            k -= 1;
            s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
        }
        k += 1;
        v[k] = q;
        z[k] = s;
        z[k + 1] = Infinity;
    }
    const envelopeSize = k;
    k = 0;
    for (let q = 0; q < n; q += 1) {
        while (z[k + 1]! < q) k += 1;
        d[q] = (q - v[k]!) ** 2 + f[v[k]!]!;
    }
    return { d, v: v.slice(0, envelopeSize + 1), z: z.slice(0, envelopeSize + 2) };
}

function normalize(input: unknown): Image {
    const task = (input as { image?: unknown } | null) ?? {};
    const raw = Array.isArray(task.image) && task.image.length > 0 ? (task.image as unknown[]) : DEFAULT_IMAGE;
    const cols = Math.max(1, Math.min(24, Array.isArray(raw[0]) ? (raw[0] as unknown[]).length : 1));
    const rows = Math.max(1, Math.min(24, raw.length));
    const image: Image = [];
    for (let r = 0; r < rows; r += 1) {
        const row = raw[r];
        const parsed: number[] = [];
        for (let c = 0; c < cols; c += 1) {
            const value = Array.isArray(row) ? Number((row as unknown[])[c]) : 0;
            parsed.push(Number.isFinite(value) && value !== 0 ? 1 : 0);
        }
        image.push(parsed);
    }
    // A binary image with no background has no finite distance; use the first
    // pixel as a seed so the transform stays well defined.
    if (image.every((row) => row.every((value) => value !== 0))) image[0]![0] = 0;
    return image;
}

function format(value: number): string {
    return value >= INF / 2 ? "inf" : value.toFixed(2);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const image = normalize(input);
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const values: Image = image.map((row) => row.map((value) => (value === 0 ? 0 : INF)));
    const vertical: Image = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const squared: Image = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const distances: Image = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    let phase: "init" | "columns" | "rows" | "root" | "done" = "init";
    let activeLine = -1;
    let activeEnvelope: number[] = [];
    let activeZ: number[] = [];
    let stepNumber = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const value = values[r]?.[c] ?? 0;
                let state: EntityState = "idle";
                if ((phase === "columns" && c === activeLine) || (phase === "rows" && r === activeLine)) state = "comparing";
                else if (phase === "columns" && c < activeLine) state = "sorted";
                else if (phase === "rows" && r < activeLine) state = "sorted";
                else if (value === 0) state = "pivot";
                entities.push({
                    id: `pixel-${r}-${c}`,
                    type: "cell" as const,
                    label: format(value),
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c, phase },
                });
            }
        }
        return {
            stepNumber: stepNumber++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows,
                cols,
                phase,
                envelopeV: activeEnvelope.slice(),
                envelopeZ: activeZ.map((value) => (Number.isFinite(value) ? Number(value.toFixed(6)) : value < 0 ? -1e9 : 1e9)),
                squared: squared.map((row) => row.slice()),
                distances: distances.map((row) => row.map((value) => Number(value.toFixed(6)))),
                ...extra,
            },
        };
    };

    yield frame(`Read a ${cols}x${rows} binary image; background pixels are seeds.`, 0, { seeds: image.flat().filter((value) => value === 0).length });

    phase = "init";
    yield frame("Initialize f = 0 on background pixels and f = infinity elsewhere.", 1);

    phase = "columns";
    for (let c = 0; c < cols; c += 1) {
        activeLine = c;
        yield frame(`Process column ${c}.`, 2);
        const column = values.map((row) => row[c] ?? INF);
        const { d, v, z } = transform1D(column);
        activeEnvelope = v;
        activeZ = z;
        yield frame(
            `Lower envelope of ${v.length} parabola(s) along column ${c}; the breakpoints are the z values.`,
            3,
            { column: c, parabolas: v.length },
        );
        for (let r = 0; r < rows; r += 1) {
            vertical[r]![c] = d[r] ?? 0;
            values[r]![c] = d[r] ?? 0;
        }
        yield frame(`Store the vertical squared distances of column ${c}.`, 4, { column: c });
    }

    phase = "rows";
    activeEnvelope = [];
    activeZ = [];
    for (let r = 0; r < rows; r += 1) {
        activeLine = r;
        yield frame(`Process row ${r}.`, 5);
        const row = vertical[r] ?? [];
        const { d, v, z } = transform1D(row);
        activeEnvelope = v;
        activeZ = z;
        yield frame(
            `Lower envelope of ${v.length} parabola(s) along row ${r}; the breakpoints are the z values.`,
            6,
            { row: r, parabolas: v.length },
        );
        for (let c = 0; c < cols; c += 1) {
            squared[r]![c] = d[c] ?? 0;
            values[r]![c] = d[c] ?? 0;
        }
        yield frame(`Store the squared Euclidean distances of row ${r}.`, 7, { row: r });
    }

    phase = "root";
    activeLine = -1;
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            distances[r]![c] = Math.sqrt(squared[r]?.[c] ?? 0);
            values[r]![c] = distances[r]?.[c] ?? 0;
        }
    }
    yield frame("Take the square root of every squared distance.", 8);

    phase = "done";
    const maxDistance = Math.max(...distances.flat());
    yield frame(`Done: the farthest pixel is ${maxDistance.toFixed(3)} from the nearest background pixel.`, 9, {
        maxDistance: Number(maxDistance.toFixed(6)),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The distance to the nearest seed in the plane is the distance along the best column plus the distance along the best row. That is why the transform can be done one dimension at a time: first find, for every pixel, the cheapest seed in its own column, then let each row combine those column costs. Each one-dimensional step is the lower envelope of parabolas, which a single scan builds.",
        invariants: [
            "After the column pass, g(x, y) is the squared vertical distance to the nearest seed in column x.",
            "After the row pass, d(x, y) is the squared Euclidean distance to the nearest seed.",
            "The envelope breakpoints z are strictly increasing and v indexes the parabolas.",
            "A seed pixel has distance zero.",
        ],
        correctness:
            "For a fixed y the row pass computes min_{x'} (x-x')^2 + g(x', y), and g(x', y) is itself min_{y'} (y-y')^2 + f(x', y'). Exchanging the two minima gives min_{x',y'} (x-x')^2 + (y-y')^2 + f(x', y'), which is exactly the squared distance to the nearest seed because f is zero there. The lower-envelope scan is correct because parabolas with equal curvature are ordered by their intersection points: maintaining the envelope stack and popping a parabola whose intersection with the new one lies before its predecessor's breakpoint removes exactly the parabolas that are never minimal.",
        complexityRationale:
            "Each 1D transform pushes and pops every parabola at most once, so a column or row costs linear time in its length. Summing over all columns and rows gives O(W * H). The three grids of the same size give O(W * H) space.",
        uses: [
            "Shape analysis, medial axes, and skeletonization",
            "Watershed segmentation seeds and marker-controlled regions",
            "Collision distance fields and robot clearance maps",
            "Matching and chamfer-style shape retrieval",
        ],
        references: [
            "P. Felzenszwalb and D. Huttenlocher, Distance Transforms of Sampled Functions, Theory of Computing, 2012",
            "A. Rosenfeld and J. Pfaltz, Sequential Operations in Digital Picture Processing, JACM, 1966",
            "R. Szeliski, Computer Vision: Algorithms and Applications, Chapter 3",
        ],
        workedExample:
            "For a 5x5 image whose only background pixel is the center, the column pass gives each column a parabola with its minimum at the center row, and the row pass adds the horizontal offset. The corner ends at squared distance 4 + 4 = 8, so its Euclidean distance is about 2.828, and every other pixel agrees with the brute-force nearest-seed formula.",
    },
    id: "euclidean-distance-transform",
    name: "Euclidean Distance Transform",
    category: "computer-vision",
    complexity: { time: "O(W * H)", space: "O(W * H)" },
    defaultInput: { image: DEFAULT_IMAGE.map((row) => [...row]) },
    visualType: "grid",
    run,
    pseudocode: [
        "read the binary image",
        "set f = 0 on background pixels and infinity elsewhere",
        "for each column",
        "run the 1D lower-envelope transform along the column",
        "store the vertical squared distance",
        "for each row",
        "run the 1D lower-envelope transform along the row",
        "store the squared Euclidean distance",
        "take the square root of every entry",
        "done: report the distance transform",
    ],
};

export default module;
