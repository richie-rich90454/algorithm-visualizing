/** COBS round-trip against an independent decoder, plus frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./cobs-encoding";
import type { VisualFrame } from "@/types";

function encodedOf(input: unknown): number[] {
    const frames = [...mod.run(input)];
    const last = frames.at(-1) as VisualFrame;
    return last.meta["encoded"] as number[];
}

function decode(payload: number[]): number[] {
    const out: number[] = [];
    let index = 0;
    while (index < payload.length) {
        const code = payload[index] ?? 0;
        index += 1;
        for (let taken = 1; taken < code; taken += 1) {
            out.push(payload[index] ?? 0);
            index += 1;
        }
        if (code < 255 && index < payload.length) out.push(0);
    }
    return out;
}

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const ids = new Set<string>();
        frame.entities.forEach((entity) => {
            expect(entity.id).toBeTruthy();
            expect(ids.has(entity.id)).toBe(false);
            ids.add(entity.id);
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("COBS Encoding", () => {
    it("round-trips the default input through an independent decoder", () => {
        expect(decode(encodedOf(mod.defaultInput))).toEqual([0x11, 0x00, 0x22, 0x33, 0x00, 0x44]);
    });

    it("round-trips edge cases and never emits a zero byte", () => {
        for (const bytes of [[], [0], [0, 0, 0], [1, 2, 3], [255, 0, 255, 0], [7, 7, 0, 0, 7]]) {
            const encoded = encodedOf({ bytes });
            expect(encoded).not.toContain(0);
            expect(decode(encoded)).toEqual(bytes);
        }
    });

    it("handles a run long enough to overflow a block", () => {
        const bytes = Array.from({ length: 300 }, (_, index) => (index % 255) + 1);
        const encoded = encodedOf({ bytes });
        expect(Math.max(...encoded)).toBe(255);
        expect(decode(encoded)).toEqual(bytes);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
