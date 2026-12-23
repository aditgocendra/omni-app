import type { RequestHandler } from "./$types";
import type { StockOpnameCandidateQuery } from "#lib/contracts/inventory.ts";
import { BAppError } from "#lib/server/hono-client.ts";
import { getOpnameCandidates } from "#lib/server/services/stock-opname.service.ts";

export const GET: RequestHandler = async (event) => {
  try {
    const params = event.url.searchParams;
    const warehouseId = params.get("warehouseId")?.trim() ?? "";

    if (!warehouseId) {
      throw new BAppError(400, "Warehouse ID is required.");
    }

    const scope = params.get("scope");
    const query: StockOpnameCandidateQuery = {
      categoryId: params.get("categoryId") ?? undefined,
      brandId: params.get("brandId") ?? undefined,
      search: params.get("search") ?? undefined,
    };

    const candidates = await getOpnameCandidates(event, warehouseId, query);

    return Response.json({
      success: true,
      message: "OK",
      data: candidates,
    });
  } catch (error) {
    if (error instanceof BAppError) {
      return Response.json(
        {
          success: false,
          message: error.message,
          errors: error.errors,
        },
        { status: error.status },
      );
    }

    throw error;
  }
};
