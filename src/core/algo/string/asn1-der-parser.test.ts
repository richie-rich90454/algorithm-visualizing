/** DER structure checks, malformed input, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./asn1-der-parser";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(frame.entities.length);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function lastMeta(hex: string): Record<string, unknown> {
    const frames = [...mod.run({ hex })];
    checkFrames(frames, false);
    return (frames[frames.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

describe("ASN.1 DER Parser", () => {
    it("parses a nested SEQUENCE and reports its structure", () => {
        const meta = lastMeta("300C02012A04036162630C026869");
        expect(meta["valid"]).toBe(true);
        expect(meta["errorAt"]).toBe(-1);
        expect(meta["nodeCount"]).toBe(4);
        expect(meta["structure"]).toEqual([
            { SEQUENCE: ["INTEGER", "OCTET STRING", "UTF8String"] },
        ]);
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("parses a constructed value that contains another constructed value", () => {
        const meta = lastMeta("300730053003020101");
        expect(meta["valid"]).toBe(true);
        expect(meta["nodeCount"]).toBe(4);
        expect(meta["structure"]).toEqual([
            { SEQUENCE: [{ SEQUENCE: [{ SEQUENCE: ["INTEGER"] }] }] },
        ]);
    });

    it("rejects truncated, indefinite, and trailing-byte inputs", () => {
        for (const hex of ["3005", "3080", "30", "3003020141FF", "0"]) {
            const meta = lastMeta(hex);
            expect(meta["valid"]).toBe(false);
            expect(Number(meta["errorAt"])).toBeGreaterThanOrEqual(0);
        }
    });

    it("stops on pathologically deep nesting instead of overflowing the stack", () => {
        let hex = "3000";
        for (let level = 0; level < 40; level += 1) {
            const length = (hex.length / 2).toString(16).padStart(2, "0");
            hex = `30${length}${hex}`;
        }
        const meta = lastMeta(hex);
        expect(meta["valid"]).toBe(false);
        expect(Number(meta["errorAt"])).toBeGreaterThanOrEqual(0);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
