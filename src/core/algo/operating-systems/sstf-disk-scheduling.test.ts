/**
 * sstf-disk-scheduling.test.ts - Independent greedy oracle, path-length
 * identity, tie breaking, frame shape, pseudocode coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./sstf-disk-scheduling";

interface Input {
    head: number;
    requests: number[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: sort the waiting queue by distance, then cylinder. */
function oracle({ head, requests }: Input): { order: number[]; total: number } {
    const waiting = [...requests];
    const order: number[] = [];
    let position = head;
    let total = 0;
    while (waiting.length > 0) {
        waiting.sort((a, b) => Math.abs(a - position) - Math.abs(b - position) || a - b);
        const next = waiting.shift() as number;
        total += Math.abs(next - position);
        position = next;
        order.push(next);
    }
    return { order, total };
}

describe("SSTF Disk Scheduling", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent greedy oracle", () => {
        const expected = oracle(input);
        const last = collect().at(-1)!;
        expect(last.meta["order"]).toEqual(expected.order);
        expect(last.meta["totalSeek"]).toBe(expected.total);
    });

    it("accumulates exactly the path length along the service order", () => {
        const last = collect().at(-1)!;
        const order = last.meta["order"] as number[];
        let path = Math.abs((order[0] as number) - input.head);
        for (let i = 1; i < order.length; i += 1)
            path += Math.abs((order[i] as number) - (order[i - 1] as number));
        expect(last.meta["totalSeek"]).toBe(path);
        expect([...order].sort((a, b) => a - b)).toEqual([...input.requests].sort((a, b) => a - b));
    });

    it("breaks ties toward the smaller cylinder", () => {
        const tied: Input = { head: 50, requests: [60, 40, 90] };
        const last = collect(tied).at(-1)!;
        expect((last.meta["order"] as number[])[0]).toBe(40);
        expect(last.meta["totalSeek"]).toBe(oracle(tied).total);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const code = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities).toHaveLength(input.requests.length);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(code.length);
            used.add(frame.codeLineNumber as number);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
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
