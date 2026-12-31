<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import {
    generateClientKeys,
    generateInitialHmacSecret,
    generateInitialMasterKey,
    importClientKeys,
    keyring,
    registerInitialMasterKeyAndHmacSecret,
    requestClientRegistrationAndSessionUpgrade,
  } from "#lib/client/keys/index.ts";
  import { ForceLoginModal } from "#lib/features/auth/components/index.ts";
  import { cleanupDeletedFileCaches } from "#lib/features/filesystem/index.ts";
  import { withRedirectPath } from "#lib/shared/redirect.ts";
  import {
    BottomDiv,
    Button,
    FullscreenDiv,
    TextButton,
    TitledDiv,
    showToast,
  } from "#lib/ui/index.ts";
  import { gotoStateful } from "#lib/utils/index.ts";
  import KeyNotice from "../KeyNotice.svelte";

  import IconMobile from "~icons/material-symbols/mobile";
  import IconLock from "~icons/material-symbols/lock-outline";
  import IconKey from "~icons/material-symbols/key-rounded";

  let { data } = $props();

  let fileInput: HTMLInputElement | undefined = $state();

  let isForceLoginModalOpen = $state(false);

  const generateKeys = async () => {
    const { encryptKey, ...clientKeys } = await generateClientKeys();
    const { masterKey, masterKeyWrapped } = await generateInitialMasterKey(encryptKey);
    const { hmacSecretWrapped } = await generateInitialHmacSecret(masterKey);

    await gotoStateful("/key/export", {
      ...clientKeys,
      redirectPath: data.redirectPath,
      masterKeyWrapped,
      hmacSecretWrapped,
    });
  };

  const upgradeSession = async (force: boolean) => {
    const [upgradeRes, upgradeError] = await requestClientRegistrationAndSessionUpgrade(force);
    if (!force && upgradeError === "Already logged in") {
      isForceLoginModalOpen = true;
      return;
    } else if (!upgradeRes) {
      showToast("이 기기를 등록하지 못했어요.");
      return;
    }

    const { masterKey, masterKeyWrapped } = await generateInitialMasterKey(
      keyring.requireClientKeys().encryptKey,
    );
    const { hmacSecretWrapped } = await generateInitialHmacSecret(masterKey);

    await keyring.persistClientKeys();

    if (!(await registerInitialMasterKeyAndHmacSecret(masterKeyWrapped, hmacSecretWrapped))) {
      showToast("암호 키를 등록하지 못했어요.");
      return;
    }

    await cleanupDeletedFileCaches().catch(console.error);
    await goto(withRedirectPath("/client/pending", data.redirectPath));
  };

  const importKeys = async () => {
    const file = fileInput?.files?.[0];
    if (!file) return;

    if (await importClientKeys(await file.text()).catch(() => false)) {
      await upgradeSession(false);
    } else {
      showToast("올바른 암호 키 파일이 아니에요.");
    }

    fileInput!.value = "";
  };

  onMount(async () => {
    if (keyring.clientKeys) {
      await goto(data.redirectPath, { replace: true });
    }
  });
</script>

<svelte:head>
  <title>암호 키 만들기</title>
</svelte:head>

<input
  bind:this={fileInput}
  onchange={importKeys}
  type="file"
  accept="application/json"
  class="hidden"
/>

<FullscreenDiv>
  <TitledDiv title="이 기기의 암호 키를 만들어요" description="파일을 열 수 있는 열쇠예요.">
    <div class="space-y-5">
      <KeyNotice
        icon={IconMobile}
        title="파일을 여는 키는 이 기기에만 있어요"
        description="서버에는 잠글 때 쓰는 공개 키만 보내요."
      />
      <KeyNotice
        icon={IconLock}
        title="서버는 내용을 볼 수 없어요"
        description="사진과 이름은 암호화된 채로만 저장돼요."
      />
      <KeyNotice
        icon={IconKey}
        title="키를 잃으면 되돌릴 수 없어요"
        description="다음 화면에서 파일로 꼭 보관해 주세요."
      />
    </div>
  </TitledDiv>
  <BottomDiv class="flex flex-col gap-y-1">
    <Button onclick={generateKeys}>새 암호 키 만들기</Button>
    <TextButton onclick={() => fileInput?.click()}>갖고 있는 키 불러오기</TextButton>
  </BottomDiv>
</FullscreenDiv>

<ForceLoginModal bind:isOpen={isForceLoginModalOpen} onLoginClick={() => upgradeSession(true)} />
