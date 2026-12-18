/**
 * wolff-cluster-algorithm.test.ts – Checks spin conservation and the
 * single-cluster flip invariant.
 */

import { describe, expect, it } from "vitest";
import module from "./wolff-cluster-algorithm";

interface Frame {
    stepNumber: number;
    entities: Array<{
        id: string;
        label: string;
        state: string;
        metadata: Record<string, unknown>;
    }>;
    edges: Array<{ sourceId: string; targetId: string; state: string }>;
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

function spinsOf(frame: Frame): Map<string, number> {
    return new Map(frame.entities.map((entity) => [entity.id, entity.label === "+1" ? 1 : -1]));
}

describe("WolffClusterAlgorithm", () => {
    it("flips exactly the cluster and only the cluster", () => {
        const all = frames();
        let previous = spinsOf(all[0] as Frame);
        let flips = 0;
        for (const frame of all) {
            const current = spinsOf(frame);
            for (const entity of frame.entities) {
                expect(["+1", "-1"]).toContain(entity.label);
                expect(entity.metadata.spin).toBe(current.get(entity.id));
            }
            if (frame.meta.flipped === true) {
                flips += 1;
                const changed: string[] = [];
                for (const [id, spin] of current) {
                    if (spin !== previous.get(id)) {
                        changed.push(id);
                    }
                }
                expect(changed.length).toBe(frame.meta.clusterSize);
                const oldSigns = new Set(changed.map((id) => previous.get(id)));
                expect(oldSigns.size).toBe(1);
                for (const id of changed) {
                    expect(current.get(id)).toBe(-(previous.get(id) as number));
                }
            } else {
                expect(current).toEqual(previous);
            }
            previous = current;
        }
        expect(flips).toBe((module.defaultInput as { moves: number }).moves);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = module.pseudocode?.length ?? 0;
        const seen = new Set<number>();
        frames().forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
            seen.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        for (let line = 0; line < lines; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
