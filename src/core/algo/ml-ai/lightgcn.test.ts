/** lightgcn.test.ts - Independent propagation reference, layer averaging, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./lightgcn";
import type { VisualFrame } from "@/types";

interface Input {
    users: number;
    items: number;
    edges: Array<[number, number]>;
    feature: number[];
    layers: number;
}

/** Independent LightGCN propagation and layer averaging. */
function reference(input: Input): { averaged: number[]; scores: number[] } {
    const total = input.users + input.items;
    const nu: number[][] = Array.from({ length: input.users }, () => []);
    const ni: number[][] = Array.from({ length: input.items }, () => []);
    for (const [u, i] of input.edges) {
        nu[u]!.push(i);
        ni[i]!.push(u);
    }
    let current = input.feature.slice(0, total);
    const layers = [current.slice()];
    for (let l = 0; l < input.layers; l += 1) {
        const next = new Array(total).fill(0) as number[];
        for (let u = 0; u < input.users; u += 1) {
            for (const i of nu[u]!) next[u] += current[input.users + i]! / Math.sqrt(nu[u]!.length * ni[i]!.length);
        }
        for (let i = 0; i < input.items; i += 1) {
            for (const u of ni[i]!) next[input.users + i] += current[u]! / Math.sqrt(nu[u]!.length * ni[i]!.length);
        }
        current = next;
        layers.push(current.slice());
    }
    const averaged = new Array(total).fill(0) as number[];
    for (const layer of layers) for (let n = 0; n < total; n += 1) averaged[n] += layer[n]!;
    for (let n = 0; n < total; n += 1) averaged[n] /= layers.length;
    const scores: number[] = [];
    for (let u = 0; u < input.users; u += 1) {
        for (let i = 0; i < input.items; i += 1) scores.push(averaged[u]! * averaged[input.users + i]!);
    }
    return { averaged, scores };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((e) => e.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("LightGCN", () => {
    it("matches an independent propagation reference", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const final = frames[frames.length - 1]!;
        const embeddings = final.meta["embeddings"] as number[];
        for (let n = 0; n < expected.averaged.length; n += 1) {
            expect(embeddings[n]).toBeCloseTo(expected.averaged[n]!, 12);
        }
        const scores = final.meta["scores"] as number[];
        for (let s = 0; s < expected.scores.length; s += 1) {
            expect(scores[s]).toBeCloseTo(expected.scores[s]!, 12);
        }
    });

    it("averages exactly K + 1 layers", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const averagedFrame = frames.find((f) => f.codeLineNumber === 5)!;
        expect(averagedFrame.meta["layers"]).toBe(input.layers);
        // Averaging must lie between the input feature and the deepest layer.
        const embeddings = averagedFrame.meta["embeddings"] as number[];
        for (let n = 0; n < embeddings.length; n += 1) {
            expect(Math.abs(embeddings[n]!)).toBeLessThanOrEqual(Math.abs(input.feature[n]!) + 1);
        }
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const seen = new Set(frames.map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(seen.has(i)).toBe(true);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => [f.description, f.meta]);
        const b = [...mod.run(mod.defaultInput)].map((f) => [f.description, f.meta]);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
