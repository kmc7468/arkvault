<script lang="ts">
  import type { EntrySelection } from "#lib/features/filesystem/index.ts";
  import { TextButton, TopBar } from "#lib/ui/index.ts";

  import IconClose from "~icons/material-symbols/close-rounded";

  interface Props {
    selection: EntrySelection;
  }

  let { selection }: Props = $props();
</script>

<TopBar
  title="{selection.entries.length}개 선택"
  backIcon={IconClose}
  backLabel="선택 취소"
  onBackClick={() => selection.clear()}
>
  <TextButton size="sm" color="neutral" onclick={() => selection.selectAll()}>모두 선택</TextButton>
</TopBar>
