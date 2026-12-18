/**
 * complex-embedding.ts - ComplEx Knowledge Graph Embeddings
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * ComplEx embeds every entity and relation as a complex vector. A triple is
 * scored by the real part of the elementwise product of the head, the relation,
 * and the conjugate of the tail. Conjugation makes the score asymmetric, so
 * "born in" and "contains" can share a relation vector yet point in different
 * directions. Training pushes true triples up and corrupted triples down with
 * a logistic loss and seeded negative sampling.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(epochs * triples * (d + n)) for dimension d and n entities
 *   Space: O((n + m) * d) for n entities and m relations
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per possible tail entity for the current head and relation.
 *   - The true tail is sorted, the sampled negative tail is an error.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ComplexInput {
    numEntities?: number;
    numRelations?: number;
    triples?: Array<[number, number, number]>;
    epochs?: number;
    learningRate?: number;
    seed?: number;
}

interface Complex {
    re: number;
    im: number;
}

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function mulberry32(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function mul(a: Complex, b: Complex): Complex {
    return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}

function conj(a: Complex): Complex {
    return { re: a.re, im: -a.im };
}

/** Real part of head * relation * conjugate(tail). */
function score(head: Complex, relation: Complex, tail: Complex): number {
    return mul(mul(head, relation), conj(tail)).re;
}

function stableLoss(margin: number): number {
    return margin > 30 ? margin : Math.log1p(Math.exp(margin));
}

function stableSigmoid(margin: number): number {
    if (margin >= 0) {
        return 1 / (1 + Math.exp(-margin));
    }
    const e = Math.exp(margin);
    return e / (1 + e);
}

function flat(entities: Complex[], relations: Complex[]): number[] {
    const values: number[] = [];
    for (const entity of entities) {
        values.push(entity.re, entity.im);
    }
    for (const relation of relations) {
        values.push(relation.re, relation.im);
    }
    return values;
}

function makeBars(
    tails: number[],
    head: number,
    relation: number,
    positive: number,
    negative: number | null,
): VisualEntity[] {
    return tails.map((value, index) => {
        let state: EntityState = "idle";
        if (index === positive) {
            state = "sorted";
        } else if (index === negative) {
            state = "error";
        } else if (index === head) {
            state = "active";
        }
        return {
            id: `tail-${index}`,
            type: "bar",
            label: value.toFixed(2),
            value,
            state,
            x: index * 70,
            y: 0,
            width: 50,
            height: Math.abs(value) * 40 + 4,
            metadata: { index, head, relation, positive, score: value },
        };
    });
}

/** The ComplEx generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ComplexInput | null) ?? {};
    const numEntities = Math.min(
        128,
        Math.max(2, typeof task.numEntities === "number" ? Math.floor(task.numEntities) : 4),
    );
    const numRelations = Math.min(
        32,
        Math.max(1, typeof task.numRelations === "number" ? Math.floor(task.numRelations) : 2),
    );
    const triples: Array<[number, number, number]> = task.triples ?? [
        [0, 0, 1],
        [1, 0, 2],
        [2, 1, 3],
        [3, 1, 0],
    ];
    const epochs = Math.min(
        1000,
        Math.max(1, typeof task.epochs === "number" ? Math.floor(task.epochs) : 3),
    );
    const learningRate = typeof task.learningRate === "number" ? task.learningRate : 0.05;
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 11;
    const random = mulberry32(seed);

    const entities: Complex[] = Array.from({ length: numEntities }, () => ({
        re: (random() * 2 - 1) * 0.5,
        im: (random() * 2 - 1) * 0.5,
    }));
    const relations: Complex[] = Array.from({ length: numRelations }, () => ({
        re: (random() * 2 - 1) * 0.5,
        im: (random() * 2 - 1) * 0.5,
    }));

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(
            entities.map((_entity, index) => index),
            -1,
            -1,
            -1,
            null,
        ),
        edges: [],
        description: `Initialize ${numEntities} entities and ${numRelations} relations with seed ${seed}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { params: flat(entities, relations), seed, epochs, learningRate },
    };
    step += 1;

    for (let epoch = 0; epoch < epochs; epoch += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(
                entities.map((_entity, index) => index),
                -1,
                -1,
                -1,
                null,
            ),
            edges: [],
            description: `Epoch ${epoch + 1} of ${epochs}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { epoch, params: flat(entities, relations) },
        };
        step += 1;

        for (const [head, relation, tail] of triples) {
            if (head >= numEntities || relation >= numRelations || tail >= numEntities) {
                continue;
            }
            yield {
                stepNumber: step,
                entities: makeBars(
                    entities.map((_entity, index) => index),
                    head,
                    relation,
                    tail,
                    null,
                ),
                edges: [],
                description: `Positive triple (${head}, ${relation}, ${tail}).`,
                codeLineNumber: 1,
                layout: "array",
                meta: { epoch, head, relation, tail },
            };
            step += 1;

            const negative = (tail + 1 + Math.floor(random() * (numEntities - 1))) % numEntities;
            yield {
                stepNumber: step,
                entities: makeBars(
                    entities.map((_entity, index) => index),
                    head,
                    relation,
                    tail,
                    negative,
                ),
                edges: [],
                description: `Corrupt the tail ${tail} to ${negative} for the negative example.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { epoch, head, relation, tail, negative },
            };
            step += 1;

            const positiveScore = score(entities[head]!, relations[relation]!, entities[tail]!);
            const negativeScore = score(entities[head]!, relations[relation]!, entities[negative]!);
            const tails = entities.map((_entity, index) =>
                score(entities[head]!, relations[relation]!, entities[index]!),
            );
            yield {
                stepNumber: step,
                entities: makeBars(tails, head, relation, tail, negative),
                edges: [],
                description: `Positive score ${positiveScore.toFixed(3)}, negative score ${negativeScore.toFixed(3)}.`,
                codeLineNumber: 3,
                layout: "array",
                meta: {
                    epoch,
                    head,
                    relation,
                    tail,
                    negative,
                    positiveScore,
                    negativeScore,
                    tails,
                },
            };
            step += 1;

            const positiveLoss = stableLoss(-positiveScore);
            const negativeLoss = stableLoss(negativeScore);
            yield {
                stepNumber: step,
                entities: makeBars(tails, head, relation, tail, negative),
                edges: [],
                description: `Losses ${positiveLoss.toFixed(3)} and ${negativeLoss.toFixed(3)}; total ${(positiveLoss + negativeLoss).toFixed(3)}.`,
                codeLineNumber: 3,
                layout: "array",
                meta: {
                    epoch,
                    head,
                    relation,
                    tail,
                    negative,
                    positiveLoss: Number(positiveLoss.toFixed(6)),
                    negativeLoss: Number(negativeLoss.toFixed(6)),
                },
            };
            step += 1;

            for (const [entity, label] of [
                [tail, 1],
                [negative, -1],
            ] as Array<[number, number]>) {
                const before = flat(entities, relations);
                const headEmbedding = entities[head]!;
                const relationEmbedding = relations[relation]!;
                const tailEmbedding = entities[entity]!;
                const currentScore = score(
                    entities[head]!,
                    relations[relation]!,
                    entities[entity]!,
                );
                const margin = label * currentScore;
                const dl = -label / (1 + Math.exp(margin));
                const gradHead = mul(conj(relationEmbedding), tailEmbedding);
                const gradTail = mul(headEmbedding, relationEmbedding);
                const gradRelation = mul(conj(headEmbedding), tailEmbedding);
                const deltas = new Map<number, Complex>();
                const addDelta = (index: number, delta: Complex) => {
                    const previous = deltas.get(index) ?? { re: 0, im: 0 };
                    deltas.set(index, { re: previous.re + delta.re, im: previous.im + delta.im });
                };
                addDelta(head, {
                    re: -learningRate * dl * gradHead.re,
                    im: -learningRate * dl * gradHead.im,
                });
                addDelta(entity, {
                    re: -learningRate * dl * gradTail.re,
                    im: -learningRate * dl * gradTail.im,
                });
                for (const [index, delta] of deltas) {
                    const current = entities[index]!;
                    entities[index] = { re: current.re + delta.re, im: current.im + delta.im };
                }
                relations[relation] = {
                    re: relationEmbedding.re - learningRate * dl * gradRelation.re,
                    im: relationEmbedding.im - learningRate * dl * gradRelation.im,
                };
                const after = flat(entities, relations);
                yield {
                    stepNumber: step,
                    entities: makeBars(
                        entities.map((_item, index) =>
                            score(entities[head]!, relations[relation]!, entities[index]!),
                        ),
                        head,
                        relation,
                        tail,
                        negative,
                    ),
                    edges: [],
                    description: `Gradient step on (${head}, ${relation}, ${entity}) with label ${label}.`,
                    codeLineNumber: 4,
                    layout: "array",
                    meta: {
                        epoch,
                        head,
                        relation,
                        tail: entity,
                        label,
                        score: currentScore,
                        before,
                        after,
                        learningRate,
                    },
                };
                step += 1;
            }
        }
    }

    const relation = 0;
    const head = 0;
    const tails = entities.map((_entity, index) =>
        score(entities[head]!, relations[relation]!, entities[index]!),
    );
    yield {
        stepNumber: step,
        entities: makeBars(tails, head, relation, -1, null),
        edges: [],
        description: `Done: learned scores for head ${head} and relation ${relation} are [${tails.map((value) => value.toFixed(2)).join(", ")}].`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            params: flat(entities, relations),
            scores: tails.map((value) => Number(value.toFixed(6))),
        },
    };
}

/** The ComplEx module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A knowledge graph is a set of true triples, and an embedding model should give each true triple a high score while giving corrupted triples a low one. ComplEx uses complex numbers so that a relation can behave differently depending on direction: conjugating the tail flips the sign of its imaginary part, which makes the score of (a, r, b) differ from (b, r, a). That single trick captures antisymmetric relations that a plain dot product cannot.",
        invariants: [
            "Every entity and relation keeps one real and one imaginary component.",
            "The score of a triple is the real part of head times relation times conjugate of tail.",
            "A gradient step changes only the head, the relation, and one tail involved in the current example.",
        ],
        correctness:
            "For a fixed triple the score is a smooth real-valued function of the embedding components, and the complex products above are exactly its partial derivatives: the gradient with respect to the head is conjugate(relation) times tail, with respect to the tail is head times relation, and with respect to the relation is conjugate(head) times tail. The logistic loss is convex in the score, and each step moves every parameter opposite its gradient, so the loss for that example does not increase for a sufficiently small learning rate.",
        complexityRationale:
            "Each example costs O(d) work for the complex products and O(d) for the updates, and there are epochs times triples times two examples, so the time is O(epochs * triples * d) apart from the O(n) negative-sampling draw. The embedding tables hold (n + m) * d numbers, giving O((n + m) * d) space.",
        uses: [
            "Link prediction over knowledge graphs",
            "Representing entities with antisymmetric relations",
            "A component of question answering over structured facts",
        ],
        references: [
            "Trouillon, Welbl, Riedel, Gaussier, and Bouchard, Complex Embeddings for Simple Link Prediction, ICML 2016",
            "Bordes et al., Translating Embeddings for Modeling Multi-relational Data, NeurIPS 2013",
        ],
        workedExample:
            "With head (0.5, 0.1), relation (0.4, -0.2), and tail (0.3, 0.2), the product head times relation is (0.22, 0.02). Multiplying by the conjugate tail (0.3, -0.2) gives a real part of 0.07, so the triple scores 0.07. Swapping head and tail changes the sign of the imaginary contribution, which is why the score is not symmetric.",
    },
    id: "complex-embedding",
    name: "ComplEx Knowledge Graph Embedding",
    category: "ml-ai",
    complexity: { time: "O(epochs * triples * d)", space: "O((n + m) * d)" },
    defaultInput: {
        numEntities: 4,
        numRelations: 2,
        triples: [
            [0, 0, 1],
            [1, 0, 2],
            [2, 1, 3],
            [3, 1, 0],
        ],
        epochs: 3,
        learningRate: 0.05,
        seed: 11,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize entity and relation embeddings with small random values",
        "for each epoch and positive triple (head, relation, tail)",
        "sample a corrupted tail as a negative example",
        "compute the ComplEx scores and the logistic loss",
        "apply the gradient step to the embeddings",
        "done: report the learned scores",
    ],
};

export default module;
