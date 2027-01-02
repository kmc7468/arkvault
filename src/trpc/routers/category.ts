import { z } from "zod";
import { CategoryService } from "#lib/server/services/index.ts";
import { toCategoryDto, toFileDto } from "#trpc/dto.ts";
import { router, roleProcedure } from "#trpc/init.server.ts";
import {
  Base64Schema,
  CategoryIdSchema,
  EncryptedNameSchema,
  IdSchema,
  PositiveIntSchema,
  toCiphertext,
} from "#trpc/schemas.ts";

const categoryRouter = router({
  get: roleProcedure["activeClient"]
    .input(
      z.object({
        id: CategoryIdSchema,
        recurse: z.boolean().default(false),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { category, subCategories, files } = await CategoryService.getCategory(
        ctx.session.userId,
        input.id,
        input.recurse,
      );
      return {
        metadata: category && toCategoryDto(category),
        subCategories: subCategories.map(toCategoryDto),
        files: files?.map((file) => ({ ...toFileDto(file), isRecursive: file.isRecursive })),
      };
    }),

  list: roleProcedure["activeClient"].query(async ({ ctx }) => {
    const categories = await CategoryService.getAllCategories(ctx.session.userId);
    return categories.map(toCategoryDto);
  }),

  create: roleProcedure["activeClient"]
    .input(
      z.object({
        parent: CategoryIdSchema,
        mekVersion: PositiveIntSchema,
        dek: Base64Schema,
        dekVersion: z.date(),
        ...EncryptedNameSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return await CategoryService.createCategory({
        userId: ctx.session.userId,
        parentId: input.parent,
        mekVersion: input.mekVersion,
        encDek: input.dek,
        dekVersion: input.dekVersion,
        encName: toCiphertext(input.name, input.nameIv),
      });
    }),

  rename: roleProcedure["activeClient"]
    .input(
      z.object({
        id: IdSchema,
        dekVersion: z.date(),
        ...EncryptedNameSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await CategoryService.renameCategory(
        ctx.session.userId,
        input.id,
        input.dekVersion,
        toCiphertext(input.name, input.nameIv),
      );
    }),

  delete: roleProcedure["activeClient"]
    .input(
      z.object({
        id: IdSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await CategoryService.deleteCategory(ctx.session.userId, input.id);
    }),

  updateFiles: roleProcedure["activeClient"]
    .input(
      z.object({
        files: IdSchema.array(),
        add: IdSchema.array().default([]),
        remove: IdSchema.array().default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await CategoryService.updateFileCategories(ctx.session.userId, input.files, {
        addedCategoryIds: input.add,
        removedCategoryIds: input.remove,
      });
    }),
});

export default categoryRouter;
