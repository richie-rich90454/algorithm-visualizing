/**
 * whitted-ray-tracing.ts - Recursive Ray Tracing (Whitted)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Whitted ray tracing renders an image by following light backward. For every
 * pixel it shoots one ray from the eye through the pixel center, finds the
 * nearest surface along that ray, and shades the hit point. Shading combines an
 * ambient term, a diffuse term modulated by a shadow ray toward the light, and,
 * when the depth budget allows, the color returned by the mirror reflection of
 * the ray. A ray that hits nothing returns the background color.
 *
 *   color = albedo * (ambient + diffuse * visible) + reflectance * trace(reflect)
 *
 * The scene is a set of spheres over an infinite ground plane, which keeps the
 * intersection math to a quadratic and a linear solve while still producing
 * occlusion, shadows, and one visible bounce.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P * D * S) for P pixels, reflection depth D, and S surfaces
 *   Space: O(P) for the image plus O(D) for the recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per pixel, labeled with its shaded brightness.
 *   - The pixel being traced is YELLOW (comparing); finished pixels are GREEN.
 *   - A shadowed hit is marked on the pixel state and in the metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every primary ray starts at the eye and has unit direction.
 *   - A hit reports the nearest positive intersection, never one behind the eye.
 *   - The reflected direction obeys r = d - 2(d·n)n and has unit length.
 *   - Colors are clamped to [0, 1].
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Vec3 = [number, number, number];

interface Sphere {
    center: Vec3;
    radius: number;
    albedo: number;
    id: string;
}

interface Hit {
    t: number;
    point: Vec3;
    normal: Vec3;
    albedo: number;
    id: string;
}

interface Scene {
    width: number;
    height: number;
    eye: Vec3;
    target: Vec3;
    light: Vec3;
    planeY: number;
    planeAlbedo: number;
    maxDepth: number;
    spheres: Sphere[];
}

const DEFAULT_SCENE: Scene = {
    width: 8,
    height: 6,
    eye: [0, 1.2, 4.5],
    target: [0, 0, 0],
    light: [-2.5, 4, 3],
    planeY: -1.2,
    planeAlbedo: 0.35,
    maxDepth: 2,
    spheres: [
        { center: [-1.1, -0.1, 0], radius: 1, albedo: 0.9, id: "sphere-0" },
        { center: [1.2, -0.45, -0.4], radius: 0.7, albedo: 0.6, id: "sphere-1" },
        { center: [0.2, 0.55, 1.1], radius: 0.45, albedo: 0.75, id: "sphere-2" },
    ],
};

function normalizeScene(input: unknown): Scene {
    const task = (input as Partial<Scene> | null) ?? {};
    const vec3 = (value: unknown, fallback: Vec3): Vec3 => {
        const array = Array.isArray(value) ? value : [];
        const parsed = [Number(array[0]), Number(array[1]), Number(array[2])] as Vec3;
        return parsed.every((v) => Number.isFinite(v)) ? parsed : fallback;
    };
    const rawSpheres =
        Array.isArray(task.spheres) && task.spheres.length > 0
            ? task.spheres
            : DEFAULT_SCENE.spheres;
    const spheres: Sphere[] = rawSpheres.slice(0, 6).map((sphere, index) => ({
        center: [
            Number(sphere.center?.[0] ?? 0),
            Number(sphere.center?.[1] ?? 0),
            Number(sphere.center?.[2] ?? 0),
        ],
        radius: Math.max(0.05, Number(sphere.radius ?? 0.5)),
        albedo: Math.max(0, Math.min(1, Number(sphere.albedo ?? 0.7))),
        id: `sphere-${index}`,
    }));
    return {
        width: Math.max(2, Math.min(12, Math.floor(Number(task.width ?? DEFAULT_SCENE.width)))),
        height: Math.max(2, Math.min(10, Math.floor(Number(task.height ?? DEFAULT_SCENE.height)))),
        eye: vec3(task.eye, DEFAULT_SCENE.eye),
        target: vec3(task.target, DEFAULT_SCENE.target),
        light: vec3(task.light, DEFAULT_SCENE.light),
        planeY: Number.isFinite(task.planeY) ? Number(task.planeY) : DEFAULT_SCENE.planeY,
        planeAlbedo: Number.isFinite(task.planeAlbedo)
            ? Number(task.planeAlbedo)
            : DEFAULT_SCENE.planeAlbedo,
        maxDepth: Math.max(
            1,
            Math.min(4, Math.floor(Number(task.maxDepth ?? DEFAULT_SCENE.maxDepth))),
        ),
        spheres,
    };
}

function sub(a: Vec3, b: Vec3): Vec3 {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function add(a: Vec3, b: Vec3): Vec3 {
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scale(a: Vec3, k: number): Vec3 {
    return [a[0] * k, a[1] * k, a[2] * k];
}

function dot(a: Vec3, b: Vec3): number {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): Vec3 {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function unit(a: Vec3): Vec3 {
    const length = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / length, a[1] / length, a[2] / length];
}

function intersect(scene: Scene, origin: Vec3, direction: Vec3): Hit | null {
    let best: Hit | null = null;
    for (const sphere of scene.spheres) {
        const oc = sub(origin, sphere.center);
        const b = dot(oc, direction);
        const c = dot(oc, oc) - sphere.radius * sphere.radius;
        const discriminant = b * b - c;
        if (discriminant < 0) continue;
        const root = Math.sqrt(discriminant);
        for (const t of [-b - root, -b + root]) {
            if (t <= 1e-6) continue;
            if (best === null || t < best.t) {
                const point = add(origin, scale(direction, t));
                best = {
                    t,
                    point,
                    normal: unit(sub(point, sphere.center)),
                    albedo: sphere.albedo,
                    id: sphere.id,
                };
            }
            break;
        }
    }
    if (Math.abs(direction[1]) > 1e-9) {
        const t = (scene.planeY - origin[1]) / direction[1];
        if (t > 1e-6 && (best === null || t < best.t)) {
            best = {
                t,
                point: add(origin, scale(direction, t)),
                normal: [0, 1, 0],
                albedo: scene.planeAlbedo,
                id: "plane",
            };
        }
    }
    return best;
}

function occluded(scene: Scene, point: Vec3, normal: Vec3): boolean {
    const toLight = sub(scene.light, point);
    const distance = Math.hypot(toLight[0], toLight[1], toLight[2]);
    const origin = add(point, scale(normal, 1e-4));
    const hit = intersect(scene, origin, unit(toLight));
    return hit !== null && hit.t < distance - 1e-4;
}

function shade(scene: Scene, hit: Hit, direction: Vec3, depth: number): number {
    const ambient = 0.15;
    const toLight = unit(sub(scene.light, hit.point));
    const shadowed = occluded(scene, hit.point, hit.normal);
    const diffuse = shadowed ? 0 : Math.max(0, dot(hit.normal, toLight)) * 0.85;
    let color = hit.albedo * (ambient + diffuse);
    if (depth < scene.maxDepth) {
        const reflected = sub(direction, scale(hit.normal, 2 * dot(direction, hit.normal)));
        const next = intersect(scene, add(hit.point, scale(hit.normal, 1e-4)), reflected);
        if (next !== null) color += 0.25 * shade(scene, next, reflected, depth + 1);
    }
    return Math.max(0, Math.min(1, color));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const scene = normalizeScene(input);
    const { width, height } = scene;
    const image: number[][] = Array.from({ length: height }, () =>
        new Array<number>(width).fill(-1),
    );

    const forward = unit(sub(scene.target, scene.eye));
    const right = unit(cross(forward, [0, 1, 0]));
    const up = cross(right, forward);
    const scaleFactor = Math.tan((60 * Math.PI) / 360);
    const aspect = width / height;

    const background = 0.05;
    let current = -1;
    let step = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < height; row += 1) {
            for (let col = 0; col < width; col += 1) {
                const pixel = row * width + col;
                const value = image[row]?.[col] ?? -1;
                const state: EntityState =
                    pixel === current ? "comparing" : value < 0 ? "unvisited" : "sorted";
                entities.push({
                    id: `pixel-${row}-${col}`,
                    type: "cell",
                    label: value < 0 ? "." : value.toFixed(2),
                    value: value < 0 ? 0 : value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, pixel, shaded: value >= 0, brightness: value },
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
                width,
                height,
                pixel: current,
                image: image.map((rowValues) => rowValues.map((value) => Number(value.toFixed(6)))),
                ...extra,
            },
        };
    };

    yield frame(
        0,
        `Camera at (${scene.eye.join(", ")}) looking at (${scene.target.join(", ")}); ${scene.spheres.length} sphere(s) over a plane.`,
    );

    for (let row = 0; row < height; row += 1) {
        for (let col = 0; col < width; col += 1) {
            const pixel = row * width + col;
            current = pixel;
            const sx = ((col + 0.5) / width) * 2 - 1;
            const sy = 1 - ((row + 0.5) / height) * 2;
            const direction = unit(
                add(
                    add(forward, scale(right, sx * aspect * scaleFactor)),
                    scale(up, sy * scaleFactor),
                ),
            );
            yield frame(1, `Pixel (${row}, ${col}): build the ray o + t d through its center.`, {
                origin: scene.eye,
                direction,
            });

            const hit = intersect(scene, scene.eye, direction);
            yield frame(
                1,
                hit === null
                    ? `Pixel (${row}, ${col}): no surface along the ray.`
                    : `Pixel (${row}, ${col}): nearest hit is ${hit.id} at t = ${hit.t.toFixed(3)}.`,
                {
                    origin: scene.eye,
                    direction,
                    hit: hit?.id ?? "none",
                    t: hit?.t ?? -1,
                    point: hit?.point ?? [0, 0, 0],
                    normal: hit?.normal ?? [0, 0, 0],
                },
            );

            if (hit === null) {
                image[row]![col] = background;
                yield frame(1, `Pixel (${row}, ${col}): store the background color ${background}.`);
                continue;
            }

            const shadowed = occluded(scene, hit.point, hit.normal);
            yield frame(
                1,
                `Shadow ray from (${hit.point.map((value) => value.toFixed(2)).join(", ")}) to the light is ${shadowed ? "blocked" : "clear"}.`,
                { hit: hit.id, shadowed },
            );

            const toLight = unit(sub(scene.light, hit.point));
            const diffuse = shadowed ? 0 : Math.max(0, dot(hit.normal, toLight));
            yield frame(
                2,
                `Shade ${hit.id}: albedo ${hit.albedo.toFixed(2)}, ambient 0.15, diffuse ${diffuse.toFixed(3)}${shadowed ? " (shadowed)" : ""}.`,
                { hit: hit.id, shadowed, diffuse },
            );

            if (scene.maxDepth > 1) {
                const reflected = sub(direction, scale(hit.normal, 2 * dot(direction, hit.normal)));
                const next = intersect(scene, add(hit.point, scale(hit.normal, 1e-4)), reflected);
                yield frame(
                    3,
                    `Reflect: r = d - 2(d·n)n = (${reflected.map((value) => value.toFixed(3)).join(", ")}), which hits ${next?.id ?? "nothing"}.`,
                    { hit: hit.id, direction, normal: hit.normal, reflectedDirection: reflected },
                );
            }

            const color = shade(scene, hit, direction, 1);
            image[row]![col] = color;
            yield frame(4, `Pixel (${row}, ${col}) = ${color.toFixed(4)}.`, { hit: hit.id, color });
        }
    }

    current = -1;
    yield frame(
        5,
        `Done: ${width}×${height} image with ${image.flat().filter((value) => value >= 0).length} shaded pixel(s).`,
    );
}

const module: AlgorithmModule = {
    id: "whitted-ray-tracing",
    name: "Whitted Ray Tracing",
    category: "computer-graphics",
    complexity: { time: "O(P·D·S)", space: "O(P + D)" },
    defaultInput: DEFAULT_SCENE,
    visualType: "grid",
    run,
    pseudocode: [
        "set up the camera, the scene, and a blank image",
        "for each pixel, build the primary ray through its center; find the nearest object hit along the ray; if there is no hit, store the background color and continue; cast a shadow ray from the hit point toward the light",
        "shade ambient plus diffuse, dimmed when the shadow ray is blocked",
        "if the depth budget allows, trace the reflected ray and add its color",
        "store the color in the image",
        "done: return the rendered image",
    ],
    education: {
        intuition:
            "Light travels from the lamp to the eye, but tracing it forward is hopeless: almost every photon misses the pixel. Ray tracing runs the process backward. A ray from the eye through a pixel is the only path that could have reached that pixel, so intersecting it with the scene answers which surface the pixel sees. At the surface, ask whether the light can reach it (the shadow ray), how bright the surface is (the diffuse term), and what it mirrors (the reflected ray), and repeat with a smaller depth budget.",
        invariants: [
            "Primary rays start at the eye and have unit direction.",
            "The reported hit is the nearest positive intersection among all surfaces.",
            "The reflected direction satisfies r = d - 2(d·n)n and r·n = -d·n.",
            "Every stored color lies in [0, 1] and each pixel is written exactly once.",
        ],
        correctness:
            "A hit is the smallest t > 0 that solves the surface equation, so it is exactly the first surface the ray meets and no other surface can occlude it. The shadow ray from the hit point is intersected with the same scene; if it meets a surface before the light, the segment is blocked and the diffuse term is zero, which is the definition of a shadow. The reflection direction is the mirror image of the incoming direction about the normal, which follows from d = (d·n)n + d_parallel and r = d_parallel - (d·n)n. Recursion terminates because depth increases and is bounded, and the final color is the sum of the local terms along the path.",
        complexityRationale:
            "Each pixel shoots one primary ray, and each ray tests all S surfaces; reflection multiplies the work by at most the depth budget D. With P pixels the time is O(P·D·S). The image is one number per pixel, and the recursion holds at most D frames, giving O(P + D) space.",
        uses: [
            "Offline rendering of reflective and refractive scenes",
            "Generating ground-truth images for rasterization research",
            "Teaching shadows, reflection, and recursion in graphics",
            "Ray-based collision and visibility queries",
        ],
        references: [
            'T. Whitted, "An Improved Illumination Model for Shaded Display", Communications of the ACM, 1980',
            "A. Glassner, An Introduction to Ray Tracing, Morgan Kaufmann, 1989",
            "P. Shirley and R. K. Morley, Realistic Ray Tracing, A K Peters, 2003",
        ],
        workedExample:
            "A pixel ray hits the unit sphere at (0, 0, 1) from the eye (0, 0, 4), so t = 3 and the normal is (0, 0, 1). If the light sits at (0, 3, 4), the shadow ray is clear and the diffuse term is the cosine between the normal and the direction to the light. The reflected ray keeps the x and y components and flips z, so it leaves the sphere away from the eye and may find another surface or the background.",
    },
};

export default module;
