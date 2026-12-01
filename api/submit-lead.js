
// Vercel Serverless Function
// Environment variable required:
// APPS_SCRIPT_URL = Google Apps Script Web App URL

module.exports = async function handler(req, res) {

  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      message: "Method not allowed"
    });
  }

  try {
    const body = req.body || {};

    // Reject spam submissions.
    if (String(body.website || "").trim()) {
      return res.status(400).json({
        success: false,
        message: "Invalid submission"
      });
    }

    const clean = value =>
      String(value || "").trim().slice(0, 200);

    // Only six approved fields are accepted.
    const lead = {
      parent_name: clean(body.parent_name),
      student_name: clean(body.student_name),
      phone: clean(body.phone),
      email: clean(body.email),
      state: clean(body.state),
      course: clean(body.course)
    };

    // Validate email.
    const emailOk =
      /^[^\s@]+@([A-Za-z0-9-]+\.)+[A-Za-z]{2,}$/.test(lead.email);

    // Validate US phone number.
    const digits = lead.phone.replace(/\D/g, "");

    const phone10 =
      digits.length === 11 && digits.startsWith("1")
        ? digits.slice(1)
        : digits;

    const phoneOk = /^[2-9]\d{2}[2-9]\d{6}$/.test(phone10);

    if (
      !lead.parent_name ||
      !lead.student_name ||
      !lead.state ||
      !lead.course ||
      !emailOk ||
      !phoneOk
    ) {
      return res.status(400).json({
        success: false,
        message: "Please check your details and try again."
      });
    }

    // Read Apps Script URL from Vercel environment.
    const scriptUrl = process.env.APPS_SCRIPT_URL;
    

    if (!scriptUrl) {
      return res.status(500).json({
        success: false,
        message: "Lead form is not configured."
      });
    }

    // Prepare form data.
    const params = new URLSearchParams();

    Object.entries(lead).forEach(([key, value]) => {
      params.set(key, value);
    });

    params.set("phone", "+1" + phone10);

    // Forward lead to Apps Script.
    const upstream = await fetch(scriptUrl, {
      method: "POST",
      headers: {
        "Content-Type":
          "application/x-www-form-urlencoded;charset=UTF-8"
      },
      body: params.toString(),
      redirect: "follow"
    });

    const responseText = await upstream.text();

    let result;

    try {
      result = JSON.parse(responseText);
    } catch {
      throw new Error("Invalid Apps Script response.");
    }

    // Success is allowed only when Apps Script confirms saving.
    if (!upstream.ok || result.success !== true) {
      throw new Error(
        result.message || "Google Sheet did not confirm the lead."
      );
    }

    return res.status(200).json({
      success: true,
      message: "Lead saved successfully."
    });

  } catch (error) {

    console.error("submit-lead error:", error);

    return res.status(502).json({
      success: false,
      message: "We could not save your request. Please try again."
    });
  }
};
