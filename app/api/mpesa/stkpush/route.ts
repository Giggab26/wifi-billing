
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

function getEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

function getNairobiTimestamp(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());

  const values = Object.fromEntries(parts.map((p) => [p.type, p.value]));

  return (
    values.year +
    values.month +
    values.day +
    values.hour +
    values.minute +
    values.second
  );
}

export async function POST(request: Request) {
  let paymentId: number | undefined;

  try {
    const body = await request.json();
    const phone = String(body.phoneNumber ?? "").replace(/[\s+()-]/g, "");
    const packageId = Number(body.packageId);

    let phoneNumber = phone;
    if (/^0[17]\d{8}$/.test(phone)) {
      phoneNumber = `254${phone.slice(1)}`;
    }

    if (!/^254[17]\d{8}$/.test(phoneNumber)) {
      return NextResponse.json(
        { error: "Enter a valid Kenyan mobile number, e.g. 0712345678." },
        { status: 400 }
      );
    }

    if (!Number.isSafeInteger(packageId) || packageId <= 0) {
      return NextResponse.json(
        { error: "Select a valid Wi-Fi package." },
        { status: 400 }
      );
    }

    if (process.env.MPESA_ENVIRONMENT !== "sandbox") {
      return NextResponse.json(
        { error: "This endpoint is configured for sandbox testing only." },
        { status: 403 }
      );
    }

    const supabase = getSupabaseAdmin();

    // Always get the price from the database, not from the browser.
    const { data: wifiPackage, error: packageError } = await supabase
      .from("packages")
      .select("id, name, price")
      .eq("id", packageId)
      .maybeSingle();

    if (packageError || !wifiPackage) {
      return NextResponse.json(
        { error: "The selected package was not found." },
        { status: 400 }
      );
    }

    const amount = Number(wifiPackage.price);

    if (!Number.isSafeInteger(amount) || amount < 1) {
      return NextResponse.json(
        { error: "Package price must be a positive whole KSh amount." },
        { status: 400 }
      );
    }

    // Create the pending payment before calling Safaricom.
    const { data: payment, error: insertError } = await supabase
      .from("payments")
      .insert({
        package_id: wifiPackage.id,
        phone_number: phoneNumber,
        amount,
        status: "pending",
      })
      .select("id")
      .single();

    if (insertError || !payment) {
      console.error("Payment insert failed:", insertError?.message);
      return NextResponse.json(
        { error: "Could not create the payment record." },
        { status: 500 }
      );
    }

    paymentId = payment.id;

    const consumerKey = getEnv("MPESA_CONSUMER_KEY");
    const consumerSecret = getEnv("MPESA_CONSUMER_SECRET");
    const passkey = getEnv("MPESA_PASSKEY");
    const shortcode = getEnv("MPESA_SHORTCODE");
    const callbackUrl = getEnv("MPESA_CALLBACK_URL");

    if (!callbackUrl.startsWith("https://")) {
      throw new Error("MPESA_CALLBACK_URL must be a public HTTPS URL.");
    }

    const baseUrl = "https://sandbox.safaricom.co.ke";

    const tokenResponse = await fetch(
      `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
      {
        headers: {
          Authorization:
            "Basic " +
            Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64"),
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      }
    );

    const tokenData = await tokenResponse.json();

    if (!tokenResponse.ok || !tokenData.access_token) {
      throw new Error("Daraja authentication failed. Check sandbox credentials.");
    }

    const timestamp = getNairobiTimestamp();
    const password = Buffer.from(
      `${shortcode}${passkey}${timestamp}`
    ).toString("base64");

    const stkResponse = await fetch(
      `${baseUrl}/mpesa/stkpush/v1/processrequest`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          BusinessShortCode: shortcode,
          Password: password,
          Timestamp: timestamp,
          TransactionType: "CustomerPayBillOnline",
          Amount: amount,
          PartyA: phoneNumber,
          PartyB: shortcode,
          PhoneNumber: phoneNumber,
          CallBackURL: callbackUrl,
          AccountReference: `WIFI-${payment.id}`,
          TransactionDesc: `${wifiPackage.name} Wi-Fi package`,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      }
    );

    const stkData = await stkResponse.json();

    if (!stkResponse.ok || stkData.ResponseCode !== "0") {
      console.error("Daraja STK Push failed:", stkData);

      await supabase
        .from("payments")
        .update({
          status: "failed",
          result_description:
            stkData.errorMessage ||
            stkData.ResponseDescription ||
            "Daraja rejected the request.",
          updated_at: new Date().toISOString(),
        })
        .eq("id", payment.id);

      return NextResponse.json(
        {
          error:
            stkData.errorMessage ||
            stkData.ResponseDescription ||
            "Daraja rejected the STK Push request.",
        },
        { status: 502 }
      );
    }

    // Save request IDs so the callback can locate this payment.
    const { error: updateError } = await supabase
      .from("payments")
      .update({
        merchant_request_id: stkData.MerchantRequestID,
        checkout_request_id: stkData.CheckoutRequestID,
        updated_at: new Date().toISOString(),
      })
      .eq("id", payment.id);

    if (updateError) {
      console.error("Could not save Daraja request IDs:", updateError.message);
      return NextResponse.json(
        { error: "STK Push was requested, but its tracking record needs attention." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        stkData.CustomerMessage ||
        "Payment prompt requested. Check your phone.",
      paymentId: payment.id,
      checkoutRequestId: stkData.CheckoutRequestID,
    });
  } catch (error) {
    console.error(
      "STK Push route error:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not start the payment request.",
      },
      { status: 500 }
    );
  }
}
