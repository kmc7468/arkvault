<script lang="ts">
  import IconSearch from "~icons/material-symbols/search-rounded";

  interface Props {
    value: string;
  }

  let { value = $bindable() }: Props = $props();
</script>

<label class="mx-3 flex h-13 shrink-0 items-center gap-x-3 rounded-full bg-fill pr-5 pl-4">
  <IconSearch class="shrink-0 text-2xl text-muted" />
  <input
    bind:value
    type="text"
    placeholder="이름이나 초성으로 찾기"
    aria-label="검색어"
    class="min-w-0 grow placeholder:text-muted focus:outline-hidden"
  />
</label>
