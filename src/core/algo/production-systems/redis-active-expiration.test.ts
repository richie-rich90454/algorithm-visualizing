/**
 * redis-active-expiration.test.ts - Liveness cross-check, lazy-access rules,
 * active-cycle progress, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./redis-active-expiration";
import type { VisualFrame } from "@/types";

interface KeySpec {
    key: string;
    ttl: number;
}

interface ExpireEvent {
    time: number;
    type: "access" | "tick";
    key?: string;
}

interface Input {
    keys: KeySpec[];
    events: ExpireEvent[];
    sampleSize: number;
}

function checkFrames(frames: VisualFrame[], keyCount: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(keyCount);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Redis key expiration", () => {
    const input = mod.defaultInput as Input;

    it("reports a hit exactly when the key has not expired", () => {
        const ttl = new Map(input.keys.map((spec) => [spec.key, spec.ttl]));
        const frames = [...mod.run(input)];
        checkFrames(frames, input.keys.length);
        for (const frame of frames) {
            if (frame.meta["phase"] !== "access") continue;
            const key = String(frame.meta["key"]);
            const time = Number(frame.meta["clock"]);
            const limit = ttl.get(key);
            const expected = limit !== undefined && time < limit;
            expect(frame.meta["hit"]).toBe(expected);
            if (frame.meta["hit"]) expect(time).toBeLessThan(limit as number);
        }
    });

    it("never leaves an expired TTL behind after the final tick", () => {
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!.meta;
        const clock = Number(final["clock"]);
        const expires = final["expires"] as Array<[string, number]>;
        for (const [, expireAt] of expires) {
            expect(expireAt).toBeGreaterThan(clock);
        }
        const deleted = final["deleted"] as string[];
        expect(new Set(deleted).size).toBe(deleted.length);
    });

    it("removes untouched keys through active cycles", () => {
        const frames = [
            ...mod.run({
                keys: [
                    { key: "a", ttl: 10 },
                    { key: "b", ttl: 20 },
                    { key: "c", ttl: 30 },
                    { key: "d", ttl: 1000 },
                ],
                events: [
                    { time: 25, type: "tick" },
                    { time: 40, type: "tick" },
                    { time: 60, type: "tick" },
                ],
                sampleSize: 2,
            }),
        ];
        checkFrames(frames, 4);
        const final = frames[frames.length - 1]!.meta;
        const expires = final["expires"] as Array<[string, number]>;
        expect(expires.map(([key]) => key)).toEqual(["d"]);
        expect((final["deleted"] as string[]).sort()).toEqual(["a", "b", "c"]);
    });

    it("stays deterministic for the same input", () => {
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        expect(second[second.length - 1]!.meta).toEqual(first[first.length - 1]!.meta);
    });

    it("references every pseudocode line and terminates", () => {
        const frames = [...mod.run(input)];
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
    });
});
