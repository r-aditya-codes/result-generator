/**
 * ============================================================================
 * PVR RESULT GENERATOR — app.js (beginner notes)
 * ============================================================================
 *
 * HOW THIS FILE FITS TOGETHER
 * ----------------------------
 * 1. The HTML (index.html) gives you the form and loads this script AFTER
 *    two libraries: jsPDF (creates PDF files) and jspdf-autotable (draws
 *    nice tables inside the PDF).
 * 2. When the page loads, the code at the BOTTOM runs once: it grabs DOM
 *    elements, wires button clicks, and adds the first empty subject rows.
 * 3. When you click "Download result PDF", the browser fires a "submit"
 *    event on the form. We listen for that, read all inputs, validate,
 *    then call buildPdf() which draws the PDF and triggers a download.
 *
 * A few JavaScript terms used here
 * ---------------------------------
 * - DOM: the live tree of HTML elements in the browser. document.getElementById
 *   finds one element by its id="..." in the HTML.
 * - Event listener: a function the browser runs when something happens
 *   (e.g. click, form submit). addEventListener("click", fn) attaches fn.
 * - Array: list of values, e.g. [ "Math", 85, 100 ]. .push() adds to the end.
 * - Object: a bundle of named values, e.g. { studentName: "Asha", marks: {...} }.
 * - try / catch: run code in try { }; if it throws an Error, catch runs so
 *   the page does not crash — we show the error message to the user instead.
 *
 * This whole script is wrapped in (function () { ... })(); — an "IIFE"
 * (Immediately Invoked Function Expression). It keeps our variables private
 * so they do not clash with other scripts or the global window object.
 * ============================================================================
 */
(function () {
  "use strict"; // Ask the browser to treat common mistakes as errors (good habit).

  // ----- Branding (edit these to change text everywhere it appears) -----
  var INSTITUTION = "PVR Online Education";
  var LOCATION = "Rasulpur, Saran, Bihar";
  var WATERMARK = "PVR Online Education • Rasulpur";

  // ----- Cache references to important HTML nodes (so we query the DOM once) -----
  // marks-body and extra-body are empty <tbody> elements; we add <tr> rows with JS.
  var marksBody = document.getElementById("marks-body");
  var extraBody = document.getElementById("extra-body");
  var form = document.getElementById("result-form");
  var statusEl = document.getElementById("status");

  /** Shows a short message next to the buttons (success, error, or empty). */
  function setStatus(msg, kind) {
    statusEl.textContent = msg || "";
    statusEl.className = kind || ""; // CSS classes "error" / "ok" from index.html
  }

  /**
   * Adds one row to the "Subjects & marks" table.
   * @param subject - subject name (optional; can be empty for a new blank row)
   * @param scored  - marks obtained (optional)
   * @param maxM    - maximum marks for that subject (defaults to 100 in the HTML)
   */
  function addMarksRow(subject, scored, maxM) {
    var tr = document.createElement("tr"); // one table row

    // We build a small HTML string for the row's cells. (For untrusted user
    // input, escaping would matter; here values usually come from our own code.)
    tr.innerHTML =
      '<td><input type="text" class="subj" placeholder="Subject name" value="' +
      (subject || "") +
      '" /></td>' +
      '<td><input type="number" class="scored" min="0" step="0.01" placeholder="0" value="' +
      (scored != null ? scored : "") +
      '" /></td>' +
      '<td><input type="number" class="maxm" min="1" step="0.01" placeholder="100" value="' +
      (maxM != null ? maxM : "100") +
      '" /></td>' +
      '<td><button type="button" class="btn-danger btn-rm" title="Remove">×</button></td>';

    marksBody.appendChild(tr);

    // Remove button: delete this row, but keep at least one marks row so the table is never empty.
    tr.querySelector(".btn-rm").addEventListener("click", function () {
      if (marksBody.children.length > 1) tr.remove();
    });
  }

  /**
   * Adds one "extra field" row: a custom label + value pair for the PDF.
   */
  function addExtraRow(key, val) {
    var tr = document.createElement("tr");
    tr.innerHTML =
      '<td><input type="text" class="ek" placeholder="Field name" value="' +
      (key || "") +
      '" /></td>' +
      '<td><input type="text" class="ev" placeholder="Value" value="' +
      (val || "") +
      '" /></td>' +
      '<td><button type="button" class="btn-danger btn-rm" title="Remove">×</button></td>';
    extraBody.appendChild(tr);
    tr.querySelector(".btn-rm").addEventListener("click", function () {
      tr.remove();
    });
  }

  // ----- Toolbar buttons from index.html -----
  document.getElementById("add-subject").addEventListener("click", function () {
    addMarksRow("", "", 100); // blank row, max marks 100
  });
  document.getElementById("add-extra").addEventListener("click", function () {
    addExtraRow("", "");
  });

  // Reset: clear native form fields, rebuild dynamic tables, clear status, set today's date.
  document.getElementById("btn-reset").addEventListener("click", function () {
    form.reset();
    marksBody.innerHTML = "";
    extraBody.innerHTML = "";
    addMarksRow("", "", 100);
    addMarksRow("", "", 100);
    setStatus("");
    document.getElementById("examDate").valueAsDate = new Date();
  });

  /**
   * Reads every subject row from the marks table.
   * Returns an object: { rows, totalScored, totalMax }
   * Throws Error if validation fails (caught later and shown in #status).
   */
  function collectMarks() {
    var rows = marksBody.querySelectorAll("tr"); // NodeList of all subject rows
    var list = []; // will become an array of [ subjectName, scored, max ]
    var totalScored = 0;
    var totalMax = 0;

    for (var i = 0; i < rows.length; i++) {
      var subj = rows[i].querySelector(".subj").value.trim();
      var scoredIn = rows[i].querySelector(".scored").value;
      var maxIn = rows[i].querySelector(".maxm").value;

      // Skip completely empty rows (user left placeholders blank).
      if (!subj && !scoredIn && !maxIn) continue;

      var scored = parseFloat(scoredIn); // string from input → number (or NaN)
      var maxM = parseFloat(maxIn);

      if (!subj) throw new Error("Each marks row needs a subject name.");
      if (isNaN(maxM) || maxM <= 0) maxM = 100; // sensible default if missing/invalid
      if (isNaN(scored)) scored = 0;

      if (scored < 0 || scored > maxM)
        throw new Error('Marks for "' + subj + '" must be between 0 and max marks.');

      list.push([subj, scored, maxM]);
      totalScored += scored;
      totalMax += maxM;
    }

    if (!list.length) throw new Error("Add at least one subject with marks.");
    return { rows: list, totalScored: totalScored, totalMax: totalMax };
  }

  /**
   * Reads optional "Field name / Value" rows for the PDF.
   * Returns an array of [ "Label", "Value" ] pairs.
   */
  function collectExtras() {
    var rows = extraBody.querySelectorAll("tr");
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var k = rows[i].querySelector(".ek").value.trim();
      var v = rows[i].querySelector(".ev").value.trim();
      if (!k && !v) continue;
      if (!k) throw new Error("Extra fields need a label when a value is set.");
      out.push([k, v]);
    }
    return out;
  }

  /**
   * Simple letter grade from percentage (0–100 scale).
   * The first matching if wins (so 95% returns "A+", not "A").
   */
  function gradeFromPct(p) {
    if (p >= 90) return "A+";
    if (p >= 80) return "A";
    if (p >= 70) return "B";
    if (p >= 60) return "C";
    if (p >= 50) return "D";
    return "F";
  }

  /**
   * Draws the diagonal watermark on whichever page is currently active in `doc`.
   * We paint this BEFORE normal content on page 1, and BEFORE table content
   * on page 2+ (see autoTableWatermarkHook). That way text sits on top and stays readable.
   */
  function paintWatermarkOnCurrentPage(doc) {
    var W = doc.internal.pageSize.getWidth();
    var H = doc.internal.pageSize.getHeight();

    doc.setTextColor(236, 240, 245); // very light gray (RGB)
    doc.setFont(undefined, "bold");
    doc.setFontSize(13);

    // Nested loops tile the watermark across the page at a tilt (angle: 32).
    var step = 46;
    for (var x = -35; x < W + 70; x += step) {
      for (var y = 8; y < H + 50; y += step * 1.05) {
        doc.text(WATERMARK, x, y, { angle: 32, align: "left" });
      }
    }

    // Reset drawing style so the next lines/tables use normal black text.
    doc.setTextColor(0, 0, 0);
    doc.setFont(undefined, "normal");
  }

  /**
   * jspdf-autotable "hook": a function the plugin calls at certain times.
   * willDrawPage runs before each page of a table is drawn.
   * Page 1 already has its watermark drawn in buildPdf() before the header;
   * for page 2 and up we paint the watermark first, then the table draws on top.
   */
  var autoTableWatermarkHook = {
    willDrawPage: function (data) {
      if (data.pageNumber > 1) {
        data.doc.setPage(data.pageNumber);
        paintWatermarkOnCurrentPage(data.doc);
      }
    },
  };

  /**
   * Main PDF builder. `data` is a plain object with everything to print.
   * jsPDF uses millimetres (mm) here; coordinates are (x, y) from top-left of the page.
   */
  function buildPdf(data) {
    // The UMD build exposes the constructor on window.jspdf.jsPDF
    var jsPDF = window.jspdf.jsPDF;
    var doc = new jsPDF({ unit: "mm", format: "a4", compress: true });

    var margin = 16; // left/right margin in mm
    var y = margin; // vertical cursor — we move y down as we add sections

    // Page 1: watermark layer first, then colored header bar on top of it.
    paintWatermarkOnCurrentPage(doc);

    doc.setFillColor(13, 148, 136); // teal fill
    doc.rect(0, 0, doc.internal.pageSize.getWidth(), 28, "F"); // full-width rectangle to y=28mm

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.setFont(undefined, "bold");
    doc.text(INSTITUTION, margin, 13);
    doc.setFontSize(10);
    doc.setFont(undefined, "normal");
    doc.text(LOCATION + " — Academic performance sheet", margin, 20);
    doc.setTextColor(0, 0, 0);
    y = 36; // start content below the header band

    // --- Section: student / guardian (plain autoTable with no header row) ---
    doc.setFontSize(11);
    doc.setFont(undefined, "bold");
    doc.text("Student details", margin, y);
    y += 6;
    doc.setFont(undefined, "normal");
    doc.setFontSize(10);

    var detailRows = [
      ["Student name", data.studentName],
      ["Guardian name", data.guardianName],
    ];
    if (data.rollNo) detailRows.push(["Roll / ID", data.rollNo]);
    if (data.examDate) detailRows.push(["Date", data.examDate]);

    // Object.assign copies properties from autoTableWatermarkHook into the options object
    // so we do not repeat the same hook three times.
    doc.autoTable(
      Object.assign(
        {
          startY: y,
          head: [],
          body: detailRows,
          theme: "plain",
          styles: { fontSize: 10, cellPadding: 1.5 },
          columnStyles: { 0: { fontStyle: "bold", cellWidth: 42 } },
          margin: { left: margin, right: margin },
        },
        autoTableWatermarkHook
      )
    );
    // lastAutoTable.finalY is where the table ended — we continue below it.
    y = doc.lastAutoTable.finalY + 8;

    // --- Optional section: user-defined key/value pairs ---
    if (data.extras.length) {
      doc.setFont(undefined, "bold");
      doc.setFontSize(11);
      doc.text("Additional information", margin, y);
      y += 6;
      doc.setFont(undefined, "normal");
      doc.autoTable(
        Object.assign(
          {
            startY: y,
            head: [["Field", "Value"]],
            body: data.extras,
            theme: "striped",
            headStyles: { fillColor: [15, 118, 110], textColor: 255 },
            styles: { fontSize: 9.5, cellPadding: 2 },
            margin: { left: margin, right: margin },
          },
          autoTableWatermarkHook
        )
      );
      y = doc.lastAutoTable.finalY + 8;
    }

    // --- Main marks table ---
    doc.setFont(undefined, "bold");
    doc.setFontSize(11);
    doc.text("Subject-wise marks", margin, y);
    y += 6;
    doc.setFont(undefined, "normal");

    // .map builds a new array: each inner row must be strings for the table cells.
    var marksTableBody = data.marks.rows.map(function (r) {
      return [r[0], String(r[1]), String(r[2])];
    });

    doc.autoTable(
      Object.assign(
        {
          startY: y,
          head: [["Subject", "Marks obtained", "Max marks"]],
          body: marksTableBody,
          foot: [
            [
              "Total",
              String(round2(data.marks.totalScored)),
              String(round2(data.marks.totalMax)),
            ],
          ],
          theme: "striped",
          headStyles: { fillColor: [15, 118, 110], textColor: 255 },
          footStyles: { fontStyle: "bold", fillColor: [241, 245, 249] },
          styles: { fontSize: 9.5, cellPadding: 2 },
          margin: { left: margin, right: margin },
        },
        autoTableWatermarkHook
      )
    );
    y = doc.lastAutoTable.finalY + 10;

    // --- Aggregate percentage and grade in a shaded rounded box ---
    var pct =
      data.marks.totalMax > 0
        ? (100 * data.marks.totalScored) / data.marks.totalMax
        : 0;
    var g = gradeFromPct(pct);

    doc.setFillColor(248, 250, 252);
    doc.roundedRect(margin, y - 4, doc.internal.pageSize.getWidth() - 2 * margin, 22, 2, 2, "F");
    doc.setFontSize(11);
    doc.setFont(undefined, "bold");
    doc.text(
      "Aggregate: " +
        round2(data.marks.totalScored) +
        " / " +
        round2(data.marks.totalMax) +
        "  (" +
        round2(pct) +
        "%)   Grade: " +
        g,
      margin + 3,
      y + 6
    );
    doc.setFont(undefined, "normal");
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text("Grade scale: A+ ≥90, A ≥80, B ≥70, C ≥60, D ≥50, F <50", margin + 3, y + 14);
    doc.setTextColor(0, 0, 0);
    y += 28;

    // --- Remarks: split long text into lines that fit the page width ---
    if (data.remarks) {
      doc.setFont(undefined, "bold");
      doc.setFontSize(11);
      doc.text("Remarks", margin, y);
      y += 6;
      doc.setFont(undefined, "normal");
      doc.setFontSize(9.5);
      var split = doc.splitTextToSize(
        data.remarks,
        doc.internal.pageSize.getWidth() - 2 * margin
      );
      doc.text(split, margin, y);
      y += split.length * 4.2 + 6;
    }

    // --- Footer on every page (loop because content may span multiple pages) ---
    var fy = doc.internal.pageSize.getHeight() - 14; // footer baseline from bottom of sheet
    var pageTotal = doc.internal.getNumberOfPages();
    for (var pi = 1; pi <= pageTotal; pi++) {
      doc.setPage(pi);
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        "Generated electronically — " + INSTITUTION + ", " + LOCATION,
        margin,
        fy
      );
      doc.text("This document is for information only.", margin, fy + 4);
      doc.setTextColor(148, 163, 184);
      doc.text(INSTITUTION + " • " + LOCATION, doc.internal.pageSize.getWidth() / 2, fy + 8, {
        align: "center",
      });
      doc.setTextColor(0, 0, 0);
    }

    // Safe file name: remove odd characters, collapse spaces to underscores.
    var safeName = data.studentName.replace(/[^\w\u0980-\u09FF\s-]/g, "").trim().replace(/\s+/g, "_");
    doc.save("PVR_Result_" + (safeName || "Student") + ".pdf"); // triggers browser download
  }

  /** Round a number to 2 decimal places (e.g. 83.333 → 83.33). */
  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  // ----- Form submit: gather fields, validate, build PDF -----
  form.addEventListener("submit", function (e) {
    e.preventDefault(); // do not reload the page (default HTML form behaviour)

    setStatus("");
    var studentName = document.getElementById("studentName").value.trim();
    var guardianName = document.getElementById("guardianName").value.trim();
    var rollNo = document.getElementById("rollNo").value.trim();
    var examEl = document.getElementById("examDate");

    // <input type="date"> gives "YYYY-MM-DD". We append noon UTC-ish to avoid
    // timezone shifting the calendar day, then format for humans.
    var examDate = examEl.value
      ? new Date(examEl.value + "T12:00:00").toLocaleDateString(undefined, {
          year: "numeric",
          month: "long",
          day: "numeric",
        })
      : "";
    var remarks = document.getElementById("remarks").value.trim();

    if (!studentName) {
      setStatus("Please enter the student name.", "error");
      return;
    }
    if (!guardianName) {
      setStatus("Please enter the guardian name.", "error");
      return;
    }

    try {
      var marks = collectMarks();
      var extras = collectExtras();
      buildPdf({
        studentName: studentName,
        guardianName: guardianName,
        rollNo: rollNo,
        examDate: examDate,
        remarks: remarks,
        marks: marks,
        extras: extras,
      });
      setStatus("PDF downloaded.", "ok");
    } catch (err) {
      // collectMarks / collectExtras / buildPdf may throw with a helpful message
      setStatus(err.message || String(err), "error");
    }
  });

  // ----- First paint when the page opens -----
  addMarksRow("", "", 100);
  addMarksRow("", "", 100);
  document.getElementById("examDate").valueAsDate = new Date();
})();
