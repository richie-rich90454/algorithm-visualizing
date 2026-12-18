/**
 * perspective-correct-texture-mapping.ts - Perspective-Correct Texture Mapping.
 *
 * A textured parallelogram is projected through a pinhole camera. Screen-space
 * barycentric weights are linear in the triangle, but texture coordinates are
 * attached to the 3-D surface, so interpolating them affinely in screen space
 * makes the texture swim. The fix is to interpolate u/w, v/w and 1/w, then
 * divide:
 *
 *   U = (sum lambda_i * u_i / w_i) / (sum lambda_i / w_i)
 *
 * Time O(pixels), space O(screen).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Vec3 = [number, number, number];

interface Vertex {
    position: Vec3;
    u: number;
    v: number;
}

interface Projected {
    sx: number;
    sy: number;
    w: number;
    u: number;
    v: number;
}

const SCREEN = 12;
const FOCAL = 12;
const TEXTURE = 4;
const TEXELS = "0123456789abcdef";

const DEFAULT_INPUT = { width: 2, depth: 2, focal: FOCAL };

function clampNumber(value: unknown, fallback: number, lo: number, hi: number): number {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
}

function project(vertex: Vertex, focal: number): Projected {
    const [x, y, z] = vertex.position;
    const depth = Math.max(0.5, z);
    return {
        sx: (focal * x) / depth + SCREEN / 2,
        sy: (focal * y) / depth + SCREEN / 2,
        w: depth,
        u: vertex.u,
        v: vertex.v,
    };
}

function makeScreen(screen: number[], active: number | null, mark: number | null): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let y = 0; y < SCREEN; y += 1) {
        for (let x = 0; x < SCREEN; x += 1) {
            const index = y * SCREEN + x;
            const texel = screen[index] ?? -1;
            const state: EntityState =
                active === index
                    ? "active"
                    : mark === index
                      ? "comparing"
                      : texel >= 0
                        ? "sorted"
                        : "idle";
            cells.push({
                id: `pixel-${x}-${y}`,
                type: "cell" as const,
                label: texel >= 0 ? (TEXELS[texel] ?? "?") : ".",
                value: texel >= 0 ? texel : "empty",
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: SCREEN - 1 - y, col: x, px: x, py: y, texel },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { width?: unknown; depth?: unknown; focal?: unknown } | null) ?? {};
    const width = clampNumber(task.width, DEFAULT_INPUT.width, 1, 3);
    const depth = clampNumber(task.depth, DEFAULT_INPUT.depth, 0, 3);
    const focal = clampNumber(task.focal, DEFAULT_INPUT.focal, 8, 16);

    const base: Vec3 = [-1, -1, 4];
    const e1: Vec3 = [width, 0, depth];
    const e2: Vec3 = [0, width, depth * 0.5];
    const corners: Vertex[] = [
        { position: base, u: 0, v: 0 },
        { position: [base[0] + e1[0], base[1] + e1[1], base[2] + e1[2]], u: 1, v: 0 },
        {
            position: [base[0] + e1[0] + e2[0], base[1] + e1[1] + e2[1], base[2] + e1[2] + e2[2]],
            u: 1,
            v: 1,
        },
        { position: [base[0] + e2[0], base[1] + e2[1], base[2] + e2[2]], u: 0, v: 1 },
    ];
    const projected = corners.map((corner) => project(corner, focal));

    const screen: number[] = new Array<number>(SCREEN * SCREEN).fill(-1);
    const perspectiveU: number[] = new Array<number>(SCREEN * SCREEN).fill(-1);
    const perspectiveV: number[] = new Array<number>(SCREEN * SCREEN).fill(-1);
    let step = 0;

    const emit = (
        description: string,
        line: number,
        active: number | null,
        mark: number | null,
        meta: Record<string, number | string | boolean | number[] | string[]>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeScreen(screen, active, mark),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows: SCREEN, cols: SCREEN, screen: SCREEN, focal, ...meta },
    });

    yield emit(
        `Project a ${width.toFixed(1)}-wide textured quad with a focal length of ${focal}.`,
        0,
        null,
        null,
        {
            corners: projected.flatMap((p) => [Number(p.sx.toFixed(3)), Number(p.sy.toFixed(3))]),
            depths: projected.map((p) => Number(p.w.toFixed(3))),
        },
    );

    const triangles: Array<[number, number, number]> = [
        [0, 1, 3],
        [1, 2, 3],
    ];

    for (let t = 0; t < triangles.length; t += 1) {
        const [ia, ib, ic] = triangles[t]!;
        const va = projected[ia]!;
        const vb = projected[ib]!;
        const vc = projected[ic]!;
        yield emit(`Triangle ${t}: vertices ${ia}, ${ib}, ${ic}.`, 1, null, null, {
            triangle: t,
            vertices: [ia, ib, ic],
        });

        const minX = Math.max(0, Math.floor(Math.min(va.sx, vb.sx, vc.sx)));
        const maxX = Math.min(SCREEN - 1, Math.ceil(Math.max(va.sx, vb.sx, vc.sx)));
        const minY = Math.max(0, Math.floor(Math.min(va.sy, vb.sy, vc.sy)));
        const maxY = Math.min(SCREEN - 1, Math.ceil(Math.max(va.sy, vb.sy, vc.sy)));
        yield emit(
            `Scan the screen bounding box x ${minX}..${maxX}, y ${minY}..${maxY}.`,
            2,
            null,
            null,
            { triangle: t, boundingBox: [minX, minY, maxX, maxY] },
        );

        const denom = (vb.sy - vc.sy) * (va.sx - vc.sx) + (vc.sx - vb.sx) * (va.sy - vc.sy);
        if (Math.abs(denom) < 1e-12) continue;

        for (let py = minY; py <= maxY; py += 1) {
            for (let px = minX; px <= maxX; px += 1) {
                const index = py * SCREEN + px;
                const la =
                    ((vb.sy - vc.sy) * (px - vc.sx) + (vc.sx - vb.sx) * (py - vc.sy)) / denom;
                const lb =
                    ((vc.sy - va.sy) * (px - vc.sx) + (va.sx - vc.sx) * (py - vc.sy)) / denom;
                const lc = 1 - la - lb;
                yield emit(
                    `Pixel (${px}, ${py}): weights (${la.toFixed(3)}, ${lb.toFixed(3)}, ${lc.toFixed(3)}).`,
                    2,
                    index,
                    null,
                    {
                        triangle: t,
                        pixel: [px, py],
                        lambda: [
                            Number(la.toFixed(4)),
                            Number(lb.toFixed(4)),
                            Number(lc.toFixed(4)),
                        ],
                    },
                );
                if (la < -1e-9 || lb < -1e-9 || lc < -1e-9) {
                    yield emit(
                        `Reject (${px}, ${py}): a weight is negative, so the pixel is outside the triangle.`,
                        3,
                        index,
                        null,
                        { triangle: t, pixel: [px, py], accepted: false },
                    );
                    continue;
                }
                yield emit(
                    `Accept (${px}, ${py}); interpolate the texture coordinates.`,
                    3,
                    index,
                    null,
                    { triangle: t, pixel: [px, py], accepted: true },
                );

                const affineU = la * va.u + lb * vb.u + lc * vc.u;
                const affineV = la * va.v + lb * vb.v + lc * vc.v;
                yield emit(
                    `Affine baseline at (${px}, ${py}): u = ${affineU.toFixed(3)}, v = ${affineV.toFixed(3)}.`,
                    4,
                    index,
                    null,
                    {
                        triangle: t,
                        pixel: [px, py],
                        affine: [Number(affineU.toFixed(4)), Number(affineV.toFixed(4))],
                    },
                );

                const invW = la / va.w + lb / vb.w + lc / vc.w;
                const perspU =
                    ((la * va.u) / va.w + (lb * vb.u) / vb.w + (lc * vc.u) / vc.w) / invW;
                const perspV =
                    ((la * va.v) / va.w + (lb * vb.v) / vb.w + (lc * vc.v) / vc.w) / invW;
                yield emit(
                    `Perspective-correct at (${px}, ${py}): u = ${perspU.toFixed(3)}, v = ${perspV.toFixed(3)} (1/w = ${invW.toFixed(3)}).`,
                    5,
                    index,
                    null,
                    {
                        triangle: t,
                        pixel: [px, py],
                        perspective: [Number(perspU.toFixed(4)), Number(perspV.toFixed(4))],
                        invW: Number(invW.toFixed(4)),
                    },
                );

                const tu = Math.max(0, Math.min(TEXTURE - 1, Math.floor(perspU * TEXTURE)));
                const tv = Math.max(0, Math.min(TEXTURE - 1, Math.floor(perspV * TEXTURE)));
                const texel = tv * TEXTURE + tu;
                screen[index] = texel;
                perspectiveU[index] = Number(perspU.toFixed(6));
                perspectiveV[index] = Number(perspV.toFixed(6));
                yield emit(
                    `Sample texel (${tu}, ${tv}) = ${TEXELS[texel]} and write pixel (${px}, ${py}).`,
                    5,
                    null,
                    index,
                    { triangle: t, pixel: [px, py], texel, texture: [tu, tv] },
                );
            }
        }
    }

    const filled = screen.filter((texel) => texel >= 0).length;
    yield emit(
        `Done: ${filled} pixel(s) textured with perspective-correct coordinates.`,
        6,
        null,
        null,
        { filled, perspectiveU, perspectiveV, texels: screen },
    );
}

const module: AlgorithmModule = {
    id: "perspective-correct-texture-mapping",
    name: "Perspective-Correct Texture Mapping",
    category: "geometry",
    complexity: { time: "O(pixels)", space: "O(screen)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "grid",
    run,
    pseudocode: [
        "set up the textured quad in 3D, project its corners, and clear the screen",
        "for each triangle of the projected quad",
        "  for each pixel in the triangle's screen bounding box, compute barycentric weights",
        "    skip the pixel when any weight is negative",
        "    interpolate u and v affinely as a baseline",
        "    divide weighted u/w and v/w by weighted 1/w, then sample the texture and write the texel",
        "done: the screen shows the perspective-correct texture",
    ],
    education: {
        intuition:
            "A wall receding from the camera looks shorter in the distance, so equal steps on screen do not correspond to equal steps on the wall. Texture coordinates live on the wall, not on the screen. Interpolating them linearly in screen space therefore slides the texture; weighting each corner by 1/w before interpolating and dividing by the interpolated 1/w restores the correct surface position.",
        invariants: [
            "The three barycentric weights sum to one for every pixel.",
            "1/w interpolates linearly in screen space, and so do u/w and v/w.",
            "A pixel is only textured when all three weights are nonnegative.",
        ],
        correctness:
            "In a pinhole projection, screen position is an affine function of the 3-D point divided by depth, so 1/w and every attribute divided by w are affine in screen space. Interpolating those quantities with the exact barycentric weights and dividing recovers the attribute at the surface point under the pixel. This is the unique perspective-correct value, which is why the result agrees with ray-plane intersection.",
        complexityRationale:
            "Each pixel in the projected bounding box does constant work for the weights, the division, and the texture lookup, so the time is linear in the covered pixels, at most O(W·H). The screen and two coordinate buffers take O(W·H) space.",
        uses: [
            "Rasterizing textured polygons in real-time renderers",
            "Correct texture placement in 3-D games and CAD viewers",
            "Image-based rendering and projective texture projection",
        ],
        references: [
            "Akenine-Möller, Haines, and Hoffman, Real-Time Rendering, 4th edition, Chapter 23",
            "Foley, van Dam, Feiner, and Hughes, Computer Graphics: Principles and Practice",
            "Heckbert and Moreton, Interpolation for Polygon Texture Mapping and Shading, 1991",
        ],
        workedExample:
            "A 4x4 checkerboard on a quad tilted so one corner is twice as far as another: the affine interpolation squeezes the far half of the texture, while the perspective-correct version keeps every texel square on the surface. The two agree only along the edge where depth is constant.",
    },
};

export default module;
