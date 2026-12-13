/**
 * cutmix.test.ts - Patch geometry, label mixing, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./cutmix";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    expect(frames).toHaveLength(7);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(rows * cols);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("CutMix", () => {
    it("pastes a rectangle whose area sets the mixed label", () => {
        const input = mod.defaultInput as {
            gridA: number[][];
            gridB: number[][];
            labelA: number;
            labelB: number;
            seed: number;
        };
        const frames = [...mod.run(input)];
        const rows = input.gridA.length;
        const cols = input.gridA[0]!.length;
        checkFrames(frames, rows, cols);

        const meta = frames[6]!.meta;
        const top = Number(meta["top"]);
        const left = Number(meta["left"]);
        const patchHeight = Number(meta["patchHeight"]);
        const patchWidth = Number(meta["patchWidth"]);
        const patchFraction = (patchHeight * patchWidth) / (rows * cols);

        expect(Number(meta["patchFraction"])).toBeCloseTo(patchFraction, 12);
        expect(Number(meta["mixedLabel"])).toBeCloseTo(
            (1 - patchFraction) * input.labelA + patchFraction * input.labelB,
            12,
        );

        let pasted = 0;
        for (const entity of frames[6]!.entities) {
            const row = Number(entity.metadata["row"]);
            const col = Number(entity.metadata["col"]);
            const inPatch =
                row >= top && row < top + patchHeight && col >= left && col < left + patchWidth;
            expect(entity.metadata["fromB"]).toBe(inPatch);
            expect(entity.value).toBe(inPatch ? input.gridB[row]![col] : input.gridA[row]![col]);
            if (inPatch) {
                pasted += 1;
            }
        }
        expect(pasted).toBe(patchHeight * patchWidth);
    });

    it("is deterministic for a fixed seed and moves the patch across seeds", () => {
        const input = mod.defaultInput as { seed: number };
        const a = [...mod.run(input)].map((frame) => frame.meta);
        const b = [...mod.run(input)].map((frame) => frame.meta);
        expect(a).toEqual(b);
        const corners = new Set(
            [1, 2, 3, 5, 8].map((seed) => {
                const frames = [...mod.run({ ...input, seed })];
                return `${frames[3]!.meta["top"]},${frames[3]!.meta["left"]}`;
            }),
        );
        expect(corners.size).toBeGreaterThan(1);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(7);
        expect(generator.next().done).toBe(true);
    });
});
