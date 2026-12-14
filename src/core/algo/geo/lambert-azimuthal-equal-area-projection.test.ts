import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./lambert-azimuthal-equal-area-projection";

function collect(): VisualFrame[] {
    return Array.from(mod.run({}));
}

const rad = (degrees: number): number => (degrees * Math.PI) / 180;

describe("LambertAzimuthalEqualAreaProjection", () => {
    it("preserves area on a small patch and inverts every point", () => {
        const frames = collect();
        const area = frames.find((frame) => frame.meta["spherical"] !== undefined);
        expect(area).toBeDefined();

        // Independent spherical area of a 10 by 10 degree latitude-longitude patch.
        const spherical = rad(10) * (Math.sin(rad(5)) - Math.sin(rad(-5)));
        expect(area?.meta["spherical"] as number).toBeCloseTo(spherical, 12);
        expect(area?.meta["ratio"] as number).toBeCloseTo(1, 2);

        const last = frames[frames.length - 1];
        expect(last?.meta["maxError"] as number).toBeLessThan(1e-9);
    });

    it("keeps every projected point inside the disk of radius two", () => {
        const frames = collect();
        const projections = frames.filter((frame) => frame.meta["px"] !== undefined);
        expect(projections.length).toBe(9);
        for (const frame of projections) {
            const x = frame.meta["px"] as number;
            const y = frame.meta["py"] as number;
            expect(Math.hypot(x, y)).toBeLessThanOrEqual(2 + 1e-9);
        }
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(lineCount).toBeGreaterThan(0);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            referenced.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < lineCount; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates with at least one frame", () => {
        expect(collect().length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});
