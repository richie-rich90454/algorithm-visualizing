/**
 * discrimination-tree.test.ts - Set oracle, bit-order invariant, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./discrimination-tree";

interface Input {
    keys: number[];
    queries: number[];
}

const input = mod.defaultInput as Input;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

describe("Discrimination Tree", () => {
    it("stores exactly the inserted keys in its leaves", () => {
        const last = drain().at(-1) as VisualFrame;
        const leaves = last.entities
            .filter((entity) => entity.metadata["kind"] === "leaf")
            .map((entity) => Number(entity.label))
            .sort((a, b) => a - b);
        const expected = [...new Set(input.keys)].sort((a, b) => a - b);
        expect(leaves).toEqual(expected);
    });

    it("answers every query by exact set membership", () => {
        const frames = drain();
        const stored = new Set(input.keys);
        const answers = frames.filter((frame) => frame.codeLineNumber === 6 && frame.meta["query"] !== undefined);
        expect(answers.length).toBe(input.queries.length);
        for (const frame of answers) {
            expect(frame.meta["found"]).toBe(stored.has(frame.meta["query"] as number));
        }
    });

    it("tests strictly decreasing bits along every path", () => {
        const last = drain().at(-1) as VisualFrame;
        const byId = new Map(last.entities.map((entity) => [entity.id, entity]));
        for (const entity of last.entities) {
            if (entity.metadata["kind"] !== "internal") continue;
            const bit = Number(entity.label.slice(1));
            for (const child of last.entities) {
                if (child.metadata["parentId"] !== entity.id) continue;
                if (child.metadata["kind"] === "internal") {
                    expect(bit).toBeGreaterThan(Number(child.label.slice(1)));
                }
            }
        }
        expect(byId.size).toBe(last.entities.length);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
