/** Intl.Collator cross-check, comparator laws, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod, { naturalCompare } from "./natural-sort-comparison";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

const collator = new Intl.Collator("en", { numeric: true });
const sign = (value: number): number => (value < 0 ? -1 : value > 0 ? 1 : 0);

describe("Natural Sort Comparison", () => {
    const pairs: Array<[string, string]> = [
        ["file2", "file10"],
        ["a1b2", "a1b10"],
        ["x2y", "x10y"],
        ["v1", "v1.2"],
        ["item9", "item100"],
        ["abc", "abd"],
    ];

    it("agrees with Intl.Collator numeric ordering", () => {
        for (const [a, b] of pairs) {
            expect(Math.sign(naturalCompare(a, b))).toBe(Math.sign(collator.compare(a, b)));
            expect(Math.sign(naturalCompare(b, a))).toBe(Math.sign(collator.compare(b, a)));
        }
    });

    it("treats leading zeros as the same value", () => {
        expect(naturalCompare("file02", "file2")).toBe(0);
        expect(naturalCompare("a001", "a1")).toBe(0);
    });

    it("obeys antisymmetry and transitivity", () => {
        const sample = ["a1", "a02", "a10", "b1", "a2b", "a2a"];
        for (const a of sample) {
            for (const b of sample) {
                expect(sign(naturalCompare(a, b))).toBe(sign(-naturalCompare(b, a)));
            }
        }
        for (const a of sample) {
            for (const b of sample) {
                for (const c of sample) {
                    if (naturalCompare(a, b) <= 0 && naturalCompare(b, c) <= 0) {
                        expect(naturalCompare(a, c)).toBeLessThanOrEqual(0);
                    }
                }
            }
        }
    });

    it("sorts the list the same way the collator does", () => {
        const items = ["file10", "file2", "file02", "a1b10", "a1b2", "z1", "z01"];
        const frames = [...mod.run({ items })];
        checkFrames(frames, true);
        const sorted = frames[frames.length - 1]?.meta["sorted"] as string[];
        expect(sorted).toEqual([...items].sort(collator.compare));
    });

    it("handles empty and single-item inputs", () => {
        for (const items of [[], ["only"]] as string[][]) {
            const frames = [...mod.run({ items })];
            checkFrames(frames, false);
        }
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
