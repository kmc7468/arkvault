import { activateUser, restoreActiveUser } from "#lib/client/active-user.ts";
import { trpc } from "#trpc/client.ts";

export const login = async (email: string, password: string) => {
  const { userId } = await trpc.auth.login.mutate({ email, password });
  activateUser(userId);
};

export const ensureActiveUser = async () => {
  if (!restoreActiveUser()) {
    // Logged in before the ID of the user was stored
    const { id } = await trpc.user.get.query();
    activateUser(id);
  }
};

export const logout = async () => {
  await trpc.auth.logout.mutate();
};

export const changePassword = async (oldPassword: string, newPassword: string) => {
  await trpc.auth.changePassword.mutate({ oldPassword, newPassword });
};
