/**
 * transe-embedding.ts - TransE Knowledge Graph Embedding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * TransE represents every entity and relation as a vector and treats a triple
 * (head, relation, tail) as a translation: the head vector plus the relation
 * vector should land on the tail vector. Training pulls true triples together
 * and pushes corrupted triples apart with a margin loss. Entity vectors are
 * renormalized to unit length after each update so the embedding cannot cheat
 * by growing without bound.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(epochs * triples * dimension)
 *   Space: O((entities + relations) * dimension)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every entity is a node placed on a circle.
 *   - The head is the pivot, the true tail is highlighted, and the corrupted
 *     tail is drawn as a second, dashed-looking edge.
 *   - Meta records the embeddings, the two distances, and the margin loss.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface TranseInput {
    entities?: number;
    relations?: number;
    dimension?: number;
    triples?: number[][];
    epochs?: number;
    margin?: number;
    learningRate?: number;
    seed?: number;
}

const DEFAULT_TRIPLES: number[][] = [
    [0, 0, 1],
    [1, 0, 2],
    [2, 1, 3],
    [3, 1, 0],
];

function nextRandom(state: { s: number }): number {
    state.s = (Math.imul(1664525, state.s) + 1013904223) >>> 0;
    return (state.s + 0.5) / 4294967296;
}

function norm(vector: number[]): number {
    return Math.sqrt(vector.reduce((total, value) => total + value * value, 0));
}

function normalized(vector: number[]): number[] {
    const length = norm(vector);
    return length > 0 ? vector.map((value) => value / length) : vector.slice();
}

function position(index: number, count: number): [number, number] {
    const angle = (2 * Math.PI * index) / Math.max(1, count);
    return [Math.cos(angle) * 3, Math.sin(angle) * 3];
}

function makeEntities(
    embeddings: number[][],
    head: number,
    tail: number,
    negative: number,
    done: boolean,
): VisualEntity[] {
    return embeddings.map((vector, index) => {
        let state: EntityState = "unvisited";
        if (done) {
            state = "sorted";
        } else if (index === head) {
            state = "pivot";
        } else if (index === tail) {
            state = "active";
        } else if (index === negative) {
            state = "comparing";
        }
        const [x, y] = position(index, embeddings.length);
        return {
            id: `entity-${index}`,
            type: "node" as const,
            label: `e${index}`,
            value: [...vector],
            state,
            x,
            y,
            width: 0,
            height: 0,
            metadata: { index, x, y, role: index === negative ? "negative" : index === tail ? "tail" : index === head ? "head" : "other" },
        };
    });
}

function makeEdges(head: number, relation: number, tail: number, negative: number): VisualEdge[] {
    const edges: VisualEdge[] = [
        {
            id: `edge-pos-${head}-${tail}`,
            sourceId: `entity-${head}`,
            targetId: `entity-${tail}`,
            label: `r${relation}`,
            state: "active",
            directed: true,
        },
    ];
    if (negative >= 0 && negative !== tail) {
        edges.push({
            id: `edge-neg-${head}-${negative}`,
            sourceId: `entity-${head}`,
            targetId: `entity-${negative}`,
            label: `r${relation} corrupted`,
            state: "comparing",
            directed: true,
        });
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TranseInput | null) ?? {};
    const entityCount = Math.max(2, Math.floor(Number(task.entities ?? 4)) || 4);
    const relationCount = Math.max(1, Math.floor(Number(task.relations ?? 2)) || 2);
    const dimension = Math.max(1, Math.floor(Number(task.dimension ?? 2)) || 2);
    const triples = Array.isArray(task.triples) ? task.triples : DEFAULT_TRIPLES;
    const epochs = Math.max(1, Math.floor(Number(task.epochs ?? 2)) || 2);
    const margin = typeof task.margin === "number" ? task.margin : 1;
    const learningRate = typeof task.learningRate === "number" ? task.learningRate : 0.1;
    const seed = Math.max(1, Math.floor(Number(task.seed ?? 17)) || 17);

    const random = { s: seed >>> 0 };
    const embeddings: number[][] = Array.from({ length: entityCount }, () =>
        Array.from({ length: dimension }, () => nextRandom(random) - 0.5),
    );
    const relations: number[][] = Array.from({ length: relationCount }, () =>
        Array.from({ length: dimension }, () => nextRandom(random) - 0.5),
    );
    for (let i = 0; i < entityCount; i += 1) {
        embeddings[i] = normalized(embeddings[i]!);
    }

    let step = 0;
    const emit = (
        line: number,
        description: string,
        context: { head: number; relation: number; tail: number; negative: number; epoch: number; triple: number },
        done: boolean,
        extra: Record<string, unknown> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(embeddings, context.head, context.tail, context.negative, done),
            edges: done || context.head < 0 || context.tail < 0 ? [] : makeEdges(context.head, context.relation, context.tail, context.negative),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                entities: entityCount,
                relations: relationCount,
                dimension,
                epoch: context.epoch,
                triple: context.triple,
                head: context.head,
                relation: context.relation,
                tail: context.tail,
                negative: context.negative,
                embeddings: embeddings.flat(),
                relationsFlat: relations.flat(),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    const setup = { head: -1, relation: -1, tail: -1, negative: -1, epoch: -1, triple: -1 };
    yield emit(0, `Initialized ${entityCount} entities and ${relationCount} relations in ${dimension} dimensions, seed ${seed}.`, setup, false);

    let totalLoss = 0;
    for (let epoch = 0; epoch < epochs; epoch += 1) {
        for (let index = 0; index < triples.length; index += 1) {
            const [head, relation, tail] = triples[index] ?? [];
            if (head === undefined || relation === undefined || tail === undefined) {
                continue;
            }
            if (head < 0 || head >= entityCount || relation < 0 || relation >= relationCount || tail < 0 || tail >= entityCount) {
                continue;
            }
            const context = { head, relation, tail, negative: -1, epoch, triple: index };
            yield emit(1, `Epoch ${epoch + 1}, triple ${index + 1}: (e${head}, r${relation}, e${tail}).`, context, false);

            let negative = Math.floor(nextRandom(random) * entityCount) % entityCount;
            let guard = 0;
            while (negative === tail && guard < entityCount * 2) {
                negative = Math.floor(nextRandom(random) * entityCount) % entityCount;
                guard += 1;
            }
            if (negative === tail) {
                negative = (tail + 1) % entityCount;
            }
            context.negative = negative;
            yield emit(2, `Corrupted the tail to e${negative} for the negative sample.`, context, false);

            const headVector = embeddings[head]!;
            const relationVector = relations[relation]!;
            const tailVector = embeddings[tail]!;
            const negativeVector = embeddings[negative]!;
            const positiveDelta = headVector.map((value, d) => value + (relationVector[d] ?? 0) - (tailVector[d] ?? 0));
            const dPos = norm(positiveDelta);
            yield emit(3, `Positive distance ||h + r - t|| is ${dPos.toFixed(4)}.`, context, false, { dPos });

            const negativeDelta = headVector.map((value, d) => value + (relationVector[d] ?? 0) - (negativeVector[d] ?? 0));
            const dNeg = norm(negativeDelta);
            yield emit(4, `Negative distance ||h + r - t'|| is ${dNeg.toFixed(4)}.`, context, false, { dNeg });

            const loss = Math.max(0, margin + dPos - dNeg);
            totalLoss += loss;
            yield emit(5, `Margin loss is ${loss.toFixed(4)}.`, context, false, { loss });

            if (loss > 0 && dPos > 0 && dNeg > 0) {
                const positiveGradient = positiveDelta.map((value) => value / dPos);
                const negativeGradient = negativeDelta.map((value) => value / dNeg);
                for (let d = 0; d < dimension; d += 1) {
                    embeddings[head]![d] = (embeddings[head]![d] ?? 0) - learningRate * (positiveGradient[d] ?? 0);
                    relations[relation]![d] = (relations[relation]![d] ?? 0) - learningRate * (positiveGradient[d] ?? 0);
                    embeddings[tail]![d] = (embeddings[tail]![d] ?? 0) + learningRate * (positiveGradient[d] ?? 0);
                    embeddings[negative]![d] = (embeddings[negative]![d] ?? 0) - learningRate * (negativeGradient[d] ?? 0);
                }
                yield emit(6, "Moved the true triple closer and the corrupted tail farther.", context, false, { updated: true });
            } else {
                yield emit(6, "Loss is zero, so the embeddings are left unchanged.", context, false, { updated: false });
            }

            for (let i = 0; i < entityCount; i += 1) {
                embeddings[i] = normalized(embeddings[i]!);
            }
            yield emit(7, "Renormalized every entity embedding to unit length.", context, false);
        }
    }

    yield emit(8, `Done: mean margin loss ${(totalLoss / Math.max(1, epochs * triples.length)).toFixed(4)}.`, { ...setup, negative: -1 }, true, {
        meanLoss: totalLoss / Math.max(1, epochs * triples.length),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A knowledge graph stores facts as head, relation, tail triples. TransE assumes that a relation is a translation: if you start at the head and walk along the relation vector you should arrive at the tail. So the score of a fact is the length of h + r - t, and a true fact should score near zero. Training pulls true triples to low distance and pushes randomly corrupted triples to higher distance, with a margin so easy negatives stop mattering.",
        invariants: [
            "Every entity embedding has unit length after each update.",
            "The margin loss is nonnegative and is zero once the negative triple is already farther than the positive one by the margin.",
            "Only the head, relation, true tail, and corrupted tail change during a step.",
            "A triple with zero loss leaves all embeddings unchanged.",
        ],
        correctness:
            "The pairwise ranking loss max(0, margin + d(h + r, t) - d(h + r, t')) is a convex function of the squared distances, and each step performs gradient descent on it for the sampled negative. The positive gradient moves the head and relation toward the tail, while the negative gradient moves the corrupted tail away. Renormalization projects the entity vectors back onto the unit sphere, which removes the scale degeneracy where shrinking all vectors would trivially reduce every distance. The sampled objective is an unbiased estimate of the full pairwise ranking objective.",
        complexityRationale:
            "Each triple costs O(d) distance evaluations and O(d) gradient updates for dimension d, so a full epoch is O(triples * d) and training is O(epochs * triples * d). Storing all entity and relation vectors needs O((entities + relations) * d) space.",
        uses: [
            "Link prediction and completion in knowledge graphs",
            "Entity and relation embeddings for question answering",
            "Recommender systems that model user-item-side information as triples",
        ],
        references: [
            "Bordes, Usunier, Garcia-Duran, Weston, and Yakhnenko, Translating Embeddings for Modeling Multi-relational Data, NeurIPS 2013",
            "Wang, Zhang, Feng, and Chen, Knowledge Graph Embedding by Translating on Hyperplanes, AAAI 2014",
        ],
        workedExample:
            "With two dimensions, suppose the head is at (1, 0), the relation at (0, 1), and the true tail at (1, 1). Then h + r - t is the zero vector and the distance is zero. A corrupted tail at (1, -1) gives h + r - t' = (0, 2) with distance two, so the margin loss is already zero and no update happens. If instead the corrupted tail sits at (1, 0.5), the negative distance is 0.5, the margin loss is positive, and the update pushes that tail away.",
    },
    id: "transe-embedding",
    name: "TransE Knowledge Graph Embedding",
    category: "ml-ai",
    complexity: { time: "O(epochs * triples * dimension)", space: "O((entities + relations) * dimension)" },
    defaultInput: {
        entities: 4,
        relations: 2,
        dimension: 2,
        triples: DEFAULT_TRIPLES,
        epochs: 2,
        margin: 1,
        learningRate: 0.1,
        seed: 17,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize entity and relation embeddings randomly and normalize entities",
        "for each positive triple (h, r, t)",
        "sample a corrupted triple (h, r, t')",
        "positive distance = ||h + r - t||",
        "negative distance = ||h + r - t'||",
        "loss = max(0, margin + positive distance - negative distance)",
        "if loss > 0 update h, r, t, and t' along the gradient",
        "normalize every entity embedding to unit length",
        "done: report the embeddings and the mean loss",
    ],
};

export default module;
