<script lang="ts">
  import type { Snippet } from "svelte";
  import { tryAction } from "#lib/features/errors.ts";
  import {
    CategoryTree,
    createCategory,
    formatCategoryPath,
    useAllCategories,
  } from "#lib/features/filesystem/index.ts";
  import {
    BottomSheet,
    Button,
    CheckCircle,
    Chip,
    SearchInput,
    TextButton,
    afterPress,
  } from "#lib/ui/index.ts";
  import CategoryCreateModal from "./CategoryCreateModal.svelte";

  import IconAdd from "~icons/material-symbols/add-rounded";
  import IconArrowBack from "~icons/material-symbols/arrow-back-rounded";
  import IconChevronForward from "~icons/material-symbols/chevron-forward-rounded";
  import IconClose from "~icons/material-symbols/close-rounded";

  interface Props {
    action?: Snippet; // Replaces the button for creating a category
    confirmText: string;
    controls?: Snippet; // Above the search input
    description?: string;
    getNote?: (id: Uuid) => string | undefined;
    isOpen: boolean;
    mixedIds?: Uuid[];
    onConfirmClick: () => void;
    onToggle: (id: Uuid) => void;
    selectedIds: Uuid[];
    title?: string;
  }

  let {
    action,
    confirmText,
    controls,
    description,
    getNote,
    isOpen = $bindable(),
    mixedIds = [],
    onConfirmClick,
    onToggle,
    selectedIds,
    title = "카테고리",
  }: Props = $props();

  const allCategories = useAllCategories();
  let tree = $derived(new CategoryTree(allCategories.current?.categories ?? []));

  let parentId: CategoryId = $state("root");
  let query = $state("");
  let isCreateModalOpen = $state(false);
  let isCreating = false;

  let trimmedQuery = $derived(query.trim());
  // All categories are searched regardless of the parent
  let parent = $derived(parentId !== "root" && !trimmedQuery ? tree.get(parentId) : undefined);
  let path = $derived(parent && formatCategoryPath(tree.getAncestors(parent.id)));
  let subtitle = $derived(parent ? path : description);

  let chips = $derived(selectedIds.filter((id) => tree.get(id)));
  let selectedSet = $derived(new Set(selectedIds));
  let mixedSet = $derived(new Set(mixedIds));
  let descendantCounts = $derived(tree.countDescendants([...selectedIds, ...mixedIds]));
  let rows = $derived(
    (trimmedQuery ? tree.search(trimmedQuery) : tree.getChildren(parentId)).map(({ id, name }) => {
      const descendantCount = descendantCounts.get(id);
      return {
        id,
        name,
        state: selectedSet.has(id) || (mixedSet.has(id) && ("mixed" as const)),
        childCount: tree.getChildren(id).length,
        note: [
          trimmedQuery && formatCategoryPath(tree.getAncestors(id)),
          getNote?.(id),
          descendantCount && `하위에서 ${descendantCount}개 골랐어요`,
        ]
          .filter(Boolean)
          .join(" · "),
      };
    }),
  );

  const create = async (name: string) => {
    if (isCreating) return false;
    isCreating = true;
    const isCreated = await tryAction(
      async () => onToggle(await createCategory(parentId, name)),
      "카테고리를 만들지 못했어요.",
    );
    isCreating = false;
    if (isCreated) {
      query = "";
    }
    return isCreated;
  };

  const openChildren = (id: CategoryId) => {
    parentId = id;
    query = "";
  };

  $effect.pre(() => {
    if (isOpen) {
      openChildren("root");
    }
  });
</script>

<BottomSheet bind:isOpen isTall class="flex flex-col">
  <div class="flex h-12 shrink-0 items-center gap-x-1 pr-0.5 pl-4">
    {#if parent}
      <button
        onclick={() => openChildren(parent.parentId)}
        aria-label="상위 카테고리로"
        class="-ml-3 flex size-11 shrink-0 items-center justify-center rounded-full text-2xl active:bg-fill"
      >
        <IconArrowBack />
      </button>
    {/if}
    <div class="min-w-0 grow">
      <h2 class="truncate text-lg font-semibold">{parent?.name ?? title}</h2>
      {#if subtitle}
        <p class="truncate text-sm text-muted">{subtitle}</p>
      {/if}
    </div>
    {#if action}
      {@render action()}
    {:else}
      <TextButton size="sm" icon={IconAdd} onclick={() => (isCreateModalOpen = true)}>
        새 카테고리
      </TextButton>
    {/if}
  </div>
  {@render controls?.()}
  <SearchInput
    bind:value={query}
    label="카테고리 이름"
    placeholder="이름이나 초성으로 찾기"
    class="mx-4 my-2"
  />
  {#if chips.length > 0}
    <div class="flex shrink-0 scrollbar-none gap-x-2 overflow-x-auto px-4 pb-2">
      {#each chips as id (id)}
        <Chip
          selected
          trailingIcon={IconClose}
          onclick={() => onToggle(id)}
          label="{tree.get(id)!.name} 빼기"
          class="shrink-0"
        >
          {tree.getUniqueName(id)}
        </Chip>
      {/each}
    </div>
  {/if}
  <div class="mx-4 h-px shrink-0 bg-outline"></div>
  {#key parentId}
    <div class="min-h-0 grow scrollbar-none overflow-y-auto overscroll-contain">
      {#each rows as { id, name, state, childCount, note } (id)}
        <div class="flex items-center pr-1.5">
          <button
            onclick={() => onToggle(id)}
            role="checkbox"
            aria-checked={state}
            class="flex min-h-13 min-w-0 grow items-center gap-x-6 pl-6.5 text-left active:bg-fill"
          >
            <CheckCircle checked={state} />
            <span class="min-w-0 grow">
              <span class="block truncate font-medium">{name}</span>
              {#if note}
                <span class="block truncate text-sm text-muted">{note}</span>
              {/if}
            </span>
          </button>
          {#if childCount > 0}
            <button
              onclick={afterPress(() => openChildren(id))}
              aria-label="{name} 하위 카테고리 {childCount}개 보기"
              class="relative flex h-13 min-w-15 shrink-0 items-center justify-end gap-x-0.5 pr-2.5 pl-3 text-sm text-muted before:absolute before:left-0 before:h-5 before:w-px before:bg-outline active:bg-fill"
            >
              {childCount}
              <IconChevronForward class="text-2xl" />
            </button>
          {/if}
        </div>
      {:else}
        {#if allCategories.current}
          <div class="flex flex-col items-center gap-y-3 px-4 py-8">
            <p class="text-muted">
              {trimmedQuery ? "찾는 카테고리가 없어요" : "아직 카테고리가 없어요"}
            </p>
            {#if trimmedQuery && !action}
              <TextButton
                size="sm"
                icon={IconAdd}
                onclick={() => create(trimmedQuery)}
                class="max-w-full"
              >
                <span class="flex min-w-0">
                  <span class="truncate">'{trimmedQuery}</span><span class="shrink-0">
                    ' 만들기
                  </span>
                </span>
              </TextButton>
            {/if}
          </div>
        {/if}
      {/each}
    </div>
  {/key}
  <div class="flex shrink-0 px-4 pt-3">
    <Button onclick={onConfirmClick} class="grow">{confirmText}</Button>
  </div>
</BottomSheet>

<CategoryCreateModal bind:isOpen={isCreateModalOpen} onCreateClick={create} />
