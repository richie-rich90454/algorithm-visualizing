/**
 * linear-blend-skinning.ts - Linear Blend Skinning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A mesh deforms with an articulated skeleton. Each vertex v stores a weight
 * w_b for every bone, and each bone b has a rigid transform M_b that rotates
 * it about its joint. Linear blend skinning (LBS) places the vertex at the
 * weighted average of where each bone would put it:
 *
 *   v' = sum over b of w_b · M_b(v)
 *   M_b(v) = joint_b + R(theta_b)(v - joint_b)
 *
 * With weights that sum to one, v' is a convex combination of the transformed
 * copies, so a vertex bound entirely to one bone moves rigidly, a vertex split
 * between two bones stretches between them, and zero rotation leaves the mesh
 * unchanged. The blend can shrink volume when two bones rotate far apart,
 * the well-known candy-wrapper artifact.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V · B) for V vertices and B bones
 *   Space: O(V + B)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Joints are nodes, and bones are directed edges between joints.
 *   - Every rest vertex is a node (idle) and every skinned vertex is a node
 *     (sorted once computed).
 *   - The bone or vertex being processed is YELLOW (comparing).
 *   - meta carries each bone transform and the skinned positions.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Bone {
    pivot: [number, number];
    angle: number;
}

interface Vertex {
    p: [number, number];
    weights: Array<[number, number]>;
}

interface Transform {
    cos: number;
    sin: number;
    px: number;
    py: number;
}

const DEFAULT_BONES: Bone[] = [
    { pivot: [0, 0], angle: 20 },
    { pivot: [80, 0], angle: -35 },
    { pivot: [140, 0], angle: 50 },
];

const DEFAULT_VERTICES: Vertex[] = [
    { p: [20, 10], weights: [[0, 1]] },
    {
        p: [60, -8],
        weights: [
            [0, 0.5],
            [1, 0.5],
        ],
    },
    { p: [100, 12], weights: [[1, 1]] },
    {
        p: [120, -6],
        weights: [
            [1, 0.4],
            [2, 0.6],
        ],
    },
    { p: [150, 8], weights: [[2, 1]] },
];

function cloneDefaults(): { bones: Bone[]; vertices: Vertex[] } {
    return {
        bones: DEFAULT_BONES.map((bone) => ({
            pivot: [...bone.pivot] as [number, number],
            angle: bone.angle,
        })),
        vertices: DEFAULT_VERTICES.map((vertex) => ({
            p: [...vertex.p] as [number, number],
            weights: vertex.weights.map(([bone, weight]) => [bone, weight] as [number, number]),
        })),
    };
}

function normalize(input: unknown): { bones: Bone[]; vertices: Vertex[] } {
    const task = (input as { bones?: unknown; vertices?: unknown } | null) ?? {};
    if (!Array.isArray(task.bones) || !Array.isArray(task.vertices)) return cloneDefaults();

    const bones: Bone[] = [];
    for (const entry of task.bones.slice(0, 6) as Array<{ pivot?: unknown; angle?: unknown }>) {
        const pivot = entry?.pivot as unknown;
        if (!Array.isArray(pivot) || pivot.length < 2) continue;
        const px = Number(pivot[0]);
        const py = Number(pivot[1]);
        const angle = Number(entry.angle);
        if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(angle)) continue;
        bones.push({ pivot: [px, py], angle: Math.max(-180, Math.min(180, angle)) });
    }

    const vertices: Vertex[] = [];
    for (const entry of task.vertices.slice(0, 32) as Array<{ p?: unknown; weights?: unknown }>) {
        const p = entry?.p as unknown;
        if (!Array.isArray(p) || p.length < 2) continue;
        const px = Number(p[0]);
        const py = Number(p[1]);
        if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
        const raw = Array.isArray(entry.weights) ? (entry.weights as unknown[]) : [];
        const weights: Array<[number, number]> = [];
        for (const pair of raw) {
            if (!Array.isArray(pair) || pair.length < 2) continue;
            const bone = Math.trunc(Number(pair[0]));
            const weight = Number(pair[1]);
            if (bone < 0 || bone >= bones.length || !Number.isFinite(weight) || weight <= 0)
                continue;
            weights.push([bone, weight]);
        }
        const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
        if (total <= 0) continue;
        vertices.push({
            p: [px, py],
            weights: weights.map(([bone, weight]) => [bone, weight / total]),
        });
    }

    return bones.length > 0 && vertices.length > 0 ? { bones, vertices } : cloneDefaults();
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { bones, vertices } = normalize(input);
    const transforms: Array<Transform | null> = bones.map(() => null);
    const skinned: Array<[number, number] | null> = vertices.map(() => null);
    let currentBone = -1;
    let currentVertex = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        bones.forEach((bone, index) => {
            entities.push({
                id: `joint-${index}`,
                type: "node" as const,
                label: `j${index}`,
                value: [bone.pivot[0], bone.pivot[1]],
                state: index === currentBone ? "comparing" : transforms[index] ? "pivot" : "idle",
                x: bone.pivot[0],
                y: bone.pivot[1],
                width: 0,
                height: 0,
                metadata: { kind: "joint", index, x: bone.pivot[0], y: bone.pivot[1] },
            });
        });
        vertices.forEach((vertex, index) => {
            const state: EntityState =
                index === currentVertex ? "comparing" : skinned[index] ? "visited" : "idle";
            entities.push({
                id: `rest-${index}`,
                type: "node" as const,
                label: `v${index}`,
                value: [vertex.p[0], vertex.p[1]],
                state,
                x: vertex.p[0],
                y: vertex.p[1],
                width: 0,
                height: 0,
                metadata: { kind: "rest", index, x: vertex.p[0], y: vertex.p[1] },
            });
            const placed = skinned[index];
            entities.push({
                id: `skin-${index}`,
                type: "node" as const,
                label: placed ? `s${index}` : "?",
                value: placed ? [placed[0], placed[1]] : [vertex.p[0], vertex.p[1]],
                state: index === currentVertex ? "comparing" : placed ? "sorted" : "unvisited",
                x: placed ? placed[0] : vertex.p[0],
                y: placed ? placed[1] : vertex.p[1],
                width: 0,
                height: 0,
                metadata: {
                    kind: "skinned",
                    index,
                    x: placed ? placed[0] : vertex.p[0],
                    y: placed ? placed[1] : vertex.p[1],
                },
            });
        });
        const edges: VisualEdge[] = bones.slice(0, -1).map((_bone, index) => ({
            id: `bone-${index}`,
            sourceId: `joint-${index}`,
            targetId: `joint-${index + 1}`,
            label: `b${index}`,
            state: index === currentBone ? "active" : transforms[index] ? "path" : "idle",
            directed: true,
        }));
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                bones: bones.length,
                vertices: vertices.length,
                angles: bones.map((bone) => bone.angle),
                transforms: transforms.map((transform) =>
                    transform
                        ? [
                              round6(transform.cos),
                              round6(transform.sin),
                              round6(transform.px),
                              round6(transform.py),
                          ]
                        : null,
                ),
                skinned: skinned.map((point) =>
                    point ? [round6(point[0]), round6(point[1])] : null,
                ),
                ...extra,
            },
        };
    };

    yield frame(
        `Read ${bones.length} bone(s) and ${vertices.length} vertex(ies) with normalized weights.`,
        0,
    );

    for (let index = 0; index < bones.length; index += 1) {
        const bone = bones[index] as Bone;
        currentBone = index;
        const radians = (bone.angle * Math.PI) / 180;
        transforms[index] = {
            cos: Math.cos(radians),
            sin: Math.sin(radians),
            px: bone.pivot[0],
            py: bone.pivot[1],
        };
        yield frame(
            `Bone ${index}: rotate ${bone.angle} degrees about joint (${bone.pivot[0]}, ${bone.pivot[1]}).`,
            1,
            { bone: index, angle: bone.angle },
        );
    }
    currentBone = -1;

    for (let index = 0; index < vertices.length; index += 1) {
        const vertex = vertices[index] as Vertex;
        currentVertex = index;
        yield frame(`Skin vertex ${index} at (${vertex.p[0]}, ${vertex.p[1]}).`, 2, {
            vertex: index,
        });
        let x = 0;
        let y = 0;
        yield frame(`Blend starts at (0, 0).`, 3, { vertex: index });
        for (const [boneIndex, weight] of vertex.weights) {
            const transform = transforms[boneIndex] as Transform;
            const dx = vertex.p[0] - transform.px;
            const dy = vertex.p[1] - transform.py;
            const tx = transform.px + transform.cos * dx - transform.sin * dy;
            const ty = transform.py + transform.sin * dx + transform.cos * dy;
            yield frame(
                `Bone ${boneIndex} with weight ${round6(weight)} moves the vertex to (${round6(tx)}, ${round6(ty)}).`,
                4,
                { vertex: index, bone: boneIndex, weight: round6(weight) },
            );
            x += weight * tx;
            y += weight * ty;
            yield frame(`Accumulated blend is now (${round6(x)}, ${round6(y)}).`, 5, {
                vertex: index,
                bone: boneIndex,
            });
        }
        skinned[index] = [x, y];
        yield frame(`Store skinned vertex ${index} at (${round6(x)}, ${round6(y)}).`, 6, {
            vertex: index,
            x: round6(x),
            y: round6(y),
        });
    }
    currentVertex = -1;

    const displacement = vertices.map((vertex, index) => {
        const placed = skinned[index];
        return placed ? Math.hypot(placed[0] - vertex.p[0], placed[1] - vertex.p[1]) : 0;
    });
    const maxDisplacement = Math.max(0, ...displacement);
    yield frame(
        `Done: ${vertices.length} skinned vertex(ies), maximum displacement ${round6(maxDisplacement)}.`,
        7,
        { maxDisplacement: round6(maxDisplacement) },
    );
}

const module: AlgorithmModule = {
    id: "linear-blend-skinning",
    name: "Linear Blend Skinning",
    category: "computer-graphics",
    complexity: { time: "O(V · B)", space: "O(V + B)" },
    defaultInput: cloneDefaults(),
    visualType: "point",
    run,
    pseudocode: [
        "read the rest vertices, their bone weights, and the bone angles",
        "for each bone, build the rotation about its joint pivot",
        "for each vertex",
        "  start the blended position at (0, 0)",
        "  for each bone with a nonzero weight",
        "    add weight times the transformed vertex position",
        "  store the skinned position",
        "done: report the skinned mesh",
    ],
    education: {
        intuition:
            "Think of each bone as offering its own opinion about where a vertex should go: rotate it about the joint. A vertex near the elbow belongs partly to the upper arm and partly to the forearm, so the final position is a weighted vote between the two opinions. Weights summing to one make that vote an average, which is why a vertex bound to a single bone moves perfectly rigidly and why the mesh stays inside the transformed copies.",
        invariants: [
            "The weights of every vertex are positive and sum to one after normalization.",
            "A vertex with all weight on one bone is placed by that bone's rigid transform, which preserves distances to the pivot.",
            "With every angle zero the transform is the identity, so the skinned mesh equals the rest mesh.",
            "The skinned position is a convex combination of the per-bone transformed positions.",
        ],
        correctness:
            "For a vertex v and bone b, the transform computes joint_b plus the rotation of v - joint_b, which is exactly the rigid motion of that bone. The loop accumulates w_b times this vector for every bone, and because the weights are nonnegative and sum to one the result is their convex combination. When only one weight is nonzero the combination is that single transform, and when all angles are zero every transform is the identity, so the blend returns v. Hence the computed point matches the definition of LBS for every vertex.",
        complexityRationale:
            "Each vertex touches each of its weighted bones once, and the total number of weight entries is at most V · B, so the time is O(V · B). The transforms, the skinned array, and the emitted entities each hold O(V + B) entries.",
        uses: [
            "Character animation in game engines and film",
            "Deforming CAD and medical meshes with an articulated rig",
            "Real-time avatars driven by motion capture",
            "Teaching rigid transforms before dual-quaternion skinning",
        ],
        references: [
            "J. P. Lewis, M. Cordner, N. Fong, Pose space deformation: a unified approach to shape interpolation and skeleton-driven deformation, SIGGRAPH 2000",
            "A. Kavan et al., Geometric skinning with approximate dual quaternion blending, ACM Transactions on Graphics, 2008",
            "T. Akenine-Möller, E. Haines, N. Hoffman, Real-Time Rendering, Chapter on animation",
        ],
        workedExample:
            "Take a vertex at (60, -8) weighted half to a bone at (0, 0) rotated 90 degrees and half to a bone at (80, 0) rotated 0 degrees. The first transform sends it to (8, 60) and the second leaves it at (60, -8), so the blend is (34, 26). A vertex fully weighted to the first bone would instead land exactly at (8, 60).",
    },
};

export default module;
