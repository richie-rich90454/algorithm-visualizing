/**
 * engine.ts – The StepEngine class.
 *
 * The StepEngine is the tiny brain behind the visualizer's playback controls.
 * When an algorithm is loaded it runs the module's generator function to
 * *exhaustion*, collecting every yielded frame into an in-memory array. From
 * that moment on, "stepping" through the algorithm is nothing more than
 * moving an integer pointer along that array.
 *
 * Because every frame is precomputed up front, playback is instant and fully
 * deterministic: the same input always produces the exact same sequence of
 * frames, which makes debugging and classroom replay reliable.
 */

import { markRaw } from "vue";
import type { AlgorithmModule, VisualFrame } from "@/types";

/**
 * Upper bound on buffered frames. The whole run is held in memory, so a
 * runaway generator (or a huge user input) would otherwise freeze or
 * exhaust the tab; failing with a clear message is the honest option.
 */
export const MAX_BUFFERED_FRAMES = 100_000;

/**
 * A deterministic, synchronous frame player.
 *
 * The engine owns two pieces of state: the frame buffer produced when an
 * algorithm was loaded, and the index of the frame currently displayed.
 */
export class StepEngine {
    /** Every frame of the currently loaded algorithm run. */
    private frames: VisualFrame[] = [];

    /** Zero-based index of the frame being displayed right now. */
    private currentIndex = 0;

    /**
     * Run a module's generator against an input and buffer every frame.
     *
     * The generator is drained synchronously with a for-of loop, which forces
     * it to produce all frames before this method returns. The engine then
     * resets to the first frame.
     *
     * @param module The algorithm module to execute.
     * @param input  The validated input; defaults to the module's own default.
     * @returns The total number of frames the run produced.
     */
    load(module: AlgorithmModule, input: unknown): number {
        // Fall back to the module's default input if the caller passed nothing.
        const frames: VisualFrame[] = [];
        for (const frame of module.run(input ?? module.defaultInput)) {
            frames.push(frame);
            if (frames.length > MAX_BUFFERED_FRAMES) {
                throw new Error(
                    `This run exceeded ${MAX_BUFFERED_FRAMES} frames. Use a smaller input.`,
                );
            }
        }
        // markRaw keeps the store's reactive() wrapper from deep-proxying every
        // frame and entity: those are read-only after the run, and the proxy
        // traps were paid on every property access in the render path.
        this.frames = markRaw(frames);
        this.currentIndex = 0;
        return frames.length;
    }

    /**
     * Jump to a frame index, clamped to the buffered range.
     *
     * @param index A zero-based frame index.
     * @returns The index actually reached.
     */
    seek(index: number): number {
        const last = Math.max(0, this.frames.length - 1);
        this.currentIndex = Math.min(Math.max(0, Math.floor(index)), last);
        return this.currentIndex;
    }

    /**
     * @returns The frame at the current step, or null when nothing is loaded.
     */
    getCurrentFrame(): VisualFrame | null {
        return this.frames[this.currentIndex] ?? null;
    }

    /**
     * @param index A zero-based frame index.
     * @returns That frame, or null when it is out of range.
     */
    getFrame(index: number): VisualFrame | null {
        return this.frames[index] ?? null;
    }

    /** @returns A read-only view of the buffered run. */
    getFrames(): readonly VisualFrame[] {
        return this.frames;
    }

    /**
     * Advance one step forward.
     *
     * @returns `true` when the pointer moved, `false` at the final frame.
     */
    next(): boolean {
        if (this.currentIndex >= this.frames.length - 1) {
            return false;
        }
        this.currentIndex += 1;
        return true;
    }

    /**
     * Move one step backward.
     *
     * @returns `true` when the pointer moved, `false` at the first frame.
     */
    prev(): boolean {
        if (this.currentIndex <= 0) {
            return false;
        }
        this.currentIndex -= 1;
        return true;
    }

    /** Jump back to the very first frame. */
    reset(): void {
        this.currentIndex = 0;
    }

    /** Drop all buffered frames (used when a load fails or is abandoned). */
    clear(): void {
        this.frames = [];
        this.currentIndex = 0;
    }

    /** Total number of frames in the loaded run. */
    get totalFrames(): number {
        return this.frames.length;
    }

    /** Zero-based index of the currently displayed frame. */
    get step(): number {
        return this.currentIndex;
    }
}
