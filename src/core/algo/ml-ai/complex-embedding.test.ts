/** complex-embedding.test.ts - Independent complex-gradient oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./complex-embedding";
import type { VisualFrame } from "@/types";

type C = [number, number];
interface Input {
    numEntities: number;
    numRelations: number;
    triples: Array<[number, number, number]>;
    epochs: number;
    learningRate: number;
    seed: number;
}

function mul(a: C, b: C): C {
    return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
}
function conj(a: C): C {
    return [a[0], -a[1]];
}
function realScore(head: C, relation: C, tail: C): number {
    return mul(mul(head, relation), conj(tail))[0];
}

function unpack(params: number[], entities: number, index: number): C {
    return [params[index * 2]!, params[index * 2 + 1]!];
}
function unpackRelation(params: number[], entities: number, index: number): C {
    const offset = entities * 2 + index * 2;
    return [params[offset]!, params[offset + 1]!];
}

function checkFrames(frames: VisualFrame[], entities: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(entities);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber!);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("ComplExEmbedding", () => {
    it("matches an independent complex score and gradient step", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.numEntities);
        const updates = frames.filter((frame) => frame.codeLineNumber === 4);
        expect(updates.length).toBe(input.epochs * input.triples.length * 2);
        for (const frame of updates) {
            const head = frame.meta["head"] as number;
            const relation = frame.meta["relation"] as number;
            const tail = frame.meta["tail"] as number;
            const label = frame.meta["label"] as number;
            const lr = frame.meta["learningRate"] as number;
            const before = frame.meta["before"] as number[];
            const after = frame.meta["after"] as number[];

            const h = unpack(before, input.numEntities, head);
            const r = unpackRelation(before, input.numEntities, relation);
            const t = unpack(before, input.numEntities, tail);
            expect(realScore(h, r, t)).toBeCloseTo(frame.meta["score"] as number, 6);

            const dl = -label / (1 + Math.exp(label * (frame.meta["score"] as number)));
            const gradHead = mul(conj(r), t);
            const gradTail = mul(h, r);
            const gradRel = mul(conj(h), t);
            const expected = [...before];
            const apply = (index: number, gradient: C) => {
                expected[index * 2] = expected[index * 2]! - lr * dl * gradient[0];
                expected[index * 2 + 1] = expected[index * 2 + 1]! - lr * dl * gradient[1];
            };
            apply(head, gradHead);
            apply(tail, gradTail);
            const relOffset = input.numEntities * 2 + relation * 2;
            expected[relOffset] = expected[relOffset]! - lr * dl * gradRel[0];
            expected[relOffset + 1] = expected[relOffset + 1]! - lr * dl * gradRel[1];

            expected.forEach((value, index) => expect(after[index]!).toBeCloseTo(value, 6));
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)].map(
            (frame) => frame.meta["after"] ?? frame.meta["params"],
        );
        const second = [...mod.run(input)].map(
            (frame) => frame.meta["after"] ?? frame.meta["params"],
        );
        expect(first).toEqual(second);
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
