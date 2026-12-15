/** Independent table and hash oracle, frame shape, determinism, and termination for Pearson hashing. */
import { describe, expect, it } from "vitest";
import mod from "./pearson-hashing";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function referenceTable(): number[] {
    const table: number[] = [];
    for (let i = 0; i < 256; i += 1) table.push(i);
    let seed = 0x1234567;
    const next = (): number => {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        return seed >>> 0;
    };
    for (let i = 255; i > 0; i -= 1) {
        const j = next() % (i + 1);
        const tmp = table[i] as number;
        table[i] = table[j] as number;
        table[j] = tmp;
    }
    return table;
}

function referenceHash(text: string): number {
    const table = referenceTable();
    let h = 0;
    for (const char of text.split("")) h = table[(h ^ (char.charCodeAt(0) & 0xff)) & 0xff] as number;
    return h;
}

describe("Pearson Hashing", () => {
    for (const text of ["pearson", "a", "abracadabra", "The quick brown fox", "\u00e9\u00e8\u00ea"]) {
        it(`matches the reference fingerprint for "${text}"`, () => {
            const frames = [...mod.run({ text })];
            checkFrames(frames, text === "pearson");
            expect(frames[frames.length - 1]?.meta["fingerprint"]).toBe(referenceHash(text));
        });
    }

    it("recomputes each intermediate step from the previous one", () => {
        const text = "hashing";
        const frames = [...mod.run({ text })];
        const table = referenceTable();
        let expected = 0;
        const updates = frames.filter((frame) => frame.codeLineNumber === 3);
        updates.forEach((frame) => {
            const code = frame.meta["code"] as number;
            expected = table[(expected ^ code) & 0xff] as number;
            expect(frame.meta["after"]).toBe(expected);
            expect(frame.meta["hash"]).toBe(expected);
        });
        expect(expected).toBe(referenceHash(text));
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
