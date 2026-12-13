/** orthogonal-convex-hull.test.ts – quadrants, coverage, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./orthogonal-convex-hull";

type Pt = [number, number];

function frames(): ReturnType<typeof collect> {
    return collect();
}

function collect() {
    return [...mod.run(mod.defaultInput)];
}

describe("OrthogonalConvexHull", () => {
    it("emits well-formed frames", () => {
        const all = frames();
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("grid");
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        }
    });

    it("references every pseudocode line and terminates", () => {
        const all = frames();
        const used = new Set(all.map((f) => f.codeLineNumber));
        for (let i = 0; i < mod.pseudocode!.length; i += 1) {
            expect(used.has(i)).toBe(true);
        }
        expect(all.length).toBeLessThan(200);
    });

    it("matches an independent four-quadrant oracle", () => {
        const all = frames();
        const last = all[all.length - 1]!;
        const meta = last.meta as Record<string, number>;
        const cols = meta.cols!;
        const rows = meta.rows!;
        const minX = meta.minX!;
        const minY = meta.minY!;

        const points = (mod.defaultInput as { points: Pt[] }).points;
        let expected = 0;
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const px = minX + col;
                const py = minY + row;
                const ne = points.some(([qx, qy]) => qx >= px && qy >= py);
                const nw = points.some(([qx, qy]) => qx <= px && qy >= py);
                const sw = points.some(([qx, qy]) => qx <= px && qy <= py);
                const se = points.some(([qx, qy]) => qx >= px && qy <= py);
                if (ne && nw && sw && se) expected += 1;
            }
        }
        expect(meta.hullCells).toBe(expected);

        for (const [px, py] of points) {
            const cell = last.entities.find(
                (e) => e.metadata.x === px && e.metadata.y === py,
            );
            expect(cell).toBeDefined();
            expect(cell!.metadata.accepted).toBe(true);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
