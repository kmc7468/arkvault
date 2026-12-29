<script lang="ts">
  import { goto } from "$app/navigation";
  import { tryAction } from "#lib/features/errors.ts";
  import {
    removeFileFromCategory,
    useDirectory,
    type MaybeFileInfo,
  } from "#lib/features/filesystem/index.ts";
  import { formatDateTime } from "#lib/utils/index.ts";
  import CategoryChips from "../CategoryChips.svelte";
  import CategoryPicker from "../CategoryPicker.svelte";

  import IconCalendar from "~icons/material-symbols/calendar-today";
  import IconFolder from "~icons/material-symbols/folder";

  interface Props {
    info: MaybeFileInfo | undefined;
    isPickingCategory: boolean;
    onCategoryCreateClick: (parentId: CategoryId) => void;
  }

  let { info, isPickingCategory = $bindable(), onCategoryCreateClick }: Props = $props();

  const directory = useDirectory(() => info?.parentId ?? "root");

  const openDirectory = (id: DirectoryId) =>
    goto(id === "root" ? "/directory?from=file" : `/directory/${id}?from=file`);
</script>

<div class="flex h-full flex-col rounded-t-2xl bg-white text-black">
  <div class="flex shrink-0 justify-center py-3">
    <div class="h-1 w-10 rounded-full bg-gray-300"></div>
  </div>
  {#if info?.exists && isPickingCategory}
    <div class="flex grow flex-col overflow-y-auto overscroll-contain">
      <CategoryPicker
        fileId={info.id}
        onAdded={() => (isPickingCategory = false)}
        onBackClick={() => (isPickingCategory = false)}
        onCreateClick={onCategoryCreateClick}
      />
    </div>
  {:else if info?.exists}
    <div class="grow space-y-5 overflow-y-auto overscroll-contain px-4 pb-4">
      <div class="space-y-2">
        <p class="font-semibold break-all">{info.name}</p>
        <p class="flex items-center gap-x-2 text-sm text-gray-700">
          <IconCalendar class="shrink-0 text-lg text-gray-600" />
          {formatDateTime(info.createdAt ?? info.lastModifiedAt)}
        </p>
        <button
          onclick={() => openDirectory(info.parentId)}
          class="flex max-w-full items-center gap-x-2 rounded-lg text-sm text-gray-700 active:bg-gray-100"
        >
          <IconFolder class="shrink-0 text-lg text-gray-600" />
          <span class="truncate">
            {info.parentId === "root" ? "내 파일" : (directory.current?.name ?? "")}
          </span>
        </button>
      </div>
      <div class="space-y-2">
        <p class="font-semibold">카테고리</p>
        <CategoryChips
          categories={info.categories}
          onAddClick={() => (isPickingCategory = true)}
          onCategoryClick={(id) => goto(`/category/${id}`)}
          onCategoryRemoveClick={(id) =>
            tryAction(
              () => removeFileFromCategory(info.id, id),
              "카테고리에서 파일을 제거하지 못했어요.",
            )}
        />
      </div>
    </div>
  {/if}
</div>
