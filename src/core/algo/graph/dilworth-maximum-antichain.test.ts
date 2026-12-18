/**
 * dilworth-maximum-antichain.test.ts - Brute-force width check, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./dilworth-maximum-antichain";
import type { VisualFrame } from "@/types";

type Relation = [string, string];

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

function closure(elements: string[], relations: Relation[]): Map<string, Set<string>> {
    const less = new Map<string, Set<string>>(
        elements.map((element) => [element, new Set<string>()]),
    );
    for (const [a, b] of relations) less.get(a)?.add(b);
    for (const k of elements) {
        for (const i of elements) {
            if (!less.get(i)?.has(k)) continue;
            for (const j of elements) {
                if (less.get(k)?.has(j)) less.get(i)?.add(j);
            }
        }
    }
    return less;
}

function bruteForceWidth(elements: string[], relations: Relation[]): number {
    const less = closure(elements, relations);
    let best = 0;
    for (let mask = 0; mask < 1 << elements.length; mask += 1) {
        const subset = elements.filter((_element, index) => (mask & (1 << index)) !== 0);
        let antichain = true;
        for (let i = 0; i < subset.length && antichain; i += 1) {
            for (let j = i + 1; j < subset.length; j += 1) {
                const a = subset[i] ?? "";
                const b = subset[j] ?? "";
                if (less.get(a)?.has(b) || less.get(b)?.has(a)) {
                    antichain = false;
                    break;
                }
            }
        }
        if (antichain) best = Math.max(best, subset.length);
    }
    return best;
}

const POSETS: Array<{ elements: string[]; relations: Relation[] }> = [
    {
        elements: (mod.defaultInput as { elements: string[] }).elements,
        relations: (mod.defaultInput as { relations: Relation[] }).relations,
    },
    {
        elements: ["A", "B", "C"],
        relations: [
            ["A", "B"],
            ["B", "C"],
        ],
    },
    {
        elements: ["A", "B", "C"],
        relations: [
            ["A", "B"],
            ["A", "C"],
        ],
    },
    {
        elements: ["A", "B", "C", "D"],
        relations: [
            ["A", "B"],
            ["A", "C"],
            ["B", "D"],
            ["C", "D"],
        ],
    },
    { elements: ["A", "B", "C", "D"], relations: [] },
    {
        elements: ["A", "B", "C", "D"],
        relations: [
            ["A", "B"],
            ["C", "B"],
            ["C", "D"],
        ],
    },
];

describe("Dilworth Maximum Antichain", () => {
    it("matches brute force width and stays consistent with the matching", () => {
        for (const poset of POSETS) {
            const frames = [...mod.run(poset)];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            const antichain = (meta?.["antichain"] as string[]) ?? [];
            expect(meta?.["width"]).toBe(bruteForceWidth(poset.elements, poset.relations));
            expect(antichain.length).toBe(meta?.["width"]);
            expect(Number(meta?.["chainCount"]) + Number(meta?.["matchingSize"])).toBe(
                poset.elements.length,
            );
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
