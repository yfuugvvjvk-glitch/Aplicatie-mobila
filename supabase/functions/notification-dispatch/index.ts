import { createClient } from "npm:@supabase/supabase-js@2";

type ScheduledNotification = {
  notification_id: string;
  channel: "sms" | "email";
  notification_title: string;
  notification_body: string;
  attempt_count: number;
  destination_email: string | null;
  destination_phone: string | null;
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function getServiceRoleKey() {
  const legacyKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacyKey) return legacyKey;

  const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (!secretKeys) return "";
  try {
    const parsed = JSON.parse(secretKeys) as Record<string, string>;
    return parsed.default || "";
  } catch {
    return "";
  }
}

async function sendEmail(notification: ScheduledNotification, recipient: string) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("RESEND_FROM_EMAIL");
  if (!apiKey || !from) throw new Error("Resend email is not configured.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    throw new Error("The profile email address is invalid.");
  }

  const result = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": notification.notification_id,
    },
    body: JSON.stringify({
      from,
      to: [recipient],
      subject: notification.notification_title,
      text: notification.notification_body,
    }),
  });
  if (!result.ok) throw new Error(`Resend rejected the email (${result.status}).`);
  const payload = await result.json() as { id?: string };
  return payload.id || null;
}

async function sendSms(notification: ScheduledNotification, recipient: string) {
  const accountSid = Deno.env.get("TWILIO_ACCOUNT_SID");
  const authToken = Deno.env.get("TWILIO_AUTH_TOKEN");
  const messagingServiceSid = Deno.env.get("TWILIO_MESSAGING_SERVICE_SID");
  const fromNumber = Deno.env.get("TWILIO_FROM_NUMBER");
  if (!accountSid || !authToken || (!messagingServiceSid && !fromNumber)) {
    throw new Error("Twilio SMS is not configured.");
  }
  const normalizedPhone = recipient.replace(/[\s()-]/g, "");
  if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
    throw new Error("The profile phone number is invalid; use international E.164 format.");
  }

  const form = new URLSearchParams({
    To: normalizedPhone,
    Body: `${notification.notification_title}\n${notification.notification_body}`,
  });
  if (messagingServiceSid) form.set("MessagingServiceSid", messagingServiceSid);
  else if (fromNumber) form.set("From", fromNumber);

  const result = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form,
    },
  );
  if (!result.ok) throw new Error(`Twilio rejected the SMS (${result.status}).`);
  const payload = await result.json() as { sid?: string };
  return payload.sid || null;
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return response({ error: "Method not allowed" }, 405);
  }

  const expectedSecret = Deno.env.get("NOTIFICATION_CRON_SECRET");
  const suppliedSecret = request.headers.get("x-cron-secret");
  if (!expectedSecret || expectedSecret.length < 32 || suppliedSecret !== expectedSecret) {
    return response({ error: "Unauthorized" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = getServiceRoleKey();
  const resendConfigured = Deno.env.get("RESEND_API_KEY")
    && Deno.env.get("RESEND_FROM_EMAIL");
  const twilioConfigured = Deno.env.get("TWILIO_ACCOUNT_SID")
    && Deno.env.get("TWILIO_AUTH_TOKEN")
    && (Deno.env.get("TWILIO_MESSAGING_SERVICE_SID") || Deno.env.get("TWILIO_FROM_NUMBER"));
  if (!supabaseUrl || !serviceRoleKey || !resendConfigured || !twilioConfigured) {
    console.error("Notification dispatcher configuration is incomplete.");
    return response({ error: "Notification dispatcher configuration is incomplete." }, 503);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await admin.rpc("claim_due_task_notifications", {
    p_batch_size: 50,
  });
  if (error) {
    console.error("Could not claim scheduled notifications.", error.message);
    return response({ error: "Could not load scheduled notifications." }, 502);
  }

  let delivered = 0;
  let retried = 0;
  let failed = 0;
  for (const notification of (data || []) as ScheduledNotification[]) {
    try {
      const recipient = notification.channel === "sms"
        ? notification.destination_phone
        : notification.destination_email;
      if (!recipient) {
        throw new Error(`The profile has no destination for ${notification.channel}.`);
      }

      const providerMessageId = notification.channel === "sms"
        ? await sendSms(notification, recipient)
        : await sendEmail(notification, recipient);
      const { error: updateError } = await admin
        .from("scheduled_notifications")
        .update({
          status: "sent",
          sent_at: new Date().toISOString(),
          provider_message_id: providerMessageId,
          last_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", notification.notification_id)
        .eq("status", "processing");
      if (updateError) throw updateError;
      delivered += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Notification delivery failed.";
      const retryable = !message.includes("not configured")
        && !message.includes("no destination")
        && !message.includes("invalid")
        && notification.attempt_count < 3;
      const nextAttempt = retryable
        ? new Date(Date.now() + (2 ** (notification.attempt_count - 1)) * 60_000).toISOString()
        : undefined;
      const { error: updateError } = await admin
        .from("scheduled_notifications")
        .update({
          status: retryable ? "pending" : "failed",
          ...(nextAttempt ? { scheduled_at: nextAttempt } : {}),
          claimed_at: null,
          last_error: message.slice(0, 1000),
          updated_at: new Date().toISOString(),
        })
        .eq("id", notification.notification_id)
        .eq("status", "processing");
      if (updateError) {
        console.error("Could not update notification status.", {
          notificationId: notification.notification_id,
          error: updateError.message,
        });
      } else {
        console.error("Notification delivery failed.", {
          notificationId: notification.notification_id,
          channel: notification.channel,
          error: message,
        });
      }
      if (retryable) retried += 1;
      else failed += 1;
    }
  }

  return response({ claimed: data?.length || 0, delivered, retried, failed });
});
