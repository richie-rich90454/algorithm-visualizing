/**
 * photometric-stereo.ts - Photometric Stereo
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Lambertian surface lit by k directional lights obeys, per pixel,
 *
 *   I_k = albedo · (n · l_k)
 *
 * Stacking the intensities into a vector I and the light directions into the
 * k×3 matrix L gives I = L g with g = albedo · n. The least-squares estimate
 *
 *   g = (L^T L)^-1 L^T I
 *
 * recovers the scaled normal in one 3×3 solve per pixel. Its length is the
 * albedo and its direction is the surface normal:
 *
 *   albedo = |g|,   n = g / |g|
 *
 * Three or more non-coplanar lights make L^T L invertible, so one image set
 * determines the shape without any silhouette information.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k · 3 + W · H · k) for k images of W×H pixels
 *   Space: O(W · H) for the albedo and normal maps
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per pixel, labeled by its normal once recovered.
 *   - The pixel being solved is YELLOW (comparing); solved pixels are GREEN.
 *   - meta carries the intensity vector, the scaled normal g, the albedo map,
 *     and the normal map.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Vec3 = [number, number, number];

interface Task {
    images: number[][][];
    lights: number[][];
}

const GRID = 5;
const DEFAULT_LIGHTS: number[][] = [
    [0.2, 0.3, 1],
    [-0.4, 0.1, 1],
    [0.1, -0.5, 1],
    [0.3, 0.4, 1],
];

function normalize3(v: Vec3): Vec3 {
    const length = Math.hypot(v[0], v[1], v[2]);
    return length > 1e-12 ? [v[0] / length, v[1] / length, v[2] / length] : [0, 0, 1];
}

/** Render the default image stack from a fixed paraboloid, so it is valid data. */
function defaultImages(): number[][][] {
    return DEFAULT_LIGHTS.map((rawLight) => {
        const light = normalize3([
            rawLight[0] as number,
            rawLight[1] as number,
            rawLight[2] as number,
        ]);
        return Array.from({ length: GRID }, (_row, r) =>
            Array.from({ length: GRID }, (_col, c) => {
                const normal = normalize3([0.16 * (c - 2), 0.16 * (2 - r), 1]);
                const albedo = 0.5 + (0.1 * (r + c)) / 4;
                const shade = normal[0] * light[0] + normal[1] * light[1] + normal[2] * light[2];
                return Number((albedo * Math.max(0, shade)).toFixed(4));
            }),
        );
    });
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const lights = Array.isArray(task.lights)
        ? task.lights
              .filter((row): row is number[] => Array.isArray(row) && row.length >= 3)
              .map((row) => [Number(row[0]) || 0, Number(row[1]) || 0, Number(row[2]) || 0])
              .slice(0, 6)
        : DEFAULT_LIGHTS.map((row) => [...row]);
    const images = Array.isArray(task.images)
        ? task.images
              .filter((image): image is number[][] => Array.isArray(image) && image.length > 0)
              .slice(0, 6)
              .map((image) =>
                  image.map((row) =>
                      Array.isArray(row)
                          ? row.map((value) =>
                                Number.isFinite(value) ? Math.max(0, Number(value)) : 0,
                            )
                          : [],
                  ),
              )
        : defaultImages();
    const k = Math.min(lights.length, images.length);
    return {
        lights: lights.slice(0, k),
        images: images.slice(0, k),
    };
}

/** Inverse of a 3×3 matrix by the adjugate, with a flag for a singular matrix. */
function invert3(matrix: number[][]): { inverse: number[][]; singular: boolean } {
    const [a, b, c] = [matrix[0]?.[0] ?? 0, matrix[0]?.[1] ?? 0, matrix[0]?.[2] ?? 0];
    const [d, e, f] = [matrix[1]?.[0] ?? 0, matrix[1]?.[1] ?? 0, matrix[1]?.[2] ?? 0];
    const [g, h, i] = [matrix[2]?.[0] ?? 0, matrix[2]?.[1] ?? 0, matrix[2]?.[2] ?? 0];
    const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
    if (Math.abs(det) < 1e-12) {
        return {
            inverse: [
                [1, 0, 0],
                [0, 1, 0],
                [0, 0, 1],
            ],
            singular: true,
        };
    }
    return {
        inverse: [
            [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det],
            [(f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det],
            [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det],
        ],
        singular: false,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { images, lights } = normalize(input);
    const k = lights.length;
    const rows = images[0]?.length ?? 0;
    const cols = images[0]?.[0]?.length ?? 0;

    const M: number[][] = Array.from({ length: 3 }, (_row, i) =>
        Array.from({ length: 3 }, (_col, j) =>
            lights.reduce((sum, light) => sum + (light[i] ?? 0) * (light[j] ?? 0), 0),
        ),
    );
    const { inverse, singular } = invert3(M);

    const albedoMap: number[][] = Array.from({ length: rows }, () =>
        new Array<number>(cols).fill(-1),
    );
    const normalMap: Vec3[][] = Array.from({ length: rows }, () =>
        new Array<Vec3>(cols).fill([0, 0, 1]),
    );
    let currentRow = -1;
    let currentCol = -1;
    let intensity: number[] = [];
    let g: Vec3 = [0, 0, 0];
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const albedo = albedoMap[r]?.[c] ?? -1;
                const normal = normalMap[r]?.[c] ?? [0, 0, 1];
                const solved = albedo >= 0;
                const active = r === currentRow && c === currentCol;
                const state: EntityState = active ? "comparing" : solved ? "sorted" : "idle";
                entities.push({
                    id: `pixel-${r}-${c}`,
                    type: "cell",
                    label: solved ? `(${normal.map((v) => v.toFixed(2)).join(",")})` : "-",
                    value: solved ? albedo : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: r,
                        col: c,
                        albedo: solved ? albedo : -1,
                        nx: normal[0],
                        ny: normal[1],
                        nz: normal[2],
                    },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows,
                cols,
                images: k,
                lights: lights.map((light) => [...light]),
                M: M.map((row) => row.map((value) => Number(value.toFixed(6)))),
                singular,
                intensity: [...intensity],
                g: g.map((value) => Number(value.toFixed(6))),
                albedoMap: albedoMap.map((row) =>
                    row.map((value) => (value >= 0 ? Number(value.toFixed(6)) : -1)),
                ),
                normalMap: normalMap.map((row) =>
                    row.map((normal) => normal.map((value) => Number(value.toFixed(6)))),
                ),
                ...extra,
            },
        };
    };

    yield frame(`Read ${k} image(s) of ${cols}x${rows} pixels and ${k} light direction(s).`, 0);
    yield frame(
        `Build M = L^T L:\n[${M.map((row) => row.map((v) => v.toFixed(3)).join(", ")).join("; ")}].`,
        1,
    );
    yield frame(
        singular
            ? "M is singular: the lights are coplanar, so fall back to the identity."
            : `Invert M:\n[${inverse.map((row) => row.map((v) => v.toFixed(3)).join(", ")).join("; ")}].`,
        2,
        { inverse: inverse.map((row) => row.map((value) => Number(value.toFixed(6)))) },
    );

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            currentRow = r;
            currentCol = c;
            intensity = images.map((image) => image[r]?.[c] ?? 0);
            yield frame(
                `Pixel (${r}, ${c}): gather the intensities [${intensity.map((v) => v.toFixed(3)).join(", ")}].`,
                3,
                {
                    pixel: [r, c],
                },
            );

            const b: Vec3 = [0, 1, 2].map((i) =>
                lights.reduce(
                    (sum, light, index) => sum + (light[i] ?? 0) * (intensity[index] ?? 0),
                    0,
                ),
            ) as Vec3;
            yield frame(`b = L^T I = (${b.map((v) => v.toFixed(3)).join(", ")}).`, 4, {
                pixel: [r, c],
                b: b.map((value) => Number(value.toFixed(6))),
            });

            g = [0, 1, 2].map((i) =>
                inverse[i]!.reduce((sum, value, j) => sum + value * (b[j] as number), 0),
            ) as Vec3;
            yield frame(`g = M^-1 b = (${g.map((v) => v.toFixed(3)).join(", ")}).`, 5, {
                pixel: [r, c],
                g: g.map((value) => Number(value.toFixed(6))),
            });

            const albedo = Math.hypot(g[0], g[1], g[2]);
            albedoMap[r]![c] = albedo;
            yield frame(`albedo = |g| = ${albedo.toFixed(3)}.`, 6, {
                pixel: [r, c],
                albedo: Number(albedo.toFixed(6)),
            });

            const normal: Vec3 =
                albedo > 1e-9 ? [g[0] / albedo, g[1] / albedo, g[2] / albedo] : [0, 0, 1];
            normalMap[r]![c] = normal;
            yield frame(`normal = g / |g| = (${normal.map((v) => v.toFixed(3)).join(", ")}).`, 6, {
                pixel: [r, c],
                normal: normal.map((value) => Number(value.toFixed(6))),
            });
        }
    }

    currentRow = -1;
    currentCol = -1;
    yield frame(`Done: recovered an albedo and a normal for all ${rows * cols} pixel(s).`, 7, {
        pixels: rows * cols,
    });
}

const module: AlgorithmModule = {
    id: "photometric-stereo",
    name: "Photometric Stereo",
    category: "computer-vision",
    complexity: { time: "O(W·H·k)", space: "O(W·H)" },
    defaultInput: {
        images: defaultImages(),
        lights: DEFAULT_LIGHTS.map((row) =>
            normalize3([row[0] as number, row[1] as number, row[2] as number]),
        ),
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the k images, the light directions, and the image size",
        "M <- L^T L, the 3x3 light correlation matrix",
        "Minv <- inverse(M), or a fallback when M is singular",
        "for each pixel (r, c)",
        "  I <- intensities of that pixel in every image",
        "  b <- L^T I",
        "  g <- Minv b, so g = albedo · normal;   albedo <- |g|; normal <- g / |g|, or (0, 0, 1) if albedo is 0",
        "done: report the albedo and normal maps",
    ],
    education: {
        intuition:
            "A matte surface looks bright or dark depending on how squarely each light hits it. With several lights from known directions, each pixel's brightness pattern is a fingerprint of its orientation: the vector of intensities is a linear combination of the light directions whose coefficients are the normal scaled by albedo. Solving that small linear system per pixel recovers both the orientation and the reflectivity, with no assumption about the shape.",
        invariants: [
            "The recovered vector g satisfies L g = I in the least-squares sense.",
            "The albedo is nonnegative and the normal has unit length whenever the albedo is positive.",
            "Three non-coplanar lights make L^T L positive definite and the solve unique.",
            "A pixel that is black in every image has zero albedo and an undefined normal, so it falls back to (0, 0, 1).",
        ],
        correctness:
            "For a Lambertian surface the measured intensity is exactly albedo times the cosine between the normal and the light, which is linear in g = albedo·n. Minimizing ||L g - I||² over g gives the normal equations (L^T L) g = L^T I, solved here by the 3×3 inverse. When the lights span three dimensions the matrix is invertible and the minimizer is unique. Splitting g into its length and direction gives the albedo and the unit normal, and the recovered normal reproduces every input intensity up to sensor noise.",
        complexityRationale:
            "Forming M costs O(k), and inverting a fixed 3×3 matrix is constant. Each pixel accumulates k intensities and does a constant 3×3 multiply, so the total is O(W·H·k). Only one albedo and one normal per pixel are stored, giving O(W·H) space.",
        uses: [
            "Capturing fine surface detail for cultural-heritage scanning",
            "Defect inspection where shape and reflectance both matter",
            "Facial geometry capture in graphics and animation",
            "Estimating surface normals for relighting and material editing",
        ],
        references: [
            "R. J. Woodham, Photometric method for determining surface orientation from multiple images, Optical Engineering 19 (1980)",
            "B. K. P. Horn, Robot Vision, MIT Press",
            "R. Basri and D. Jacobs, Photometric stereo with general, unknown lighting, International Journal of Computer Vision 72 (2007)",
        ],
        workedExample:
            "A flat pixel with normal (0, 0, 1) and albedo 0.8 under the four lights (0.2, 0.3, 1), (-0.4, 0.1, 1), (0.1, -0.5, 1), (0.3, 0.4, 1), each normalized, gives intensities proportional to the z component of each light. Solving the 3x3 system returns g close to (0, 0, 0.8), so the albedo is 0.8 and the normal is (0, 0, 1). A tilted pixel returns a g with a nonzero x component, and the normal tilts the same way.",
    },
};

export default module;
