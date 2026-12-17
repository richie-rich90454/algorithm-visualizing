/**
 * rotate-embedding.ts - RotatE Knowledge Graph Embedding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RotatE embeds entities as points in the plane and relations as rotations.
 * A triplet (head, relation, tail) is scored by rotating the head vector by the
 * relation angle and measuring the squared distance to the tail. Training
 * pushes real triplets together and corrupted triplets apart with a margin
 * loss, so the geometry learns to represent each relation as a consistent
 * rotation between head and tail.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(epochs * triplets * d) for embedding dimension d
 *   Space: O(entities * d + relations) for embeddings and angles
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every entity is a node placed at its current embedding.
 *   - The active triplet is drawn as a directed edge from head to tail.
 *   - The corrupted triplet is drawn in an error state.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface RotateInput {
    entities?: string[];
    relations?: string[];
    triplets?: Array<[string, string, string]>;
    epochs?: number;
    lr?: number;
    margin?: number;
    seed?: number;
}

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Rotate a 2D vector by an angle. */
function rotate(v: number[], theta: number): number[] {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const x = v[0] ?? 0;
    const y = v[1] ?? 0;
    return [c * x - s * y, s * x + c * y];
}

/** Squared distance between two 2D points. */
function squaredDistance(a: number[], b: number[]): number {
    const dx = (a[0] ?? 0) - (b[0] ?? 0);
    const dy = (a[1] ?? 0) - (b[1] ?? 0);
    return dx * dx + dy * dy;
}

/** Score of a triplet: distance between the rotated head and the tail. */
function score(head: number[], tail: number[], theta: number): number {
    return squaredDistance(rotate(head, theta), tail);
}

/** Build entity nodes at their embeddings with per-entity states. */
function makeEntities(
    names: string[],
    embeddings: number[][],
    states: Map<string, EntityState>,
): VisualEntity[] {
    return names.map((name, i) => ({
        id: `ent-${name}`,
        type: "node" as const,
        label: name,
        value: [embeddings[i]?.[0] ?? 0, embeddings[i]?.[1] ?? 0],
        state: states.get(name) ?? "visited",
        x: embeddings[i]?.[0] ?? 0,
        y: embeddings[i]?.[1] ?? 0,
        width: 0,
        height: 0,
        metadata: { index: i },
    }));
}

/** The RotatE generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RotateInput | null) ?? {};
    const names = Array.isArray(task.entities)
        ? task.entities.slice()
        : ["alice", "bob", "carol", "dave"];
    const relations = Array.isArray(task.relations) ? task.relations.slice() : ["knows", "likes"];
    const triplets = Array.isArray(task.triplets)
        ? task.triplets.slice()
        : ([
              ["alice", "knows", "bob"],
              ["bob", "likes", "carol"],
              ["carol", "knows", "dave"],
          ] as Array<[string, string, string]>);
    const epochs =
        typeof task.epochs === "number" ? Math.max(1, Math.min(50, Math.floor(task.epochs))) : 4;
    const lr = typeof task.lr === "number" ? task.lr : 0.05;
    const margin = typeof task.margin === "number" ? task.margin : 1;
    const rng = makeRng(typeof task.seed === "number" ? task.seed : 7);

    const index = new Map(names.map((name, i) => [name, i]));
    const embeddings: number[][] = names.map(() => [rng() - 0.5, rng() - 0.5]);
    const angles = new Map<string, number>();
    for (const relation of relations) angles.set(relation, (rng() - 0.5) * Math.PI * 2);

    let step = 0;
    const initialDistance = (() => {
        let total = 0;
        for (const [h, r, t] of triplets) {
            const hi = index.get(h) ?? 0;
            const ti = index.get(t) ?? 0;
            total += Math.sqrt(
                score(embeddings[hi] ?? [0, 0], embeddings[ti] ?? [0, 0], angles.get(r) ?? 0),
            );
        }
        return triplets.length === 0 ? 0 : total / triplets.length;
    })();

    yield {
        stepNumber: step,
        entities: makeEntities(names, embeddings, new Map()),
        edges: [],
        description: `Initialized ${names.length} entities and ${relations.length} relation angles from seed ${typeof task.seed === "number" ? task.seed : 7}.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { entities: names.length, relations: relations.length, initialDistance },
    };
    step += 1;

    for (let epoch = 0; epoch < epochs; epoch += 1) {
        yield {
            stepNumber: step,
            entities: makeEntities(names, embeddings, new Map()),
            edges: [],
            description: `Epoch ${epoch + 1} of ${epochs}: revisit every positive triplet.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: { epoch: epoch + 1, epochs },
        };
        step += 1;

        for (const [h, r, t] of triplets) {
            const hi = index.get(h) ?? 0;
            const ti = index.get(t) ?? 0;
            const theta = angles.get(r) ?? 0;
            const head = embeddings[hi] ?? [0, 0];
            const tail = embeddings[ti] ?? [0, 0];

            const rotated = rotate(head, theta);
            const posScore = squaredDistance(rotated, tail);

            const posStates = new Map<string, EntityState>([
                [h, "active"],
                [t, "comparing"],
            ]);
            const posEdge: VisualEdge = {
                id: "edge-pos",
                sourceId: `ent-${h}`,
                targetId: `ent-${t}`,
                label: r,
                state: "path",
                directed: true,
            };
            yield {
                stepNumber: step,
                entities: makeEntities(names, embeddings, posStates),
                edges: [posEdge],
                description: `Rotate head ${h} by the angle for "${r}" (${theta.toFixed(3)} rad).`,
                codeLineNumber: 2,
                layout: "graph",
                meta: {
                    epoch: epoch + 1,
                    h,
                    r,
                    t,
                    theta,
                    head: head.slice(),
                    tail: tail.slice(),
                    posScore,
                },
            };
            step += 1;

            yield {
                stepNumber: step,
                entities: makeEntities(names, embeddings, posStates),
                edges: [posEdge],
                description: `Positive score for (${h}, ${r}, ${t}) is ${posScore.toFixed(4)}.`,
                codeLineNumber: 3,
                layout: "graph",
                meta: {
                    epoch: epoch + 1,
                    h,
                    r,
                    t,
                    theta,
                    head: head.slice(),
                    tail: tail.slice(),
                    posScore,
                },
            };
            step += 1;

            let corrupt = Math.floor(rng() * names.length);
            if (corrupt === hi) corrupt = (corrupt + 1) % names.length;
            const negName = names[corrupt] ?? h;
            const negHead = embeddings[corrupt] ?? [0, 0];
            const negScore = squaredDistance(rotate(negHead, theta), tail);

            const negStates = new Map<string, EntityState>([
                [negName, "error"],
                [t, "error"],
            ]);
            const negEdge: VisualEdge = {
                id: "edge-neg",
                sourceId: `ent-${negName}`,
                targetId: `ent-${t}`,
                label: r,
                state: "error",
                directed: true,
            };
            yield {
                stepNumber: step,
                entities: makeEntities(names, embeddings, negStates),
                edges: [negEdge],
                description: `Corrupted triplet (${negName}, ${r}, ${t}) scores ${negScore.toFixed(4)}.`,
                codeLineNumber: 4,
                layout: "graph",
                meta: { epoch: epoch + 1, h, r, t, negName, theta, negScore, posScore },
            };
            step += 1;

            const loss = Math.max(0, margin + posScore - negScore);
            if (loss > 0) {
                const theta = angles.get(r) ?? 0;
                const c = Math.cos(theta);
                const s = Math.sin(theta);
                const d = [rotated[0]! - (tail[0] ?? 0), rotated[1]! - (tail[1] ?? 0)];
                const gradHead = [2 * (c * d[0]! + s * d[1]!), 2 * (-s * d[0]! + c * d[1]!)];
                const gradTail = [-2 * d[0]!, -2 * d[1]!];
                const gradTheta =
                    2 *
                    (d[0]! * (-s * (head[0] ?? 0) - c * (head[1] ?? 0)) +
                        d[1]! * (c * (head[0] ?? 0) - s * (head[1] ?? 0)));
                const rotNeg = rotate(negHead, theta);
                const dNeg = [rotNeg[0]! - (tail[0] ?? 0), rotNeg[1]! - (tail[1] ?? 0)];
                const gradNegHead = [
                    2 * (c * dNeg[0]! + s * dNeg[1]!),
                    2 * (-s * dNeg[0]! + c * dNeg[1]!),
                ];

                head[0] = (head[0] ?? 0) - lr * gradHead[0]!;
                head[1] = (head[1] ?? 0) - lr * gradHead[1]!;
                tail[0] = (tail[0] ?? 0) - lr * gradTail[0]!;
                tail[1] = (tail[1] ?? 0) - lr * gradTail[1]!;
                angles.set(r, theta - lr * gradTheta);
                negHead[0] = (negHead[0] ?? 0) + lr * gradNegHead[0]!;
                negHead[1] = (negHead[1] ?? 0) + lr * gradNegHead[1]!;
            }

            const postStates = new Map<string, EntityState>([
                [h, "sorted"],
                [t, "sorted"],
            ]);
            yield {
                stepNumber: step,
                entities: makeEntities(names, embeddings, postStates),
                edges: [posEdge],
                description: `Margin loss ${loss.toFixed(4)}: pulled (${h}, ${r}, ${t}) together and pushed the corrupted triplet apart.`,
                codeLineNumber: 5,
                layout: "graph",
                meta: {
                    epoch: epoch + 1,
                    h,
                    r,
                    t,
                    theta: angles.get(r) ?? 0,
                    loss,
                    posScore,
                    negScore,
                },
            };
            step += 1;
        }
    }

    let finalDistance = 0;
    for (const [h, r, t] of triplets) {
        const hi = index.get(h) ?? 0;
        const ti = index.get(t) ?? 0;
        finalDistance += Math.sqrt(
            score(embeddings[hi] ?? [0, 0], embeddings[ti] ?? [0, 0], angles.get(r) ?? 0),
        );
    }
    finalDistance = triplets.length === 0 ? 0 : finalDistance / triplets.length;

    yield {
        stepNumber: step,
        entities: makeEntities(names, embeddings, new Map()),
        edges: [],
        description: `Finished: mean positive distance fell from ${initialDistance.toFixed(4)} to ${finalDistance.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: { initialDistance, finalDistance, epochs },
    };
}

/** The RotatE module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A relation such as 'is the capital of' behaves differently for every pair of entities, but many relations are naturally reversible or cyclic. Modeling each relation as a rotation in a two-dimensional plane captures symmetry, inversion, and composition in one geometric operation: rotate the head and you should land on the tail.",
        invariants: [
            "Every relation keeps a single angle, so its transformation is a rotation with unit determinant.",
            "A rotation preserves the length of the head vector it acts on.",
            "The margin loss is zero once every corrupted triplet is farther than the true one by at least the margin.",
        ],
        correctness:
            "For a fixed angle, the score is a smooth function of the embeddings, so gradient descent on the margin loss decreases the distance of positive triplets and increases it for negatives. Because rotations compose, a model that fits the data can represent inverse relations by the negated angle and composite relations by the sum of angles, which is exactly the structure RotatE is designed to capture.",
        complexityRationale:
            "Each triplet touches a constant number of embedding coordinates and one angle, so an epoch costs time proportional to the number of triplets times the dimension. Storing one vector per entity and one angle per relation gives the stated space bound.",
        uses: [
            "Link prediction in knowledge graphs",
            "Recommender systems with typed user-item interactions",
            "Reasoning over relational databases modeled as triplets",
        ],
        references: [
            "Sun et al., RotatE: Knowledge Graph Embedding by Relational Rotation in Complex Space, 2019",
            "Bordes et al., Translating Embeddings for Modeling Multi-relational Data, 2013",
        ],
        workedExample:
            "Place alice at (1, 0) and bob at (0, 1), with 'knows' at a quarter turn. Rotating alice by 90 degrees gives (0, 1), exactly bob, so the positive distance is zero. A corrupted head is unlikely to rotate onto bob, so its distance stays positive and the margin is satisfied.",
    },
    id: "rotate-embedding",
    name: "RotatE Embedding",
    category: "ml-ai",
    complexity: { time: "O(epochs * triplets * d)", space: "O(entities * d + relations)" },
    defaultInput: {
        entities: ["alice", "bob", "carol", "dave"],
        relations: ["knows", "likes"],
        triplets: [
            ["alice", "knows", "bob"],
            ["bob", "likes", "carol"],
            ["carol", "knows", "dave"],
        ],
        epochs: 4,
        lr: 0.05,
        margin: 1,
        seed: 7,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize entity embeddings and relation angles from a seeded generator",
        "for each training epoch and each positive triplet (h, r, t)",
        "  rotate the head embedding by the relation angle",
        "  compute the squared distance from the rotated head to the tail",
        "  corrupt one end to form a negative triplet and score it",
        "  apply the margin loss and update the embeddings by gradient descent",
        "done: report the final embeddings and mean positive distance",
    ],
};

export default module;
