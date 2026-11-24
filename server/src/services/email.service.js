import fs from "node:fs/promises";
import path from "node:path";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { otpPolicy } from "../utils/otp.js";

/**
 * Email delivery.
 *
 * When Azure Communication Services is configured the OTP is delivered by
 * Azure. Otherwise development falls back to logging the message locally so
 * the flow remains testable. We never report "sent" unless the provider
 * accepted the message.
 */

let emailClientPromise = null;

function isAzureConfigured() {
  return Boolean(env.azureEmailConnectionString && env.azureEmailSender);
}

async function getEmailClient() {
  if (!isAzureConfigured()) return null;
  if (!emailClientPromise) {
    emailClientPromise = (async () => {
      const { EmailClient } = await import("@azure/communication-email");
      return new EmailClient(env.azureEmailConnectionString);
    })();
  }
  return emailClientPromise;
}

function otpEmailHtml({ name, otp, purpose }) {
  const heading = purpose === "password_reset" ? "Reset your StreamX password" : "Verify your StreamX account";
  return `<!doctype html>
<html>
  <body style="margin:0;background:#0a0a0b;font-family:Segoe UI,Arial,sans-serif;color:#f5f5f7;padding:32px">
    <div style="max-width:520px;margin:0 auto;background:#141416;border:1px solid #2a2a2e;border-radius:16px;padding:32px">
      <h1 style="margin:0 0 8px;font-size:24px;color:#fff">STREAM<span style="color:#e50914">X</span></h1>
      <h2 style="font-size:20px;margin:24px 0 12px">${heading}</h2>
      <p style="color:#b9b9c0;line-height:1.6">Hi ${name || "there"}, use the code below to continue. It expires in ${otpPolicy.ttlMinutes} minutes.</p>
      <div style="margin:24px 0;font-size:34px;letter-spacing:10px;font-weight:700;color:#fff;background:#0a0a0b;border-radius:12px;padding:18px;text-align:center">${otp}</div>
      <p style="color:#86868f;font-size:13px;line-height:1.6">If you did not request this code, you can safely ignore this email. Never share this code with anyone.</p>
    </div>
  </body>
</html>`;
}

/**
 * @returns {Promise<{delivered: boolean, provider: "azure"|"console", preview?: string}>}
 */
export async function sendOtpEmail({ to, name, otp, purpose = "verify_email" }) {
  const client = await getEmailClient();

  if (client) {
    const message = {
      senderAddress: env.azureEmailSender,
      content: {
        subject:
          purpose === "password_reset"
            ? "Your StreamX password reset code"
            : "Your StreamX verification code",
        plainText: `Hi ${name || "there"}, your StreamX code is ${otp}. It expires in 10 minutes.`,
        html: otpEmailHtml({ name, otp, purpose }),
      },
      recipients: { to: [{ address: to }] },
    };

    const poller = await client.beginSend(message);
    const result = await poller.pollUntilDone();
    const delivered = result.status === "Succeeded";

    if (!delivered) {
      logger.error(`[email] Azure Email did not accept the message (status: ${result.status})`);
      return { delivered: false, provider: "azure" };
    }

    logger.info(`[email] OTP email accepted by Azure Communication Services for ${to}`);
    return { delivered: true, provider: "azure" };
  }

  // Development fallback: write to a local, git-ignored log and console.
  if (env.logOtpToConsole) {
    logger.warn(
      `[email] Azure Email is not configured. OTP for ${to}: ${otp} (dev fallback, not an email delivery)`
    );
  }

  try {
    const logDir = path.join(env.serverRoot, "tmp");
    await fs.mkdir(logDir, { recursive: true });
    await fs.appendFile(
      path.join(logDir, "dev-emails.log"),
      `${new Date().toISOString()} to=${to} purpose=${purpose} otp=${otp}\n`,
      "utf8"
    );
  } catch (error) {
    logger.warn(`[email] Could not write dev email log: ${error.message}`);
  }

  return { delivered: false, provider: "console" };
}

export function emailDeliveryStatus() {
  return {
    provider: isAzureConfigured() ? "azure-communication-services" : "development-console",
    configured: isAzureConfigured(),
  };
}
