import { describe, expect, it } from "vitest";
import dotsAndBoxes from "./dots-and-boxes";

describe("DotsAndBoxes", () => {
    it("claims a box only after all four of its sides are drawn", () => {
        const frames = [...dotsAndBoxes.run(dotsAndBoxes.defaultInput)];
        const last = frames.at(-1)!;
        const drawn = new Set(
            last.entities
                .filter((entity) => Number(entity.value) === 1)
                .map((entity) => String(entity.id).replace("cell-", "")),
        );
        const claimed = (last.meta?.["claimed"] as string[] | undefined) ?? [];
        expect(claimed.length).toBeGreaterThan(0);
        for (const entry of claimed) {
            const box = entry.split(":")[0] ?? "";
            const [row, col] = box.split(",").map(Number);
            for (const side of [
                `h${row}${col}`,
                `h${row! + 1}${col}`,
                `v${row}${col}`,
                `v${row}${col! + 1}`,
            ]) {
                expect(drawn.has(side)).toBe(true);
            }
        }
    });

    it("yields at least one frame", () => {
        const generator = dotsAndBoxes.run(dotsAndBoxes.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = dotsAndBoxes.run(dotsAndBoxes.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
