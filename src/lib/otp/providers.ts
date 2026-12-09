/**
 * OTP delivery providers. Select with OTP_PROVIDER=mock|msg91|twilio.
 * The mock provider logs the code to the server console — local dev only.
 */

export interface OtpProvider {
  name: string;
  send(phone: string, code: string): Promise<void>;
}

class MockOtpProvider implements OtpProvider {
  name = "mock";
  async send(phone: string, code: string) {
    // Mock provider is allowed to log the code — it never leaves localhost.
    console.log(`[OTP mock] code for ${phone}: ${code}`);
  }
}

class Msg91OtpProvider implements OtpProvider {
  name = "msg91";
  constructor(
    private authKey: string,
    private senderId: string,
    private templateId: string,
  ) {}
  async send(phone: string, code: string) {
    const res = await fetch("https://control.msg91.com/api/v5/otp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authkey: this.authKey,
      },
      body: JSON.stringify({
        template_id: this.templateId,
        mobile: phone,
        otp: code,
        sender: this.senderId,
      }),
    });
    if (!res.ok) throw new Error(`MSG91 OTP failed: ${res.status}`);
  }
}

class TwilioOtpProvider implements OtpProvider {
  name = "twilio";
  constructor(
    private sid: string,
    private token: string,
    private from: string,
  ) {}
  async send(phone: string, code: string) {
    const body = new URLSearchParams({
      To: `+${phone}`,
      From: this.from,
      Body: `Your FleetTrack verification code is ${code}. Valid for 5 minutes.`,
    });
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${this.sid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${this.sid}:${this.token}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
      },
    );
    if (!res.ok) throw new Error(`Twilio OTP failed: ${res.status}`);
  }
}

export function getOtpProvider(): OtpProvider {
  switch (process.env.OTP_PROVIDER) {
    case "msg91":
      return new Msg91OtpProvider(
        process.env.MSG91_AUTH_KEY ?? "",
        process.env.MSG91_SENDER_ID ?? "",
        process.env.MSG91_TEMPLATE_ID ?? "",
      );
    case "twilio":
      return new TwilioOtpProvider(
        process.env.TWILIO_ACCOUNT_SID ?? "",
        process.env.TWILIO_AUTH_TOKEN ?? "",
        process.env.TWILIO_FROM_NUMBER ?? "",
      );
    default:
      return new MockOtpProvider();
  }
}
