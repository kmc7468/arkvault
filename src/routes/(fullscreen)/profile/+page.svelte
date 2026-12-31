<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { getFileCacheLimit, getFileCacheSize } from "#lib/client/cache/index.ts";
  import { logout as requestLogout } from "#lib/features/auth/index.ts";
  import { tryAction } from "#lib/features/errors.ts";
  import { Card, IconEntryButton, TopBar } from "#lib/ui/index.ts";
  import { formatFileSize } from "#lib/utils/index.ts";

  import IconPerson from "~icons/material-symbols/person-rounded";
  import IconMobile from "~icons/material-symbols/mobile";
  import IconPassword from "~icons/material-symbols/password-rounded";
  import IconLogout from "~icons/material-symbols/logout-rounded";

  let { data } = $props();

  let storageUsage = $state("");

  const logout = async () => {
    if (await tryAction(requestLogout, "로그아웃하지 못했어요.")) {
      await goto("/auth/login");
    }
  };

  onMount(async () => {
    const [size, limit] = await Promise.all([getFileCacheSize(), getFileCacheLimit()]);
    storageUsage = `${limit === Infinity ? "" : `${formatFileSize(limit)} 중 `}${formatFileSize(size)} 사용`;
  });
</script>

<svelte:head>
  <title>내 정보</title>
</svelte:head>

<TopBar title="내 정보" />
<div class="space-y-3 pb-4" data-screen="sunken">
  <Card class="flex items-center gap-x-3.5 p-4!">
    <div class="flex size-14 shrink-0 items-center justify-center rounded-full bg-fill">
      <IconPerson class="text-3xl text-muted" />
    </div>
    <div class="min-w-0">
      <p class="truncate text-lg font-semibold">{data.nickname}</p>
      <p class="truncate text-sm text-muted">{data.email}</p>
    </div>
  </Card>
  <Card title="이 기기">
    <IconEntryButton icon={IconMobile} onclick={() => goto("/settings/storage")}>
      기기 저장공간
      {#snippet subtext()}
        {storageUsage}
      {/snippet}
    </IconEntryButton>
  </Card>
  <Card title="보안">
    <IconEntryButton icon={IconPassword} onclick={() => goto("/auth/change-password")}>
      비밀번호 바꾸기
    </IconEntryButton>
    <IconEntryButton icon={IconLogout} onclick={logout} showChevron={false}>
      로그아웃
    </IconEntryButton>
  </Card>
</div>
