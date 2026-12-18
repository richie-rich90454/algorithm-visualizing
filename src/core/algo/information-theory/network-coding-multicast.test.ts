/**
 * network-coding-multicast.test.ts - Truth table and graph shape checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./network-coding-multicast";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(7);
        expect(frame.edges.length).toBe(9);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(edge.directed).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["family"]).toBe("network-coding-multicast");
    });
}

describe("Network Coding Multicast", () => {
    it("delivers both bits to both receivers for every input pair", () => {
        for (const b1 of [0, 1]) {
            for (const b2 of [0, 1]) {
                const frames = [...mod.run({ b1, b2 })];
                checkFrames(frames);
                const final = frames[frames.length - 1];
                expect(final?.meta["success"]).toBe(true);
                expect(final?.meta["xor"]).toBe(b1 ^ b2);
                expect([final?.meta["recovered1"], final?.meta["recovered2"]]).toEqual([b2, b1]);
                expect(final?.entities.filter((entity) => entity.state === "sorted")).toHaveLength(
                    2,
                );
            }
        }
    });

    it("matches the xor decoding oracle", () => {
        for (const b1 of [0, 1]) {
            for (const b2 of [0, 1]) {
                const xor = b1 ^ b2;
                expect(b1 ^ xor).toBe(b2);
                expect(b2 ^ xor).toBe(b1);
            }
        }
    });

    it("labels the shared edge with the xor", () => {
        const frames = [...mod.run({ b1: 1, b2: 0 })];
        const shared = frames[frames.length - 1]?.edges.find((edge) => edge.id === "M-N");
        expect(shared?.label).toBe("1");
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
