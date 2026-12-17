/** svd-plus-plus.test.ts - Independent SVD++ oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./svd-plus-plus";
import type { VisualFrame } from "@/types";

type Rating = [number, number, number];
interface Input {
    users: number;
    items: number;
    ratings: Rating[];
    epochs: number;
    learningRate: number;
    regularization: number;
    seed: number;
}

function rng(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function dot(a: number[], b: number[]): number {
    return a.reduce((sum, value, index) => sum + value * (b[index] ?? 0), 0);
}

/** Independent SVD++ training returning predictions and RMSE. */
function oracle(input: Input): { predictions: number[][]; rmse: number } {
    const random = rng(input.seed);
    const dim = 2;
    const implicit: number[][] = Array.from({ length: input.users }, () => []);
    for (const [user, item] of input.ratings) {
        if (!implicit[user]!.includes(item)) {
            implicit[user]!.push(item);
        }
    }
    const mu = input.ratings.reduce((sum, entry) => sum + entry[2], 0) / input.ratings.length;
    const bu = new Array<number>(input.users).fill(0);
    const bi = new Array<number>(input.items).fill(0);
    const p = Array.from({ length: input.users }, () =>
        Array.from({ length: dim }, () => (random() * 2 - 1) * 0.1),
    );
    const q = Array.from({ length: input.items }, () =>
        Array.from({ length: dim }, () => (random() * 2 - 1) * 0.1),
    );
    const y = Array.from({ length: input.items }, () =>
        Array.from({ length: dim }, () => (random() * 2 - 1) * 0.1),
    );

    const extraOf = (user: number): number[] => {
        const members = implicit[user]!;
        const norm = members.length === 0 ? 0 : 1 / Math.sqrt(members.length);
        return Array.from(
            { length: dim },
            (_unused, d) => members.reduce((sum, item) => sum + y[item]![d]!, 0) * norm,
        );
    };
    const predict = (user: number, item: number): number => {
        const extra = extraOf(user);
        const combined = p[user]!.map((value, d) => value + extra[d]!);
        return mu + bu[user]! + bi[item]! + dot(q[item]!, combined);
    };

    for (let epoch = 0; epoch < input.epochs; epoch += 1) {
        for (const [user, item, value] of input.ratings) {
            const extra = extraOf(user);
            const prediction = predict(user, item);
            const error = value - prediction;
            const pOld = [...p[user]!];
            const qOld = [...q[item]!];
            bu[user] = bu[user]! + input.learningRate * (error - input.regularization * bu[user]!);
            bi[item] = bi[item]! + input.learningRate * (error - input.regularization * bi[item]!);
            p[user] = pOld.map(
                (entry, d) =>
                    entry + input.learningRate * (error * qOld[d]! - input.regularization * entry),
            );
            q[item] = qOld.map(
                (entry, d) =>
                    entry +
                    input.learningRate *
                        (error * (pOld[d]! + extra[d]!) - input.regularization * entry),
            );
            const norm = implicit[user]!.length === 0 ? 0 : 1 / Math.sqrt(implicit[user]!.length);
            for (const implicitItem of implicit[user]!) {
                for (let d = 0; d < dim; d += 1) {
                    y[implicitItem]![d] =
                        y[implicitItem]![d]! +
                        input.learningRate *
                            (error * norm * qOld[d]! - input.regularization * y[implicitItem]![d]!);
                }
            }
        }
    }

    const predictions = Array.from({ length: input.users }, (_unused, user) =>
        Array.from({ length: input.items }, (_item, item) =>
            Number(predict(user, item).toFixed(6)),
        ),
    );
    const squared = input.ratings.reduce(
        (sum, [user, item, value]) => sum + (value - predict(user, item)) ** 2,
        0,
    );
    return { predictions, rmse: Math.sqrt(squared / input.ratings.length) };
}

function checkFrames(frames: VisualFrame[], users: number, items: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(users * items);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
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

describe("SvdPlusPlus", () => {
    it("matches an independent SVD++ oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.users, input.items);
        const expected = oracle(input);
        const final = frames[frames.length - 1]!.meta;
        expect(final["predictions"]).toEqual(expected.predictions);
        expect(final["rmse"] as number).toBeCloseTo(expected.rmse, 5);
    });

    it("reports predictions that are consistent with the stored components", () => {
        const input = mod.defaultInput as Input;
        for (const frame of mod.run(input)) {
            if (
                frame.codeLineNumber === 4 &&
                Array.isArray(frame.meta["p"]) &&
                Array.isArray(frame.meta["q"])
            ) {
                const p = frame.meta["p"] as number[];
                const q = frame.meta["q"] as number[];
                const extra = frame.meta["implicitPart"] as number[];
                const combined = p.map((value, d) => value + extra[d]!);
                const expected =
                    (frame.meta["mu"] as number) +
                    (frame.meta["bu"] as number) +
                    (frame.meta["bi"] as number) +
                    dot(q, combined);
                expect(frame.meta["prediction"] as number).toBeCloseTo(expected, 9);
            }
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)].map((frame) => frame.meta["rmse"]);
        const second = [...mod.run(input)].map((frame) => frame.meta["rmse"]);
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
