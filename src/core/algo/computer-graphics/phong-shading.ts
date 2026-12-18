/**
 * phong-shading.ts – Per-Fragment Phong Shading
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Shade a sphere one pixel at a time. For every pixel inside the silhouette we
 * rebuild the surface normal from the sphere equation, normalize it, and
 * evaluate the classic Phong lighting model:
 *
 *   N    = normalize(x, y, sqrt(1 - x² - y²))
 *   I    = ka + kd·max(N·L, 0) + ks·max((2(N·L)N - L)·V, 0)^p
 *
 * The diffuse term depends only on the angle to the light; the specular term
 * peaks where the reflected light points at the viewer. Because the normal is
 * recomputed per pixel, the highlight is smooth instead of faceted.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H) – one lighting evaluation per covered pixel
 *   Space: O(W · H) for the intensity image
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell is one pixel; its label is the shaded intensity 0.00–1.00.
 *   - The row being shaded is BLUE (comparing).
 *   - Finished pixels are GREEN (sorted) once their row is stored.
 *   - Pixels outside the sphere stay GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every intensity lies in [0, 1].
 *   - Increasing N·L never decreases the diffuse term; the highlight sits
 *     where the reflected direction aligns with the view.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface PhongInput {
    size?: number;
    light?: [number, number, number];
}

interface Shading {
    normal: [number, number, number];
    diffuse: number;
    specular: number;
    intensity: number;
}

function dot(a: [number, number, number], b: [number, number, number]): number {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalize(v: [number, number, number]): [number, number, number] {
    const length = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
}

function shade(normal: [number, number, number], light: [number, number, number]): Shading {
    const n = normalize(normal);
    const view: [number, number, number] = [0, 0, 1];
    const nl = Math.max(dot(n, light), 0);
    const diffuse = 0.7 * nl;
    const reflected: [number, number, number] = [
        2 * nl * n[0] - light[0],
        2 * nl * n[1] - light[1],
        2 * nl * n[2] - light[2],
    ];
    const specular = 0.5 * Math.pow(Math.max(dot(reflected, view), 0), 32);
    const intensity = Math.min(1, Math.max(0, 0.1 + diffuse + specular));
    return { normal: n, diffuse, specular, intensity };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PhongInput | null) ?? {};
    const size = Math.max(2, Math.min(32, Math.floor(task.size ?? 8)));
    const lightInput =
        Array.isArray(task.light) && task.light.length === 3 ? task.light : [-0.5, 0.6, 0.8];
    const light = normalize(
        lightInput.map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0)) as [
            number,
            number,
            number,
        ],
    );
    const rows = size;
    const cols = size;
    const intensity: Array<Array<number | null>> = Array.from({ length: rows }, () =>
        new Array<number | null>(cols).fill(null),
    );
    let step = 0;

    const makeCells = (states: Map<string, EntityState>): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const value = intensity[row]?.[col] ?? null;
                cells.push({
                    id: `px-${row}-${col}`,
                    type: "cell",
                    label: value === null ? "." : value.toFixed(2),
                    value: value ?? 0,
                    state: states.get(`${row},${col}`) ?? (value === null ? "unvisited" : "sorted"),
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
                });
            }
        }
        return cells;
    };

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows,
            cols,
            light,
            intensity: intensity.map((line) =>
                line.map((v) => (v === null ? null : Number(v.toFixed(6)))),
            ),
            ...meta,
        },
    });

    yield emit(
        "Set the light direction, the view vector, and the material coefficients.",
        0,
        new Map(),
        {
            ambient: 0.1,
            diffuse: 0.7,
            specular: 0.5,
            shininess: 32,
        },
    );

    for (let row = 0; row < rows; row += 1) {
        const shading: Array<Shading | null> = [];
        let covered = 0;
        for (let col = 0; col < cols; col += 1) {
            const x = ((col + 0.5) / cols) * 2 - 1;
            const y = 1 - ((row + 0.5) / rows) * 2;
            const r2 = x * x + y * y;
            if (r2 > 1) {
                shading.push(null);
                continue;
            }
            covered += 1;
            shading.push(shade([x, y, Math.sqrt(1 - r2)] as [number, number, number], light));
        }
        if (covered === 0) continue;

        const rowStates = new Map<string, EntityState>();
        for (let col = 0; col < cols; col += 1) {
            if (shading[col]) rowStates.set(`${row},${col}`, "comparing");
        }

        yield emit(`Row ${row}: shade its ${covered} surface pixels.`, 1, rowStates, { row });
        yield emit(
            `Rebuild and normalize the sphere normal at each pixel of row ${row}.`,
            2,
            rowStates,
            { row, normals: shading.filter(Boolean).length },
        );

        const diffuse = shading
            .filter(Boolean)
            .map((s) => Number((s as Shading).diffuse.toFixed(4)));
        yield emit(
            `Diffuse = kd · max(N·L, 0) on row ${row}: [${diffuse.join(", ")}].`,
            3,
            rowStates,
            { row, diffuse },
        );

        const specular = shading
            .filter(Boolean)
            .map((s) => Number((s as Shading).specular.toFixed(4)));
        yield emit(
            `Specular = ks · max(R·V, 0)^32 on row ${row}: [${specular.join(", ")}].`,
            3,
            rowStates,
            { row, specular },
        );

        const sums = shading
            .filter(Boolean)
            .map((s) => Number((s as Shading).intensity.toFixed(4)));
        yield emit(
            `Ambient + diffuse + specular on row ${row}: [${sums.join(", ")}].`,
            4,
            rowStates,
            { row, sums },
        );

        for (let col = 0; col < cols; col += 1) {
            const s = shading[col];
            if (s) intensity[row]![col] = s.intensity;
        }
        yield emit(
            `Clamp to [0, 1] and store row ${row}.`,
            4,
            new Map(
                Array.from({ length: cols }, (_, col) => [
                    `${row},${col}`,
                    "sorted" as EntityState,
                ]),
            ),
            { row },
        );
    }

    const total = intensity.reduce((sum, line) => sum + line.filter((v) => v !== null).length, 0);
    yield emit(`Shading complete – ${total} pixels on the sphere.`, 5, new Map(), { total });
}

const module: AlgorithmModule = {
    id: "phong-shading",
    name: "Phong Shading",
    category: "computer-graphics",
    complexity: { time: "O(W·H)", space: "O(W·H)" },
    defaultInput: { size: 8, light: [-0.5, 0.6, 0.8] },
    visualType: "grid",
    run,
    pseudocode: [
        "set the light, view, and material parameters",
        "for each pixel covering the surface",
        "interpolate and normalize the surface normal",
        "compute the diffuse term from N dot L and the specular term from R dot V",
        "sum ambient, diffuse, and specular; clamp the intensity and store it",
        "return the shaded image",
    ],
    education: {
        intuition:
            "Phong shading treats every pixel as its own surface point. Instead of interpolating colors, it interpolates normals and runs the lighting equation afresh, so highlights and silhouettes stay smooth even on coarse geometry. The equation splits light into a constant ambient term, a diffuse term that follows the cosine law, and a specular term that concentrates near the mirror direction.",
        invariants: [
            "The normal is a unit vector for every shaded pixel.",
            "The diffuse term is zero when the surface faces away from the light.",
            "The final intensity is clamped into [0, 1].",
        ],
        correctness:
            "For a point (x, y) inside the unit disc, (x, y, sqrt(1 - x² - y²)) is exactly the unit normal of the unit sphere, so the reconstructed normal matches the surface. The diffuse term is kd·max(cos θ, 0) by the definition of the dot product, and the reflected vector R = 2(N·L)N - L is the mirror of L about N. Evaluating R·V and raising it to the shininess exponent is the Phong specular lobe. Summing and clamping yields the displayed color.",
        complexityRationale:
            "Each pixel inside the silhouette performs a constant number of vector operations, so the cost is linear in the number of covered pixels, at most W·H. The intensity image is the only state kept, also W·H.",
        uses: [
            "Rasterizers and game engines (per-pixel lighting)",
            "3D modeling viewports",
            "Shader education and lighting comparisons",
        ],
        references: [
            "Phong, 'Illumination for Computer Generated Pictures', Communications of the ACM, 1975",
            "Akenine-Möller, Haines, and Hoffman, Real-Time Rendering",
            "Foley, van Dam, Feiner, and Hughes, Computer Graphics: Principles and Practice",
        ],
        workedExample:
            "At the sphere center the normal is (0, 0, 1) and the light is roughly (−0.45, 0.54, 0.71). N·L = 0.71, so diffuse = 0.7·0.71 = 0.50; R·V = 2·0.71·1 − 0.71 = 0.71, so specular = 0.5·0.71³² ≈ 0.0000. The intensity is 0.1 + 0.50 ≈ 0.60. Near the highlight the reflected vector points at the viewer and the specular term rises sharply.",
    },
};

export default module;
