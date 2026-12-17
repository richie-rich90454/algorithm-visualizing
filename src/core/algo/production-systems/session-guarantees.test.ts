/**
 * session-guarantees.test.ts - Independent session oracle, guarantee checks
 * read back from frames, frame shape, pseudocode coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./session-guarantees";

interface Operation {
    type: "write" | "read";
    value?: number;
    replica: number;
}

/** Independent replay of the four session guarantees. */
function oracle(replicaCount: number, ops: Operation[]) {
    const replicas = Array.from({ length: replicaCount }, () => ({ version: 0, value: 0 }));
    let lastWrite = 0;
    let lastRead = 0;
    let global = 0;
    const log: Array<{ type: string; version: number; value: number }> = [];
    for (const op of ops) {
        const required = Math.max(lastWrite, lastRead);
        if (replicas[op.replica]!.version < required) {
            const freshest = replicas.reduce(
                (best, replica, index) =>
                    replica.version > replicas[best]!.version ? index : best,
                0,
            );
            replicas[op.replica] = { ...replicas[freshest]! };
        }
        if (op.type === "read") {
            const served = replicas[op.replica]!;
            lastRead = Math.max(lastRead, served.version);
            log.push({ type: "read", version: served.version, value: served.value });
        } else {
            global = Math.max(global, ...replicas.map((r) => r.version)) + 1;
            replicas[op.replica] = { version: global, value: op.value ?? 0 };
            lastWrite = global;
            log.push({ type: "write", version: global, value: op.value ?? 0 });
        }
    }
    return { log, lastWrite, lastRead, replicas };
}

function checkFrames(frames: VisualFrame[], replicaCount: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(replicaCount + 3);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(replicaCount + 3);
        expect(frame.entities.every((e) => typeof e.metadata["row"] === "number")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Session guarantees", () => {
    it("matches an independent session replay", () => {
        const input = mod.defaultInput as { replicas: number; ops: Operation[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.replicas);

        const expected = oracle(input.replicas, input.ops);
        const applied = frames.filter((frame) => frame.meta["phase"] === "apply");
        expect(applied.length).toBe(expected.log.length);
        applied.forEach((frame, index) => {
            expect(frame.meta["type"]).toBe(expected.log[index]!.type);
            expect(frame.meta["version"]).toBe(expected.log[index]!.version);
            expect(frame.meta["value"]).toBe(expected.log[index]!.value);
        });
        const final = frames[frames.length - 1]!.meta;
        expect(final["lastWrite"]).toBe(expected.lastWrite);
        expect(final["lastRead"]).toBe(expected.lastRead);
    });

    it("keeps the four guarantees while replaying the frames", () => {
        const input = mod.defaultInput as { replicas: number; ops: Operation[] };
        const frames = [...mod.run(input)];
        let previousRead = 0;
        let previousWrite = 0;
        let previousReadVersion = 0;
        const replicaVersions = new Map<string, number>();

        for (const frame of frames) {
            for (const entity of frame.entities) {
                if (!entity.id.startsWith("replica-")) continue;
                const version = Number(entity.metadata["version"]);
                const before = replicaVersions.get(entity.id) ?? 0;
                expect(version).toBeGreaterThanOrEqual(before);
                replicaVersions.set(entity.id, version);
            }
            if (frame.meta["phase"] !== "apply") continue;
            const version = Number(frame.meta["version"]);
            if (frame.meta["type"] === "read") {
                expect(version).toBeGreaterThanOrEqual(previousWrite);
                expect(version).toBeGreaterThanOrEqual(previousReadVersion);
                previousReadVersion = version;
            } else {
                expect(version).toBeGreaterThan(previousWrite);
                expect(version).toBeGreaterThan(previousReadVersion);
                previousWrite = version;
            }
            previousRead = Math.max(previousRead, version);
        }
        expect(previousRead).toBeGreaterThan(0);
    });

    it("references every pseudocode line during the default run", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
