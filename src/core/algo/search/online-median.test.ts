/**
 * online-median.test.ts – Correctness, frame-shape, termination and
 * determinism checks for Online Median.
 */

import { describe, expect, it } from "vitest";
import onlineMedian, { onlineMedians } from "./online-median";

function framesFor(input: unknown) {
    return [...onlineMedian.run(input)];
}

function lcg(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state;
    };
}

function bruteForceMedians(stream: number[]): number[] {
    const out: number[] = [];
    for (let i = 0; i < stream.length; i += 1) {
        const prefix = stream.slice(0, i + 1).sort((a, b) => a - b);
        const mid = Math.floor(prefix.length / 2);
        out.push(
            prefix.length % 2 === 1
                ? (prefix[mid] as number)
                : ((prefix[mid - 1] as number) + (prefix[mid] as number)) / 2,
        );
    }
    return out;
}

function checkFrameShape(frames: ReturnType<typeof framesFor>) {
    const lines = onlineMedian.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.layout).toBe(onlineMedian.visualType);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const entity of frame.entities) expect(typeof entity.value).toBe("number");
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Online Median (Two Heaps)", () => {
    it("matches brute force on random streams", () => {
        const rand = lcg(30303);
        for (let trial = 0; trial < 40; trial += 1) {
            const length = rand() % 30;
            const stream = Array.from({ length }, () => (rand() % 80) - 40);
            expect(onlineMedians(stream)).toEqual(bruteForceMedians(stream));
        }
    });

    it("handles an empty stream and duplicates", () => {
        expect(onlineMedians([])).toEqual([]);
        expect(onlineMedians([4, 4, 4])).toEqual([4, 4, 4]);
        expect(onlineMedians([1, 2])).toEqual([1, 1.5]);
    });

    it("emits well-formed frames that terminate and cover the pseudocode", () => {
        const frames = framesFor(onlineMedian.defaultInput);
        expect(frames.length).toBeGreaterThan(4);
        checkFrameShape(frames);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = onlineMedian.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic: running twice returns identical frames", () => {
        const first = framesFor(onlineMedian.defaultInput);
        const second = framesFor(onlineMedian.defaultInput);
        expect(second).toEqual(first);
    });
});
