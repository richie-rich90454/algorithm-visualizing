/**
 * triangle-mesh-voxelization.test.ts – Analytic cube oracle, frame shape, termination.
 */
import { describe, expect, it } from "vitest";
import mod from "./triangle-mesh-voxelization";

function frames() {
    return Array.from(mod.run(mod.defaultInput));
}

describe("TriangleMeshVoxelization", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames();
        expect(all.length).toBeGreaterThan(3);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("grid");
        });
    });

    it("matches the analytic inside test for the cube", () => {
        const all = frames();
        let checked = 0;
        for (const frame of all) {
            const z = frame.entities[0]?.metadata.z;
            if (z === undefined) continue;
            for (const cell of frame.entities) {
                const x = Number(cell.metadata.col) + 0.5;
                const y = Number(cell.metadata.row) + 0.5;
                const zz = Number(z) + 0.5;
                const expected = x > 1 && x < 5 && y > 1 && y < 5 && zz > 1 && zz < 5;
                expect(cell.metadata.filled).toBe(expected);
                checked += 1;
            }
        }
        expect(checked).toBe(8 * 36);
    });

    it("reports the cube's interior volume", () => {
        const all = frames();
        const last = all[all.length - 1];
        expect(last?.meta.filled).toBe(4 ** 3);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
