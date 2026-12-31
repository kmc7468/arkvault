<script lang="ts">
  import { goto } from "$app/navigation";
  import { TopBar } from "#lib/ui/index.ts";
  import MenuEntryButton from "./MenuEntryButton.svelte";
  import { logout as requestLogout } from "#lib/features/auth/index.ts";
  import { tryAction } from "#lib/features/errors.ts";

  import IconStorage from "~icons/material-symbols/storage";
  import IconImage from "~icons/material-symbols/image";
  import IconPassword from "~icons/material-symbols/password";
  import IconLogout from "~icons/material-symbols/logout";

  let { data } = $props();

  const logout = async () => {
    if (await tryAction(requestLogout, "로그아웃하지 못했어요.")) {
      await goto("/auth/login");
    }
  };
</script>

<svelte:head>
  <title>내 정보</title>
</svelte:head>

<TopBar title="내 정보" />
<div class="p-4">
  <p class="font-semibold">{data.nickname}</p>
</div>
<div class="space-y-4 pb-4">
  <div class="space-y-2">
    <p class="px-4 font-semibold">설정</p>
    <MenuEntryButton onclick={() => goto("/settings/cache")} icon={IconStorage}>
      캐시
    </MenuEntryButton>
    <MenuEntryButton onclick={() => goto("/settings/thumbnail")} icon={IconImage}>
      썸네일
    </MenuEntryButton>
  </div>
  <div class="space-y-2">
    <p class="px-4 font-semibold">보안</p>
    <MenuEntryButton onclick={() => goto("/auth/change-password")} icon={IconPassword}>
      비밀번호 바꾸기
    </MenuEntryButton>
    <MenuEntryButton onclick={logout} icon={IconLogout}>로그아웃</MenuEntryButton>
  </div>
</div>
