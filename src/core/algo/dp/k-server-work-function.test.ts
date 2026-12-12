/**
 * k-server-work-function.test.ts – Exhaustive server-assignment enumeration,
 * frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./k-server-work-function";

interface Instance {
    distances: number[][];
    servers: number;
    start: number[];
    requests: number[];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function answerFor(instance: Instance): number {
    const frames = collect(instance);
    return Number(frames[frames.length - 1]!.meta["answer"]);
}

/** Try every choice of which server serves each request. */
function brute(instance: Instance): number {
    const positions = instance.start.slice();
    let best = Infinity;
    const recurse = (requestIndex: number, cost: number): void => {
        if (requestIndex === instance.requests.length) {
            best = Math.min(best, cost);
            return;
        }
        const request = instance.requests[requestIndex]!;
        for (let server = 0; server < positions.length; server += 1) {
            const from = positions[server]!;
            const saved = positions[server]!;
            positions[server] = request;
            recurse(
                requestIndex + 1,
                cost + (instance.distances[from]?.[request] ?? 0),
            );
            positions[server] = saved;
        }
    };
    recurse(0, 0);
    return best;
}

describe("KServerWorkFunction", () => {
    it("matches exhaustive server assignment", () => {
        const cases: Instance[] = [
            {
                distances: [
                    [0, 1, 2, 3],
                    [1, 0, 1, 2],
                    [2, 1, 0, 1],
                    [3, 2, 1, 0],
                ],
                servers: 2,
                start: [0, 3],
                requests: [1, 2, 0, 3],
            },
            {
                distances: [
                    [0, 2, 5],
                    [2, 0, 3],
                    [5, 3, 0],
                ],
                servers: 2,
                start: [0, 1],
                requests: [2, 2, 1],
            },
            {
                distances: [
                    [0, 1, 1, 2],
                    [1, 0, 2, 1],
                    [1, 2, 0, 1],
                    [2, 1, 1, 0],
                ],
                servers: 3,
                start: [0, 1, 2],
                requests: [3, 2, 0],
            },
        ];
        for (const instance of cases) {
            expect(answerFor(instance)).toBe(brute(instance));
        }
    });

    it("emits well-formed grid frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates with a numeric answer", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["answer"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
