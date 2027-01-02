<script lang="ts">
  import type { FileCacheIndex } from "#lib/client/storage/indexed-db/index.ts";
  import { FileEntry } from "#lib/features/filesystem/components/index.ts";
  import type { MaybeFileInfo } from "#lib/features/filesystem/index.ts";
  import { ActionEntryButton, IconLabel } from "#lib/ui/index.ts";
  import { formatFileSize, formatMonthDay } from "#lib/utils/index.ts";

  import IconScanDelete from "~icons/material-symbols/scan-delete-outline-rounded";
  import IconDelete from "~icons/material-symbols/delete-outline-rounded";

  interface Props {
    index: FileCacheIndex;
    info: MaybeFileInfo;
    onDeleteClick: () => void;
  }

  let { index, info, onDeleteClick }: Props = $props();

  let description = $derived(
    [
      `${formatMonthDay(index.lastRetrievedAt)}에 봄`,
      formatFileSize(index.size),
      ...(index.isComplete ? [] : ["일부"]),
    ].join(" · "),
  );
</script>

{#if info.exists}
  <FileEntry
    {info}
    subtext={description}
    action={{ icon: IconDelete, label: "앱에서 지우기", onclick: onDeleteClick }}
  />
{:else}
  <ActionEntryButton
    actionButtonIcon={IconDelete}
    actionButtonLabel="앱에서 지우기"
    onActionButtonClick={onDeleteClick}
  >
    <IconLabel icon={IconScanDelete} iconColor="danger">
      삭제된 파일
      {#snippet subtext()}
        {description}
      {/snippet}
    </IconLabel>
  </ActionEntryButton>
{/if}
