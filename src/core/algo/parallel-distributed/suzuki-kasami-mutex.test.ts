/** suzuki-kasami-mutex.test.ts - Mutual exclusion, FIFO oracle, frames, determinism. */

import { describe, expect, it } from "vitest";
import mod, { simulateSuzukiKasami, type TokenScriptEvent } from "./suzuki-kasami-mutex";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], sites: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(sites);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((e) => e.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(edge.sourceId).not.toBe(edge.targetId);
        }
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Suzuki-Kasami Mutual Exclusion", () => {
    it("keeps mutual exclusion and token invariants on every trace step", () => {
        const script: TokenScriptEvent[] = [
            { site: 0, action: "request" },
            { site: 1, action: "request" },
            { site: 2, action: "request" },
            { site: 0, action: "exit" },
            { site: 0, action: "request" },
            { site: 1, action: "exit" },
            { site: 2, action: "exit" },
            { site: 1, action: "request" },
            { site: 0, action: "exit" },
            { site: 1, action: "exit" },
        ];
        const result = simulateSuzukiKasami(3, script);
        for (const step of result.steps) {
            expect(step.inCS.filter(Boolean).length).toBeLessThanOrEqual(1);
            expect(new Set(step.queue).size).toBe(step.queue.length);
            for (let i = 0; i < 3; i += 1) {
                expect(step.ln[i]).toBeLessThanOrEqual(step.rn[i]![i]!);
            }
            if (step.kind === "enter") expect(step.holder).toBe(step.site);
        }
    });

    it("serves requests in FIFO order", () => {
        const script: TokenScriptEvent[] = [
            { site: 0, action: "request" },
            { site: 1, action: "request" },
            { site: 2, action: "request" },
            { site: 0, action: "exit" },
            { site: 0, action: "request" },
            { site: 1, action: "exit" },
            { site: 2, action: "exit" },
            { site: 1, action: "request" },
            { site: 0, action: "exit" },
            { site: 1, action: "exit" },
        ];
        const result = simulateSuzukiKasami(3, script);
        const requestOrder: number[] = [];
        for (const event of script) {
            if (event.action === "request") requestOrder.push(event.site);
        }
        expect(result.csOrder).toEqual(requestOrder);
        expect(result.csOrder).toEqual([0, 1, 2, 0, 1]);
        expect(result.steps[result.steps.length - 1]!.waiting.some(Boolean)).toBe(false);
    });

    it("hands the token around on a two-site script", () => {
        const result = simulateSuzukiKasami(2, [
            { site: 1, action: "request" },
            { site: 0, action: "request" },
            { site: 1, action: "exit" },
            { site: 0, action: "exit" },
        ]);
        expect(result.csOrder).toEqual([1, 0]);
        expect(result.finalQueue).toEqual([]);
    });

    it("produces well-formed deterministic frames", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, 3);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const final = first[first.length - 1]!.meta;
        expect(final["entries"]).toBe(5);
        expect(final["csOrder"]).toEqual([0, 1, 2, 0, 1]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
