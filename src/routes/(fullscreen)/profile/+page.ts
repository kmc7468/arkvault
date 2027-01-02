import { trpc } from "#trpc/client.ts";
import type { PageLoad } from "./$types";

export const load: PageLoad = async ({ parent }) => {
  await parent(); // Wait for the key guard
  const { email, nickname } = await trpc.user.get.query();
  return { email, nickname };
};
