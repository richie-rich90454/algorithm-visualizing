/**
 * gouraud-shading.ts - Gouraud Shading
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Assign an intensity to each vertex of a triangle and let the rasterizer
 * interpolate it across the interior. For a pixel center p the barycentric
 * weights (wA, wB, wC) express p as wA·A + wB·B + wC·C with the weights
 * summing to one, so the shaded value is wA·IA + wB·IB + wC·IC. The result is a
 * smooth gradient that hits the vertex intensities exactly at the corners,
 * unlike flat shading which paints the whole triangle one color.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H) - one barycentric evaluation per pixel
 *   Space: O(W · H) for the framebuffer
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell is one pixel; its label is the shaded intensity 0.00-1.00.
 *   - Pixels shaded on the current row are YELLOW (comparing).
 *   - Finished pixels are GREEN (sorted); pixels outside the triangle stay GRAY.
 *   - meta carries the vertices, the signed area, the weights, and the shades.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Vertex {
    x: number;
    y: number;
    intensity: number;
}

interface Task {
    size: number;
    vertices: [Vertex, Vertex, Vertex];
}

const DEFAULT_TASK: Task = {
    size: 9,
    vertices: [
        { x: 1, y: 1, intensity: 0.1 },
        { x: 7.5, y: 2, intensity: 0.9 },
        { x: 3, y: 7.5, intensity: 0.5 },
    ],
};

function normalize(input: unknown): Task {
    const task = (input as { size?: unknown; vertices?: unknown } | null) ?? {};
    const size = Math.max(4, Math.min(16, Math.trunc(Number(task.size) || DEFAULT_TASK.size)));
    const raw = Array.isArray(task.vertices) ? task.vertices : null;
    if (!raw || raw.length !== 3) {
        return { size, vertices: DEFAULT_TASK.vertices.map((vertex) => ({ ...vertex })) as [Vertex, Vertex, Vertex] };
    }
    const vertices = raw.map((entry, index) => {
        const vertex = (entry ?? {}) as Partial<Vertex>;
        const fallback = DEFAULT_TASK.vertices[index] as Vertex;
        const num = (value: unknown, alt: number): number =>
            typeof value === "number" && Number.isFinite(value) ? value : alt;
        return {
            x: num(vertex.x, fallback.x),
            y: num(vertex.y, fallback.y),
            intensity: Math.min(1, Math.max(0, num(vertex.intensity, fallback.intensity))),
        };
    }) as [Vertex, Vertex, Vertex];
    return { size, vertices };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { size, vertices } = normalize(input);
    const [a, b, c] = vertices;
    const area = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
    const framebuffer: Array<Array<number | null>> = Array.from({ length: size }, () =>
        new Array<number | null>(size).fill(null),
    );
    let activeRow = -1;
    let stepNumber = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < size; row += 1) {
            for (let col = 0; col < size; col += 1) {
                const value = framebuffer[row]?.[col] ?? null;
                let state: EntityState = value === null ? "unvisited" : "sorted";
                if (row === activeRow && value !== null) {
                    state = "comparing";
                }
                entities.push({
                    id: `px-${row}-${col}`,
                    type: "cell" as const,
                    label: value === null ? "." : value.toFixed(2),
                    value: value ?? 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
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
                rows: size,
                cols: size,
                vertices: vertices.map((vertex) => `${vertex.x},${vertex.y}:${vertex.intensity}`),
                area: Number(area.toFixed(6)),
                framebuffer: framebuffer.map((line) => line.map((v) => (v === null ? null : Number(v.toFixed(6))))),
                ...extra,
            },
        };
    };

    yield frame("Read the three vertex intensities and their screen positions.", 0, {
        intensities: [a.intensity, b.intensity, c.intensity],
    });
    yield frame(`Signed area of the triangle is ${area.toFixed(3)}.`, 1, { area: Number(area.toFixed(6)) });

    if (Math.abs(area) < 1e-12) {
        yield frame("The triangle is degenerate, so there is nothing to shade.", 7, { shaded: 0 });
        return;
    }

    let shaded = 0;
    for (let row = 0; row < size; row += 1) {
        activeRow = row;
        const y = row + 0.5;
        const weights: number[][] = [];
        const shades: number[] = [];
        const cols: number[] = [];
        for (let col = 0; col < size; col += 1) {
            const x = col + 0.5;
            const wA = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / area;
            const wB = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / area;
            const wC = 1 - wA - wB;
            if (wA < -1e-9 || wB < -1e-9 || wC < -1e-9) {
                continue;
            }
            weights.push([wA, wB, wC]);
            shades.push(wA * a.intensity + wB * b.intensity + wC * c.intensity);
            cols.push(col);
        }
        if (cols.length === 0) {
            continue;
        }

        yield frame(`Row ${row}: ${cols.length} pixel(s) inside the triangle.`, 2, { row, cols });
        yield frame(
            `Barycentric weights on row ${row}: ${weights.map((w) => `(${w.map((v) => v.toFixed(3)).join(", ")})`).join(" ")}.`,
            3,
            { row, weights: weights.map((w) => [...w]) },
        );
        yield frame(
            `Normalize so each triple sums to one: ${weights.map((w) => w.reduce((s, v) => s + v, 0).toFixed(6)).join(", ")}.`,
            4,
            { row, sums: weights.map((w) => Number(w.reduce((s, v) => s + v, 0).toFixed(6))) },
        );
        yield frame(
            `Shade = wA·${a.intensity} + wB·${b.intensity} + wC·${c.intensity}: ${shades.map((v) => v.toFixed(3)).join(", ")}.`,
            5,
            { row, shades: shades.map((v) => Number(v.toFixed(6))) },
        );
        cols.forEach((col, at) => {
            framebuffer[row]![col] = Math.min(1, Math.max(0, shades[at] as number));
        });
        shaded += cols.length;
        yield frame(`Store row ${row} in the framebuffer.`, 6, { row, stored: cols.length });
    }

    activeRow = -1;
    yield frame(`Done: ${shaded} pixel(s) shaded by interpolating the vertex intensities.`, 7, { shaded });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Flat shading gives a whole triangle one color, which makes curved surfaces look faceted. Gouraud shading instead colors the corners and blends those colors across the face. Because the blend is a barycentric combination, it is linear along every edge and across the interior, so neighboring triangles that share vertices agree on the shared edge and the surface looks smooth.",
        invariants: [
            "The barycentric weights of an interior pixel are nonnegative and sum to one.",
            "The shaded value is a convex combination of the three vertex intensities.",
            "A pixel on an edge uses only the two incident vertices (the third weight is zero).",
            "A constant-intensity triangle shades to that constant everywhere.",
        ],
        correctness:
            "Barycentric coordinates are the unique solution of p = wA·A + wB·B + wC·C with wA + wB + wC = 1, obtained by Cramer's rule with the signed area as determinant. Since the weights are affine functions of p, the interpolated intensity wA·IA + wB·IB + wC·IC is affine too, matches the vertex value at each corner, and varies linearly along each edge. Inside the triangle all weights are nonnegative, so the result lies between the smallest and largest vertex intensity.",
        complexityRationale:
            "Every pixel of the W by H framebuffer is tested once with a constant number of arithmetic operations, so the time is O(W·H). The framebuffer itself is the only retained state, giving O(W·H) space.",
        uses: [
            "Smooth shading in rasterizers and older game engines",
            "Coloring finite-element meshes from vertex data",
            "Terrain and height-field tinting",
            "Teaching barycentric interpolation",
        ],
        references: [
            "H. Gouraud, 'Continuous Shading of Curved Surfaces', IEEE Transactions on Computers, 1971",
            "T. Akenine-Möller, E. Haines, N. Hoffman, Real-Time Rendering, Chapter 3",
            "Foley, van Dam, Feiner, Hughes, Computer Graphics: Principles and Practice",
        ],
        workedExample:
            "For vertices A(1, 1) with 0.1, B(7.5, 2) with 0.9, and C(3, 7.5) with 0.5, the signed area is about 31.25. A pixel at (3.5, 3.5) has weights roughly (0.5, 0.34, 0.16), so its shade is 0.5·0.1 + 0.34·0.9 + 0.16·0.5 ≈ 0.44, a blend pulled toward B's bright corner.",
    },
    id: "gouraud-shading",
    name: "Gouraud Shading",
    category: "computer-graphics",
    complexity: { time: "O(W·H)", space: "O(W·H)" },
    defaultInput: { size: DEFAULT_TASK.size, vertices: DEFAULT_TASK.vertices.map((v) => ({ ...v })) },
    visualType: "grid",
    run,
    pseudocode: [
        "read triangle vertices A, B, C with intensities IA, IB, IC",
        "compute the signed area of the triangle",
        "for each pixel center p inside the triangle",
        "compute barycentric weights wA, wB, wC",
        "normalize the weights so they sum to one",
        "shade(p) <- wA·IA + wB·IB + wC·IC",
        "store shade(p) in the framebuffer",
        "done: return the interpolated triangle",
    ],
};

export default module;
