/**
 * space-carving.test.ts - Space Carving.
 *
 * The oracle rebuilds the visual hull by projecting every voxel and every
 * sphere center onto each view plane, a 2-D formulation independent of the
 * module's line-distance test.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./space-carving";

interface CarveInput {
    size: number;
    views: number[];
}

const SPHERES: Array<{ center: [number, number, number]; radius: number }> = [
    { center: [-0.7, 0, 0], radius: 1.5 },
    { center: [0.8, 0.2, 0], radius: 1.1 },
];

/** Independent oracle: 2-D projection distances in each view plane. */
function oracle(input: CarveInput): number {
    const { size, views } = input;
    const half = (size - 1) / 2;
    let volume = 0;
    for (let z = 0; z < size; z += 1) {
        for (let y = 0; y < size; y += 1) {
            for (let x = 0; x < size; x += 1) {
                const p: [number, number, number] = [x - half, y - half, z - half];
                const survives = views.every((angleDegrees) => {
                    const angle = (angleDegrees * Math.PI) / 180;
                    const u: [number, number, number] = [-Math.sin(angle), Math.cos(angle), 0];
                    const w: [number, number, number] = [0, 0, 1];
                    const pu = p[0] * u[0] + p[1] * u[1];
                    const pw = p[2];
                    return SPHERES.some((sphere) => {
                        const cu = sphere.center[0] * u[0] + sphere.center[1] * u[1];
                        const cw = sphere.center[2];
                        return Math.hypot(pu - cu, pw - cw) <= sphere.radius + 1e-12;
                    });
                });
                if (survives) volume += 1;
            }
        }
    }
    return volume;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shape(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThanOrEqual(2);
    fs.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber ?? pc.length).toBeLessThan(pc.length);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(fs.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < pc.length; line += 1) expect(used.has(line)).toBe(true);
}

const CASES: CarveInput[] = [
    mod.defaultInput as CarveInput,
    { size: 4, views: [30] },
    { size: 4, views: [0, 60, 120] },
];

describe("SpaceCarving", () => {
    it("matches the independent projection oracle", () => {
        for (const input of CASES) {
            const fs = frames(input);
            shape(fs);
            expect(fs[fs.length - 1]?.meta["hullVolume"]).toBe(oracle(input));
        }
    });

    it("never grows the kept set as views are added", () => {
        const one = frames({ size: 4, views: [10] });
        const three = frames({ size: 4, views: [10, 70, 130] });
        const volumeOne = Number(one[one.length - 1]?.meta["hullVolume"]);
        const volumeThree = Number(three[three.length - 1]?.meta["hullVolume"]);
        expect(volumeThree).toBeLessThanOrEqual(volumeOne);
    });

    it("is deterministic and terminates", () => {
        expect(frames(mod.defaultInput)).toEqual(frames(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
