<script setup lang="ts">
/**
 * CategoryTree.vue – The collapsible list of algorithms, grouped by category.
 *
 * The sidebar's main content. Category headers come from the always-resident
 * category index, while a category's algorithm list is fetched only when it is
 * expanded (or when a search needs the whole catalog). Clicking a leaf loads
 * that algorithm into the store.
 */

import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { prefetchAlgorithm } from "@/core";
import { useCatalog } from "@/composables/useCatalog";
import { groupMatchingAlgorithms } from "@/composables/categorySearch";
import { useVisualizerStore } from "@/stores/visualizer";
import { CATEGORY_LABELS, categoryIcon } from "@/composables/categories";
import type { AlgorithmCategory } from "@/types";

/** The current search query; leaves not matching it are hidden. */
const props = defineProps<{
    query: string;
}>();

const store = useVisualizerStore();
const { categories, algorithms, loadedCategories, ensureAll, openCategory } = useCatalog();

/** Set of categories currently expanded; defaults to the first category. */
const openCategories = ref<Set<AlgorithmCategory>>(new Set<AlgorithmCategory>(["sorting"]));

/** Categories whose shard is being fetched right now. */
const loading = ref<Set<AlgorithmCategory>>(new Set<AlgorithmCategory>());

/** Categories whose shard failed to load; cleared on retry. */
const failed = ref<Set<AlgorithmCategory>>(new Set<AlgorithmCategory>());

/** True while a search query is narrowing the tree. */
const isSearching = computed(() => props.query.trim().length > 0);

/** Loaded algorithms matching the current query, bucketed by category. */
const matches = computed(() => groupMatchingAlgorithms(algorithms.value, props.query));

/**
 * Categories whose leaves are visible. During a search every category with a
 * match is expanded so results are clickable immediately; the manual
 * `openCategories` state is restored when the search clears.
 */
const visibleCategories = computed<Set<AlgorithmCategory>>(() =>
    isSearching.value ? new Set(matches.value.keys()) : openCategories.value,
);

/** @returns The rows to render for a category (empty until its shard lands). */
function rows(category: AlgorithmCategory) {
    return matches.value.get(category) ?? [];
}

/** @returns The count shown next to a category header. */
function count(category: AlgorithmCategory): number {
    const shard = categories.find((item) => item.id === category);
    if (isSearching.value || loadedCategories.value.includes(category)) {
        return rows(category).length;
    }
    return shard?.count ?? 0;
}

/** Fetch a category's shard the first time it is expanded. */
async function ensureCategory(category: AlgorithmCategory): Promise<void> {
    if (loadedCategories.value.includes(category)) {
        return;
    }
    const next = new Set(loading.value);
    next.add(category);
    loading.value = next;
    try {
        await openCategory(category);
        if (failed.value.has(category)) {
            const cleared = new Set(failed.value);
            cleared.delete(category);
            failed.value = cleared;
        }
    } catch {
        // Keep the failure visible instead of rendering it as an empty category.
        const errors = new Set(failed.value);
        errors.add(category);
        failed.value = errors;
    } finally {
        const done = new Set(loading.value);
        done.delete(category);
        loading.value = done;
    }
}

/** Clear a failed shard and try loading it again. */
function retryCategory(category: AlgorithmCategory): void {
    const errors = new Set(failed.value);
    errors.delete(category);
    failed.value = errors;
    void ensureCategory(category);
}

/** Toggle whether a category section is expanded, loading it on demand. */
function toggleCategory(category: AlgorithmCategory): void {
    const next = new Set(openCategories.value);
    if (next.has(category)) {
        next.delete(category);
    } else {
        next.add(category);
        void ensureCategory(category);
    }
    openCategories.value = next;
}

// Searching spans the whole catalog, so make sure every shard is present.
watch(isSearching, (searching) => {
    if (searching) {
        void ensureAll();
    }
});

onMounted(() => {
    for (const category of openCategories.value) {
        void ensureCategory(category);
    }
});

/** Pending hover prefetch, cancelled when the pointer leaves quickly. */
let prefetchTimer: ReturnType<typeof setTimeout> | null = null;

/** Warm an algorithm's code chunk after a short hover or on keyboard focus. */
function schedulePrefetch(id: string): void {
    if (prefetchTimer) {
        clearTimeout(prefetchTimer);
    }
    prefetchTimer = setTimeout(() => {
        prefetchTimer = null;
        prefetchAlgorithm(id);
    }, 120);
}

/** Cancel a hover prefetch that never fired. */
function cancelPrefetch(): void {
    if (prefetchTimer) {
        clearTimeout(prefetchTimer);
        prefetchTimer = null;
    }
}

onBeforeUnmount(cancelPrefetch);
</script>

<template>
    <ul class="category-list">
        <li
            v-for="shard in categories"
            v-show="!isSearching || rows(shard.id).length > 0"
            :key="shard.id"
            class="category"
        >
            <button
                type="button"
                class="category-header"
                :aria-expanded="visibleCategories.has(shard.id)"
                :aria-busy="loading.has(shard.id)"
                @click="toggleCategory(shard.id)"
            >
                <span class="chevron" aria-hidden="true">
                    {{ visibleCategories.has(shard.id) ? "▾" : "▸" }}
                </span>
                <svg
                    class="category-icon"
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.4"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                    focusable="false"
                >
                    <path :d="categoryIcon(shard.id)" />
                </svg>
                <span class="category-name">{{ CATEGORY_LABELS[shard.id] ?? shard.id }}</span>
                <span class="category-count">{{ count(shard.id) }}</span>
            </button>

            <ul v-if="visibleCategories.has(shard.id)" class="leaf-list">
                <li v-if="rows(shard.id).length === 0" class="leaf-status">
                    <template v-if="failed.has(shard.id)">
                        Could not load algorithms.
                        <button type="button" class="leaf-retry" @click="retryCategory(shard.id)">
                            Retry
                        </button>
                    </template>
                    <template v-else>
                        {{
                            loading.has(shard.id)
                                ? "Loading…"
                                : isSearching
                                  ? "No matches"
                                  : "No algorithms"
                        }}
                    </template>
                </li>
                <li v-for="module in rows(shard.id)" :key="module.id">
                    <button
                        type="button"
                        class="leaf"
                        :class="{ selected: store.algorithmId === module.id }"
                        @click="store.loadAlgorithm(module.id)"
                        @mouseenter="schedulePrefetch(module.id)"
                        @mouseleave="cancelPrefetch"
                        @focus="schedulePrefetch(module.id)"
                        @blur="cancelPrefetch"
                    >
                        {{ module.name }}
                    </button>
                </li>
            </ul>
        </li>
    </ul>
</template>

<style scoped>
.category-icon {
    flex: 0 0 16px;
}

.category-list {
    list-style: none;
    margin: 0;
    padding: 0;
}

.category + .category {
    border-top: 1px solid var(--color-border-panel);
}

.category-header {
    display: flex;
    align-items: center;
    gap: var(--spacing-2);
    width: 100%;
    padding: var(--spacing-2);
    background: none;
    border: none;
    text-align: left;
    font-weight: 500;
    font-size: var(--font-size-base);
    color: var(--color-text-primary);
    cursor: pointer;
}

.category-header:hover {
    color: var(--state-active-border);
}

.chevron {
    width: 12px;
    color: var(--color-text-secondary);
}

.category-name {
    flex: 1;
}

.category-count {
    font-size: 12px;
    color: var(--color-text-secondary);
}

.leaf-list {
    list-style: none;
    margin: 0 0 var(--spacing-1) 0;
    padding: 0 0 0 var(--spacing-4);
}

/* Large categories can put hundreds of rows in the DOM. content-visibility
   lets the browser skip layout and paint for off-screen rows while keeping
   them in the accessibility tree and in find-in-page. */
.leaf-list li {
    content-visibility: auto;
    contain-intrinsic-size: auto 30px;
}

.leaf-status {
    padding: var(--spacing-1) var(--spacing-2);
    color: var(--color-text-secondary);
    font-size: 12px;
}

.leaf-retry {
    padding: 0;
    background: none;
    border: none;
    color: var(--state-active-border);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
}

.leaf {
    display: block;
    width: 100%;
    padding: var(--spacing-1) var(--spacing-2);
    background: none;
    border: none;
    text-align: left;
    font-weight: 400;
    font-size: var(--font-size-base);
    color: var(--color-text-primary);
    border-radius: var(--radius);
    cursor: pointer;
}

.leaf:hover {
    background: var(--state-idle-bg);
}

.leaf.selected {
    background: var(--state-active-bg);
    color: var(--state-active-text);
}
</style>
