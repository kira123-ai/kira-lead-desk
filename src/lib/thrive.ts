import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "./auth/middleware";
const input = (data: Record<string, string>) => data;
export const register = createServerFn({ method: "POST" })
  .validator(input)
  .handler(async ({ data }) => {
    const { assertSameSiteRequest } = await import("./auth/isolation.server");
    assertSameSiteRequest();
    const { apply } = await import("./thrive-store.server");
    const { getSql } = await import("./db");
    return apply(await getSql(), data);
  });
export const workspace = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(input)
  .handler(async ({ context, data }) => {
    const { portal } = await import("./thrive-store.server");
    const { getSql } = await import("./db");
    return portal(await getSql(), context.userId, data);
  });
