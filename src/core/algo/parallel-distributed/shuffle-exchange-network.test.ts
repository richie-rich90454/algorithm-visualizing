/** shuffle-exchange-network.test.ts - Exhaustive bit-fixing oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./shuffle-exchange-network";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], nodes: number): void {
    expect(frames.length).toBeGreaterThan(5);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(nodes);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges.length).toBe(2 * nodes);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        covered.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(covered.has(line)).toBe(true);
    }
}

describe("Shuffle-Exchange Network Routing", () => {
    it("routes the default permutation completely", () => {
        const input = mod.defaultInput as { bits: number; permutation: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, 1 << input.bits);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["positions"]).toEqual(input.permutation);
        expect(final?.["unrouted"]).toBe("");
    });

    it("routes every source to every destination in at most two n minus one rounds", () => {
        const bits = 3;
        const nodes = 1 << bits;
        for (let source = 0; source < nodes; source += 1) {
            for (let destination = 0; destination < nodes; destination += 1) {
                const permutation = Array.from({ length: nodes }, (_, index) => index);
                if (source !== destination) {
                    permutation[source] = destination;
                    permutation[destination] = source;
                }
                const frames = [...mod.run({ bits, permutation })];
                const final = frames[frames.length - 1]?.meta;
                const positions = final?.["positions"] as number[];
                expect(positions[source]).toBe(destination);
                expect(positions).toEqual(permutation);
                expect(Number(final?.["rounds"])).toBeLessThanOrEqual(2 * bits - 1);
            }
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
