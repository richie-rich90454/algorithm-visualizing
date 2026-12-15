/**
 * bip-buffer.test.ts – Companion test for the Bip Buffer.
 */

import { describe, expect, it } from "vitest";
import mod from "./bip-buffer";

type Operation = ["write", number] | ["read"];

interface BipInput {
    capacity: number;
    operations: Operation[];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function fifoOracle(operations: Operation[], capacity: number) {
    const queue: number[] = [];
    const reads: number[] = [];
    for (const operation of operations) {
        if (operation[0] === "write") {
            if (queue.length < capacity) queue.push(operation[1]);
        } else if (queue.length > 0) {
            reads.push(queue.shift() as number);
        }
    }
    return { reads, queue };
}

describe("Bip Buffer", () => {
    it("declares complete metadata and education", () => {
        expect(mod.id).toBe("bip-buffer");
        expect(mod.name).toBe("Bip Buffer");
        expect(mod.category).toBe("data-structures");
        expect(mod.pseudocode?.length).toBeGreaterThanOrEqual(5);
        expect(mod.pseudocode?.length).toBeLessThanOrEqual(12);
        const education = mod.education;
        expect(education).toBeDefined();
        expect(education?.intuition.length).toBeGreaterThan(0);
        expect(education?.invariants.length).toBeGreaterThan(0);
        expect(education?.correctness.length).toBeGreaterThan(0);
        expect(education?.complexityRationale.length).toBeGreaterThan(0);
        expect(education?.uses.length).toBeGreaterThan(0);
        expect(education?.references.length).toBeGreaterThan(0);
        expect(education?.workedExample.length).toBeGreaterThan(0);
    });

    it("emits well-formed frames that terminate", () => {
        const input = mod.defaultInput as BipInput;
        const frames = collect(input);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(input.capacity);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(mod.pseudocode?.length ?? 0);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
        });
    });

    it("matches an independent FIFO oracle", () => {
        const input = mod.defaultInput as BipInput;
        const oracle = fifoOracle(input.operations, input.capacity);
        const frames = collect(input);
        const last = frames[frames.length - 1];
        expect(last?.meta.readSequence).toBe(oracle.reads.join(","));
    });

    it("is deterministic", () => {
        const first = JSON.stringify(collect(mod.defaultInput));
        const second = JSON.stringify(collect(mod.defaultInput));
        expect(first).toBe(second);
    });
});
