/** io-uring.test.ts - Independent ring model, FIFO completions, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./io-uring";
import type { VisualFrame } from "@/types";

interface Op {
    op: "read" | "write" | "fsync";
    slot?: number;
    value?: number;
}

function reference(ops: Op[]): { data: number[]; completions: string[] } {
    const data = new Array<number>(8).fill(0);
    const completions: string[] = [];
    ops.forEach((op, i) => {
        let result = 0;
        if (op.op === "read") result = data[op.slot ?? 0] ?? 0;
        if (op.op === "write") {
            data[op.slot ?? 0] = op.value ?? 0;
            result = op.value ?? 0;
        }
        completions.push(`${i}:${op.op}:${result}`);
    });
    return { data, completions };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(frame.entities.length);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        expect(Number(frame.meta["rows"])).toBe(3);
        expect(Array.isArray(frame.meta["data"])).toBe(true);
    });
}

describe("io-uring", () => {
    it("matches an independent FIFO ring model", () => {
        const input = mod.defaultInput as { queueSize: number; ops: Op[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input.ops);
        const final = frames[frames.length - 1]!;
        expect(final.meta["completions"]).toEqual(expected.completions);
        expect(final.meta["data"]).toEqual(expected.data);
        expect(final.meta["sqHead"]).toBe(input.ops.length);
        expect(final.meta["cqHead"]).toBe(input.ops.length);
    });

    it("posts exactly one completion per submission in order", () => {
        const ops: Op[] = [
            { op: "write", slot: 0, value: 3 },
            { op: "write", slot: 1, value: 8 },
            { op: "read", slot: 1 },
            { op: "read", slot: 0 },
            { op: "fsync" },
        ];
        const frames = [...mod.run({ queueSize: 5, ops })];
        const final = frames[frames.length - 1]!;
        const completions = final.meta["completions"] as string[];
        expect(completions.length).toBe(ops.length);
        completions.forEach((entry, i) => expect(entry.startsWith(`${i}:`)).toBe(true));
        expect(completions).toEqual(reference(ops).completions);
    });

    it("references every pseudocode line across the default run", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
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
