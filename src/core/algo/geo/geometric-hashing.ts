/**
 * geometric-hashing.ts - Geometric hashing for model-based recognition
 *
 * Every ordered pair of model points defines a local coordinate frame. The
 * other model points are written in that frame as (alpha, beta), which is
 * invariant under rotation, translation, and scale, and stored in a hash bin.
 * At recognition time each ordered pair of scene points defines its own
 * frame; looking up the scene points in the table votes for the model-scene
 * basis pair that would explain them. The best-voted basis pair gives a
 * candidate similarity transform, which is then verified.
 *
 * Time O(M^3 + S^3 + S^2 * bins), Space O(M^3 + votes).
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];
type Input = { model?: Point[]; scene?: Point[]; binSize?: number; tolerance?: number };

function basisCoordinates(p: Point, b1: Point, b2: Point): [number, number] {
    const dx = b2[0] - b1[0];
    const dy = b2[1] - b1[1];
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) return [0, 0];
    const wx = p[0] - b1[0];
    const wy = p[1] - b1[1];
    return [(wx * dx + wy * dy) / len2, (dx * wy - dy * wx) / len2];
}

function binKey(alpha: number, beta: number, bin: number): string {
    return `${Math.round(alpha / bin)},${Math.round(beta / bin)}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const model = task.model ?? [
        [0, 0],
        [2, 0],
        [2, 1],
        [1, 2],
        [0, 1],
    ];
    const scene = task.scene ?? [
        [10, 5],
        [12.078, 6.2],
        [11.478, 7.239],
        [9.839, 7.678],
        [9.4, 6.039],
        [7, 3],
        [14, 8],
    ];
    const binSize = typeof task.binSize === "number" && task.binSize > 0 ? task.binSize : 0.2;
    const tolerance = typeof task.tolerance === "number" && task.tolerance > 0 ? task.tolerance : 0.6;

    const project = (p: Point): [number, number] => [p[0] * 20 + 200, -p[1] * 20 + 200];

    const nodes: VisualEntity[] = [
        ...model.map((p, i) => ({
            id: `m-${i}`,
            type: "node" as const,
            label: `M${i}`,
            value: p,
            state: "unvisited" as EntityState,
            x: project(p)[0],
            y: project(p)[1],
            width: 0,
            height: 0,
            metadata: { set: "model", index: i },
        })),
        ...scene.map((p, i) => ({
            id: `s-${i}`,
            type: "node" as const,
            label: `S${i}`,
            value: p,
            state: "unvisited" as EntityState,
            x: project(p)[0],
            y: project(p)[1],
            width: 0,
            height: 0,
            metadata: { set: "scene", index: i },
        })),
    ];

    const table = new Map<string, Array<{ basis: [number, number]; point: number }>>();
    const votes = new Map<string, Set<number>>();
    let bestBasis: [number, number, number, number] | null = null;
    let bestVotes = 0;
    let matched: Array<[number, number]> = [];
    let transform = { scale: 1, angle: 0, tx: 0, ty: 0 };
    let step = 0;

    const frame = (
        line: number,
        description: string,
        options: {
            modelBasis?: [number, number];
            sceneBasis?: [number, number];
            matches?: Array<[number, number]>;
            extra?: Record<string, number | string | boolean>;
        } = {},
    ): VisualFrame => {
        const { modelBasis, sceneBasis, matches = [], extra = {} } = options;
        const edges: VisualEdge[] = [];
        if (modelBasis) {
            edges.push({
                id: `basis-m-${modelBasis[0]}-${modelBasis[1]}`,
                sourceId: `m-${modelBasis[0]}`,
                targetId: `m-${modelBasis[1]}`,
                label: "basis",
                state: "comparing",
                directed: false,
            });
        }
        if (sceneBasis) {
            edges.push({
                id: `basis-s-${sceneBasis[0]}-${sceneBasis[1]}`,
                sourceId: `s-${sceneBasis[0]}`,
                targetId: `s-${sceneBasis[1]}`,
                label: "basis",
                state: "comparing",
                directed: false,
            });
        }
        for (const [mi, si] of matches) {
            edges.push({
                id: `match-${mi}-${si}`,
                sourceId: `m-${mi}`,
                targetId: `s-${si}`,
                label: "",
                state: "path",
                directed: false,
            });
        }
        const matchedModel = new Set(matches.map(([mi]) => mi));
        const matchedScene = new Set(matches.map(([, si]) => si));
        return {
            stepNumber: step++,
            entities: nodes.map((nd) => {
                const isModel = nd.id.startsWith("m-");
                const index = Number(nd.metadata["index"] ?? 0);
                let state: EntityState = "unvisited";
                if (isModel && modelBasis?.includes(index)) state = "comparing";
                if (!isModel && sceneBasis?.includes(index)) state = "comparing";
                if (isModel && matchedModel.has(index)) state = "sorted";
                if (!isModel && matchedScene.has(index)) state = "sorted";
                return { ...nd, state };
            }),
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                binSize,
                tolerance,
                votes: bestVotes,
                matches: matches.length,
                scale: transform.scale,
                angleDegrees: (transform.angle * 180) / Math.PI,
                tx: transform.tx,
                ty: transform.ty,
                ...extra,
            },
        };
    };

    yield frame(0, `Geometric hashing with ${model.length} model points and ${scene.length} scene points.`);

    // Build the model hash table.
    for (let i = 0; i < model.length; i += 1) {
        for (let j = 0; j < model.length; j += 1) {
            if (i === j) continue;
            const b1 = model[i] as Point;
            const b2 = model[j] as Point;
            yield frame(1, `Model basis (${i}, ${j}): express the other model points in this frame.`, {
                modelBasis: [i, j],
            });
            for (let k = 0; k < model.length; k += 1) {
                if (k === i || k === j) continue;
                const [alpha, beta] = basisCoordinates(model[k] as Point, b1, b2);
                const key = binKey(alpha, beta, binSize);
                const bucket = table.get(key) ?? [];
                bucket.push({ basis: [i, j], point: k });
                table.set(key, bucket);
                yield frame(
                    2,
                    `Insert M${k} at (${alpha.toFixed(2)}, ${beta.toFixed(2)}) into bin ${key}.`,
                    { modelBasis: [i, j], extra: { binAlpha: alpha, binBeta: beta } },
                );
            }
        }
    }

    // Recognize: vote for model-scene basis pairs.
    for (let i = 0; i < scene.length; i += 1) {
        for (let j = 0; j < scene.length; j += 1) {
            if (i === j) continue;
            const s1 = scene[i] as Point;
            const s2 = scene[j] as Point;
            yield frame(3, `Scene basis (${i}, ${j}): express the other scene points in this frame.`, {
                sceneBasis: [i, j],
            });
            let hits = 0;
            for (let k = 0; k < scene.length; k += 1) {
                if (k === i || k === j) continue;
                const [alpha, beta] = basisCoordinates(scene[k] as Point, s1, s2);
                const ca = Math.round(alpha / binSize);
                const cb = Math.round(beta / binSize);
                for (let da = -1; da <= 1; da += 1) {
                    for (let db = -1; db <= 1; db += 1) {
                        const bucket = table.get(`${ca + da},${cb + db}`);
                        if (!bucket) continue;
                        for (const entry of bucket) {
                            const voteKey = `${entry.basis[0]},${entry.basis[1]}|${i},${j}`;
                            const support = votes.get(voteKey) ?? new Set<number>();
                            support.add(entry.point);
                            votes.set(voteKey, support);
                            hits += 1;
                            if (support.size > bestVotes) {
                                bestVotes = support.size;
                                bestBasis = [entry.basis[0], entry.basis[1], i, j];
                            }
                        }
                    }
                }
            }
            if (hits > 0) {
                yield frame(4, `Scene basis (${i}, ${j}) produced ${hits} hash hits; update the vote table.`, {
                    sceneBasis: [i, j],
                    extra: { hits },
                });
            }
        }
    }

    if (bestBasis) {
        // Verify the best-voted basis pairs, not just the single top one, so
        // symmetric models cannot split the vote and hide the true match.
        const candidates = [...votes.entries()].sort(
            (a, b) => b[1].size - a[1].size || (a[0] < b[0] ? -1 : 1),
        );
        let chosenBasis: [number, number, number, number] | null = null;
        let chosenMatches: Array<[number, number]> = [];
        let chosenTransform = transform;
        let chosenVotes = 0;

        for (const [voteKey, support] of candidates.slice(0, 30)) {
            const voteCount = support.size;
            const [modelPart, scenePart] = voteKey.split("|");
            const [m1, m2] = (modelPart ?? "").split(",").map(Number);
            const [s1, s2] = (scenePart ?? "").split(",").map(Number);
            if ([m1, m2, s1, s2].some((v) => v === undefined || Number.isNaN(v))) continue;
            const a = model[m1] as Point;
            const b = model[m2] as Point;
            const c = scene[s1] as Point;
            const d = scene[s2] as Point;
            if (!a || !b || !c || !d) continue;
            const modelLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
            const sceneLen = Math.hypot(d[0] - c[0], d[1] - c[1]);
            const scale = modelLen > 0 ? sceneLen / modelLen : 1;
            const angle = Math.atan2(d[1] - c[1], d[0] - c[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);
            const tx = c[0] - scale * (cos * a[0] - sin * a[1]);
            const ty = c[1] - scale * (sin * a[0] + cos * a[1]);
            const pairs: Array<[number, number]> = [];
            const used = new Set<number>();
            for (let mi = 0; mi < model.length; mi += 1) {
                const p = model[mi] as Point;
                const qx = scale * (cos * p[0] - sin * p[1]) + tx;
                const qy = scale * (sin * p[0] + cos * p[1]) + ty;
                let best = -1;
                let bestDist = Infinity;
                for (let si = 0; si < scene.length; si += 1) {
                    if (used.has(si)) continue;
                    const s = scene[si] as Point;
                    const dd = Math.hypot(s[0] - qx, s[1] - qy);
                    if (dd < bestDist) {
                        bestDist = dd;
                        best = si;
                    }
                }
                if (best >= 0 && bestDist <= tolerance) {
                    used.add(best);
                    pairs.push([mi, best]);
                }
            }
            if (
                pairs.length > chosenMatches.length ||
                (pairs.length === chosenMatches.length && voteCount > chosenVotes)
            ) {
                chosenBasis = [m1, m2, s1, s2];
                chosenMatches = pairs;
                chosenVotes = voteCount;
                chosenTransform = { scale, angle, tx, ty };
            }
        }

        if (chosenBasis) {
            bestBasis = chosenBasis;
            matched = chosenMatches;
            transform = chosenTransform;
            bestVotes = chosenVotes;
        }

        const [m1, m2, s1, s2] = bestBasis;
        yield frame(
            5,
            `Best basis pair M(${m1},${m2}) with S(${s1},${s2}): scale ${transform.scale.toFixed(2)}, angle ${((transform.angle * 180) / Math.PI).toFixed(1)} degrees.`,
            { modelBasis: [m1, m2], sceneBasis: [s1, s2] },
        );
    }

    yield frame(
        6,
        `Verified ${matched.length}/${model.length} model points within tolerance ${tolerance}.`,
        { matches: matched, extra: { verified: matched.length } },
    );
}

const module: AlgorithmModule = {
    id: "geometric-hashing",
    name: "Geometric Hashing",
    category: "geometry",
    complexity: { time: "O(M³ + S³ + S²·bins)", space: "O(M³ + votes)" },
    defaultInput: {
        model: [
            [0, 0],
            [2, 0],
            [2, 1],
            [1, 2],
            [0, 1],
        ],
        scene: [
            [10, 5],
            [12.078, 6.2],
            [11.478, 7.239],
            [9.839, 7.678],
            [9.4, 6.039],
            [7, 3],
            [14, 8],
        ],
        binSize: 0.2,
        tolerance: 0.6,
    },
    visualType: "point",
    run,
    pseudocode: [
        "set up model points M and scene points S",
        "for each ordered model basis (b1,b2), express every other model point in basis coordinates (alpha,beta)",
        "quantize (alpha,beta) and insert the point into the hash bin",
        "for each ordered scene basis (s1,s2), express every other scene point in its basis coordinates",
        "look up matching bins and vote for the model-scene basis pair",
        "take the best-voted basis pair, build the similarity transform, and verify all model points",
        "answer <- the verified matches and the recovered transform",
    ],
    education: {
        intuition:
            "A shape can be described by putting a coordinate frame on every pair of its points and recording where the remaining points land. Those coordinates do not change when the shape is rotated, moved, or scaled, so a hash table of them becomes a lookup index for the shape. To recognize the shape in a scene, you try every scene pair as a frame, look up the coordinates of the other scene points, and let each hit vote for the model pair that would explain it. The pair with the most votes is almost certainly the right correspondence.",
        invariants: [
            "Basis coordinates (alpha,beta) are unchanged by any similarity transform of the whole point set.",
            "Every vote ties a specific model basis to a specific scene basis.",
            "The verification stage accepts a model point only if its transformed image is within tolerance of an unused scene point.",
            "Iteration order over points and bases is fixed, so the same input gives the same votes.",
        ],
        correctness:
            "If the scene contains a similarity image of the model, then for the model basis (i,j) and the corresponding scene basis (i',j'), every other corresponding point has identical basis coordinates in both frames. Rounding to the same hash bin therefore produces a hit, and that basis pair collects one vote per corresponding point. A wrong basis pair can collect accidental votes only from coincidental bin collisions, which the final geometric verification rejects. Thus the best-voted pair contains the true correspondence, and verification confirms it.",
        complexityRationale:
            "There are O(M^2) model bases and each expresses O(M) points, so building the table is O(M^3). The scene side is O(S^2) bases times O(S) points times the constant number of neighboring bins and bucket entries, which is O(S^3 + S^2 * average bucket size). The table stores O(M^3) entries and the vote map stores at most O(M^2 * S^2) keys, usually far fewer.",
        uses: [
            "Object recognition under rotation, translation, and scale",
            "Fingerprint and star-field matching",
            "Protein structure comparison",
            "Content-based retrieval of geometric models",
        ],
        references: [
            "Wolfson and Rigoutsos, 'Geometric Hashing: An Overview', IEEE Computational Science and Engineering 1997",
            "Lamdan and Wolfson, 'Geometric Hashing: A General and Efficient Model-Based Recognition Scheme', ICCV 1988",
        ],
        workedExample:
            "For the model house with points (0,0), (2,0), (2,1), (1,2), (0,1), the basis (0,1) uses the bottom edge. Point (2,1) lands at alpha = 1, beta = 0.5, so it is stored in that bin. When the scene is the same house rotated 30 degrees, scaled 1.2, and shifted, the scene basis corresponding to (0,1) produces the same (1, 0.5) for the corresponding point, so the lookup hits and that basis pair gains a vote.",
    },
};

export default module;
