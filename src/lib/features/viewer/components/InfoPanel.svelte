<script lang="ts">
  import { goto } from "$app/navigation";
  import { CategoryChips } from "#lib/features/filesystem/components/index.ts";
  import { useDirectory, type MaybeFileInfo } from "#lib/features/filesystem/index.ts";
  import { formatDateTime } from "#lib/utils/index.ts";

  import IconCalendar from "~icons/material-symbols/calendar-today";
  import IconFolder from "~icons/material-symbols/folder";

  interface Props {
    info: MaybeFileInfo | undefined;
    onCategoryAddClick: () => void;
  }

  let { info, onCategoryAddClick }: Props = $props();

  const directory = useDirectory(() => info?.parentId ?? "root");

  const openDirectory = (id: DirectoryId) =>
    goto(id === "root" ? "/directory?from=file" : `/directory/${id}?from=file`);
</script>

<div class="flex h-full flex-col text-content">
  <div class="flex shrink-0 justify-center py-3">
    <div class="h-1 w-10 rounded-full bg-outline"></div>
  </div>
  {#if info?.exists}
    <div class="grow space-y-5 overflow-y-auto overscroll-contain px-4 pb-4">
      <div class="space-y-2">
        <p class="font-semibold break-all">{info.name}</p>
        <p class="flex items-center gap-x-2 text-sm text-muted">
          <IconCalendar class="shrink-0 text-[1.35rem]" />
          {formatDateTime(info.createdAt ?? info.lastModifiedAt)}
        </p>
        <button
          onclick={() => openDirectory(info.parentId)}
          class="flex max-w-full items-center gap-x-2 rounded-lg text-sm text-muted active:bg-fill"
        >
          <IconFolder class="shrink-0 text-[1.35rem]" />
          <span class="truncate">
            {info.parentId === "root" ? "파일" : (directory.current?.name ?? "")}
          </span>
        </button>
      </div>
      <div class="space-y-2">
        <p class="font-semibold">카테고리</p>
        <CategoryChips file={info} onAddClick={onCategoryAddClick} />
      </div>
    </div>
  {/if}
</div>
