import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const listRapid7PostsFn = createServerFn({ method: "GET" })
  .validator(
    z.object({
      search: z.string().max(200).default(""),
      severity: z.enum(["Critical", "High", "Medium", "Info"]).nullable().default(null),
      tag: z.string().max(60).nullable().default(null),
      page: z.number().int().min(0).max(1000).default(0),
      pageSize: z.number().int().min(1).max(50).default(12),
    }),
  )
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    await requirePermission("incidents.view");
    const { queryRapid7Posts } = await import("./rapid7.server");
    return queryRapid7Posts(data);
  });
