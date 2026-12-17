import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./kleinberg-small-world";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function manhattan(a: string, b: string): number {
    const parse = (label: string): [number, number] => [
        label.charCodeAt(0) - 65,
        Number(label.slice(1)) - 1,
    ];
    const [r1, c1] = parse(a);
    const [r2, c2] = parse(b);
    return Math.abs(r1 - r2) + Math.abs(c1 - c2);
}

describe("Kleinberg Small World", () => {
    it("builds a complete grid and one long-range contact per vertex", () => {
        const input = { size: 6, seed: 11, source: "A1", target: "F6" };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const last = frames.at(-1)!;
        const longRange = last.meta["longRange"] as string[];
        expect(longRange.length).toBe(input.size * input.size);
        const owners = new Set(longRange.map((entry) => entry.split("->")[0]));
        expect(owners.size).toBe(input.size * input.size);
        expect(
            longRange.some((entry) => {
                const [a, b] = entry.split("->") as [string, string];
                return manhattan(a, b) > 1;
            }),
        ).toBe(true);
        for (const entry of longRange) {
            const [a, b] = entry.split("->") as [string, string];
            expect(a).not.toBe(b);
            expect(manhattan(a, b)).toBeGreaterThanOrEqual(1);
        }
    });

    it("routes greedily with strictly decreasing distance and valid hops", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames.at(-1)!;
        const route = last.meta["route"] as string[];
        const target = last.meta["target"] as string;
        const longRange = new Set(last.meta["longRange"] as string[]);
        expect(route[0]).toBe("A1");
        expect(route.at(-1)).toBe(target);
        for (let i = 1; i < route.length; i += 1) {
            const u = route[i - 1] as string;
            const v = route[i] as string;
            const adjacent = manhattan(u, v) === 1;
            expect(adjacent || longRange.has(`${u}->${v}`)).toBe(true);
            expect(manhattan(v, target)).toBeLessThan(manhattan(u, target));
        }
        expect(last.meta["hops"]).toBe(route.length - 1);
    });

    it("references every pseudocode line", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(a.length);
        expect(generator.next().done).toBe(true);
    });
});
