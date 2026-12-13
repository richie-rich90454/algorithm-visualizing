/**
 * chair-substitution-tiling.test.ts – Independent invariants, frame shape, termination, determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./chair-substitution-tiling";

function frames(levels = 2) {
    return Array.from(mod.run({ levels }));
}

describe("ChairSubstitutionTiling", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames();
        expect(all.length).toBeGreaterThan(1);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("grid");
        });
    });

    it("covers every cell exactly once with three cells per chair", () => {
        const all = frames();
        const last = all[all.length - 1];
        const cells = last?.entities ?? [];
        expect(cells.length).toBe(3 * 4 ** 2);
        const ids = new Set(cells.map((c) => c.id));
        expect(ids.size).toBe(cells.length);

        const perChair = new Map<number, number>();
        for (const cell of cells) {
            const chair = Number(cell.metadata.chair);
            perChair.set(chair, (perChair.get(chair) ?? 0) + 1);
        }
        expect(perChair.size).toBe(16);
        for (const count of perChair.values()) expect(count).toBe(3);
    });

    it("keeps the tiling inside a square whose side doubles each level", () => {
        const all = frames();
        const last = all[all.length - 1];
        const cells = last?.entities ?? [];
        const xs = cells.map((c) => Number(c.metadata.col));
        const ys = cells.map((c) => Number(c.metadata.row));
        expect(Math.min(...xs)).toBe(0);
        expect(Math.min(...ys)).toBe(0);
        expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(2 ** 3);
        expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(2 ** 3);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
