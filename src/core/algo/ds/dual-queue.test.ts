/**
 * dual-queue.test.ts – Oracle check, frame shape, termination, determinism.
 *
 * The oracle is a plain FIFO with a waiting-consumer counter. It never looks
 * at the node representation, so a mistake in request hand-off shows up as a
 * mismatch in the delivered sequence.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./dual-queue";

const operations = [
    { op: "produce", value: 4 },
    { op: "produce", value: 8 },
    { op: "consume" },
    { op: "consume" },
    { op: "consume" },
    { op: "produce", value: 15 },
    { op: "consume" },
    { op: "produce", value: 16 },
    { op: "produce", value: 23 },
    { op: "consume" },
];

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function oracle(): { delivered: number[]; remaining: number; waiting: number } {
    const items: number[] = [];
    let waiting = 0;
    const delivered: number[] = [];
    for (const operation of operations) {
        if (operation.op === "produce") {
            if (waiting > 0) {
                waiting -= 1;
                delivered.push(operation.value as number);
            } else {
                items.push(operation.value as number);
            }
        } else if (items.length > 0) {
            delivered.push(items.shift() as number);
        } else {
            waiting += 1;
        }
    }
    return { delivered, remaining: items.length, waiting };
}

describe("Dual Queue", () => {
    it("delivers values exactly like a plain FIFO", () => {
        const expected = oracle();
        const frames = drain({ operations });
        const finalDelivered = String(frames[frames.length - 1].meta.delivered);
        expect(finalDelivered).toBe(expected.delivered.join(","));
        const last = frames[frames.length - 1];
        const dataNodes = last.entities.filter((entity) => entity.metadata.kind === "data").length;
        expect(dataNodes).toBe(expected.remaining);
        expect(last.meta.requests).toBe(expected.waiting);
    });

    it("never revises the delivered prefix", () => {
        const expected = oracle().delivered.join(",");
        for (const frame of drain({ operations })) {
            const delivered = String(frame.meta.delivered);
            expect(expected.startsWith(delivered)).toBe(true);
        }
    });

    it("keeps every node in one of the two roles", () => {
        const frames = drain(mod.defaultInput);
        for (const frame of frames) {
            for (const entity of frame.entities) {
                if (entity.id === "empty") continue;
                expect(["data", "request"]).toContain(entity.metadata.kind);
                expect(typeof entity.metadata.fulfilled).toBe("boolean");
            }
        }
    });

    it("emits well-formed frames", () => {
        const frames = drain(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            for (const entity of frame.entities) {
                expect(["node", "edge", "cell", "bar", "character"]).toContain(entity.type);
                expect(typeof entity.metadata.row).toBe("number");
                expect(typeof entity.metadata.col).toBe("number");
            }
        });
    });

    it("references every pseudocode line", () => {
        const seen = new Set(drain(mod.defaultInput).map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(seen.has(index)).toBe(true));
    });

    it("is deterministic", () => {
        expect(drain(mod.defaultInput)).toEqual(drain(mod.defaultInput));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
