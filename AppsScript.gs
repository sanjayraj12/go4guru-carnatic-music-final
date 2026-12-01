
const SHEET_ID = "1d9XjZ3j24aGMiAYPoHr9JIPI2Zj-3rqBheX1Z9p9A3I";
const SHEET_NAME = "Leads";

// Spreadsheet columns and corresponding incoming values.
const FIELDS = {
  "Time": () => new Date(),
  "Parent": p => p.parent_name,
  "Student": p => p.student_name,
  "Phone": p => "'" + p.phone,
  "Email": p => p.email,
  "State": p => p.state,
  "Course": p => p.course
};

// Return JSON responses to Vercel.
function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const lock = LockService.getScriptLock();

  try {
    const p = (e && e.parameter) ? e.parameter : {};

    // Spam protection.
    if (String(p.website || "").trim()) {
      return jsonResponse({
        success: false,
        message: "Invalid submission"
      });
    }

    const clean = value =>
      String(value || "").trim().slice(0, 200);

    // Exactly six lead fields.
    const lead = {
      parent_name: clean(p.parent_name),
      student_name: clean(p.student_name),
      phone: clean(p.phone),
      email: clean(p.email),
      state: clean(p.state),
      course: clean(p.course)
    };

    // Validate email.
    const emailOk =
      /^[^\s@]+@([A-Za-z0-9-]+\.)+[A-Za-z]{2,}$/.test(lead.email);

    // Validate US phone.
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
      return jsonResponse({
        success: false,
        message: "Required fields, email or phone number are invalid."
      });
    }

    // Prevent simultaneous writes from conflicting.
    lock.waitLock(10000);

    const spreadsheet = SpreadsheetApp.openById(SHEET_ID);

    let sheet = spreadsheet.getSheetByName(SHEET_NAME);

    if (!sheet) {
      sheet = spreadsheet.insertSheet(SHEET_NAME);
    }

    // Create the expected headers if the sheet is empty.
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(Object.keys(FIELDS));
    }

    const lastColumn = sheet.getLastColumn();

    if (lastColumn < 1) {
      throw new Error("The Leads sheet has no columns.");
    }

    // Read existing headers.
    const headers = sheet
      .getRange(1, 1, 1, lastColumn)
      .getValues()[0]
      .map(header => String(header).trim());

    // Match values by column heading.
    // Extra existing columns are left blank.
    const row = headers.map(header => {
      const fieldFunction = FIELDS[header];

      if (!fieldFunction) {
        return "";
      }

      return fieldFunction({
        ...lead,
        phone: "+1" + phone10
      });
    });

    sheet.appendRow(row);

    return jsonResponse({
      success: true,
      message: "Lead saved successfully."
    });

  } catch (error) {

    console.error("Apps Script error:", error);

    return jsonResponse({
      success: false,
      message: "Unable to save the lead."
    });

  } finally {

    try {
      if (lock.hasLock()) {
        lock.releaseLock();
      }
    } catch (releaseError) {
      console.error("Lock release error:", releaseError);
    }
  }
}
