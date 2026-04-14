import { NextResponse } from "next/server";
import {
  getAuthenticatedContext,
  toErrorResponse,
} from "@/modules/user-master/services/user-master-route-auth.service";

const GUTTER_APP_KEY = "gutter-calculator";

function hasValue(value) {
  return value !== undefined && value !== null && String(value).trim() !== "";
}

function toIntOrNull(value) {
  if (!hasValue(value)) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

function toIntOrZero(value) {
  const parsed = toIntOrNull(value);
  return parsed === null ? 0 : Math.max(0, parsed);
}

function toNumOrZero(value) {
  if (!hasValue(value)) return 0;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return parsed < 0 ? 0 : parsed;
}

function normalizeColor(value) {
  const text = String(value ?? "").trim();
  if (!text || text === "--") return null;
  return text;
}

async function readJsonBody(request) {
  return request.json().catch(() => null);
}

async function getGutterAuthorizedContext() {
  const auth = await getAuthenticatedContext({ appKey: GUTTER_APP_KEY });
  if (auth.error) return { error: auth.error };

  if (auth.accountInactive || auth.statusRestricted) {
    return { error: toErrorResponse("Account is inactive or restricted", 403) };
  }

  const hasGutterAccess = Boolean(
    auth.access?.isDevMain || auth.access?.hasAccess || auth.access?.hasAppAccess
  );

  if (!hasGutterAccess) {
    return { error: toErrorResponse("Access denied for Gutter Calculator", 403) };
  }

  return { auth };
}

function resolveActiveUserId(auth) {
  return toIntOrNull(auth?.userRecord?.user_id ?? auth?.session?.userId);
}

function normalizePurchaseOrderPayload(source) {
  const payload = source && typeof source === "object" ? source : {};

  return {
    k_style_gutter_color: normalizeColor(payload.k_style_gutter_color),
    downspout_color: normalizeColor(payload.downspout_color),
    gutter_coil_total_ft: toNumOrZero(payload.gutter_coil_total_ft),
    gutter_coil_total_lbs: toNumOrZero(payload.gutter_coil_total_lbs),
    right_end_caps_qty: toIntOrZero(payload.right_end_caps_qty),
    left_end_caps_qty: toIntOrZero(payload.left_end_caps_qty),
    downpipe_qty: toIntOrZero(payload.downpipe_qty),
    one_piece_offset_qty: toIntOrZero(payload.one_piece_offset_qty),
    elbow_a_qty: toIntOrZero(payload.elbow_a_qty),
    spray_paint_qty: toIntOrZero(payload.spray_paint_qty),
    zip_screws_qty: toIntOrZero(payload.zip_screws_qty),
    zip_screws_internal_qty: toIntOrZero(payload.zip_screws_internal_qty),
    total_downspouts: toIntOrZero(payload.total_downspouts),
    total_endcaps: toIntOrZero(payload.total_endcaps),
    rectangular_outlets: toIntOrZero(payload.rectangular_outlets),
    internal_screws: toIntOrZero(payload.internal_screws),
    hidden_hangers_qty: toIntOrZero(payload.hidden_hangers_qty),
    box_screws_qty: toIntOrZero(payload.box_screws_qty),
  };
}

function withNoStore(response) {
  response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
  return response;
}

export async function GET(request) {
  try {
    const access = await getGutterAuthorizedContext();
    if (access.error) return access.error;

    const { searchParams } = new URL(request.url);
    const projId = toIntOrNull(searchParams.get("projId"));

    if (projId === null) {
      return toErrorResponse("projId is required", 400);
    }

    const { data, error } = await access.auth.supabaseClient
      .from("gtr_m_purchorder")
      .select("*")
      .eq("proj_id", projId)
      .maybeSingle();

    if (error) {
      throw new Error(error.message || "Unable to load purchase order");
    }

    return withNoStore(
      NextResponse.json({
        success: true,
        purchaseOrder: data || null,
      })
    );
  } catch (error) {
    return toErrorResponse(error?.message || "Unable to load purchase order", 500);
  }
}

export async function POST(request) {
  try {
    const access = await getGutterAuthorizedContext();
    if (access.error) return access.error;

    const userId = resolveActiveUserId(access.auth);
    if (userId === null) {
      return toErrorResponse("Unable to resolve active user id", 400);
    }

    const body = await readJsonBody(request);
    if (!body || typeof body !== "object") {
      return toErrorResponse("Invalid purchase-order payload", 400);
    }

    const projId = toIntOrNull(body.projId ?? body?.purchaseOrder?.proj_id);
    if (projId === null) {
      return toErrorResponse("projId is required", 400);
    }

    const normalized = normalizePurchaseOrderPayload(body.purchaseOrder || body);
    const now = new Date().toISOString();

    const supabase = access.auth.supabaseClient;

    const { data: existing, error: existingError } = await supabase
      .from("gtr_m_purchorder")
      .select("purch_order_id")
      .eq("proj_id", projId)
      .maybeSingle();

    if (existingError) {
      throw new Error(existingError.message || "Unable to inspect purchase order");
    }

    if (existing?.purch_order_id) {
      const { data: updated, error: updateError } = await supabase
        .from("gtr_m_purchorder")
        .update({
          ...normalized,
          updated_by: userId,
          updated_at: now,
        })
        .eq("proj_id", projId)
        .select("*")
        .single();

      if (updateError) {
        throw new Error(updateError.message || "Unable to update purchase order");
      }

      return withNoStore(
        NextResponse.json({
          success: true,
          purchaseOrder: updated,
        })
      );
    }

    const { data: inserted, error: insertError } = await supabase
      .from("gtr_m_purchorder")
      .insert({
        proj_id: projId,
        ...normalized,
        created_by: userId,
        updated_by: userId,
        created_at: now,
        updated_at: now,
      })
      .select("*")
      .single();

    if (insertError) {
      throw new Error(insertError.message || "Unable to create purchase order");
    }

    return withNoStore(
      NextResponse.json({
        success: true,
        purchaseOrder: inserted,
      })
    );
  } catch (error) {
    return toErrorResponse(error?.message || "Unable to save purchase order", 500);
  }
}
