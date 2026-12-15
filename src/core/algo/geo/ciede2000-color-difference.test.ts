/**
 * ciede2000-color-difference.test.ts - Published CIEDE2000 test pair, known
 * CIELAB conversions, symmetry and identity, frame shape, termination, and
 * determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { ciede2000, hexToLab } from "./ciede2000-color-difference";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("CIEDE2000 Color Difference", () => {
    it("reproduces the published Sharma test pair", () => {
        expect(ciede2000([50, 2.6772, -79.7751], [50, 0, -82.7485])).toBeCloseTo(2.0425, 4);
    });

    it("is zero on identical colors and symmetric", () => {
        const pairs: Array<[string, string]> = [
            ["#ff0000", "#00ff00"],
            ["#123456", "#abcdef"],
            ["#000000", "#ffffff"],
            ["#777777", "#777777"],
        ];
        for (const [a, b] of pairs) {
            const labA = hexToLab(a);
            const labB = hexToLab(b);
            expect(ciede2000(labA, labB)).toBeCloseTo(ciede2000(labB, labA), 12);
            expect(ciede2000(labA, labA)).toBe(0);
        }
    });

    it("converts known sRGB colors to CIELAB under D65", () => {
        const red = hexToLab("#ff0000");
        expect(red[0]).toBeCloseTo(53.2408, 3);
        expect(red[1]).toBeCloseTo(80.0925, 3);
        expect(red[2]).toBeCloseTo(67.2032, 3);

        const blue = hexToLab("#0000ff");
        expect(blue[0]).toBeCloseTo(32.297, 3);
        expect(blue[1]).toBeCloseTo(79.1875, 3);
        expect(blue[2]).toBeCloseTo(-107.8602, 3);

        const white = hexToLab("#ffffff");
        expect(white[0]).toBeCloseTo(100, 4);
        expect(white[1]).toBeCloseTo(0, 4);
        expect(white[2]).toBeCloseTo(0, 4);

        const black = hexToLab("#000000");
        expect(black).toEqual([0, 0, 0]);
    });

    it("reports the difference computed from the module helpers", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const expected = ciede2000(hexToLab("#1a2b3c"), hexToLab("#e5d4c3"));
        expect(Number(last?.meta["answer"])).toBeCloseTo(expected, 12);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(lines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
