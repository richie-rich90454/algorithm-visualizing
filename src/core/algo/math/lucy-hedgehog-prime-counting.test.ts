import { describe, expect, it } from "vitest";
import mod from "./lucy-hedgehog-prime-counting";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function sievePi(n: number): number {
    const composite = new Array<boolean>(Math.max(2, n + 1)).fill(false);
    let count = 0;
    for (let i = 2; i <= n; i += 1) {
        if (!composite[i]) {
            count += 1;
            for (let j = i * i; j <= n; j += i) composite[j] = true;
        }
    }
    return count;
}

describe("Lucy_Hedgehog Prime Counting", () => {
    it("produces well-formed frames in range", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("terminates", () => {
        let count = 0;
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame).toBeDefined();
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("matches a sieve for many bounds", () => {
        for (const n of [1, 2, 3, 10, 97, 100, 541, 1000, 4096, 20000]) {
            const list = frames({ n });
            expect(list[list.length - 1]?.meta.pi).toBe(sievePi(n));
        }
    });
});
