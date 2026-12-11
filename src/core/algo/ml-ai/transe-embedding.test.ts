/** transe-embedding.test.ts - Independent replay, unit-norm property, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./transe-embedding";
import type { VisualFrame } from "@/types";

interface Input {
    entities: number;
    relations: number;
    dimension: number;
    triples: number[][];
    epochs: number;
    margin: number;
    learningRate: number;
    seed: number;
}

function replay(input: Input): number[][] {
    const state = { s: input.seed >>> 0 };
    const random = (): number => {
        state.s = (Math.imul(1664525, state.s) + 1013904223) >>> 0;
        return (state.s + 0.5) / 4294967296;
    };
    const norm = (vector: number[]): number => Math.sqrt(vector.reduce((total, value) => total + value * value, 0));
    const normalize = (vector: number[]): number[] => {
        const length = norm(vector);
        return length > 0 ? vector.map((value) => value / length) : vector.slice();
    };
    const embeddings = Array.from({ length: input.entities }, () =>
        Array.from({ length: input.dimension }, () => random() - 0.5),
    );
    const relations = Array.from({ length: input.relations }, () =>
        Array.from({ length: input.dimension }, () => random() - 0.5),
    );
    for (let i = 0; i < input.entities; i += 1) {
        embeddings[i] = normalize(embeddings[i]!);
    }
    for (let epoch = 0; epoch < input.epochs; epoch += 1) {
        for (const triple of input.triples) {
            const [head, relation, tail] = triple;
            if (head === undefined || relation === undefined || tail === undefined) {
                continue;
            }
            let negative = Math.floor(random() * input.entities) % input.entities;
            let guard = 0;
            while (negative === tail && guard < input.entities * 2) {
                negative = Math.floor(random() * input.entities) % input.entities;
                guard += 1;
            }
            if (negative === tail) {
                negative = (tail + 1) % input.entities;
            }
            const positiveDelta = embeddings[head]!.map(
                (value, d) => value + relations[relation]![d]! - embeddings[tail]![d]!,
            );
            const dPos = norm(positiveDelta);
            const negativeDelta = embeddings[head]!.map(
                (value, d) => value + relations[relation]![d]! - embeddings[negative]![d]!,
            );
            const dNeg = norm(negativeDelta);
            const loss = Math.max(0, input.margin + dPos - dNeg);
            if (loss > 0 && dPos > 0 && dNeg > 0) {
                const positiveGradient = positiveDelta.map((value) => value / dPos);
                const negativeGradient = negativeDelta.map((value) => value / dNeg);
                for (let d = 0; d < input.dimension; d += 1) {
                    embeddings[head]![d] = embeddings[head]![d]! - input.learningRate * positiveGradient[d]!;
                    relations[relation]![d] = relations[relation]![d]! - input.learningRate * positiveGradient[d]!;
                    embeddings[tail]![d] = embeddings[tail]![d]! + input.learningRate * positiveGradient[d]!;
                    embeddings[negative]![d] = embeddings[negative]![d]! - input.learningRate * negativeGradient[d]!;
                }
            }
            for (let i = 0; i < input.entities; i += 1) {
                embeddings[i] = normalize(embeddings[i]!);
            }
        }
    }
    return embeddings;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
    });
}

describe("TransE", () => {
    const input: Input = {
        entities: 4,
        relations: 2,
        dimension: 2,
        triples: [
            [0, 0, 1],
            [1, 0, 2],
            [2, 1, 3],
            [3, 1, 0],
        ],
        epochs: 2,
        margin: 1,
        learningRate: 0.1,
        seed: 17,
    };

    it("matches an independent replay of the margin updates", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = replay(input);
        const flat = frames[frames.length - 1]!.meta["embeddings"] as number[];
        expected.flat().forEach((value, index) => expect(flat[index]).toBeCloseTo(value, 10));
    });

    it("keeps every entity embedding on the unit sphere", () => {
        const frames = [...mod.run(input)];
        const flat = frames[frames.length - 1]!.meta["embeddings"] as number[];
        for (let entity = 0; entity < input.entities; entity += 1) {
            let length = 0;
            for (let d = 0; d < input.dimension; d += 1) {
                length += flat[entity * input.dimension + d]! ** 2;
            }
            expect(Math.sqrt(length)).toBeCloseTo(1, 10);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(input)])).toBe(JSON.stringify([...mod.run(input)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(input.epochs * input.triples.length * 7 + 2);
        expect(generator.next().done).toBe(true);
    });
});
