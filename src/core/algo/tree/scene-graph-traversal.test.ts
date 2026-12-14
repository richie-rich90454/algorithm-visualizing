/**
 * scene-graph-traversal.test.ts - Independent per-node frustum oracle, frame
 * shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./scene-graph-traversal";

interface Node {
    id: string;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    children?: Node[];
}

interface Camera {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: world origins by plain recursion, then per-node test. */
function oracle(root: Node, camera: Camera): { visible: string[]; culled: string[] } {
    const visible: string[] = [];
    const culled: string[] = [];
    const walk = (node: Node, ox: number, oy: number) => {
        const x = ox + (node.x ?? 0);
        const y = oy + (node.y ?? 0);
        const maxX = x + (node.width ?? 0);
        const maxY = y + (node.height ?? 0);
        const hit = !(
            maxX < camera.minX ||
            x > camera.maxX ||
            maxY < camera.minY ||
            y > camera.maxY
        );
        if (hit) visible.push(node.id);
        else culled.push(node.id);
        for (const child of node.children ?? []) walk(child, x, y);
    };
    walk(root, 0, 0);
    return { visible, culled };
}

describe("SceneGraphTraversal", () => {
    it("matches the independent frustum oracle on the default scene", () => {
        const input = mod.defaultInput as { root: Node; camera: Camera };
        const expected = oracle(input.root, input.camera);
        const last = collect(mod.defaultInput).at(-1)!;
        expect(last.meta["visibleIds"]).toEqual(expected.visible);
        expect(last.meta["culledIds"]).toEqual(expected.culled);
        expect(last.meta["visible"]).toBe(expected.visible.length);
        expect(last.meta["culled"]).toBe(expected.culled.length);
    });

    it("matches the oracle for a camera that excludes everything but the root", () => {
        const input = mod.defaultInput as { root: Node };
        const camera: Camera = { minX: -5, minY: -5, maxX: 5, maxY: 5 };
        const expected = oracle(input.root, camera);
        const last = collect({ root: input.root, camera }).at(-1)!;
        expect(last.meta["visibleIds"]).toEqual(expected.visible);
        expect(last.meta["culledIds"]).toEqual(expected.culled);
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            referenced.add(frame.codeLineNumber as number);
        });
        expect([...referenced].sort((a, b) => a - b)).toEqual(lines.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(mod.defaultInput)));
    });
});
