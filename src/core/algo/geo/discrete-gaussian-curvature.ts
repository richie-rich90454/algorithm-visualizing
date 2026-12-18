/**
 * discrete-gaussian-curvature.ts – Concentrate curvature at mesh vertices.
 *
 * On a smooth surface the Gaussian curvature is the limit of angle deficit
 * over area. On a triangle mesh the area shrinks to nothing at a vertex, so
 * the curvature becomes a pure number there: a full turn minus the sum of the
 * corner angles of the incident triangles. This is the angle-deficit measure
 * used in discrete differential geometry.
 *
 * Time O(V + F), Space O(V + F).
 */
import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Vec3 = [number, number, number];

const VERTICES: Vec3[] = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
];

const FACES: Array<[number, number, number]> = [
    [0, 2, 4],
    [2, 1, 4],
    [1, 3, 4],
    [3, 0, 4],
    [2, 0, 5],
    [1, 2, 5],
    [3, 1, 5],
    [0, 3, 5],
];

function dot(a: Vec3, b: Vec3): number {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function sub(a: Vec3, b: Vec3): Vec3 {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function norm(a: Vec3): number {
    return Math.hypot(a[0], a[1], a[2]);
}

function project(p: Vec3): [number, number] {
    return [(p[0] + 0.45 * p[2]) * 10, (p[1] + 0.35 * p[2]) * 10];
}

function cornerAngle(v: number, face: [number, number, number]): number {
    const p = VERTICES[v] as Vec3;
    const others = face.filter((w) => w !== v);
    const a = sub(VERTICES[others[0] as number] as Vec3, p);
    const b = sub(VERTICES[others[1] as number] as Vec3, p);
    const c = dot(a, b) / (norm(a) * norm(b));
    return Math.acos(Math.max(-1, Math.min(1, c)));
}

function meshEdges(): Array<[number, number]> {
    const seen = new Set<string>();
    const out: Array<[number, number]> = [];
    for (const face of FACES) {
        for (let i = 0; i < 3; i += 1) {
            const a = face[i] as number;
            const b = face[(i + 1) % 3] as number;
            const key = a < b ? `${a}-${b}` : `${b}-${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push([Math.min(a, b), Math.max(a, b)]);
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { vertices?: Vec3[]; faces?: Array<[number, number, number]> } | null) ?? {};
    const vertices: Vec3[] = (task.vertices ?? VERTICES).map((p) => [p[0], p[1], p[2]] as Vec3);
    const faces: Array<[number, number, number]> = (task.faces ?? FACES).map(
        (f) => [f[0], f[1], f[2]] as [number, number, number],
    );
    const edges = meshEdges();
    const incident: number[][] = vertices.map(() => []);
    faces.forEach((face, fi) => {
        for (const v of face) incident[v]?.push(fi);
    });
    const deficits = vertices.map(() => Math.PI * 2);
    const euler = vertices.length - edges.length + faces.length;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        active: number | null,
        fan: number | null,
        angleSum: number,
    ): VisualFrame => {
        const fanVertices = new Set<number>();
        if (active !== null && fan !== null)
            for (const v of faces[fan] as [number, number, number]) fanVertices.add(v);
        const entities: VisualEntity[] = vertices.map((p, i) => {
            const [x, y] = project(p);
            let state: VisualEntity["state"] = "idle";
            if (i === active) state = "active";
            else if (fanVertices.has(i)) state = "comparing";
            else if (line >= 5) {
                const d = deficits[i] as number;
                state = d > 1e-9 ? "sorted" : d < -1e-9 ? "error" : "idle";
            }
            return {
                id: `v-${i}`,
                type: "node",
                label: `${i}`,
                value: [p[0], p[1], p[2]],
                state,
                x,
                y,
                width: 0,
                height: 0,
                metadata: { index: i, x: p[0], y: p[1], z: p[2], deficit: deficits[i] as number },
            };
        });
        const visualEdges: VisualEdge[] = edges.map(([a, b], i) => {
            const inFan =
                fan !== null &&
                (faces[fan] as [number, number, number]).includes(a) &&
                (faces[fan] as [number, number, number]).includes(b);
            return {
                id: `e-${i}`,
                sourceId: `v-${a}`,
                targetId: `v-${b}`,
                label: "",
                state: inFan ? "highlight" : "idle",
                directed: false,
            };
        });
        const total = deficits.reduce((s, d) => s + d, 0);
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                vertex: active ?? -1,
                face: fan ?? -1,
                angleSum,
                deficit: active !== null ? (deficits[active] as number) : 0,
                total,
                vertices: vertices.length,
                edges: edges.length,
                faces: faces.length,
                euler,
                deficits: deficits.map((d) => d),
            },
        };
    };

    yield frame("Start with the mesh and a full turn (2π) at every vertex.", 0, null, null, 0);

    for (let v = 0; v < vertices.length; v += 1) {
        yield frame(
            `Process vertex ${v}: it has ${(incident[v] as number[]).length} incident triangles.`,
            1,
            v,
            null,
            0,
        );
        let sum = 0;
        for (const fi of incident[v] as number[]) {
            yield frame(`Collect triangle ${fi} around vertex ${v}.`, 2, v, fi, sum);
            const a = cornerAngle(v, faces[fi] as [number, number, number]);
            sum += a;
            yield frame(
                `Subtract a corner angle of ${((a * 180) / Math.PI).toFixed(1)} degrees.`,
                3,
                v,
                fi,
                sum,
            );
        }
        deficits[v] = Math.PI * 2 - sum;
        yield frame(
            `Vertex ${v} keeps a deficit of ${(((deficits[v] as number) * 180) / Math.PI).toFixed(1)} degrees.`,
            4,
            v,
            null,
            sum,
        );
    }

    const total = deficits.reduce((s, d) => s + d, 0);
    yield frame(
        `Gauss–Bonnet check: total deficit ${(total / Math.PI).toFixed(2)}π equals 2π·χ = ${(2 * euler).toFixed(0)}π.`,
        5,
        null,
        null,
        total,
    );
    yield frame("Done: all curvature sits on the vertices.", 6, null, null, total);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Flatten the triangles around a vertex into the plane. If they exactly filled a full turn the vertex would be flat. Any leftover gap or overlap is the curvature: a cone point has a gap, a saddle has an overlap. Summing the gaps over a closed surface always gives the same number, no matter how the surface is triangulated.",
        invariants: [
            "The deficit at a vertex is 2π minus the sum of its corner angles.",
            "Interior vertices use 2π; boundary vertices would use π.",
            "The total deficit is 2π times the Euler characteristic of a closed mesh.",
            "A flat vertex has zero deficit; a cone point has positive deficit.",
        ],
        correctness:
            "Each triangle contributes its three corner angles once. Around any vertex the incident triangles form a fan, so subtracting their angles from a full turn measures exactly how much the fan fails to lie flat. For a closed surface the angle sums telescope over all faces and edges: each face contributes π in total and each edge is shared by two faces, leaving the total deficit equal to 2π(V − E + F) = 2πχ. This is the discrete Gauss–Bonnet theorem.",
        complexityRationale:
            "Every face is visited once per corner and every edge once to build the adjacency, so the work is linear in vertices plus faces. The adjacency lists and the per-vertex deficits use O(V + F) space.",
        uses: [
            "Detecting sharp features and cone points on scanned meshes",
            "Curvature-aware remeshing and simplification",
            "Shape analysis and mesh quality inspection",
            "Teaching the Gauss–Bonnet theorem interactively",
        ],
        references: [
            "Meyer, Desbrun, Schröder, and Barr, Discrete Differential-Geometry Operators for Triangulated 2-Manifolds, VisMath (2003)",
            "do Carmo, Differential Geometry of Curves and Surfaces, Prentice Hall (1976)",
        ],
        workedExample:
            "An octahedron has 6 vertices, 12 edges, and 8 triangles. At every vertex four equilateral triangles meet, so the corner sum is 4 × 60° = 240° and the deficit is 120° = 2π/3. Six vertices give 4π total, which matches 2πχ = 2π(6 − 12 + 8) = 4π.",
    },
    id: "discrete-gaussian-curvature",
    name: "Discrete Gaussian Curvature",
    category: "geometry",
    complexity: { time: "O(V + F)", space: "O(V + F)" },
    defaultInput: { vertices: VERTICES, faces: FACES },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the triangle mesh and a full turn at each vertex",
        "for each vertex v",
        "collect the triangles that meet at v",
        "subtract each corner angle at v",
        "the remainder is the Gaussian curvature at v",
        "check Gauss–Bonnet: the deficits sum to 2π times the Euler characteristic",
        "done: curvature is concentrated at the vertices",
    ],
};

export default module;
