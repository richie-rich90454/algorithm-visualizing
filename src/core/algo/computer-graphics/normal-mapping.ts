/**
 * normal-mapping.ts - Tangent-Space Normal Mapping
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A height field encodes small surface detail that is far finer than the mesh.
 * Instead of moving geometry, normal mapping differentiates the height field
 * and bends the shading normal:
 *
 *   N = normalize( (-s · dH/du, -s · dH/dv, 1) )
 *
 * where s is the bump strength and the derivatives are central differences
 * with clamped borders. On a flat surface the tangent frame is the identity, so
 * the tangent-space normal is also the world normal. The module then shades
 * each pixel with Lambert diffuse and Blinn-Phong specular against a single
 * light direction, which is exactly the per-pixel work a fragment shader does
 * when it samples a normal map.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W·H) for a W by H height field
 *   Space: O(W·H) for the normal and shading maps
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per pixel, labeled with its shaded intensity.
 *   - The pixel being shaded is YELLOW (comparing); finished pixels GREEN
 *     (sorted).
 *   - meta carries the normal, diffuse, and specular maps.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Field = number[][];

const DEFAULT_HEIGHT: Field = [
    [0, 0, 1, 1, 0, 0],
    [0, 2, 4, 4, 2, 0],
    [1, 4, 9, 9, 4, 1],
    [1, 4, 9, 9, 4, 1],
    [0, 2, 4, 4, 2, 0],
    [0, 0, 1, 1, 0, 0],
];

const DEFAULTS = {
    strength: 2,
    light: [-0.4, -0.4, 1] as [number, number, number],
};

const SHININESS = 16;
const AMBIENT = 0.15;
const DIFFUSE_GAIN = 0.7;
const SPECULAR_GAIN = 0.3;

const round6 = (value: number): number => Number(value.toFixed(6));

function normalizeVector(vector: [number, number, number]): [number, number, number] {
    const length = Math.hypot(vector[0], vector[1], vector[2]);
    return length > 0 ? [vector[0] / length, vector[1] / length, vector[2] / length] : [0, 0, 1];
}

function normalize(input: unknown): {
    height: Field;
    strength: number;
    light: [number, number, number];
} {
    const task = (input as { height?: unknown; strength?: unknown; light?: unknown } | null) ?? {};
    const valid =
        Array.isArray(task.height) &&
        task.height.length > 0 &&
        task.height.every((row) => Array.isArray(row) && row.length > 0);
    const raw = valid
        ? (task.height as unknown[][])
              .slice(0, 10)
              .map((row) => row.slice(0, 10).map((v) => Number(v) || 0))
        : DEFAULT_HEIGHT.map((row) => [...row]);
    const cols = Math.min(...raw.map((row) => row.length));
    const squared = raw.map((row) => row.slice(0, cols));
    const peak = Math.max(1, ...squared.flat());
    const height = squared.map((row) => row.map((value) => value / peak));
    const strength = Number.isFinite(task.strength)
        ? Math.max(0, Math.min(10, Number(task.strength)))
        : DEFAULTS.strength;
    const lightRaw =
        Array.isArray(task.light) && task.light.length === 3 ? task.light : DEFAULTS.light;
    const light = normalizeVector([
        Number(lightRaw[0]) || 0,
        Number(lightRaw[1]) || 0,
        Number(lightRaw[2]) || 0,
    ]);
    return { height, strength, light };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { height, strength, light } = normalize(input);
    const rows = height.length;
    const cols = height[0]?.length ?? 0;
    const normals: [number, number, number][][] = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => [0, 0, 1] as [number, number, number]),
    );
    const diffuse: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const specular: number[][] = Array.from({ length: rows }, () =>
        new Array<number>(cols).fill(0),
    );
    const intensity: number[][] = Array.from({ length: rows }, () =>
        new Array<number>(cols).fill(0),
    );
    const half = normalizeVector([light[0], light[1], light[2] + 1]);
    let current = -1;
    let normal: [number, number, number] = [0, 0, 1];
    let step = 0;

    const sample = (r: number, c: number): number =>
        height[Math.max(0, Math.min(rows - 1, r))]?.[Math.max(0, Math.min(cols - 1, c))] ?? 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const index = r * cols + c;
                let state: EntityState = "idle";
                if (index === current) state = "comparing";
                else if (index < current) state = "sorted";
                entities.push({
                    id: `px-${r}-${c}`,
                    type: "cell",
                    label: index <= current ? (intensity[r]?.[c]?.toFixed(2) ?? "0.00") : ".",
                    value: intensity[r]?.[c] ?? 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c, index },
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
                strength,
                light,
                normal: normal.map(round6),
                normals: normals.map((line2) => line2.map((vector) => vector.map(round6))),
                diffuse: diffuse.map((line2) => line2.map(round6)),
                specular: specular.map((line2) => line2.map(round6)),
                intensity: intensity.map((line2) => line2.map(round6)),
                ...extra,
            },
        };
    };

    yield frame(
        `Shade a ${rows} by ${cols} height field with strength ${strength} and light (${light.join(", ")}).`,
        0,
    );
    yield frame(
        `Light is normalized to (${light.map((value) => value.toFixed(4)).join(", ")}); view is (0, 0, 1).`,
        1,
    );

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const index = r * cols + c;
            current = index;
            yield frame(`Shade pixel (${r}, ${c}).`, 2);

            const dhdu = (sample(r, c + 1) - sample(r, c - 1)) / 2;
            const dhdv = (sample(r + 1, c) - sample(r - 1, c)) / 2;
            yield frame(
                `Central differences: dH/du = ${dhdu.toFixed(6)}, dH/dv = ${dhdv.toFixed(6)}.`,
                2,
                { dhdu, dhdv },
            );

            normal = normalizeVector([-strength * dhdu, -strength * dhdv, 1]);
            normals[r]![c] = normal;
            yield frame(
                `Normal = normalize((${(-strength * dhdu).toFixed(4)}, ${(-strength * dhdv).toFixed(4)}, 1)) = (${normal.map((v) => v.toFixed(4)).join(", ")}).`,
                2,
            );

            const diffuseValue = Math.max(
                0,
                normal[0] * light[0] + normal[1] * light[1] + normal[2] * light[2],
            );
            diffuse[r]![c] = diffuseValue;
            yield frame(`Diffuse = max(0, N · L) = ${diffuseValue.toFixed(6)}.`, 3);

            const specularValue =
                Math.max(0, normal[0] * half[0] + normal[1] * half[1] + normal[2] * half[2]) **
                SHININESS;
            specular[r]![c] = specularValue;
            yield frame(`Specular = max(0, N · H)^${SHININESS} = ${specularValue.toFixed(6)}.`, 4);

            const shaded = Math.min(
                1,
                AMBIENT + DIFFUSE_GAIN * diffuseValue + SPECULAR_GAIN * specularValue,
            );
            intensity[r]![c] = shaded;
            yield frame(
                `Intensity = ${AMBIENT} + ${DIFFUSE_GAIN}·${diffuseValue.toFixed(4)} + ${SPECULAR_GAIN}·${specularValue.toFixed(4)} = ${shaded.toFixed(6)}.`,
                5,
            );
        }
    }

    current = rows * cols;
    yield frame(`Done: the ${rows} by ${cols} shading map is complete.`, 6, {
        meanIntensity: round6(
            intensity.flat().reduce((sum, value) => sum + value, 0) / (rows * cols),
        ),
    });
}

const module: AlgorithmModule = {
    id: "normal-mapping",
    name: "Tangent-Space Normal Mapping",
    category: "computer-graphics",
    complexity: { time: "O(W·H)", space: "O(W·H)" },
    defaultInput: { height: DEFAULT_HEIGHT, ...DEFAULTS },
    visualType: "grid",
    run,
    pseudocode: [
        "input: height field H, bump strength s, light direction L",
        "normalize L; set the view direction V = (0, 0, 1)",
        "for each pixel (r, c);   dhdu <- (H[r, c+1] - H[r, c-1]) / 2; dhdv <- (H[r+1, c] - H[r-1, c]) / 2;   N <- normalize((-s · dhdu, -s · dhdv, 1))",
        "  diffuse <- max(0, N · L)",
        "  specular <- max(0, N · normalize(L + V))^shininess",
        "  intensity <- ambient + kd · diffuse + ks · specular",
        "done: return the normal and shading maps",
    ],
    education: {
        intuition:
            "A brick wall is mostly flat geometry with a bumpy surface, and the bumps matter only through the direction they tilt the surface toward. The height field's slope at a pixel is exactly that tilt: differentiate left-to-right and top-to-bottom, negate so a rising height tips the normal away from the rise, and keep the third component at one so the normal stays mostly outward. Once the normal is perturbed, ordinary lighting formulas do the rest, and the surface looks detailed without any extra triangles.",
        invariants: [
            "Every shading normal is a unit vector with a positive z component.",
            "A constant height field yields the flat normal (0, 0, 1).",
            "A linear ramp yields a constant normal, since its slope does not change.",
            "The diffuse and specular terms are nonnegative, so intensity is at least the ambient term.",
        ],
        correctness:
            "For a surface z = H(u, v), the tangent vectors are (1, 0, dH/du) and (0, 1, dH/dv), and their cross product is (-dH/du, -dH/dv, 1), which is exactly the normal the algorithm builds before scaling and normalizing. Central differences estimate the partial derivatives to second order, and clamping at the border treats the field as constant outside, so the estimate is exact for planes and ramps. Normalizing preserves direction, and the Lambert and Blinn-Phong terms are the standard clamped dot products, so the shaded intensity equals the direct evaluation of the lighting model at every pixel.",
        complexityRationale:
            "Each pixel reads four neighbors, forms a normal, and evaluates two dot products, all constant work, so the total is linear in the pixel count. The normal, diffuse, specular, and intensity maps each hold one entry per pixel, giving O(W·H) space.",
        uses: [
            "Adding surface detail in real-time rendering without extra geometry",
            "Bump and detail shading in offline renderers",
            "Photometric stereo, where normals are recovered from shading",
            "Teaching the tangent-space frame used by game engines",
        ],
        references: [
            "J. F. Blinn, Simulation of Wrinkled Surfaces, SIGGRAPH 1978",
            "M. Kilgard, A Practical and Robust Bump-Mapping Technique for Today's GPUs, NVIDIA technical report, 2000",
            "T. Akenine-Moller, E. Haines, N. Hoffman, Real-Time Rendering, chapter on normal mapping",
        ],
        workedExample:
            "On the flat border of the default field both differences are zero, so the normal is (0, 0, 1) and the intensity is ambient plus the light's z component. At the center of the bump the height rises in every direction, so the normal tilts outward and the diffuse term drops, which is why the peak shades darker than its slope.",
    },
};

export default module;
