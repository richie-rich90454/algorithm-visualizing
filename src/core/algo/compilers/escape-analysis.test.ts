/**
 * escape-analysis.test.ts - Independent reachability oracle, field direction,
 * cycle termination, frame shape, pseudocode coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./escape-analysis";

interface HeapObject {
    id: string;
    fields: string[];
    escapes: boolean;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent depth-first reachability from the direct roots. */
function oracle(objects: HeapObject[]): string[] {
    const byId = new Map(objects.map((object) => [object.id, object]));
    const seen = new Set<string>();
    const stack = objects.filter((object) => object.escapes).map((object) => object.id);
    while (stack.length > 0) {
        const id = stack.pop() as string;
        if (seen.has(id)) continue;
        seen.add(id);
        for (const target of byId.get(id)?.fields ?? []) {
            if (!seen.has(target)) stack.push(target);
        }
    }
    return [...seen].sort();
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    const code = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
}

describe("Escape Analysis", () => {
    it("matches the independent reachability oracle", () => {
        const input = mod.defaultInput as { objects: HeapObject[] };
        const last = collect().at(-1)!;
        expect(last.meta["escaped"]).toEqual(oracle(input.objects));
        expect(last.meta["escaped"]).toEqual(["a", "b", "c", "r"]);
    });

    it("does not let a pointer to an escaped object make the holder escape", () => {
        const escaped = new Set(collect().at(-1)!.meta["escaped"] as string[]);
        expect(escaped.has("d")).toBe(false);
        expect(escaped.has("e")).toBe(false);
    });

    it("terminates on a cycle and marks every node in it", () => {
        const objects: HeapObject[] = [
            { id: "x", fields: ["y"], escapes: true },
            { id: "y", fields: ["x"], escapes: false },
        ];
        const frames = collect({ objects });
        expect(frames.at(-1)!.meta["escaped"]).toEqual(["x", "y"]);
        checkFrames(frames);
    });

    it("escapes nothing when there is no direct root", () => {
        const objects: HeapObject[] = [
            { id: "x", fields: ["y"], escapes: false },
            { id: "y", fields: [], escapes: false },
        ];
        const last = collect({ objects }).at(-1)!;
        expect(last.meta["escaped"]).toEqual([]);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(collect());
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
