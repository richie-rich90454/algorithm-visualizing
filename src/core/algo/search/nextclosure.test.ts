/**
 * nextclosure.test.ts – Verifies the enumeration against a brute-force
 * closure oracle, checks lectic order, frame shape, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./nextclosure";

interface ContextInput {
    objects: string[];
    attributes: string[];
    relation: boolean[][];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function extentOf(set: Set<number>, context: ContextInput): number[] {
    const result: number[] = [];
    context.objects.forEach((_object, o) => {
        if (context.attributes.every((_attribute, a) => !set.has(a) || context.relation[o]?.[a])) {
            result.push(o);
        }
    });
    return result;
}

function intentOf(extent: number[], context: ContextInput): Set<number> {
    const result = new Set<number>();
    context.attributes.forEach((_attribute, a) => {
        if (extent.every((o) => context.relation[o]?.[a])) result.add(a);
    });
    return result;
}

function close(set: Set<number>, context: ContextInput): Set<number> {
    return intentOf(extentOf(set, context), context);
}

function keyOf(set: Set<number>, context: ContextInput): string {
    return [...set]
        .map((a) => context.attributes[a] as string)
        .sort()
        .join(",");
}

function bruteConcepts(context: ContextInput): Set<string> {
    const m = context.attributes.length;
    const result = new Set<string>();
    for (let mask = 0; mask < 2 ** m; mask += 1) {
        const set = new Set<number>();
        for (let a = 0; a < m; a += 1) if ((mask >> a) & 1) set.add(a);
        if (keyOf(close(set, context), context) === keyOf(set, context))
            result.add(keyOf(set, context));
    }
    return result;
}

function checkFrames(frames: VisualFrame[], context: ContextInput): void {
    expect(frames.length).toBeGreaterThan(0);
    const expectedCells = context.objects.length * context.attributes.length;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(expectedCells);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(expectedCells);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const entity of frame.entities) {
            expect(entity.type).toBe("cell");
            expect(typeof entity.metadata["row"]).toBe("number");
            expect(typeof entity.metadata["col"]).toBe("number");
        }
        expect(frame.edges).toEqual([]);
    });
}

describe("NextClosure Concept Enumeration", () => {
    it("enumerates exactly the closed sets found by brute force", () => {
        const context = mod.defaultInput as ContextInput;
        const frames = collect(context);
        checkFrames(frames, context);
        const last = frames[frames.length - 1] as VisualFrame;
        const entries = last.meta["conceptList"] as string[];
        const enumerated = new Set(
            entries.map((entry) => {
                const intent = /\|{([^}]*)}/.exec(entry)?.[1] ?? "";
                return intent.length === 0 ? "" : intent.split(",").sort().join(",");
            }),
        );
        expect(enumerated).toEqual(bruteConcepts(context));
    });

    it("visits concepts in strictly increasing lectic order", () => {
        const context = mod.defaultInput as ContextInput;
        const frames = collect(context);
        const last = frames[frames.length - 1] as VisualFrame;
        const sets = (last.meta["conceptList"] as string[]).map((entry) => {
            const intent = /\|{([^}]*)}/.exec(entry)?.[1] ?? "";
            const names = intent.length === 0 ? [] : intent.split(",");
            return new Set(names.map((name) => context.attributes.indexOf(name)));
        });
        const m = context.attributes.length;
        for (let index = 1; index < sets.length; index += 1) {
            const a = sets[index - 1] as Set<number>;
            const b = sets[index] as Set<number>;
            let less = false;
            for (let i = m - 1; i >= 0; i -= 1) {
                if (a.has(i) !== b.has(i)) {
                    less = !a.has(i) && b.has(i);
                    break;
                }
            }
            expect(less).toBe(true);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(
            collect(mod.defaultInput).map((frame) => frame.codeLineNumber as number),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("handles a context with one attribute", () => {
        const context: ContextInput = {
            objects: ["p", "q"],
            attributes: ["z"],
            relation: [[true], [false]],
        };
        const frames = collect(context);
        checkFrames(frames, context);
        const entries = (frames[frames.length - 1]?.meta["conceptList"] as string[]) ?? [];
        expect(entries.length).toBe(2);
    });

    it("is deterministic", () => {
        const a = collect(mod.defaultInput).map((frame) => frame.description);
        const b = collect(mod.defaultInput).map((frame) => frame.description);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
