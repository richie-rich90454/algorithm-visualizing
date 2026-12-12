/**
 * arap-deformation.ts – As-rigid-as-possible mesh deformation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Move a few handle vertices of a triangle mesh and let the rest follow, but
 * penalize stretching and shearing so each triangle prefers a pure rotation.
 * The energy is
 *
 *   E(V') = Σ_t Σ_(i,j)∈t w · | (v'_i - v'_j) - R_t (v_i - v_j) |²
 *
 * where R_t is the best rotation for triangle t. It is minimized by
 * alternating two steps:
 *
 *   local:  R_t = polar rotation of Σ w (v'_i - v'_j)(v_i - v_j)ᵀ
 *   global: solve a sparse least-squares system for the free vertices,
 *           with handles fixed to their targets.
 *
 * In 2D the optimal rotation angle is atan2(M21 - M12, M11 + M22).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · (triangles + sweeps · vertices))
 *   Space: O(vertices + triangles)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are nodes, mesh edges are edges.
 *   - Handle vertices are HIGHLIGHT, the deformed mesh is the path state.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Handle vertices stay exactly at their targets.
 *   - A rigid target motion has zero energy, so the whole mesh moves rigidly.
 *   - The energy never increases along the local-global iterations.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];
type Tri = [number, number, number];

interface ArapInput {
    vertices?: Pt[];
    triangles?: Tri[];
    handles?: number[];
    targets?: Pt[];
    iterations?: number;
}

const DEFAULT_VERTICES: Pt[] = [];
for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
        DEFAULT_VERTICES.push([c, r]);
    }
}
const DEFAULT_TRIANGLES: Tri[] = [];
for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
        const a = r * 4 + c;
        const b = a + 1;
        const d = a + 4;
        const e = d + 1;
        DEFAULT_TRIANGLES.push([a, b, e], [a, e, d]);
    }
}
const DEFAULT_HANDLES = [0, 4, 8, 12, 3, 7, 11, 15];
const DEFAULT_TARGETS: Pt[] = DEFAULT_HANDLES.map((index) => {
    const v = DEFAULT_VERTICES[index] ?? [0, 0];
    // Left column stays, right column lifts up.
    return v[0] === 0 ? [v[0]!, v[1]!] : [v[0]!, v[1]! + 2];
});

/** The ARAP generator. Input: `{ vertices, triangles, handles, targets, iterations }`. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ArapInput | null) ?? {};
    const vertices: Pt[] = task.vertices ?? DEFAULT_VERTICES;
    const triangles: Tri[] = task.triangles ?? DEFAULT_TRIANGLES;
    const handles: number[] = task.handles ?? DEFAULT_HANDLES;
    const targets: Pt[] = task.targets ?? DEFAULT_TARGETS;
    const iterations = Math.max(1, Math.min(60, Math.floor(task.iterations ?? 18)));
    const sweeps = 25;
    const n = vertices.length;
    const handleSet = new Set(handles);
    const targetOf = new Map<number, Pt>();
    handles.forEach((h, k) => targetOf.set(h, targets[k] ?? vertices[h] ?? [0, 0]));

    // Edge incidence: vertex -> list of (neighbor, triangle, weight).
    const incident: Array<Array<[number, number, number]>> = Array.from(
        { length: n },
        () => [],
    );
    const edgeKeys = new Set<string>();
    const meshEdges: Array<[number, number]> = [];
    triangles.forEach((tri, t) => {
        for (let k = 0; k < 3; k += 1) {
            const i = tri[k]!;
            const j = tri[(k + 1) % 3]!;
            incident[i]!.push([j, t, 1]);
            incident[j]!.push([i, t, 1]);
            const key = i < j ? `${i}-${j}` : `${j}-${i}`;
            if (!edgeKeys.has(key)) {
                edgeKeys.add(key);
                meshEdges.push([i, j]);
            }
        }
    });

    const current: Pt[] = vertices.map((v) => [v[0]!, v[1]!]);
    for (const [h, p] of targetOf) current[h] = [p[0], p[1]];
    const rotations: number[] = new Array(triangles.length).fill(0);
    let step = 0;
    const scale = 50;

    const entities: VisualEntity[] = vertices.map(([x, y], index) => ({
        id: `v-${index}`,
        type: "node",
        label: String(index),
        value: [x, y],
        state: handleSet.has(index) ? "highlight" : "unvisited",
        x: x * scale,
        y: -y * scale,
        width: 0,
        height: 0,
        metadata: { index, x, y, handle: handleSet.has(index) },
    }));
    const edges: VisualEdge[] = meshEdges.map(([i, j], index) => ({
        id: `e-${index}`,
        sourceId: `v-${i}`,
        targetId: `v-${j}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const energy = (): number => {
        let total = 0;
        triangles.forEach((tri, t) => {
            const cos = Math.cos(rotations[t] ?? 0);
            const sin = Math.sin(rotations[t] ?? 0);
            for (let k = 0; k < 3; k += 1) {
                const i = tri[k]!;
                const j = tri[(k + 1) % 3]!;
                const ex = (vertices[i]?.[0] ?? 0) - (vertices[j]?.[0] ?? 0);
                const ey = (vertices[i]?.[1] ?? 0) - (vertices[j]?.[1] ?? 0);
                const rx = cos * ex - sin * ey;
                const ry = sin * ex + cos * ey;
                const px = (current[i]?.[0] ?? 0) - (current[j]?.[0] ?? 0);
                const py = (current[i]?.[1] ?? 0) - (current[j]?.[1] ?? 0);
                total += (px - rx) ** 2 + (py - ry) ** 2;
            }
        });
        return total;
    };

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | number[] | string>,
        deformed = true,
    ) => ({
        stepNumber: step,
        entities: entities.map((entity, index): VisualEntity => {
            const p = current[index] ?? [0, 0];
            return {
                ...entity,
                value: [p[0], p[1]],
                x: p[0] * scale,
                y: -p[1] * scale,
                state: handleSet.has(index)
                    ? "highlight"
                    : deformed
                      ? "path"
                      : "unvisited",
                metadata: {
                    index,
                    x: p[0],
                    y: p[1],
                    handle: handleSet.has(index),
                },
            };
        }),
        edges: edges.map((edge): VisualEdge => ({
            ...edge,
            state: deformed ? "path" : "idle",
        })),
        description,
        codeLineNumber,
        layout: "point" as const,
        meta,
    });

    yield snapshot(
        `ARAP on ${n} vertices and ${triangles.length} triangles with ${handles.length} handles.`,
        0,
        { vertices: n, triangles: triangles.length, handles: handles.length },
        false,
    );
    step += 1;

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        for (const [h, p] of targetOf) current[h] = [p[0], p[1]];
        yield snapshot(`Iteration ${iteration}: pin the ${handles.length} handles to their targets.`, 1, {
            iteration,
            handles: handles.length,
        });
        step += 1;

        // Local step: best rotation per triangle.
        triangles.forEach((tri, t) => {
            let m11 = 0;
            let m12 = 0;
            let m21 = 0;
            let m22 = 0;
            for (let k = 0; k < 3; k += 1) {
                const i = tri[k]!;
                const j = tri[(k + 1) % 3]!;
                const ex = (vertices[i]?.[0] ?? 0) - (vertices[j]?.[0] ?? 0);
                const ey = (vertices[i]?.[1] ?? 0) - (vertices[j]?.[1] ?? 0);
                const px = (current[i]?.[0] ?? 0) - (current[j]?.[0] ?? 0);
                const py = (current[i]?.[1] ?? 0) - (current[j]?.[1] ?? 0);
                m11 += px * ex;
                m12 += px * ey;
                m21 += py * ex;
                m22 += py * ey;
            }
            rotations[t] = Math.atan2(m21 - m12, m11 + m22);
        });
        yield snapshot(
            `Fit one rotation per triangle: R_t from the edge covariance.`,
            2,
            { iteration, rotations },
        );
        step += 1;
        yield snapshot(
            `Triangle 0 angle θ = atan2(M21 − M12, M11 + M22) = ${(rotations[0] ?? 0).toFixed(4)}.`,
            3,
            { iteration, angle: rotations[0] ?? 0 },
        );
        step += 1;

        // Global step: Gauss-Seidel sweeps over free vertices.
        for (let sweep = 0; sweep < sweeps; sweep += 1) {
            for (let i = 0; i < n; i += 1) {
                if (handleSet.has(i)) continue;
                let sx = 0;
                let sy = 0;
                let sw = 0;
                for (const [j, t, w] of incident[i]!) {
                    const cos = Math.cos(rotations[t] ?? 0);
                    const sin = Math.sin(rotations[t] ?? 0);
                    const ex = (vertices[i]?.[0] ?? 0) - (vertices[j]?.[0] ?? 0);
                    const ey = (vertices[i]?.[1] ?? 0) - (vertices[j]?.[1] ?? 0);
                    const rx = cos * ex - sin * ey;
                    const ry = sin * ex + cos * ey;
                    sx += w * ((current[j]?.[0] ?? 0) + rx);
                    sy += w * ((current[j]?.[1] ?? 0) + ry);
                    sw += w;
                }
                if (sw > 0) {
                    current[i] = [sx / sw, sy / sw];
                }
            }
        }
        yield snapshot(
            `Global step: rebuild free vertices from neighbors plus R_t times the rest shape.`,
            4,
            { iteration },
        );
        step += 1;
        yield snapshot(`Gauss-Seidel sweeps: ${sweeps} passes over the free vertices.`, 5, {
            iteration,
            sweeps,
        });
        step += 1;
        const e = energy();
        yield snapshot(`Energy after iteration ${iteration}: ${e.toFixed(6)}.`, 6, {
            iteration,
            energy: e,
        });
        step += 1;
    }

    const finalEnergy = energy();
    yield snapshot(
        `Done: handles followed their targets while the mesh stayed as rigid as possible (energy ${finalEnergy.toFixed(6)}).`,
        7,
        { energy: finalEnergy, vertices: current.flat() },
    );
}

/** The ARAP deformation module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When you drag part of a mesh, you want the rest to follow without crumpling. ARAP asks each triangle to move like a rigid piece – rotated but not stretched – and measures the mismatch. Alternating between fitting a rotation per triangle and solving for the vertex positions that best match those rotations drives the mismatch down.",
        invariants: [
            "Handle vertices always equal their target positions.",
            "Each local rotation R_t is orthogonal, so it can only rotate a triangle's rest edge.",
            "The local step can only decrease the energy for fixed positions, and the global step can only decrease it for fixed rotations.",
        ],
        correctness:
            "For fixed positions, minimizing over R_t is the orthogonal Procrustes problem; in 2D its solution is the angle atan2(M21 - M12, M11 + M22), attained at a rotation. For fixed rotations, the energy is a quadratic in the free vertex positions, and setting its gradient to zero gives the weighted average update used by Gauss-Seidel. Each step therefore lowers the energy, which is bounded below by zero, so the iteration converges. With handle constraints the quadratic is positive definite, so the limit is unique. If the targets are a rigid motion of the handles, the rigidly moved mesh has zero energy and is the unique minimizer.",
        complexityRationale:
            "Local rotations cost O(triangles). Each Gauss-Seidel sweep touches every incident half-edge once, O(vertices + triangles), and there are a fixed number of sweeps per iteration. With k iterations the total is O(k · sweeps · (vertices + triangles)); the mesh arrays take linear space.",
        uses: [
            "Interactive shape editing in modeling software",
            "Character and cloth deformation in animation",
            "Fitting templates to scanned surfaces",
        ],
        references: [
            "Sorkine and Alexa, As-Rigid-As-Possible Surface Modeling, SGP 2007",
            "Liu et al., A Local/Global Approach to Mesh Parameterization, SGP 2008",
        ],
        workedExample:
            "Take one triangle with rest edges (1,0) and (0,1) and suppose the deformed edges are (0,1) and (-1,0), a 90° rotation. Then M = R·I = R, so atan2(M21 - M12, M11 + M22) = atan2(0 - (-1), 0 + 0) = π/2, recovering the exact rotation and zero energy.",
    },

    id: "arap-deformation",
    name: "ARAP Deformation",
    category: "geometry",
    complexity: { time: "O(k · sweeps · (V + T))", space: "O(V + T)" },
    defaultInput: {
        vertices: DEFAULT_VERTICES,
        triangles: DEFAULT_TRIANGLES,
        handles: DEFAULT_HANDLES,
        targets: DEFAULT_TARGETS,
        iterations: 18,
    },
    visualType: "point",
    run,
    pseudocode: [
        "start with mesh vertices, triangles, and handle targets",
        "keep handle vertices fixed at their targets",
        "for each triangle fit the best rotation R_t",
        "compute the edge covariance and take its polar angle",
        "rebuild each free vertex from neighbors plus R_t times rest shape",
        "solve the linear system with Gauss-Seidel sweeps",
        "repeat local and global steps until the energy settles",
        "done: the mesh follows the handles while staying rigid",
    ],
};

export default module;
