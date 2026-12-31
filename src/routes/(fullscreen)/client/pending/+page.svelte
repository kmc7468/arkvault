<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import {
    downloadMasterKeys,
    generatePublicKeyFingerprint,
    keyring,
  } from "#lib/client/keys/index.ts";
  import { logout as requestLogout } from "#lib/features/auth/index.ts";
  import { tryAction } from "#lib/features/errors.ts";
  import { BottomDiv, FullscreenDiv, TextButton, TitledDiv } from "#lib/ui/index.ts";

  import IconFingerprint from "~icons/material-symbols/fingerprint";

  let { data } = $props();

  let fingerprint = $derived(
    keyring.clientKeys
      ? generatePublicKeyFingerprint(keyring.clientKeys.encryptKey, keyring.clientKeys.verifyKey)
      : undefined,
  );

  const logout = async () => {
    if (await tryAction(requestLogout, "로그아웃하지 못했어요.")) {
      await goto("/auth/login");
    }
  };

  onMount(async () => {
    if (keyring.hasMasterKeys || (keyring.clientKeys && (await downloadMasterKeys()))) {
      await goto(data.redirectPath, { replace: true });
    }
  });
</script>

<svelte:head>
  <title>승인 대기</title>
</svelte:head>

<FullscreenDiv>
  <TitledDiv
    title="승인을 기다리고 있어요"
    description="다른 기기에서 이 기기를 승인하면 바로 쓸 수 있어요."
  >
    <div class="space-y-5">
      <div class="flex flex-col items-center gap-y-3 rounded-3xl bg-fill p-5">
        <IconFingerprint class="text-[2.5rem] text-muted" />
        <p class="text-sm font-semibold text-muted">암호 키 지문</p>
        <!-- Four groups fit in a line -->
        <p class="max-w-56 text-center text-lg leading-[1.7em] font-semibold tabular-nums">
          {#await fingerprint}
            지문을 만들고 있어요.
          {:then fingerprint}
            {fingerprint}
          {/await}
        </p>
      </div>
      <p class="text-center text-sm text-muted">
        승인하는 기기에 같은 지문이 보이는지 확인해 주세요.
      </p>
    </div>
  </TitledDiv>
  <BottomDiv>
    <TextButton onclick={logout} class="w-full">로그아웃</TextButton>
  </BottomDiv>
</FullscreenDiv>
