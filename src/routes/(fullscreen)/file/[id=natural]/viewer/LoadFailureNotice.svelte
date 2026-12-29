<script lang="ts">
  import { Button } from "#lib/ui/index.ts";
  import CenteredNotice from "./CenteredNotice.svelte";

  interface Props {
    onRetryClick: () => void;
  }

  let { onRetryClick }: Props = $props();
</script>

<CenteredNotice title="동영상을 불러오지 못했어요.">
  {#snippet description()}
    네트워크 연결을 확인하고 다시 시도해 주세요.
  {/snippet}
  {#snippet action()}
    <Button color="gray" onclick={onRetryClick} class="px-6">다시 시도</Button>
  {/snippet}
</CenteredNotice>
