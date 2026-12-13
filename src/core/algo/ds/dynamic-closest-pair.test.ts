/**
 * dynamic-closest-pair.test.ts - Tests against a brute-force closest-pair
 * oracle recomputed after every operation.
 */

import { describe, expect, it } from "vitest";
import dynamicClosestPair from "./dynamic-closest-pair";

interface Task {
    points: Array<[string, number, number]>;
    operations: Array<["insert" | "delete", string, number?, number?]>;
}

const collect = (input: unknown = dynamicClosestPair.defaultInput) => [
    ...dynamicClosestPair.run(input),
];

const round = (value: number): number => Math.round(value * 100) / 100;

function bruteForce(points: Map<string, { x: number; y: number }>): number {
    const entries = [...points.entries()];
    let best = -1;
    for (let i = 0; i < entries.length; i += 1) {
        for (let j = i + 1; j < entries.length; j += 1) {
            const a = entries[i]?.[1];
            const b = entries[j]?.[1];
            if (!a || !b) {
                continue;
            }
            const d = round(Math.hypot(a.x - b.x, a.y - b.y));
            if (best === -1 || d < best) {
                best = d;
            }
        }
    }
    return best;
}

describe("DynamicClosestPair", () => {
    it("emits well-formed, sequential frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(dynamicClosestPair.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(
                dynamicClosestPair.pseudocode?.length ?? 0,
            );
            expect(Array.isArray(frame.entities)).toBe(true);
            if (index > 0) {
                expect(frame.entities.length).toBeGreaterThan(0);
            }
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
    });

    it("matches the brute-force oracle after every operation", () => {
        const task = dynamicClosestPair.defaultInput as Task;
        const alive = new Map<string, { x: number; y: number }>();
        for (const [id, x, y] of task.points) {
            alive.set(id, { x, y });
        }
        const expected: number[] = [];
        for (const [action, id, x, y] of task.operations) {
            if (action === "insert") {
                alive.set(id, { x: x ?? 0, y: y ?? 0 });
            } else {
                alive.delete(id);
            }
            expected.push(bruteForce(alive));
        }

        const observed = collect()
            .filter(
                (frame) =>
                    frame.codeLineNumber === 6 && typeof frame.meta.op === "number" && frame.meta.op >= 0,
            )
            .map((frame) => frame.meta.closest);

        expect(observed).toEqual(expected);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
