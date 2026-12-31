<script lang="ts">
  import { goto } from "$app/navigation";
  import { IconButton, TopBar } from "#lib/ui/index.ts";

  import IconPerson from "~icons/material-symbols/person-rounded";

  interface Props {
    title: string;
  }

  let { title }: Props = $props();
</script>

<TopBar {title} hasLargeTitle showBackButton={false}>
  <IconButton icon={IconPerson} label="내 정보" onclick={() => goto("/profile")} />
</TopBar>
