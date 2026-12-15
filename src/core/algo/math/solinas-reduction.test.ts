import { describe, expect, it } from "vitest";
import mod from "./solinas-reduction";

const P = (1n << 130n) - 5n;

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function normalize(value: bigint): string {
    return (((value % P) + P) % P).toString();
}

describe("Solinas Reduction", () => {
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

    it("matches the BigInt remainder", () => {
        const cases: Array<{ x: string }> = [
            mod.defaultInput as { x: string },
            { x: "0x0" },
            { x: "0x1" },
            { x: "0xfffffffffffffffffffffffffffffffff" },
            { x: "123456789012345678901234567890" },
            { x: "-123456789" },
            { x: `0x${"a".repeat(200)}` },
        ];
        for (const input of cases) {
            const raw = BigInt(input.x);
            const list = frames(input);
            expect(list[list.length - 1]?.meta.result).toBe(normalize(raw));
        }
    });
});
