/**
 * visualizer.ts – The single Pinia store backing the whole visualizer.
 *
 * This store is the only piece of mutable application state in the project.
 * It owns the `StepEngine` instance, the currently selected algorithm id, the
 * playback flag and speed, and the entity the user clicked on. Every Vue
 * component reads and writes the visualizer through this store and nowhere
 * else, which keeps the data flow one-way and easy to reason about.
 *
 * Playback is implemented with a plain `setInterval`. The interval delay is
 * fixed when playback starts, so the speed watcher below tears the interval
 * down and rebuilds it whenever the slider moves.
 */

import { computed, onScopeDispose, reactive, ref, watch } from "vue";
import { defineStore } from "pinia";
import { getAlgorithm, isCatalogLoaded, loadAlgorithmModule } from "@/core";
import { StepEngine } from "@/core/engine";
import { useCatalog } from "@/composables/useCatalog";
import type { AlgorithmModule, VisualEntity } from "@/types";

/**
 * The visualizer store, written in Pinia's setup-store style.
 *
 * @returns The reactive state, computed views, and actions of the store.
 */
export const useVisualizerStore = defineStore("visualizer", () => {
    const { byId } = useCatalog();
    // ------------------------------------------------------------------
    // State
    // ------------------------------------------------------------------

    /** Id of the currently loaded algorithm, or null before any selection. */
    const algorithmId = ref<string | null>(null);

    /** Whether playback is currently advancing frames automatically. */
    const isPlaying = ref(false);

    /** Milliseconds between steps; the slider maps 1–100 into 1000–50ms. */
    const speed = ref(300);

    /** The entity the user last clicked on, highlighted by the overlay. */
    const selectedEntity = ref<VisualEntity | null>(null);

    /** True while an algorithm's code chunk is being fetched. */
    const isLoading = ref(false);

    /** Full executable module of the loaded algorithm (has run + pseudocode). */
    const loadedModule = ref<AlgorithmModule | null>(null);

    /** The input currently feeding the engine, editable through InputForm. */
    const currentInput = ref<unknown>(null);

    /** Id of the second algorithm in compare mode, or null when compare is off. */
    const compareId = ref<string | null>(null);

    /** Executable module of the second algorithm in compare mode. */
    const compareModule = ref<AlgorithmModule | null>(null);

    /** Monotonic token so rapid selections only apply the latest fetch. */
    let loadToken = 0;

    /** Monotonic token for compare-mode selections. */
    let compareToken = 0;

    /** The internal step engine; owns the frame buffer and current index. */
    // Reactive so computed getters (currentFrame/totalSteps) invalidate when
    // load()/next()/prev() mutate the frame buffer and index.
    const engine = reactive(new StepEngine());

    /** Second engine used by compare mode; mirrors the primary step pointer. */
    const compareEngine = reactive(new StepEngine());

    /** Handle of the playback interval, null while paused. */
    let interval: ReturnType<typeof setInterval> | null = null;

    // Even electrons get tired sometimes – this is where the engine rests
    // between frames while you decide what to click next.

    // ------------------------------------------------------------------
    // Getters
    // ------------------------------------------------------------------

    /** The frame currently displayed, or null when no algorithm is loaded. */
    const currentFrame = computed(() => engine.getCurrentFrame());

    /** The frame before the current one, for step explanations. */
    const previousFrame = computed(() => engine.getFrame(engine.step - 1));

    /** The whole buffered run, for the predict-the-next-step quiz. */
    const frames = computed(() => engine.getFrames());

    /** Zero-based index of the current frame. */
    const stepIndex = computed(() => engine.step);

    /** Total number of frames in the loaded run. */
    const totalSteps = computed(() => engine.totalFrames);

    /** The loaded algorithm's metadata, or null before any selection. */
    const algorithm = computed(() => byId.value.get(algorithmId.value ?? "") ?? null);

    /** Frame shown in the second compare canvas, or null. */
    const compareFrame = computed(() => compareEngine.getCurrentFrame());

    /** Zero-based step of the second compare engine. */
    const compareStepIndex = computed(() => compareEngine.step);

    /** Total frames of the second compare engine. */
    const compareTotalSteps = computed(() => compareEngine.totalFrames);

    /** Metadata of the second algorithm in compare mode. */
    const compareAlgorithm = computed(() => byId.value.get(compareId.value ?? "") ?? null);

    /** Default input of the loaded module, read from the lazy-loaded chunk.
     *  Kept off the eager manifest so 6004 input objects are not bundled into
     *  the initial download. */
    const defaultInput = computed(() => loadedModule.value?.defaultInput ?? null);

    /** True while a second algorithm is loaded for side-by-side comparison. */
    const isCompareMode = computed(() => compareId.value !== null && compareModule.value !== null);

    // ------------------------------------------------------------------
    // Actions
    // ------------------------------------------------------------------

    /**
     * Load an algorithm by id, run it, and rewind to the first frame.
     *
     * Loading always stops playback first – starting to play a brand-new
     * algorithm without the user asking would be surprising. The module's
     * code chunk is fetched on demand (and cached), so opening an
     * algorithm for the first time briefly sets `isLoading`.
     *
     * @param id Kebab-case algorithm id, e.g. `"bubble-sort"`.
     */
    async function loadAlgorithm(id: string): Promise<void> {
        // Unknown ids change nothing (and never show a spinner). Before the
        // catalog has loaded we cannot know yet, so let the loader decide.
        if (isCatalogLoaded() && !getAlgorithm(id)) {
            return;
        }
        const token = ++loadToken;
        const previousId = algorithmId.value;
        stopPlayback();
        selectedEntity.value = null;
        algorithmId.value = id;
        isLoading.value = true;
        let module = null;
        try {
            module = await loadAlgorithmModule(id);
        } catch {
            module = null;
        }
        // A newer selection supersedes this fetch – drop stale results.
        if (token !== loadToken) {
            return;
        }
        if (!module) {
            // The chunk failed: revert the id. The previous module and its
            // frames are untouched, so the canvas keeps showing a coherent run.
            algorithmId.value = previousId;
            isLoading.value = false;
            return;
        }
        // Run before committing: StepEngine.load only swaps its buffer after
        // the generator finishes, so a throwing module leaves the old run intact.
        try {
            engine.load(module, module.defaultInput);
            if (compareModule.value) {
                compareEngine.load(compareModule.value, module.defaultInput);
            }
        } catch {
            algorithmId.value = previousId;
            isLoading.value = false;
            return;
        }
        loadedModule.value = module;
        currentInput.value = module.defaultInput;
        isLoading.value = false;
    }

    /**
     * Re-run the loaded algorithm (and its compare partner) with a new input.
     * Playback stops so the learner starts from the first frame again.
     */
    function runWithInput(input: unknown): void {
        stopPlayback();
        selectedEntity.value = null;
        // Load first: a throwing module leaves both engines and the committed
        // input unchanged, and the error propagates to the caller's form.
        if (loadedModule.value) {
            engine.load(loadedModule.value, input);
        }
        if (compareModule.value) {
            compareEngine.load(compareModule.value, input);
        }
        currentInput.value = input;
    }

    /** Jump to a specific zero-based frame, used when restoring a deep link. */
    function goToStep(index: number): void {
        const target = engine.seek(index);
        if (compareModule.value) {
            compareEngine.seek(target);
        }
    }

    /**
     * Enable compare mode with a second algorithm, or turn it off with null.
     * The second module runs against whatever input the first one used.
     */
    async function setCompareAlgorithm(id: string | null): Promise<void> {
        if (id === null) {
            compareToken += 1;
            compareId.value = null;
            compareModule.value = null;
            return;
        }
        if (!getAlgorithm(id)) {
            return;
        }
        const token = ++compareToken;
        compareId.value = id;
        compareModule.value = null;
        let module: AlgorithmModule | null = null;
        try {
            module = await loadAlgorithmModule(id);
        } catch {
            module = null;
        }
        if (token !== compareToken) {
            return;
        }
        compareModule.value = module;
        if (module) {
            const input = currentInput.value ?? module.defaultInput;
            compareEngine.load(module, input);
            // The compare canvas mirrors the primary step pointer.
            compareEngine.reset();
            for (let i = 0; i < engine.step; i += 1) {
                if (!compareEngine.next()) {
                    break;
                }
            }
        }
    }

    /** Advance one frame in both engines and pause when the primary ends. */
    function nextStep(): void {
        const moved = engine.next();
        if (compareModule.value) {
            compareEngine.next();
        }
        // Hitting the end of the animation stops playback automatically.
        if (!moved && isPlaying.value) {
            stopPlayback();
        }
    }

    /** Move one frame backward in both engines. */
    function prevStep(): void {
        engine.prev();
        if (compareModule.value) {
            compareEngine.prev();
        }
    }

    /** Rewind both engines to the first frame. */
    function reset(): void {
        engine.reset();
        if (compareModule.value) {
            compareEngine.reset();
        }
    }

    /** Toggle between playing and paused. */
    function togglePlay(): void {
        if (isPlaying.value) {
            stopPlayback();
        } else {
            startPlayback();
        }
    }

    /**
     * Begin advancing frames on an interval.
     *
     * The delay is fixed when the interval is created; the speed watcher
     * rebuilds it when the slider moves so a new delay applies immediately.
     */
    function startPlayback(): void {
        if (interval !== null) {
            return;
        }
        isPlaying.value = true;
        interval = setInterval(() => {
            // nextStep advances both engines in compare mode and stops at the end.
            nextStep();
        }, speed.value);
    }

    /** Stop advancing frames and release the interval. */
    function stopPlayback(): void {
        isPlaying.value = false;
        if (interval !== null) {
            clearInterval(interval);
            interval = null;
        }
    }

    // ------------------------------------------------------------------
    // Effects
    // ------------------------------------------------------------------

    // When the user drags the speed slider during playback, rebuild the
    // interval so the new delay is honored on the very next tick.
    watch(speed, () => {
        if (isPlaying.value) {
            stopPlayback();
            startPlayback();
        }
    });

    // A clean teardown so a page navigation can never leak a running timer.
    watch(algorithmId, () => stopPlayback());
    onScopeDispose(() => stopPlayback());

    // ------------------------------------------------------------------
    // Public surface
    // ------------------------------------------------------------------

    return {
        algorithmId,
        isPlaying,
        isLoading,
        speed,
        selectedEntity,
        currentFrame,
        previousFrame,
        frames,
        stepIndex,
        totalSteps,
        algorithm,
        loadedModule,
        defaultInput,
        currentInput,
        compareId,
        compareFrame,
        compareStepIndex,
        compareTotalSteps,
        compareAlgorithm,
        isCompareMode,
        loadAlgorithm,
        runWithInput,
        goToStep,
        setCompareAlgorithm,
        nextStep,
        prevStep,
        reset,
        togglePlay,
        startPlayback,
        stopPlayback,
    };
});
