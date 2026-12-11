/**
 * mvcc-version-chain.test.ts – MVCC Version Chain tests.
 *
 * The oracle never looks at version intervals. It replays the write log and
 * answers each read with the value of the latest write at or before the
 * snapshot, which is the definition MVCC must match.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./mvcc-version-chain";

interface Operation {
    kind: "write" | "read" | "gc";
    key?: string;
    value?: string;
    ts?: number;
    oldest?: number;
}

const input = mod.defaultInput as { operations: Operation[] };

function oracleRead(key: string, snapshot: number): string | null {
    let best: { ts: number; value: string } | null = null;
    for (const operation of input.operations) {
        if (operation.kind !== "write" || operation.key !== key) {
            continue;
        }
        const ts = operation.ts ?? 0;
        if (ts <= snapshot && (best === null || ts >= best.ts)) {
            best = { ts, value: operation.value ?? "?" };
        }
    }
    return best === null ? null : best.value;
}

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

describe("MVCC Version Chain", () => {
    it("returns the value of the latest write at or before each snapshot", () => {
        const results = drain().filter((frame) => "visible" in frame.meta);
        expect(results.length).toBe(input.operations.filter((operation) => operation.kind === "read").length);
        for (const frame of results) {
            const key = String(frame.meta.key);
            const snapshot = Number(frame.meta.snapshot);
            expect(frame.meta.visible).toBe(oracleRead(key, snapshot));
        }
    });

    it("collects only versions no snapshot can see", () => {
        const last = drain()[drain().length - 1];
        const labels = (last?.entities ?? []).map((entity) => String(entity.label));
        expect(labels.some((label) => label.startsWith("A@"))).toBe(false);
        expect(labels.some((label) => label.startsWith("D@"))).toBe(true);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
            for (const entity of frame.entities) {
                expect(["node", "edge", "cell", "bar", "character"]).toContain(entity.type);
                expect(typeof entity.metadata.key).toBe("string");
                expect(typeof entity.metadata.begin).toBe("number");
            }
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });

    it("terminates after a finite number of frames", () => {
        const generator = mod.run(mod.defaultInput);
        let steps = 0;
        for (const frame of generator) {
            expect(frame.stepNumber).toBe(steps);
            steps += 1;
        }
        expect(steps).toBeGreaterThan(0);
    });
});
