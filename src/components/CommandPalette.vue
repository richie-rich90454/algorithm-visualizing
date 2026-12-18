<script setup lang="ts">
/**
 * CommandPalette.vue – Keyboard-first jump to any algorithm.
 *
 * Opened with Ctrl/Cmd+K. Filters the manifest by name, id, or category and
 * keeps the active row in view. Enter loads the highlighted algorithm, Escape
 * closes. It is a plain dialog over the app, so it works in embed mode too.
 */

import { computed, nextTick, ref, watch } from "vue";
import { categoryLabel } from "@/composables/categories";
import { filterAlgorithms, moveActiveResult } from "@/composables/commandSearch";
import { useCatalog } from "@/composables/useCatalog";
import { useVisualizerStore } from "@/stores/visualizer";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();

const store = useVisualizerStore();
const { algorithms, ensureAll } = useCatalog();

/** Raw query text. */
const query = ref("");

/** Index of the keyboard-highlighted result. */
const activeIndex = ref(0);

/** The search input, focused whenever the palette opens. */
const inputEl = ref<HTMLInputElement | null>(null);

/** The results list, used to scroll the active row into view. */
const listEl = ref<HTMLUListElement | null>(null);

/** The dialog itself, used to keep Tab focus inside it. */
const paletteEl = ref<HTMLElement | null>(null);

/** The element focused before the palette opened, refocused on close. */
let previousFocus: HTMLElement | null = null;

/** All algorithms, filtered and capped for the current query. */
const matches = computed(() => filterAlgorithms(algorithms.value, query.value, 50, categoryLabel));

// Reset and focus on open; restore the previous focus on close.
watch(
    () => props.open,
    async (open) => {
        if (open) {
            previousFocus =
                document.activeElement instanceof HTMLElement ? document.activeElement : null;
            void ensureAll();
            query.value = "";
            activeIndex.value = 0;
            await nextTick();
            inputEl.value?.focus();
        } else {
            previousFocus?.focus();
            previousFocus = null;
        }
    },
);

// A new query starts at the top, but results streaming in from the sharded
// catalog must not yank the row the user is navigating: clamp instead.
watch(query, () => {
    activeIndex.value = 0;
});

watch(matches, () => {
    activeIndex.value = Math.min(activeIndex.value, Math.max(0, matches.value.length - 1));
});

watch(activeIndex, async () => {
    await nextTick();
    listEl.value
        ?.querySelector<HTMLElement>(`[data-index="${activeIndex.value}"]`)
        ?.scrollIntoView({ block: "nearest" });
});

/** Load the chosen algorithm and dismiss the palette. */
function choose(id: string): void {
    void store.loadAlgorithm(id);
    emit("close");
}

/** Handle the keys that drive the palette from the input. */
function onKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
        emit("close");
        return;
    }
    if (event.key === "Tab") {
        // The palette is modal: keep focus inside it.
        const focusable = paletteEl.value?.querySelectorAll<HTMLElement>(
            'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        const first = focusable?.[0];
        const last = focusable?.[focusable.length - 1];
        if (!first || !last) {
            event.preventDefault();
        } else if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
        return;
    }
    const next = moveActiveResult(activeIndex.value, matches.value.length, event.key);
    if (next !== undefined) {
        event.preventDefault();
        activeIndex.value = next;
        return;
    }
    if (event.key === "Enter") {
        const meta = matches.value[activeIndex.value];
        if (meta) {
            choose(meta.id);
        }
    }
}
</script>

<template>
    <div v-if="open" class="palette-backdrop" @click.self="emit('close')">
        <div
            ref="paletteEl"
            class="palette panel"
            role="dialog"
            aria-modal="true"
            aria-label="Search algorithms"
        >
            <input
                ref="inputEl"
                v-model="query"
                class="palette-input"
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls="palette-results"
                aria-autocomplete="list"
                :aria-activedescendant="
                    matches[activeIndex] ? `palette-${matches[activeIndex]!.id}` : undefined
                "
                placeholder="Jump to an algorithm, category, or id…"
                @keydown="onKeydown"
            />
            <ul id="palette-results" ref="listEl" class="palette-results" role="listbox">
                <li
                    v-for="(meta, index) in matches"
                    :id="`palette-${meta.id}`"
                    :key="meta.id"
                    :data-index="index"
                    class="palette-item"
                    :class="{ active: index === activeIndex }"
                    role="option"
                    :aria-selected="index === activeIndex"
                    @mouseenter="activeIndex = index"
                    @click="choose(meta.id)"
                >
                    <span class="palette-name">{{ meta.name }}</span>
                    <span class="palette-category">{{ categoryLabel(meta.category) }}</span>
                </li>
                <li v-if="matches.length === 0" class="palette-empty">No matching algorithms.</li>
            </ul>
            <p class="palette-hint">
                <kbd>↑</kbd>
                <kbd>↓</kbd>
                to move,
                <kbd>Enter</kbd>
                to open,
                <kbd>Esc</kbd>
                to close
            </p>
        </div>
    </div>
</template>

<style scoped>
.palette-backdrop {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: flex;
    justify-content: center;
    padding-top: 12vh;
    background: rgba(0, 0, 0, 0.45);
}

.palette {
    display: flex;
    flex-direction: column;
    width: min(640px, 92vw);
    max-height: 70vh;
    overflow: hidden;
    background: var(--color-bg-controls);
}

.palette-input {
    width: 100%;
    padding: var(--spacing-3) var(--spacing-4);
    font-family: var(--font-family);
    font-size: var(--font-size-heading);
    color: var(--color-text-primary);
    background: var(--color-bg-canvas);
    border: none;
    border-bottom: var(--border-width) solid var(--color-border-panel);
}

.palette-results {
    flex: 1;
    overflow-y: auto;
    list-style: none;
    margin: 0;
    padding: var(--spacing-1);
}

.palette-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--spacing-3);
    padding: var(--spacing-2) var(--spacing-3);
    border-radius: var(--radius);
    cursor: pointer;
}

.palette-item.active {
    background: var(--state-active-bg);
    color: var(--state-active-text);
}

.palette-category {
    flex-shrink: 0;
    font-size: 12px;
    color: inherit;
}

.palette-empty {
    padding: var(--spacing-3);
    color: var(--color-text-secondary);
}

.palette-hint {
    padding: var(--spacing-2) var(--spacing-4);
    border-top: var(--border-width) solid var(--color-border-panel);
    color: var(--color-text-secondary);
    font-size: 12px;
}

kbd {
    padding: 1px 4px;
    border: var(--border-width) solid var(--color-border-panel);
    border-radius: var(--radius);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
</style>
