
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error("Missing server-side Supabase configuration.");
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const callback = payload?.Body?.stkCallback;

    if (!callback?.CheckoutRequestID) {
      return NextResponse.json(
        { error: "Invalid callback payload." },
        { status: 400 }
      );
    }

    const checkoutRequestId = String(callback.CheckoutRequestID);
    const resultCode = Number(callback.ResultCode);
    const description = String(
      callback.ResultDesc ?? "No description provided"
    );

    const metadataItems = callback.CallbackMetadata?.Item ?? [];

    const getMetadata = (name: string) =>
      metadataItems.find(
        (item: { Name?: string }) => item.Name === name
      )?.Value;

    const receipt = getMetadata("MpesaReceiptNumber");
    const amount = getMetadata("Amount");

    const supabase = getSupabaseAdmin();

    // Find the existing payment created by the STK Push endpoint.
    const { data: payment, error: lookupError } = await supabase
      .from("payments")
      .select("id, amount, status")
      .eq("checkout_request_id", checkoutRequestId)
      .maybeSingle();

    if (lookupError) {
      console.error("Payment lookup failed:", lookupError.message);
      return NextResponse.json(
        { error: "Could not look up payment." },
        { status: 500 }
      );
    }

    if (!payment) {
      console.error("No payment found for checkout:", checkoutRequestId);
      return NextResponse.json(
        { error: "Payment record not found." },
        { status: 404 }
      );
    }

    // Do not overwrite a final result with a repeated callback.
    if (payment.status !== "pending") {
      return NextResponse.json({ received: true });
    }

    // A successful callback must include a receipt and matching amount.
    const callbackAmount = Number(amount);

    const validSuccess =
      resultCode === 0 &&
      typeof receipt === "string" &&
      receipt.length > 0 &&
      Number.isFinite(callbackAmount) &&
      callbackAmount === Number(payment.amount);

    const status = validSuccess
      ? "success"
      : resultCode === 0
        ? "pending"
        : "failed";

    const update: Record<string, unknown> = {
      status,
      result_description: description,
      updated_at: new Date().toISOString(),
    };

    if (validSuccess) {
      update.mpesa_receipt_number = receipt;
    }

    const { error: updateError } = await supabase
      .from("payments")
      .update(update)
      .eq("id", payment.id)
      .eq("status", "pending");

    if (updateError) {
      console.error("Payment update failed:", updateError.message);
      return NextResponse.json(
        { error: "Could not update payment." },
        { status: 500 }
      );
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error(
      "M-Pesa callback error:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return NextResponse.json(
      { error: "Callback processing failed." },
      { status: 500 }
    );
  }
}
