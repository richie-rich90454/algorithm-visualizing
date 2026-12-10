/** merkle-damgard-construction.test.ts - BigInt reference, multi-block, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./merkle-damgard-construction";
import type { VisualFrame } from "@/types";

/** Independent reference using BigInt arithmetic instead of 32-bit integer tricks. */
function reference(message: string): { digest: string; padded: number[] } {
    const bytes = [...message].map((ch) => ch.charCodeAt(0) & 0xff);
    const padded = [...bytes, 0x80];
    while (padded.length % 16 !== 8) padded.push(0);
    const bitLength = BigInt(bytes.length * 8);
    for (let i = 7; i >= 0; i -= 1) padded.push(Number((bitLength >> BigInt(i * 8)) & 0xffn));
    let state = 0x811c9dc5n;
    const mask = 0xffffffffn;
    for (let word = 0; word < padded.length / 4; word += 1) {
        const value = padded
            .slice(word * 4, word * 4 + 4)
            .reduce((acc, byte) => (acc << 8n) | BigInt(byte), 0n);
        state = (state ^ value) & mask;
        state = (state * 16777619n) & mask;
        state = ((state << 13n) | (state >> 19n)) & mask;
    }
    return { digest: state.toString(16).padStart(8, "0"), padded };
}

function checkFrames(frames: VisualFrame[], paddedLength: number): void {
    expect(frames.length).toBeGreaterThan(5);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(4 + (frame.meta["padded"] as number[]).length);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        covered.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(covered.has(line)).toBe(true);
    }
    expect((frames[frames.length - 1]?.meta["padded"] as number[]).length).toBe(paddedLength);
}

describe("Merkle-Damgard construction", () => {
    it("matches the BigInt reference on the default message", () => {
        const input = mod.defaultInput as { message: string };
        const frames = [...mod.run(input)];
        const expected = reference(input.message);
        checkFrames(frames, expected.padded.length);
        expect(frames[frames.length - 1]?.meta["digest"]).toBe(expected.digest);
    });

    it("matches the reference across one-block and multi-block messages", () => {
        const messages = ["", "A", "MERKLE", "MERKLE-DAMGARD", "a message spanning several blocks"];
        for (const message of messages) {
            const frames = [...mod.run({ message })];
            const expected = reference(message);
            checkFrames(frames, expected.padded.length);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["digest"]).toBe(expected.digest);
            expect(final?.["padded"]).toEqual(expected.padded);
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
