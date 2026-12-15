/** Editex: independent matrix oracle, documented distances, and frame shape. */
import { describe, expect, it } from "vitest";
import mod from "./editex";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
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

const REF_GROUPS = ["AEIOUY", "BP", "CKQ", "DT", "LR", "MN", "GJ", "FPV", "SXZ"];
const REF_GROUPED = "ABCDEFGIJKLMNOPQRSTUVXYZ";

function refR(a: string, b: string): number {
    if (a === b) return 0;
    if (a.length === 1 && b.length === 1 && REF_GROUPED.includes(a) && REF_GROUPED.includes(b)) {
        for (const group of REF_GROUPS) if (group.includes(a) && group.includes(b)) return 1;
    }
    return 2;
}

function refD(a: string, b: string): number {
    return a !== b && (a === "H" || a === "W") ? 1 : refR(a, b);
}

function reference(rawA: string, rawB: string): number {
    const s = rawA.toUpperCase().replace(/[^A-Z]/g, "");
    const t = rawB.toUpperCase().replace(/[^A-Z]/g, "");
    const m = s.length;
    const n = t.length;
    const table: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
    for (let i = 1; i <= m; i += 1) table[i]![0] = (table[i - 1]?.[0] ?? 0) + refD(s[i - 1] ?? "", s[i] ?? "");
    for (let j = 1; j <= n; j += 1) table[0]![j] = (table[0]?.[j - 1] ?? 0) + refD(t[j - 1] ?? "", t[j] ?? "");
    for (let i = 1; i <= m; i += 1) {
        for (let j = 1; j <= n; j += 1) {
            table[i]![j] = Math.min(
                (table[i - 1]?.[j] ?? 0) + refD(s[i - 1] ?? "", s[i] ?? ""),
                (table[i]?.[j - 1] ?? 0) + refD(t[j - 1] ?? "", t[j] ?? ""),
                (table[i - 1]?.[j - 1] ?? 0) + refR(s[i - 1] ?? "", t[j - 1] ?? ""),
            );
        }
    }
    return Math.min(table[m]?.[n] ?? 0, Math.max(m, n) * 2);
}

function finalMeta(frames: VisualFrame[]): Record<string, unknown> {
    return (frames[frames.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

describe("Editex", () => {
    it("reports the documented distances", () => {
        const cases: Array<[string, string, number]> = [
            ["cat", "hat", 2],
            ["Niall", "Neil", 2],
            ["aluminum", "Catalan", 12],
            ["ATCG", "TAGC", 6],
        ];
        for (const [a, b, distance] of cases) {
            expect(finalMeta([...mod.run({ a, b })])["distance"]).toBe(distance);
        }
    });

    it("agrees with an independent matrix implementation", () => {
        const pairs: Array<[string, string]> = [
            ["cat", "hat"],
            ["Niall", "Neil"],
            ["aluminum", "Catalan"],
            ["ATCG", "TAGC"],
            ["smith", "smyth"],
            ["knight", "night"],
            ["", "abc"],
            ["same", "same"],
        ];
        for (const [a, b] of pairs) {
            const frames = [...mod.run({ a, b })];
            checkFrames(frames);
            expect(finalMeta(frames)["distance"]).toBe(reference(a, b));
        }
    });

    it("is symmetric on equal-length letter pairs without silent letters", () => {
        expect(finalMeta([...mod.run({ a: "cat", b: "dog" })])["distance"]).toBe(
            finalMeta([...mod.run({ a: "dog", b: "cat" })])["distance"],
        );
    });

    it("is deterministic and covers the pseudocode", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, true);
        expect(second.map((frame) => frame.meta)).toEqual(first.map((frame) => frame.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
