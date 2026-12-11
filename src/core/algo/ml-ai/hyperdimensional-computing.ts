/**
 * hyperdimensional-computing.ts - Hyperdimensional Computing Classifier
 *
 * Each item is mapped to a random bipolar hypervector. Items of the same class
 * are bundled by element-wise summation and thresholded back to a bipolar
 * prototype. A query vector is classified by cosine similarity to those
 * prototypes. Vectors are short (16 dimensions) so every component is visible,
 * and all randomness comes from a seeded generator.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function randomBipolar(dim: number, rng: () => number): number[] {
    return Array.from({ length: dim }, () => (rng() < 0.5 ? -1 : 1));
}

function bundle(vectors: number[][], dim: number): number[] {
    const sum = new Array<number>(dim).fill(0);
    for (const vector of vectors) {
        for (let index = 0; index < dim; index += 1) {
            sum[index] = (sum[index] ?? 0) + (vector[index] ?? 0);
        }
    }
    return sum;
}

function threshold(vector: number[]): number[] {
    return vector.map((value) => (value >= 0 ? 1 : -1));
}

function cosine(a: number[], b: number[]): number {
    let dot = 0;
    for (let index = 0; index < a.length; index += 1) {
        dot += (a[index] ?? 0) * (b[index] ?? 0);
    }
    return dot / Math.max(1, a.length);
}

function makeVectorBars(
    vector: number[],
    activeClass: number,
    classes: number,
    done: boolean,
): VisualEntity[] {
    return vector.map((value, index) => {
        let state: EntityState = done ? "sorted" : "idle";
        if (!done && activeClass >= 0 && index === activeClass) {
            state = "active";
        }
        return {
            id: `dim-${index}`,
            type: "bar" as const,
            label: `${value}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { dim: index, value, classes },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { dimension?: number; labels?: number[]; seed?: number } | null) ?? {};
    const dim = Math.max(2, Math.floor(typeof task.dimension === "number" ? task.dimension : 16));
    const labels: number[] = Array.isArray(task.labels)
        ? task.labels.map((label) => (Number(label) === 1 ? 1 : 0))
        : [0, 0, 0, 1, 1, 1];
    const itemCount = labels.length;
    const classCount = Math.max(1, Math.max(...labels) + 1);
    const seed = typeof task.seed === "number" ? task.seed : 1234;
    const rng = mulberry32(seed);
    const itemVectors = labels.map(() => randomBipolar(dim, rng));

    const base = itemVectors[0] ?? new Array<number>(dim).fill(1);
    const query = base.map((value, index) => (index < 2 ? -value : value));

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeVectorBars(new Array<number>(dim).fill(0), -1, classCount, false),
        edges: [],
        description: `Hyperdimensional classifier over ${dim} dimensions, ${itemCount} items, and ${classCount} classes.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            dimension: dim,
            itemCount,
            classCount,
            labels: labels.slice(),
            itemVectors: itemVectors.map((vector) => vector.slice()),
        },
    };
    step += 1;

    for (let item = 0; item < itemCount; item += 1) {
        yield {
            stepNumber: step,
            entities: makeVectorBars(itemVectors[item] ?? [], -1, classCount, false),
            edges: [],
            description: `Item ${item} of class ${labels[item]} gets a random bipolar hypervector.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { item, label: labels[item] ?? 0 },
        };
        step += 1;
    }

    const prototypes: number[][] = [];
    for (let cls = 0; cls < classCount; cls += 1) {
        const members = itemVectors.filter((_vector, index) => labels[index] === cls);
        const sum = bundle(members, dim);
        yield {
            stepNumber: step,
            entities: makeVectorBars(sum, -1, classCount, false),
            edges: [],
            description: `Bundle: class ${cls} sums its ${members.length} item vectors component by component.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { class: cls, members: members.length, bundle: sum.slice() },
        };
        step += 1;
        const prototype = threshold(sum);
        prototypes.push(prototype);
        yield {
            stepNumber: step,
            entities: makeVectorBars(prototype, -1, classCount, false),
            edges: [],
            description: `Threshold: class ${cls} keeps the sign of each sum as its prototype.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { class: cls, prototype: prototype.slice() },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeVectorBars(query, -1, classCount, false),
        edges: [],
        description: `Query vector flipped its first two bits away from item zero.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { query: query.slice() },
    };
    step += 1;

    const similarities = prototypes.map((prototype) => Number(cosine(prototype, query).toFixed(6)));
    for (let cls = 0; cls < classCount; cls += 1) {
        yield {
            stepNumber: step,
            entities: makeVectorBars(prototypes[cls] ?? [], cls, classCount, false),
            edges: [],
            description: `Cosine similarity between the query and prototype ${cls} is ${(similarities[cls] ?? 0).toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { class: cls, similarities: similarities.slice() },
        };
        step += 1;
    }

    let prediction = 0;
    for (let cls = 1; cls < classCount; cls += 1) {
        if ((similarities[cls] ?? 0) > (similarities[prediction] ?? 0)) {
            prediction = cls;
        }
    }
    yield {
        stepNumber: step,
        entities: makeVectorBars(prototypes[prediction] ?? [], prediction, classCount, true),
        edges: [],
        description: `Predicted class ${prediction} from the largest similarity ${(similarities[prediction] ?? 0).toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            prediction,
            similarities: similarities.slice(),
            prototypes: prototypes.map((prototype) => prototype.slice()),
        },
    };
}

/** The hyperdimensional computing module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A hypervector is a long pattern of plus and minus ones, and whole objects can be represented by combining them. Bundling adds vectors so the result resembles each input, binding multiplies them so the result resembles neither, and similarity is just a normalized dot product. Classes are learned by averaging the vectors of their members and keeping the majority sign in each dimension.",
        invariants: [
            "Every item vector and every prototype has entries in {+1, -1}.",
            "The bundle of a class is the element-wise sum of its member vectors.",
            "A prototype entry is +1 exactly when the corresponding bundle sum is nonnegative.",
        ],
        correctness:
            "Bundling followed by thresholding computes the per-dimension majority sign of a class, which is the nearest bipolar vector to the class centroid in squared distance. For a query, the cosine similarities rank prototypes by their normalized overlap, so choosing the largest one is the maximum-likelihood decision for a nearest-prototype classifier. Because all vectors share the same norm, the ranking by cosine equals the ranking by dot product.",
        complexityRationale:
            "Each item vector takes O(dimension) time to draw, bundling visits every member once per dimension, and scoring a query costs O(classes * dimension). Space is O(items * dimension) for the stored vectors.",
        uses: [
            "Lightweight classification on microcontrollers and FPGAs",
            "Robust hashing and associative memory",
            "A bridge between connectionist and symbolic representations",
        ],
        references: [
            "Kanerva, Hyperdimensional Computing: An Introduction to Computing in Distributed Representation, 2009",
            "Rahimi, Recchia, Kanerva, and Rabaey, A Robust and Energy-Efficient Classifier Using Brain-Inspired Hyperdimensional Computing, 2016",
        ],
        workedExample:
            "With three items per class and sixteen dimensions, each class bundle is a sum between minus three and three in every dimension. Taking the sign gives a prototype that matches the majority of its members. A query that differs from a member in two bits still has the largest cosine with that member's class prototype, so it is classified correctly.",
    },
    id: "hyperdimensional-computing",
    name: "Hyperdimensional Computing",
    category: "ml-ai",
    complexity: { time: "O(classes * d + items * d)", space: "O(items * d)" },
    defaultInput: { dimension: 16, labels: [0, 0, 0, 1, 1, 1], seed: 1234 },
    visualType: "array",
    run,
    pseudocode: [
        "choose the hypervector dimension and seed the generator",
        "assign each item a random bipolar hypervector",
        "for each class bundle its item vectors by summing",
        "threshold the bundle to recover a bipolar prototype",
        "compare the query with every prototype by cosine similarity",
        "done: predict the class with the largest similarity",
    ],
};

export default module;
