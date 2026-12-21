(() => {
  "use strict";

  const DEFAULT_LOGO_SRC = "assets/sunga-logo.png";

  // State held strictly in browser memory (no localStorage for patient health data)
  const state = {
    zoomMode: "fit",
    logoDataUrl: "",
    activeConfirmCallback: null,
    controlSeq: 1,
    // Saved physicians directory (non-patient metadata; user can add/remove freely)
    physicians: [
      { id: "doc-1", name: "DR. ROMEO M. SUNGA", license: "" },
    ],
  };

  const $ = (id) => document.getElementById(id);

  // Inputs
  const inputs = {
    hdrName: $("hdrName"),
    hdrAddress: $("hdrAddress"),
    hdrContact: $("hdrContact"),
    hdrEmail: $("hdrEmail"),
    hdrAccreditation: $("hdrAccreditation"),
    certDate: $("certDate"),
    controlNumber: $("controlNumber"),
    showControlNumber: $("showControlNumber"),
    toggleUppercase: $("toggleUppercase"),
    patientName: $("patientName"),
    patientAge: $("patientAge"),
    patientSex: $("patientSex"),
    civilStatus: $("civilStatus"),
    examStartDate: $("examStartDate"),
    examEndDate: $("examEndDate"),
    complaints: $("complaints"),
    admittingDiagnosis: $("admittingDiagnosis"),
    diagnosis: $("diagnosis"),
    remarks1: $("remarks1"),
    remarks2: $("remarks2"),
    operationPerformed: $("operationPerformed"),
    physicianName: $("physicianName"),
    prcLicense: $("prcLicense"),
    physicianReviewConfirm: $("physicianReviewConfirm"),
    preprintedMode: $("preprintedMode"),
    autoClearAfterPrint: $("autoClearAfterPrint"),
    offsetX: $("offsetX"),
    offsetY: $("offsetY"),
  };

  // Certificate outputs
  const outputs = {
    hdrName: $("outHdrName"),
    hdrAddress: $("outHdrAddress"),
    hdrContact: $("outHdrContact"),
    hdrEmail: $("outHdrEmail"),
    hdrAccreditation: $("outHdrAccreditation"),
    controlNumber: $("outControlNumber"),
    certDate: $("outCertDate"),
    patientName: $("outPatientName"),
    patientAge: $("outPatientAge"),
    patientSex: $("outPatientSex"),
    civilStatus: $("outCivilStatus"),
    examStartDate: $("outExamStartDate"),
    examEndDate: $("outExamEndDate"),
    complaints1: $("outComplaints1"),
    complaints2: $("outComplaints2"),
    admitting1: $("outAdmitting1"),
    admitting2: $("outAdmitting2"),
    admitting3: $("outAdmitting3"),
    diagnosis1: $("outDiagnosis1"),
    diagnosis2: $("outDiagnosis2"),
    diagnosis3: $("outDiagnosis3"),
    remarks1: $("outRemarks1"),
    remarks2: $("outRemarks2"),
    operation1: $("outOperation1"),
    operation2: $("outOperation2"),
    physicianName: $("outPhysicianName"),
    prcLicense: $("outPrcLicense"),
  };

  /** Format YYYY-MM-DD date string to MM/DD/YYYY */
  function formatDateMMDDYYYY(value) {
    if (!value) return "";
    const parts = value.split("-");
    if (parts.length !== 3) return value;
    const [year, month, day] = parts;
    return `${month}/${day}/${year}`;
  }

  /** Return today's date as YYYY-MM-DD in local time */
  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  /** Generate control number formatted as SH-YYYY-0001 */
  function buildControlNumber(seq) {
    const year = new Date().getFullYear();
    return `SH-${year}-${String(seq).padStart(4, "0")}`;
  }

  /** Format Age: numeric only (e.g. "23") displays as "23 Y.O" */
  function formatAge(raw) {
    const trimmed = (raw || "").trim();
    if (!trimmed) return "";
    if (/^\d+$/.test(trimmed)) return `${trimmed} Y.O`;
    return trimmed;
  }

  /** Set single-line text preserving blank underline space */
  function setLineText(el, text) {
    const clean = (text || "").trim();
    el.textContent = clean ? clean : "\u00A0";
  }

  /**
   * Word-wrap text into exact ruled line slots and report if any text overflows.
   */
  function wrapTextToLines(text, capacities) {
    const lines = new Array(capacities.length).fill("");
    let overflowed = false;
    if (!text) return { lines, overflowed };

    const paragraphs = text.replace(/\r/g, "").split("\n");
    let lineIdx = 0;

    for (const para of paragraphs) {
      if (lineIdx >= capacities.length) {
        if (para.trim().length > 0) overflowed = true;
        break;
      }
      const words = para.trim().split(/\s+/).filter(Boolean);
      if (words.length === 0) {
        lineIdx += 1;
        continue;
      }

      for (const word of words) {
        if (lineIdx >= capacities.length) {
          overflowed = true;
          break;
        }
        const cap = capacities[lineIdx];
        const current = lines[lineIdx];
        if (!current) {
          lines[lineIdx] = word;
          if (word.length > cap) overflowed = true;
        } else if (current.length + 1 + word.length <= cap) {
          lines[lineIdx] = `${current} ${word}`;
        } else {
          lineIdx += 1;
          if (lineIdx < capacities.length) {
            lines[lineIdx] = word;
            if (word.length > capacities[lineIdx]) overflowed = true;
          } else {
            overflowed = true;
          }
        }
      }
      lineIdx += 1;
    }

    return { lines, overflowed };
  }

  /** Apply overflow visual state on textarea + warning element */
  function setOverflowWarning(inputEl, warningEl, overflowed) {
    if (!inputEl || !warningEl) return;
    inputEl.classList.toggle("has-overflow", overflowed);
    warningEl.hidden = !overflowed;
  }

  /** Update character counters */
  function updateCharCounts() {
    document.querySelectorAll(".char-count[data-for]").forEach((counter) => {
      const targetId = counter.getAttribute("data-for");
      const field = $(targetId);
      if (field) {
        const max = field.getAttribute("maxlength") || "";
        counter.textContent = `${field.value.length} / ${max}`;
      }
    });
  }

  /** Validate dates (End Date >= Start Date) */
  function validateForm() {
    const errorEl = $("dateValidationError");
    const start = inputs.examStartDate.value;
    const end = inputs.examEndDate.value;

    if (start && end && end < start) {
      errorEl.textContent = "Examination End Date cannot be earlier than the Start Date.";
      errorEl.hidden = false;
      return false;
    }

    errorEl.textContent = "";
    errorEl.hidden = true;
    return true;
  }

  /** Render Saved Physicians Dropdown */
  function renderPhysicianDirectory(selectedId = "") {
    const select = $("physicianDirectory");
    const currentVal = selectedId || select.value;
    select.innerHTML = `<option value="">&mdash; Select saved physician &mdash;</option>`;
    state.physicians.forEach((doc) => {
      const opt = document.createElement("option");
      opt.value = doc.id;
      opt.textContent = doc.license ? `${doc.name} (LIC: ${doc.license})` : doc.name;
      select.appendChild(opt);
    });
    if (state.physicians.some((d) => d.id === currentVal)) {
      select.value = currentVal;
    }
    $("btnDeletePhysician").disabled = !select.value;
  }

  /** Apply Print Calibration & Pre-Printed Mode */
  function applyPrintOptions() {
    const paper = $("certificateDocument");
    paper.classList.toggle("preprinted-mode", inputs.preprintedMode.checked);
    paper.classList.toggle("uppercase-on", inputs.toggleUppercase.checked);

    const x = Number(inputs.offsetX.value) || 0;
    const y = Number(inputs.offsetY.value) || 0;
    paper.style.setProperty("--offset-x", `${x}mm`);
    paper.style.setProperty("--offset-y", `${y}mm`);
    $("offsetXVal").textContent = `${x} mm`;
    $("offsetYVal").textContent = `${y} mm`;
  }

  /** Synchronize form values to live certificate preview */
  function syncCertificate() {
    applyPrintOptions();

    outputs.hdrName.textContent = inputs.hdrName.value.trim() || "SUNGA HOSPITAL";
    outputs.hdrAddress.textContent = inputs.hdrAddress.value.trim();
    outputs.hdrContact.textContent = inputs.hdrContact.value.trim();
    outputs.hdrEmail.textContent = inputs.hdrEmail.value.trim();
    outputs.hdrAccreditation.textContent = inputs.hdrAccreditation.value.trim();

    const ctrlText = inputs.controlNumber.value.trim();
    outputs.controlNumber.hidden = !inputs.showControlNumber.checked || !ctrlText;
    outputs.controlNumber.textContent = ctrlText ? `CTRL NO.: ${ctrlText}` : "";

    const formattedCertDate = formatDateMMDDYYYY(inputs.certDate.value);
    setLineText(outputs.certDate, formattedCertDate);
    $("certDateFormatted").textContent = formattedCertDate
      ? `Formatted: ${formattedCertDate}`
      : "Formats as MM/DD/YYYY";

    setLineText(outputs.patientName, inputs.patientName.value);
    setLineText(outputs.patientAge, formatAge(inputs.patientAge.value));
    setLineText(outputs.patientSex, inputs.patientSex.value);
    setLineText(outputs.civilStatus, inputs.civilStatus.value);
    setLineText(outputs.examStartDate, formatDateMMDDYYYY(inputs.examStartDate.value));
    setLineText(outputs.examEndDate, formatDateMMDDYYYY(inputs.examEndDate.value));

    const cWrap = wrapTextToLines(inputs.complaints.value, [52, 52]);
    setLineText(outputs.complaints1, cWrap.lines[0]);
    setLineText(outputs.complaints2, cWrap.lines[1]);
    setOverflowWarning(inputs.complaints, $("warnComplaints"), cWrap.overflowed);

    const aWrap = wrapTextToLines(inputs.admittingDiagnosis.value, [40, 54, 54]);
    setLineText(outputs.admitting1, aWrap.lines[0]);
    setLineText(outputs.admitting2, aWrap.lines[1]);
    setLineText(outputs.admitting3, aWrap.lines[2]);
    setOverflowWarning(inputs.admittingDiagnosis, $("warnAdmitting"), aWrap.overflowed);

    const dWrap = wrapTextToLines(inputs.diagnosis.value, [54, 54, 54]);
    setLineText(outputs.diagnosis1, dWrap.lines[0]);
    setLineText(outputs.diagnosis2, dWrap.lines[1]);
    setLineText(outputs.diagnosis3, dWrap.lines[2]);
    setOverflowWarning(inputs.diagnosis, $("warnDiagnosis"), dWrap.overflowed);

    setLineText(outputs.remarks1, inputs.remarks1.value);
    setLineText(outputs.remarks2, inputs.remarks2.value);

    const oWrap = wrapTextToLines(inputs.operationPerformed.value, [34, 34]);
    setLineText(outputs.operation1, oWrap.lines[0]);
    setLineText(outputs.operation2, oWrap.lines[1]);
    setOverflowWarning(inputs.operationPerformed, $("warnOperation"), oWrap.overflowed);

    outputs.physicianName.textContent = inputs.physicianName.value.trim();
    setLineText(outputs.prcLicense, inputs.prcLicense.value);

    updateCharCounts();
    validateForm();

    const dot = $("liveIndicator");
    dot.classList.add("pulse");
    window.clearTimeout(syncCertificate._pulseTimer);
    syncCertificate._pulseTimer = window.setTimeout(() => {
      dot.classList.remove("pulse");
    }, 220);
  }

  /** Apply zoom scale to certificate preview */
  function applyPreviewZoom() {
    const stage = $("previewStage");
    const wrapper = $("paperScaleWrapper");
    const paper = $("certificateDocument");
    if (!stage || !wrapper || !paper) return;

    const paperWidth = paper.offsetWidth || 816;
    const paperHeight = paper.offsetHeight || 1056;
    let scale = 1;

    const availWidth = Math.max(240, stage.clientWidth - 36);
    const availHeight = Math.max(260, stage.clientHeight - 36);

    if (state.zoomMode === "fit") {
      // Fit entire portrait certificate cleanly on ANY monitor aspect ratio (4:3, 5:4, 16:9, 16:10)
      scale = Math.min(1, availWidth / paperWidth, availHeight / paperHeight);
    } else if (state.zoomMode === "fit-width") {
      scale = Math.min(1, availWidth / paperWidth);
    } else {
      scale = Number(state.zoomMode) || 1;
    }

    wrapper.style.transform = `scale(${scale})`;
    wrapper.style.width = `${paperWidth}px`;
    wrapper.style.height = `${paperHeight}px`;
    wrapper.style.marginBottom = `${Math.round((scale - 1) * paperHeight)}px`;
    wrapper.style.marginLeft = `${Math.round((scale - 1) * paperWidth * 0.5)}px`;
    wrapper.style.marginRight = `${Math.round((scale - 1) * paperWidth * 0.5)}px`;
  }

  /** Show in-page toast notification */
  function showToast(message, type = "") {
    const toast = $("toast");
    toast.textContent = message;
    toast.className = `toast no-print ${type}`.trim();
    toast.hidden = false;
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => {
      toast.hidden = true;
    }, 3200);
  }

  /** Show in-page confirmation modal */
  function showConfirm(title, message, onConfirm, okLabel = "Confirm") {
    $("confirmModalTitle").textContent = title;
    $("confirmModalMessage").textContent = message;
    $("btnConfirmOk").textContent = okLabel;
    state.activeConfirmCallback = onConfirm;
    $("confirmModal").hidden = false;
  }

  function closeConfirm() {
    $("confirmModal").hidden = true;
    state.activeConfirmCallback = null;
  }

  /** Check whether any patient/medical/physician field has input */
  function hasFormData() {
    const keys = [
      "patientName",
      "patientAge",
      "patientSex",
      "civilStatus",
      "examStartDate",
      "examEndDate",
      "complaints",
      "admittingDiagnosis",
      "diagnosis",
      "remarks1",
      "remarks2",
      "operationPerformed",
      "physicianName",
      "prcLicense",
    ];
    return keys.some((k) => inputs[k].value.trim() !== "");
  }

  /** Reset patient/medical/physician fields */
  function resetFields(setTodayDate = false, incrementControl = false) {
    inputs.certDate.value = setTodayDate ? getTodayISO() : "";
    if (incrementControl) {
      state.controlSeq += 1;
      inputs.controlNumber.value = buildControlNumber(state.controlSeq);
    }
    inputs.patientName.value = "";
    inputs.patientAge.value = "";
    inputs.patientSex.value = "";
    inputs.civilStatus.value = "";
    inputs.examStartDate.value = "";
    inputs.examEndDate.value = "";
    inputs.complaints.value = "";
    inputs.admittingDiagnosis.value = "";
    inputs.diagnosis.value = "";
    inputs.remarks1.value = "";
    inputs.remarks2.value = "";
    inputs.operationPerformed.value = "";
    inputs.physicianName.value = "";
    inputs.prcLicense.value = "";
    inputs.physicianReviewConfirm.checked = false;
    $("physicianDirectory").value = "";
    $("btnDeletePhysician").disabled = true;
    syncCertificate();
  }

  /** Mobile tab switcher */
  function switchMobileTab(tabName) {
    const formPanel = $("formPanel");
    const previewPanel = $("previewPanel");
    const tabs = document.querySelectorAll(".mobile-tab");

    tabs.forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    formPanel.classList.toggle("active-mobile", tabName === "form");
    previewPanel.classList.toggle("active-mobile", tabName === "preview");

    if (tabName === "preview") {
      window.setTimeout(applyPreviewZoom, 40);
    }
  }

  /** Open full-screen Print Preview modal */
  function openPreviewModal() {
    if (!validateForm()) {
      showToast("Please fix date validation errors first.", "error");
      return;
    }
    syncCertificate();
    const modalBody = $("modalPreviewBody");
    modalBody.innerHTML = "";
    const clone = $("certificateDocument").cloneNode(true);
    clone.removeAttribute("id");
    clone.style.boxShadow = "0 10px 28px rgba(0,0,0,0.22)";
    modalBody.appendChild(clone);
    $("previewModal").hidden = false;
  }

  function closePreviewModal() {
    $("previewModal").hidden = true;
    $("modalPreviewBody").innerHTML = "";
  }

  /** Optional RA 10173 auto-clear after Print / PDF */
  function maybeAutoClear(actionLabel) {
    if (!inputs.autoClearAfterPrint.checked) return;
    resetFields(true, true);
    showToast(`${actionLabel} complete. Form auto-cleared for privacy.`, "success");
  }

  /** Guarded Print flow requiring physician review confirmation */
  function triggerPrint() {
    if (!validateForm()) {
      showToast("Please fix date validation errors before printing.", "error");
      return;
    }
    syncCertificate();

    const executePrint = () => {
      closePreviewModal();
      window.print();
      window.setTimeout(() => maybeAutoClear("Print"), 400);
    };

    if (!inputs.physicianReviewConfirm.checked) {
      showConfirm(
        "Physician Review Required",
        "Auto-signing is disabled. Confirm that this certificate will be reviewed and manually signed by the authorized physician before issuance.",
        () => {
          inputs.physicianReviewConfirm.checked = true;
          executePrint();
        },
        "Confirm & Print"
      );
      return;
    }
    executePrint();
  }

  /** Download certificate as portrait US Letter PDF */
  function triggerDownloadPdf() {
    if (!validateForm()) {
      showToast("Please fix date validation errors before exporting PDF.", "error");
      return;
    }
    syncCertificate();

    const executePdf = () => {
      const element = $("certificateDocument");
      if (typeof window.html2pdf !== "function") {
        showToast("PDF library unavailable offline. Use Print → Save as PDF instead.", "error");
        window.print();
        return;
      }

      const rawName = inputs.patientName.value.trim().replace(/[^a-zA-Z0-9]+/g, "_");
      const datePart = (inputs.certDate.value || getTodayISO()).replace(/-/g, "");
      const filename = `Sunga_Hospital_MedCert_${rawName || datePart}.pdf`;

      showToast("Generating PDF certificate...", "success");

      const wrapper = $("paperScaleWrapper");
      const prevTransform = wrapper.style.transform;
      const prevMarginB = wrapper.style.marginBottom;
      const prevMarginL = wrapper.style.marginLeft;
      const prevMarginR = wrapper.style.marginRight;
      wrapper.style.transform = "none";
      wrapper.style.marginBottom = "0px";
      wrapper.style.marginLeft = "0px";
      wrapper.style.marginRight = "0px";

      const opt = {
        margin: 0,
        filename,
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: {
          scale: 3,
          useCORS: true,
          backgroundColor: "#ffffff",
          scrollX: 0,
          scrollY: 0,
        },
        jsPDF: { unit: "in", format: [8.5, 11], orientation: "portrait" },
      };

      window
        .html2pdf()
        .set(opt)
        .from(element)
        .save()
        .then(() => {
          wrapper.style.transform = prevTransform;
          wrapper.style.marginBottom = prevMarginB;
          wrapper.style.marginLeft = prevMarginL;
          wrapper.style.marginRight = prevMarginR;
          showToast(`Saved ${filename}`, "success");
          maybeAutoClear("PDF export");
        })
        .catch(() => {
          wrapper.style.transform = prevTransform;
          wrapper.style.marginBottom = prevMarginB;
          wrapper.style.marginLeft = prevMarginL;
          wrapper.style.marginRight = prevMarginR;
          showToast("PDF export failed. Use Print → Save as PDF instead.", "error");
        });
    };

    if (!inputs.physicianReviewConfirm.checked) {
      showConfirm(
        "Physician Review Required",
        "Auto-signing is disabled. Confirm that this certificate will be reviewed and manually signed by the authorized physician before downloading the PDF.",
        () => {
          inputs.physicianReviewConfirm.checked = true;
          executePdf();
        },
        "Confirm & Download"
      );
      return;
    }
    executePdf();
  }

  /** Replace / Restore Official Hospital Logo */
  function handleLogoUpload(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      state.logoDataUrl = e.target.result;
      $("certLogoImg").src = state.logoDataUrl;
      $("logoThumb").innerHTML = `<img src="${state.logoDataUrl}" alt="Uploaded Hospital Logo" />`;
      showToast("Hospital logo updated.", "success");
    };
    reader.readAsDataURL(file);
  }

  function restoreDefaultLogo() {
    state.logoDataUrl = "";
    $("logoFileInput").value = "";
    $("certLogoImg").src = DEFAULT_LOGO_SRC;
    $("logoThumb").innerHTML = `<img src="${DEFAULT_LOGO_SRC}" alt="Sunga Hospital Logo" />`;
    showToast("Default Sunga Hospital logo restored.");
  }

  /** Bind all events */
  function init() {
    switchMobileTab("form");
    inputs.certDate.value = getTodayISO();
    inputs.controlNumber.value = buildControlNumber(state.controlSeq);
    renderPhysicianDirectory();

    Object.values(inputs).forEach((el) => {
      if (!el) return;
      el.addEventListener("input", syncCertificate);
      el.addEventListener("change", syncCertificate);
    });

    // Quick-pick Remarks preset chips
    document.querySelectorAll(".preset-chips .chip-btn").forEach((chip) => {
      chip.addEventListener("click", () => {
        const group = chip.closest(".preset-chips");
        const targetId = group && group.getAttribute("data-target");
        const field = targetId ? $(targetId) : null;
        if (!field) return;
        field.value = chip.getAttribute("data-value") || "";
        field.focus();
        syncCertificate();
      });
    });

    // "Same as start" date helper
    $("btnSameAsStart").addEventListener("click", () => {
      if (!inputs.examStartDate.value) {
        showToast("Enter an Examination Start Date first.", "error");
        return;
      }
      inputs.examEndDate.value = inputs.examStartDate.value;
      syncCertificate();
      showToast("End date matched to start date.", "success");
    });

    // Saved Physicians Directory actions
    $("physicianDirectory").addEventListener("change", (e) => {
      const id = e.target.value;
      $("btnDeletePhysician").disabled = !id;
      const doc = state.physicians.find((d) => d.id === id);
      if (!doc) return;
      inputs.physicianName.value = doc.name;
      inputs.prcLicense.value = doc.license;
      syncCertificate();
      showToast(`Loaded ${doc.name}`, "success");
    });

    $("btnSavePhysician").addEventListener("click", () => {
      const name = inputs.physicianName.value.trim().toUpperCase();
      const license = inputs.prcLicense.value.trim().toUpperCase();
      if (!name) {
        showToast("Enter a physician name first to save it.", "error");
        return;
      }
      const existing = state.physicians.find((d) => d.name.toUpperCase() === name);
      if (existing) {
        existing.license = license;
        renderPhysicianDirectory(existing.id);
        showToast(`Updated ${name} in directory.`, "success");
      } else {
        const newId = `doc-${Date.now()}`;
        state.physicians.push({ id: newId, name, license });
        renderPhysicianDirectory(newId);
        showToast(`Saved ${name} to directory.`, "success");
      }
    });

    $("btnDeletePhysician").addEventListener("click", () => {
      const id = $("physicianDirectory").value;
      if (!id) return;
      const doc = state.physicians.find((d) => d.id === id);
      state.physicians = state.physicians.filter((d) => d.id !== id);
      renderPhysicianDirectory("");
      if (doc) showToast(`Removed ${doc.name} from directory.`);
    });

    // Reset calibration offsets
    $("btnResetCalibration").addEventListener("click", () => {
      inputs.offsetX.value = "0";
      inputs.offsetY.value = "0";
      applyPrintOptions();
      showToast("Print offsets reset to 0 mm.");
    });

    $("logoFileInput").addEventListener("change", handleLogoUpload);
    $("btnResetLogo").addEventListener("click", restoreDefaultLogo);

    document.querySelectorAll(".zoom-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".zoom-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.zoomMode = btn.dataset.zoom;
        applyPreviewZoom();
      });
    });

    document.querySelectorAll(".mobile-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchMobileTab(btn.dataset.tab));
    });

    $("btnGenerate").addEventListener("click", () => {
      if (!validateForm()) {
        showToast("Please fix date validation errors.", "error");
        return;
      }
      syncCertificate();
      if (window.innerWidth <= 900) {
        switchMobileTab("preview");
      }
      showToast("Certificate generated. Ready to Preview, Print, or Download PDF.", "success");
    });

    $("btnNewCert").addEventListener("click", () => {
      if (hasFormData()) {
        showConfirm(
          "Start New Certificate",
          "Starting a new certificate will clear all current patient and medical entries and increment the control number. Continue?",
          () => {
            resetFields(true, true);
            showToast("New blank certificate ready.", "success");
          },
          "Start New"
        );
      } else {
        resetFields(true, true);
        showToast("New blank certificate ready.", "success");
      }
    });

    $("btnClearForm").addEventListener("click", () => {
      showConfirm(
        "Clear Form",
        "This will erase all entered patient, medical, and physician fields including dates. Continue?",
        () => {
          resetFields(false, false);
          showToast("Form cleared.");
        },
        "Clear All"
      );
    });

    $("btnPreview").addEventListener("click", openPreviewModal);
    $("btnPreviewTop").addEventListener("click", openPreviewModal);
    $("btnClosePreviewModal").addEventListener("click", closePreviewModal);

    $("btnPrint").addEventListener("click", triggerPrint);
    $("btnPrintTop").addEventListener("click", triggerPrint);
    $("btnModalPrint").addEventListener("click", triggerPrint);

    $("btnDownloadPdf").addEventListener("click", triggerDownloadPdf);
    $("btnModalPdf").addEventListener("click", triggerDownloadPdf);

    $("btnConfirmCancel").addEventListener("click", closeConfirm);
    $("btnConfirmOk").addEventListener("click", () => {
      const cb = state.activeConfirmCallback;
      closeConfirm();
      if (typeof cb === "function") cb();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!$("previewModal").hidden) closePreviewModal();
        if (!$("confirmModal").hidden) closeConfirm();
      }
    });

    $("previewModal").addEventListener("click", (e) => {
      if (e.target === $("previewModal")) closePreviewModal();
    });

    $("confirmModal").addEventListener("click", (e) => {
      if (e.target === $("confirmModal")) closeConfirm();
    });

    $("medCertForm").addEventListener("submit", (e) => e.preventDefault());

    syncCertificate();
    applyPreviewZoom();
    window.addEventListener("resize", applyPreviewZoom);
    if (typeof ResizeObserver === "function") {
      const stageObserver = new ResizeObserver(() => applyPreviewZoom());
      stageObserver.observe($("previewStage"));
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
