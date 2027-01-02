<script lang="ts">
  import FileSaver from "file-saver";
  import { goto } from "$app/navigation";
  import {
    keyring,
    registerInitialMasterKeyAndHmacSecret,
    requestClientRegistration,
    requestSessionUpgrade,
    serializeClientKeys,
  } from "#lib/client/keys/index.ts";
  import { withRedirectPath } from "#lib/shared/redirect.ts";
  import {
    BottomDiv,
    Button,
    FullscreenDiv,
    TextButton,
    TitledDiv,
    showToast,
  } from "#lib/ui/index.ts";
  import KeyNotice from "../KeyNotice.svelte";
  import BeforeContinueBottomSheet from "./BeforeContinueBottomSheet.svelte";
  import BeforeContinueModal from "./BeforeContinueModal.svelte";

  import IconKey from "~icons/material-symbols/key-rounded";

  const KEY_FILE_NAME = "arkvault-clientkey.json";

  let { data } = $props();

  let isBeforeContinueModalOpen = $state(false);
  let isBeforeContinueBottomSheetOpen = $state(false);

  const exportClientKeys = () => {
    const clientKeysSerialized = serializeClientKeys(data);
    const clientKeysBlob = new Blob([clientKeysSerialized], { type: "application/json" });
    FileSaver.saveAs(clientKeysBlob, KEY_FILE_NAME);

    if (!isBeforeContinueBottomSheetOpen) {
      setTimeout(() => {
        isBeforeContinueBottomSheetOpen = true;
      }, 1000);
    }
  };

  const registerPubKeys = async () => {
    if (!(await requestClientRegistration())) {
      showToast("이 기기를 등록하지 못했어요.");
      return;
    }

    await keyring.persistClientKeys();

    if (!(await requestSessionUpgrade())[0]) {
      showToast("로그인하지 못했어요.");
      return;
    }

    if (
      !(await registerInitialMasterKeyAndHmacSecret(data.masterKeyWrapped, data.hmacSecretWrapped))
    ) {
      showToast("암호 키를 등록하지 못했어요.");
      return;
    }

    await goto(withRedirectPath("/client/pending", data.redirectPath));
  };
</script>

<svelte:head>
  <title>암호 키 보관하기</title>
</svelte:head>

<FullscreenDiv>
  <TitledDiv
    title="암호 키를 파일로 보관하세요"
    description="모든 기기에서 키를 잃으면 파일을 영영 열 수 없어요."
  >
    <KeyNotice
      icon={IconKey}
      title={KEY_FILE_NAME}
      description="유출을 막기 위해 이 화면에서만 저장할 수 있어요."
    />
  </TitledDiv>
  <BottomDiv class="flex flex-col gap-y-1">
    <Button onclick={exportClientKeys}>키 파일 저장하기</Button>
    <TextButton onclick={() => (isBeforeContinueModalOpen = true)}>
      저장하지 않고 계속하기
    </TextButton>
  </BottomDiv>
</FullscreenDiv>

<BeforeContinueModal bind:isOpen={isBeforeContinueModalOpen} onContinueClick={registerPubKeys} />
<BeforeContinueBottomSheet
  bind:isOpen={isBeforeContinueBottomSheetOpen}
  onRetryClick={exportClientKeys}
  onContinueClick={registerPubKeys}
/>
