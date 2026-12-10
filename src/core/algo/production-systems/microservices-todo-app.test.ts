/** microservices-todo-app.test.ts - Additive latency, multiplicative uptime, frame shape. */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./microservices-todo-app";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Microservices for a Todo App", () => {
    it("adds latencies and multiplies availabilities along the chain", () => {
        const task = mod.defaultInput as { latencies: number[]; availability: number };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const finalMeta = frames[frames.length - 1]?.meta;
        const expectedLatency = task.latencies.reduce((sum, value) => sum + value, 0);
        const expectedUptime = task.availability ** task.latencies.length;
        expect(Number(finalMeta?.["latency"])).toBeCloseTo(expectedLatency, 12);
        expect(Number(finalMeta?.["availability"])).toBeCloseTo(expectedUptime, 12);
        expect(finalMeta?.["hops"]).toBe(task.latencies.length);
        expect(Number(finalMeta?.["latency"])).toBeGreaterThan(
            Number(finalMeta?.["monolithLatency"]),
        );
        expect(Number(finalMeta?.["availability"])).toBeLessThan(
            Number(finalMeta?.["monolithAvailability"]),
        );
    });

    it("keeps the request path in service order", () => {
        const task = mod.defaultInput as { services: string[] };
        const frames = [...mod.run(mod.defaultInput)];
        const edges = frames[frames.length - 1]?.edges ?? [];
        expect(edges.length).toBe(task.services.length);
        expect(edges[0]?.sourceId).toBe("node-client");
        expect(edges[0]?.targetId).toBe(`node-${task.services[0]}`);
        for (let i = 0; i + 1 < edges.length; i += 1) {
            expect(edges[i]?.targetId).toBe(edges[i + 1]?.sourceId);
        }
        expect(edges[edges.length - 1]?.targetId).toBe(
            `node-${task.services[task.services.length - 1]}`,
        );
    });

    it("is deterministic for the same input", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
