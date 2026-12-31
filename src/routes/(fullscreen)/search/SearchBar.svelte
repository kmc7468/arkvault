<script lang="ts">
  import IconArrowBack from "~icons/material-symbols/arrow-back-rounded";

  interface Props {
    value: string;
  }

  let { value = $bindable() }: Props = $props();
</script>

<div class="sticky top-0 z-10 flex items-center gap-x-2 px-2 py-3 backdrop-blur-2xl">
  <button
    onclick={() => history.back()}
    class="w-[2.3rem] shrink-0 rounded-full p-1 active:bg-fill"
  >
    <IconArrowBack class="text-2xl" />
  </button>
  <input
    bind:value
    type="text"
    placeholder="검색"
    class="mr-1 h-[2.3rem] min-w-0 grow rounded-full bg-fill px-4 py-1.5 placeholder:text-muted focus:outline-hidden"
  />
</div>
