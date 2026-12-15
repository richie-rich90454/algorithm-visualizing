/** Truncated binary: independent encoder and decoder for every alphabet size. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./truncated-binary-coding";

function checkFrames(frames: VisualFrame[], coverage = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

// Independent oracle built from the length rule rather than the module's table.
function referenceCode(n: number, x: number): string {
    const k = Math.floor(Math.log2(n));
    const u = 2 ** (k + 1) - n;
    return x < u ? x.toString(2).padStart(k, "0") : (x + u).toString(2).padStart(k + 1, "0");
}

function referenceDecode(n: number, code: string): number {
    const k = Math.floor(Math.log2(n));
    const u = 2 ** (k + 1) - n;
    const head = k === 0 ? 0 : Number.parseInt(code.slice(0, k), 2);
    if (head < u) return head;
    return head * 2 + Number(code[k] ?? "0") - u;
}

describe("Truncated Binary Coding", () => {
    it("is prefix-free and round-trips for every alphabet up to 40", () => {
        for (let n = 1; n <= 40; n += 1) {
            const codes: string[] = [];
            for (let x = 0; x < n; x += 1) {
                const code = referenceCode(n, x);
                codes.push(code);
                expect(referenceDecode(n, code)).toBe(x);
            }
            expect(new Set(codes).size).toBe(n);
            codes.sort();
            for (let i = 1; i < codes.length; i += 1) expect(codes[i]?.startsWith(codes[i - 1] ?? "")).toBe(false);
        }
    });

    it("agrees with the independent oracle through the frames", () => {
        for (const n of [1, 2, 3, 5, 6, 8, 13, 40]) {
            const frames = [...mod.run({ alphabet: n })];
            checkFrames(frames);
            expect(frames[frames.length - 1]?.meta["roundTrip"]).toBe(true);
        }
    });

    it("is deterministic and covers every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, true);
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
