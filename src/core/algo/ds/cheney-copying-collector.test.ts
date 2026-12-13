import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./cheney-copying-collector";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const usedLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(module.pseudocode!.length);
        expect(frame.layout).toBe(module.visualType);
        expect(frame.meta).toBeDefined();
        usedLines.add(frame.codeLineNumber!);
    });
    expect(usedLines.size).toBe(module.pseudocode!.length);
}

/** Independent reachability oracle: plain BFS from the roots. */
function reachableOrder(
    objects: Array<{ id: string; fields: string[] }>,
    roots: string[],
): string[] {
    const byId = new Map(objects.map((object) => [object.id, object]));
    const order: string[] = [];
    const seen = new Set<string>();
    const queue: string[] = [];
    for (const root of roots) {
        if (!seen.has(root)) {
            seen.add(root);
            queue.push(root);
        }
    }
    while (queue.length > 0) {
        const id = queue.shift()!;
        order.push(id);
        for (const field of byId.get(id)?.fields ?? []) {
            if (!seen.has(field)) {
                seen.add(field);
                queue.push(field);
            }
        }
    }
    return order;
}

describe("Cheney Copying Collector", () => {
    it("terminates with well-formed frames", () => {
        checkFrames([...module.run(module.defaultInput)]);
    });

    it("copies exactly the reachable objects in BFS order", () => {
        const objects = [
            { id: "A", fields: ["B", "C"] },
            { id: "B", fields: ["D"] },
            { id: "C", fields: ["D", "E"] },
            { id: "D", fields: [] },
            { id: "E", fields: ["A"] },
            { id: "F", fields: ["E"] },
        ];
        const frames = [...module.run({ objects, roots: ["A"], capacity: 8 })];
        checkFrames(frames);
        const last = frames[frames.length - 1]!;
        const expected = reachableOrder(objects, ["A"]);
        const copied = (last.meta.toSpace as string[]).filter((entry) => entry !== "");
        expect(copied).toEqual(expected);
        expect(new Set(copied).size).toBe(copied.length);
        expect(String(last.meta.garbage).split(",").filter(Boolean).sort()).toEqual(["F"]);
    });

    it("handles several roots deterministically", () => {
        const objects = [
            { id: "A", fields: ["B"] },
            { id: "B", fields: [] },
            { id: "C", fields: ["A"] },
            { id: "D", fields: ["C"] },
        ];
        const first = [...module.run({ objects, roots: ["C", "B"], capacity: 6 })];
        const second = [...module.run({ objects, roots: ["C", "B"], capacity: 6 })];
        checkFrames(first);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const last = first[first.length - 1]!;
        expect((last.meta.toSpace as string[]).filter((entry) => entry !== "")).toEqual(
            reachableOrder(objects, ["C", "B"]),
        );
    });
});
