/**
 * local-binary-patterns.test.ts – Independent bit-string oracle, brightness
 * invariance, frame shape, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./local-binary-patterns";
import type { VisualFrame } from "@/types";

type Image = number[][];

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent LBP: build the comparison string most-significant bit first. */
function oracleCode(image: Image, r: number, c: number): number {
    const center = image[r]?.[c] ?? 0;
    const ring: Array<[number, number]> = [
        [-1, -1],
        [-1, 0],
        [-1, 1],
        [0, 1],
        [1, 1],
        [1, 0],
        [1, -1],
        [0, -1],
    ];
    let binary = "";
    for (let k = ring.length - 1; k >= 0; k -= 1) {
        const [dr, dc] = ring[k]!;
        binary += (image[r + dr]?.[dc + c] ?? 0) >= center ? "1" : "0";
    }
    return Number.parseInt(binary, 2);
}

function oracleCodes(image: Image): number[][] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) =>
            r > 0 && c > 0 && r + 1 < rows && c + 1 < cols ? oracleCode(image, r, c) : 0,
        ),
    );
}

function finalCodes(frames: VisualFrame[], rows: number, cols: number): number[][] {
    const last = frames[frames.length - 1]!;
    return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
            const entity = last.entities.find((item) => item.id === `cell-${r}-${c}`);
            return Number(entity?.metadata["code"] ?? -1);
        }),
    );
}

describe("LocalBinaryPatterns", () => {
    const image = (mod.defaultInput as { image: Image }).image;

    it("matches an independent comparison-string oracle", () => {
        const frames = collect(mod.defaultInput);
        expect(finalCodes(frames, image.length, image[0]?.length ?? 0)).toEqual(oracleCodes(image));
    });

    it("keeps every code inside the 8-bit range", () => {
        const codes = finalCodes(collect(mod.defaultInput), image.length, image[0]?.length ?? 0);
        for (const row of codes) {
            for (const code of row) {
                expect(code).toBeGreaterThanOrEqual(0);
                expect(code).toBeLessThanOrEqual(255);
            }
        }
    });

    it("is invariant to a constant brightness offset", () => {
        const shifted = image.map((row) => row.map((value) => value + 10));
        const base = finalCodes(collect(mod.defaultInput), image.length, image[0]?.length ?? 0);
        const moved = finalCodes(collect({ image: shifted }), image.length, image[0]?.length ?? 0);
        expect(moved).toEqual(base);
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(image.length * (image[0]?.length ?? 0));
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates cleanly and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
