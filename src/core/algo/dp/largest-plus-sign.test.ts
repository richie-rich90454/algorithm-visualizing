import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./largest-plus-sign";

const grid = [
    [0, 1, 0],
    [1, 1, 1],
    [0, 1, 0],
];

function collect(): VisualFrame[] {
    return Array.from(mod.run({ grid }));
}

/** Independent oracle: scan each arm directly for every center. */
function oracle(g: number[][]): number {
    const rows = g.length;
    const cols = g[0]?.length ?? 0;
    let best = 0;
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            if ((g[row]?.[col] ?? 0) !== 1) continue;
            const arm = (dr: number, dc: number): number => {
                let length = 1;
                let r = row + dr;
                let c = col + dc;
                while (r >= 0 && r < rows && c >= 0 && c < cols && g[r]?.[c] === 1) {
                    length += 1;
                    r += dr;
                    c += dc;
                }
                return length;
            };
            const order = Math.min(arm(-1, 0), arm(1, 0), arm(0, -1), arm(0, 1));
            if (order > best) best = order;
        }
    }
    return best;
}

describe("LargestPlusSign", () => {
    it("matches direct arm scanning", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(last?.meta["answer"]).toBe(oracle(grid));
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(lineCount).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.entities.length).toBeGreaterThan(0);
        });
    });

    it("terminates with at least one frame", () => {
        expect(collect().length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});
