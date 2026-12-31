<script lang="ts">
  import { goto } from "$app/navigation";
  import { changePassword as requestPasswordChange } from "#lib/features/auth/index.ts";
  import { tryAction } from "#lib/features/errors.ts";
  import { BottomDiv, Button, FullscreenDiv, TextInput, TopBar, showToast } from "#lib/ui/index.ts";

  let oldPassword = $state("");
  let newPassword = $state("");
  let confirmPassword = $state("");

  const changePassword = async () => {
    if (newPassword !== confirmPassword) {
      showToast("새 비밀번호가 일치하지 않아요.");
      return;
    }

    if (
      await tryAction(
        () => requestPasswordChange(oldPassword, newPassword),
        "비밀번호를 바꾸지 못했어요. 지금 비밀번호를 확인해 주세요.",
      )
    ) {
      await goto("/profile");
    }
  };
</script>

<svelte:head>
  <title>비밀번호 바꾸기</title>
</svelte:head>

<TopBar title="비밀번호 바꾸기" />
<FullscreenDiv>
  <div class="space-y-4 py-4">
    <TextInput bind:value={oldPassword} label="지금 비밀번호" type="password" />
    <TextInput
      bind:value={newPassword}
      label="새 비밀번호"
      description="8자 이상으로 정해 주세요."
      type="password"
    />
    <TextInput bind:value={confirmPassword} label="새 비밀번호 확인" type="password" />
  </div>
  <BottomDiv>
    <Button onclick={changePassword} class="w-full">비밀번호 바꾸기</Button>
  </BottomDiv>
</FullscreenDiv>
