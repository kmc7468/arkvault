<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import {
    Categories,
    CategoryOverlays,
    EntryList,
    SelectionTopBar,
  } from "#lib/features/filesystem/components/index.ts";
  import {
    EntrySelection,
    invalidateCategory,
    setCategoryFileRecursive,
    useCategory,
    type LocalCategoryInfo,
  } from "#lib/features/filesystem/index.ts";
  import { EmptyState, IconButton, Switch, TextButton, TopBar } from "#lib/ui/index.ts";
  import { sortEntries } from "#lib/utils/index.ts";

  import IconAdd from "~icons/material-symbols/add-rounded";
  import IconKeyboardArrowDown from "~icons/material-symbols/keyboard-arrow-down-rounded";
  import IconLabelOutline from "~icons/material-symbols/label-outline-rounded";
  import IconMoreVert from "~icons/material-symbols/more-vert";

  const MAX_COLLAPSED = 3;

  let { data } = $props();

  const category = useCategory(() => data.id);
  let info = $derived(category.current);

  let subCategories = $derived(sortEntries([...(info?.subCategories ?? [])]));
  let categoryOverlays: CategoryOverlays | undefined = $state();

  let files = $derived(
    info?.files?.filter(({ isRecursive }) => info.isFileRecursive || !isRecursive) ?? [],
  );

  let entries = $derived(files.map((file) => ({ type: "file" as const, ...file })));
  const selection = new EntrySelection(() => entries);

  // Not to push the files out of the screen
  let isCollapsible = $derived(files.length > 0 && subCategories.length > MAX_COLLAPSED);
  let isExpanded = $state(false);
  let isCollapsed = $derived(isCollapsible && !isExpanded);

  let isViewerOpen = $derived(!!page.shallow);

  $effect.pre(() => {
    void data.id;
    isExpanded = false;
  });

  // Files can be changed in the viewer
  $effect(() => {
    if (!isViewerOpen) return;

    const { id } = data;
    return () => invalidateCategory(id);
  });
</script>

<svelte:head>
  <title>카테고리</title>
</svelte:head>

<div class="flex grow flex-col">
  {#if selection.isActive}
    <SelectionTopBar {selection} />
  {:else}
    <TopBar title={info?.name}>
      {#if info?.exists && info.id !== "root"}
        <IconButton
          icon={IconMoreVert}
          label="더보기"
          onclick={() => categoryOverlays?.openMenu(info as LocalCategoryInfo)}
        />
      {/if}
    </TopBar>
  {/if}
  {#if info?.exists}
    {#if subCategories.length > 0}
      <div class="flex items-center pr-0.5 pl-4">
        <p class="grow text-sm text-muted">하위 카테고리 {subCategories.length}개</p>
        {@render createButton()}
      </div>
      <Categories
        categories={isCollapsed ? subCategories.slice(0, MAX_COLLAPSED) : subCategories}
        categoryMenuIcon={IconMoreVert}
        onCategoryClick={({ id }) => goto(`/category/${id}`)}
        onCategoryMenuClick={(category) => categoryOverlays?.openMenu(category)}
      />
      {#if isCollapsible}
        <TextButton size="sm" onclick={() => (isExpanded = !isExpanded)} class="self-center">
          {isCollapsed ? `${subCategories.length}개 모두 보기` : "접기"}
          <IconKeyboardArrowDown class={["text-xl", !isCollapsed && "rotate-180"]} />
        </TextButton>
      {/if}
      <Switch
        bind:checked={
          () => info.isFileRecursive ?? false,
          (value) => setCategoryFileRecursive(info as LocalCategoryInfo, value)
        }
        label="하위 카테고리의 파일도 보기"
        class="px-4"
      />
    {/if}
    <EntryList {entries} {selection} from="category" onChange={() => invalidateCategory(data.id)}>
      {#snippet placeholder()}
        {#if subCategories.length === 0}
          <EmptyState
            icon={IconLabelOutline}
            title="카테고리가 비어 있어요"
            description="파일 메뉴의 카테고리에서 파일을 넣거나&#10;하위 카테고리를 만들어 보세요."
          >
            {@render createButton()}
          </EmptyState>
        {/if}
      {/snippet}
    </EntryList>
  {/if}
</div>

{#snippet createButton()}
  <TextButton size="sm" icon={IconAdd} onclick={() => categoryOverlays?.openCreateModal(data.id)}>
    새 카테고리
  </TextButton>
{/snippet}

<CategoryOverlays
  bind:this={categoryOverlays}
  onDelete={({ id, parentId }) => {
    if (id !== data.id) return;
    if (navigation.canGoBack) {
      history.back();
    } else {
      void goto(parentId === "root" ? "/collections" : `/category/${parentId}`, { replace: true });
    }
  }}
/>
