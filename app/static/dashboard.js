/**
 * Aegis Ambient Care — Production AI Healthcare Monitoring Dashboard
 * Amazon Developer Hackathon 2026
 * 
 * "Calm by default. Alert when it matters. Intelligent at every step."
 */

// ---------------------------------------------------------------------------
// Global Application State
// ---------------------------------------------------------------------------
let currentScenario = "silent";
let currentView = "overview";
let currentThemeMode = "system"; // 'dark', 'light', 'system'
let isPlayingAnimation = false;
let is3DModeActive = false;
let main3DTwin = null;

// Audio Chime Generator via Web Audio API (Zero external asset dependency)
function playChime(type = "info") {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    let freq = 520;
    let dur = 0.25;

    if (type === "success") {
      freq = 659.25; // E5
      dur = 0.35;
    } else if (type === "warning") {
      freq = 440; // A4
      dur = 0.3;
    } else if (type === "alert") {
      freq = 880; // A5
      dur = 0.4;
    }

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (type === "success") {
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + dur);
    } else if (type === "alert") {
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + dur);
    }

    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch (e) {
    // Audio context may be restricted by browser until user gesture
  }
}

// Toast Feedback Notification
function showToast(message) {
  const container = document.getElementById("toastContainer");
  if (!container) return;
  const toast = document.createElement("div");
  toast.className = "toast-pill-alert";
  toast.innerHTML = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transition = "all 0.3s ease";
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// ---------------------------------------------------------------------------
// THEME MANAGEMENT SYSTEM (Dark, Light, System)
// ---------------------------------------------------------------------------
function initTheme() {
  const saved = localStorage.getItem("aegis_theme") || "system";
  setTheme(saved, false);

  // Listen to OS system color scheme change
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
    if (currentThemeMode === "system") {
      const resolved = e.matches ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", resolved);
    }
  });
}

function setTheme(mode, showNotification = true) {
  currentThemeMode = mode;
  localStorage.setItem("aegis_theme", mode);

  let resolved = mode;
  if (mode === "system") {
    resolved = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  document.documentElement.setAttribute("data-theme", resolved);
  document.documentElement.setAttribute("data-theme-setting", mode);

  // Update switcher button active states
  const btnLight = document.getElementById("btnThemeLight");
  const btnSystem = document.getElementById("btnThemeSystem");
  const btnDark = document.getElementById("btnThemeDark");

  if (btnLight) btnLight.classList.toggle("is-active", mode === "light");
  if (btnSystem) btnSystem.classList.toggle("is-active", mode === "system");
  if (btnDark) btnDark.classList.toggle("is-active", mode === "dark");

  if (showNotification) {
    showToast(`Theme switched to <strong>${capitalize(mode)} Mode</strong>`);
  }
}

// ---------------------------------------------------------------------------
// SIDEBAR & WORKSPACE NAVIGATION
// ---------------------------------------------------------------------------
function toggleSidebar() {
  const sidebar = document.getElementById("appSidebar");
  if (!sidebar) return;
  sidebar.classList.toggle("is-collapsed");
  const isCollapsed = sidebar.classList.contains("is-collapsed");
  localStorage.setItem("aegis_sidebar_collapsed", isCollapsed ? "true" : "false");

  // Trigger resize on canvas/Three.js
  setTimeout(() => {
    window.dispatchEvent(new Event("resize"));
  }, 230);
}

function toggleMobileMenu() {
  const sidebar = document.getElementById("appSidebar");
  const backdrop = document.getElementById("sidebarBackdrop");
  if (!sidebar) return;
  sidebar.classList.toggle("is-mobile-open");
  if (backdrop) {
    backdrop.style.display = sidebar.classList.contains("is-mobile-open") ? "block" : "none";
  }
}

function closeMobileMenu() {
  const sidebar = document.getElementById("appSidebar");
  const backdrop = document.getElementById("sidebarBackdrop");
  if (sidebar) sidebar.classList.remove("is-mobile-open");
  if (backdrop) backdrop.style.display = "none";
}

function switchView(viewName) {
  playChime("info");
  currentView = viewName;

  // Views list
  const views = ["overview", "monitoring", "incidents", "sensors", "caregivers", "emergency", "settings"];

  views.forEach((v) => {
    const navBtn = document.getElementById(`navItem${capitalize(v)}`);
    const viewPanel = document.getElementById(`view${capitalize(v)}`);

    if (navBtn) {
      navBtn.classList.toggle("is-active", v === viewName);
    }
    if (viewPanel) {
      viewPanel.classList.toggle("is-active", v === viewName);
    }
  });

  // Update topbar breadcrumb active label
  const breadcrumbEl = document.getElementById("breadcrumbActive");
  if (breadcrumbEl) {
    const titles = {
      overview: "Overview & Safety Telemetry",
      monitoring: "Live Vision & Digital Twin",
      incidents: "Incident History & Audit Trail",
      sensors: "Multimodal Sensor Network",
      caregivers: "Family Guardian & Dispatch Hub",
      emergency: "Emergency Context & 911 CAD",
      settings: "Care Thresholds & MCP Config"
    };
    breadcrumbEl.textContent = titles[viewName] || capitalize(viewName);
  }

  // Trigger camera resize if switching to monitoring or overview
  if ((viewName === "monitoring" || viewName === "overview") && window.cameraSim) {
    setTimeout(() => {
      window.cameraSim.resizeCanvas();
    }, 60);
  }

  closeMobileMenu();
}

// ---------------------------------------------------------------------------
// COMPREHENSIVE SCENARIO DATA REPOSITORY
// ---------------------------------------------------------------------------
const SCENARIOS = {
  false_alarm: {
    key: "false_alarm",
    badgeText: "ALL CLEAR & SAFE",
    severity: "safe",
    safetyHeadline: "All Clear & Safe — Eleanor Resting",
    safetySub: "Motion detected in Living Room. Verbal confirmation 'I am okay' verified.",
    incidentCount: "0 Active Incidents",
    incidentCountSub: "System passive monitoring active",
    room: "living",
    roomName: "Living Room",
    incident: {
      id: "INC-20261019-20412",
      title: "Routine Motion / Dropped Item (Living Room)",
      time: "14:22:04 UTC (12 min ago)",
      riskLevel: "LOW • 12% CONFIDENCE",
      movement: "Normal Posture & Ambulation",
      verification: "Confirmed Safe (Voice Check-In)",
      escalation: "Standby — Zero Escalation Required",
      doorLock: "SECURELY LOCKED",
      doorSub: "Home is secure. Electronic deadbolt locked.",
      nextAction: "Passive monitoring maintained. Zero intervention."
    },
    vitals: {
      hr: "72 BPM",
      hrSub: "Normal resting rhythm (Baseline: 70 BPM)",
      move: "Active",
      moveSub: "Normal body mobility"
    },
    stepper: [
      { step: "01", type: "measured", title: "Motion Detected", desc: "Living Room radar captures localized movement near armchair." },
      { step: "02", type: "measured", title: "Stable Biometrics", desc: "Apple Watch confirms heart rate 72 BPM, normal sinusoidal rhythm." },
      { step: "03", type: "context", title: "Environmental Baseline", desc: "Dry floor, normal ambient light (380 Lux), daytime context." },
      { step: "04", type: "inferred", title: "Negligible Deviation", desc: "Kinematics match routine retrieval of dropped reading glasses." },
      { step: "05", type: "measured", title: "Verbal Confirmation", desc: "Alexa prompt: Eleanor confirms \"I'm okay, Alexa!\" within 3s." },
      { step: "06", type: "decision", title: "Triage: False Alarm", desc: "Risk evaluated as LOW. Incident resolved automatically." }
    ],
    dialog: {
      alexa: "\"Eleanor, this is Aegis. I noticed a sudden motion in the living room. Are you okay?\"",
      senior: "<strong>\"I'm okay, Alexa! I just dropped my reading glasses.\"</strong>",
      seniorQuote: "\"I'm okay, Alexa! I just dropped my reading glasses.\""
    },
    cadPacket: {
      incidentId: "INC-20261019-20412",
      triagePriority: "LOW / CLEARED",
      status: "RESOLVED",
      units: "None (Cleared)",
      doorPin: "8492 (Armed / Locked)",
      caregiverNotified: "David Vance (False alarm log recorded)"
    }
  },

  responsive: {
    key: "responsive",
    badgeText: "CAREGIVER ASSIST REQUIRED",
    severity: "warning",
    safetyHeadline: "Caregiver Assist Active — Son David Connected",
    safetySub: "Eleanor slipped in Kitchen and requested help. Son alerted on Alexa Drop-In.",
    incidentCount: "1 Active Alert",
    incidentCountSub: "Caregiver attended • Non-critical assistance",
    room: "kitchen",
    roomName: "Kitchen",
    incident: {
      id: "INC-20261019-48210",
      title: "Assisted Fall Event — Kitchen Tile Floor",
      time: "10:14:15 UTC (3 min ago)",
      riskLevel: "HIGH • 78% CONFIDENCE",
      movement: "Low Mobility / Sitting on Floor",
      verification: "Verbal Distress (\"Help me, I slipped\")",
      escalation: "Caregiver Alerted (Echo Drop-In + SMS)",
      doorLock: "LOCKED (Son has entry PIN: 8492)",
      doorSub: "Smart lock ready to auto-unlock when David approaches.",
      nextAction: "Son David communicating via Echo Show. Assistance en route."
    },
    vitals: {
      hr: "104 BPM",
      hrSub: "Elevated tachycardia (+48% surge)",
      move: "Sitting",
      moveSub: "Low movement near breakfast bar"
    },
    stepper: [
      { step: "01", type: "measured", title: "Drop Kinematics", desc: "Kitchen camera & radar register rapid downward acceleration." },
      { step: "02", type: "measured", title: "Elevated Biometrics", desc: "Apple Watch captures 104 BPM spike; body remains seated on floor." },
      { step: "03", type: "context", title: "Kitchen Context", desc: "Dry tile surface, morning lighting (280 Lux), breakfast hour." },
      { step: "04", type: "inferred", title: "Moderate Baseline Drift", desc: "Posture deviation flags prolonged floor contact (>45 seconds)." },
      { step: "05", type: "measured", title: "Verbal Distress Reply", desc: "Senior replies: \"Help me, Alexa! I slipped and hurt my wrist.\"" },
      { step: "06", type: "decision", title: "Triage: Caregiver Hub", desc: "High Risk. Dispatches Echo Show Drop-In call & SMS to son David." }
    ],
    dialog: {
      alexa: "\"Eleanor, this is Aegis. I noticed a fall in the kitchen. Are you okay? Please tell me if you need help.\"",
      senior: "<strong>\"Help me, Alexa! I slipped and hurt my wrist, I can't get up!\"</strong>",
      seniorQuote: "\"Help me, Alexa! I slipped and hurt my wrist, I can't get up!\""
    },
    cadPacket: {
      incidentId: "INC-20261019-48210",
      triagePriority: "HIGH (CAREGIVER ATTENDING)",
      status: "ESCALATED_CAREGIVER",
      units: "Family Standby (No 911 requested)",
      doorPin: "8492 (Ready for family arrival)",
      caregiverNotified: "David Vance (Live Echo Call Connected)"
    }
  },

  silent: {
    key: "silent",
    badgeText: "CRITICAL 911 CAD DISPATCH",
    severity: "critical",
    safetyHeadline: "Critical Emergency: Boston EMS 911 Dispatched",
    safetySub: "Nocturnal bathroom fall at 2:14 AM. Eleanor is silent. Smart door UNLOCKED for medics.",
    incidentCount: "1 Critical Emergency",
    incidentCountSub: "Priority 1 Trauma Protocol • EMS Medic-14 en route",
    room: "bathroom",
    roomName: "Bathroom",
    incident: {
      id: "INC-20261019-88192",
      title: "Unresponsive Fall Event — Bathroom (Wet Tiles)",
      time: "02:14:22 UTC (18s ago)",
      riskLevel: "CRITICAL • 94% CONFIDENCE",
      movement: "Zero Ambulation • Motionless on Floor",
      verification: "Unresponsive (20s Acoustic Timeout)",
      escalation: "Boston EMS 911 CAD Dispatched (Medic-14, ETA 4 min)",
      doorLock: "UNLOCKED FOR 911 FIRST RESPONDERS",
      doorSub: "Smart Deadbolt disengaged. Entry PIN 8492 transmitted to CAD.",
      nextAction: "First responders arriving. Son David notified on high-priority push."
    },
    vitals: {
      hr: "138 BPM",
      hrSub: "Acute tachycardia surge (+91% over baseline)",
      move: "None",
      moveSub: "Motionless on wet floor (Acute trauma risk)"
    },
    stepper: [
      { step: "01", type: "measured", title: "Kinematic Drop", desc: "Ceiling 60GHz radar & camera detect sudden downward fall in Bathroom." },
      { step: "02", type: "measured", title: "Acute Tachycardia", desc: "Apple Watch biometrics spike to 138 BPM; accelerometer zero motion." },
      { step: "03", type: "context", title: "Wet Tile Hazard", desc: "Moisture sensor active (Wet Floor); nocturnal ambient light 15 Lux." },
      { step: "04", type: "inferred", title: "Severe Baseline Anomaly", desc: "Nocturnal schedule deviation (+82% from historical sleep profile)." },
      { step: "05", type: "measured", title: "Acoustic Silence", desc: "Echo Show check-in expires after 20 seconds with zero verbal response." },
      { step: "06", type: "decision", title: "Triage: 911 CAD Dispatch", desc: "Critical Risk (0.94). Auto-transmits CAD packet & unlocks front door." }
    ],
    dialog: {
      alexa: "\"Eleanor, this is Aegis. I noticed a fall in the bathroom. Are you okay? Please tell me if you need help.\"",
      senior: "<em>&lt;No response for 20 seconds &bull; Presumed unconscious&gt;</em>",
      seniorQuote: "\"No response for 20 seconds. Presumed unconscious.\""
    },
    cadPacket: {
      incidentId: "INC-20261019-88192",
      triagePriority: "PRIORITY-1 CRITICAL CAD",
      status: "ESCALATED_CAD",
      units: "Boston EMS Medic-14 (ETA 4 min)",
      doorPin: "8492 (Smart Door UNLOCKED)",
      caregiverNotified: "David Vance (Urgent Push & Automated Phone Call)"
    }
  }
};

// ---------------------------------------------------------------------------
// SCENARIO SWITCHING LOGIC (Updates All Views & Components)
// ---------------------------------------------------------------------------
function switchScenario(key) {
  const data = SCENARIOS[key];
  if (!data) return;

  currentScenario = key;
  playChime(key === "false_alarm" ? "success" : key === "responsive" ? "warning" : "alert");

  // 1. Update Scenario Buttons
  const tab1 = document.getElementById("tabScenario1");
  const tab2 = document.getElementById("tabScenario2");
  const tab3 = document.getElementById("tabScenario3");

  if (tab1) tab1.classList.toggle("active", key === "false_alarm");
  if (tab2) tab2.classList.toggle("active", key === "responsive");
  if (tab3) tab3.classList.toggle("active", key === "silent");

  // 2. Update Top KPI Cards
  const kpiSafety = document.getElementById("kpiSafetyStatus");
  const kpiSafetyVal = document.getElementById("kpiSafetyValue");
  const kpiSafetySub = document.getElementById("kpiSafetySub");

  if (kpiSafety && kpiSafetyVal && kpiSafetySub) {
    kpiSafety.className = `kpi-card is-${data.severity}`;
    kpiSafetyVal.textContent = data.badgeText;
    kpiSafetySub.textContent = data.safetyHeadline;
  }

  const kpiIncidentsVal = document.getElementById("kpiIncidentsValue");
  const kpiIncidentsSub = document.getElementById("kpiIncidentsSub");
  if (kpiIncidentsVal) kpiIncidentsVal.textContent = data.incidentCount;
  if (kpiIncidentsSub) kpiIncidentsSub.textContent = data.incidentCountSub;

  // 3. Update Primary Incident Panel
  const incidentCard = document.getElementById("primaryIncidentCard");
  const incidentIdEl = document.getElementById("incidentIdChip");
  const incidentTimeEl = document.getElementById("incidentTimestamp");
  const incidentHeadline = document.getElementById("incidentHeadline");
  const incidentSub = document.getElementById("incidentSummarySub");
  const incidentRiskBadge = document.getElementById("incidentRiskBadge");

  if (incidentCard) incidentCard.className = `primary-incident-card is-${data.severity}`;
  if (incidentIdEl) incidentIdEl.textContent = data.incident.id;
  if (incidentTimeEl) incidentTimeEl.textContent = data.incident.time;
  if (incidentHeadline) incidentHeadline.textContent = data.incident.title;
  if (incidentSub) incidentSub.textContent = data.safetySub;

  if (incidentRiskBadge) {
    incidentRiskBadge.className = `incident-risk-badge badge-${data.severity}`;
    incidentRiskBadge.textContent = data.incident.riskLevel;
  }

  // Update Detail Cells
  const cellMovement = document.getElementById("detailCellMovement");
  const cellVerification = document.getElementById("detailCellVerification");
  const cellEscalation = document.getElementById("detailCellEscalation");
  const cellDoor = document.getElementById("detailCellDoor");

  if (cellMovement) cellMovement.textContent = data.incident.movement;
  if (cellVerification) cellVerification.textContent = data.incident.verification;
  if (cellEscalation) cellEscalation.textContent = data.incident.escalation;
  if (cellDoor) cellDoor.textContent = data.incident.doorLock;

  // 4. Update Aegis CARE Intelligence Stepper
  data.stepper.forEach((st, idx) => {
    const titleEl = document.getElementById(`stepperTitle${idx + 1}`);
    const descEl = document.getElementById(`stepperDesc${idx + 1}`);
    const chipEl = document.getElementById(`stepperChip${idx + 1}`);

    if (titleEl) titleEl.textContent = st.title;
    if (descEl) descEl.textContent = st.desc;
    if (chipEl) {
      chipEl.className = `stepper-type-chip chip-${st.type}`;
      chipEl.textContent = st.type.toUpperCase();
    }
  });

  // Update Raw JSON in Collapsible Developer Accordion
  const devJson = document.getElementById("devJsonPayload");
  if (devJson) {
    devJson.textContent = JSON.stringify({
      incident_id: data.incident.id,
      timestamp: new Date().toISOString(),
      scenario: data.key,
      risk_level: data.incident.riskLevel,
      location: data.room,
      vitals_telemetry: data.vitals,
      voice_verification: data.incident.verification,
      cad_packet_summary: data.cadPacket
    }, null, 2);
  }

  // 5. Update Multimodal Sensor Cards
  const valHr = document.getElementById("sensorValWearable");
  const subHr = document.getElementById("sensorSubWearable");
  if (valHr) valHr.textContent = data.vitals.hr;
  if (subHr) subHr.textContent = data.vitals.hrSub;

  const badgeWearable = document.getElementById("sensorBadgeWearable");
  if (badgeWearable) {
    badgeWearable.className = `sensor-status-badge ${data.severity === "critical" ? "status-alert" : data.severity === "warning" ? "status-warning" : "status-ok"}`;
    badgeWearable.textContent = data.severity === "critical" ? "CRITICAL SURGE" : data.severity === "warning" ? "ELEVATED" : "NORMAL";
  }

  // 6. Update Floorplan & Room Tiles
  selectRoomTile(data.room, false);

  // 7. Update Echo Show Dialogue
  const dAlexa = document.getElementById("dialogAlexaText");
  const dSenior = document.getElementById("dialogSeniorText");
  const qSenior = document.getElementById("quoteSeniorVoice");

  if (dAlexa) dAlexa.innerHTML = data.dialog.alexa;
  if (dSenior) dSenior.innerHTML = data.dialog.senior;
  if (qSenior) qSenior.textContent = data.dialog.seniorQuote;

  // 8. Update Emergency Packet & CAD Summary
  const cadSummary = document.getElementById("cadSummaryBlock");
  if (cadSummary) {
    cadSummary.textContent = JSON.stringify(data.cadPacket, null, 2);
  }

  // 9. Update 3D Digital Twin if initialized
  if (main3DTwin) {
    main3DTwin.updateState(key);
  }

  showToast(`Switched scenario to <strong>${data.badgeText}</strong>`);
}

// ---------------------------------------------------------------------------
// INTERACTIVE ROOM SELECTION (Clicking Room switches live camera / 3D focus)
// ---------------------------------------------------------------------------
function selectRoomTile(roomName, notify = true) {
  const rooms = ["bathroom", "living", "kitchen", "bedroom"];

  rooms.forEach((r) => {
    const tile = document.getElementById(`tile${capitalize(r)}`);
    const tag = document.getElementById(`tag${capitalize(r)}`);

    if (tile) {
      tile.classList.toggle("is-selected", r === roomName);
      if (r === "bathroom" && currentScenario === "silent") {
        tile.classList.add("alert-active");
      } else if (r === "kitchen" && currentScenario === "responsive") {
        tile.classList.add("alert-active");
      } else {
        tile.classList.remove("alert-active");
      }
    }
    if (tag) {
      tag.style.display = (r === roomName) ? "inline-flex" : "none";
    }
  });

  // Update Camera Viewport Header & HUD
  const camTitle = document.getElementById("camHeaderTitle");
  const hudPill = document.getElementById("camHudPill");
  const hudTag = document.getElementById("hudDetectionTag");

  if (camTitle) camTitle.textContent = `Live Camera & Radar Feed: ${capitalize(roomName)}`;
  if (hudPill) {
    hudPill.textContent = `CAM-${roomName === "bathroom" ? "01" : roomName === "kitchen" ? "02" : "03"} ${roomName.toUpperCase()} • 1080p • CEILING RADAR`;
  }

  if (hudTag) {
    if (currentScenario === "silent" && roomName === "bathroom") {
      hudTag.style.display = "inline-flex";
      hudTag.textContent = "FALL DETECTED • CONF: 94%";
      hudTag.style.background = "rgba(220, 38, 38, 0.9)";
    } else if (currentScenario === "responsive" && roomName === "kitchen") {
      hudTag.style.display = "inline-flex";
      hudTag.textContent = "DISTRESS / SITTING (CONF: 89%)";
      hudTag.style.background = "rgba(245, 158, 11, 0.9)";
    } else {
      hudTag.style.display = "none";
    }
  }

  if (window.cameraSim) {
    const isRoomAlert = (currentScenario === "silent" && roomName === "bathroom") || (currentScenario === "responsive" && roomName === "kitchen");
    window.cameraSim.setRoomAndState(roomName, isRoomAlert ? (currentScenario === "silent" ? "critical" : "warning") : "safe");
  }

  if (main3DTwin) {
    main3DTwin.setRoomFocus(roomName);
  }

  if (notify) {
    showToast(`Switched Camera View to <strong>${capitalize(roomName)}</strong>`);
  }
}

function capitalize(s) {
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---------------------------------------------------------------------------
// INTERACTIVE VOICE UTTERANCE SIMULATOR
// ---------------------------------------------------------------------------
function userAnswer(choice) {
  if (choice === "ok") {
    switchScenario("false_alarm");
    showToast("Eleanor verbally replied: <em>\"I'm okay!\"</em> — Alert cleared.");
    if (window.voiceAudio) {
      window.voiceAudio.playAlexaChime();
      setTimeout(() => {
        window.voiceAudio.speak("I'm okay, Alexa! I just dropped my glasses.", "senior");
      }, 400);
    }
  } else if (choice === "help") {
    switchScenario("responsive");
    showToast("Eleanor verbally replied: <em>\"Help me!\"</em> — Caregiver connected.");
    if (window.voiceAudio) {
      window.voiceAudio.speak("Help me, Alexa! I slipped and hurt my wrist, I can't get up!", "senior");
    }
  } else if (choice === "timeout") {
    switchScenario("silent");
    showToast("20-second timeout elapsed — Boston EMS 911 CAD dispatched!");
    if (window.voiceAudio) {
      window.voiceAudio.playEmergencyTone();
      setTimeout(() => {
        window.voiceAudio.speak("No verbal response detected for twenty seconds. Initiating emergency dispatch.", "alexa");
      }, 600);
    }
  }
}

// ---------------------------------------------------------------------------
// STEP-BY-STEP STORY ANIMATION WALKTHROUGH
// ---------------------------------------------------------------------------
async function playStepByStepStory() {
  if (isPlayingAnimation) return;
  isPlayingAnimation = true;

  const btn = document.getElementById("btnPlayStory");
  if (btn) {
    btn.textContent = "Playing Story...";
    btn.style.opacity = "0.7";
  }

  // Step 1: Detect
  playChime("warning");
  showToast("<strong>Step 1:</strong> Ambient Camera/Radar detects sudden drop in Bathroom.");
  selectRoomTile("bathroom");
  await sleep(1800);

  // Step 2: Risk Evaluation
  playChime("warning");
  showToast("<strong>Step 2:</strong> Risk Engine fuses wet tile + tachycardia (138 BPM) -> HIGH RISK.");
  await sleep(1800);

  // Step 3: Alexa Voice Check-In
  playChime("info");
  showToast("<strong>Step 3:</strong> Echo Show checks in: <em>\"Eleanor, are you okay?\"</em>");
  if (window.voiceAudio) {
    window.voiceAudio.playAlexaChime();
    setTimeout(() => {
      window.voiceAudio.speak("Eleanor, this is Aegis. I noticed a fall in the bathroom. Are you okay?", "alexa");
    }, 400);
  }
  await sleep(3000);

  // Step 4: Dispatch & Unlock
  playChime("alert");
  showToast("<strong>Step 4:</strong> 20s Silence. Boston EMS 911 Dispatched & Front Door UNLOCKED.");
  switchScenario("silent");
  await sleep(2000);

  if (btn) {
    btn.textContent = "Play Story Walkthrough Animation";
    btn.style.opacity = "1";
  }
  isPlayingAnimation = false;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// DEVELOPER RAW JSON & ACCORDION
// ---------------------------------------------------------------------------
function toggleDevJson() {
  const panel = document.getElementById("devJsonPayload");
  const icon = document.getElementById("devJsonIcon");
  if (!panel) return;
  panel.classList.toggle("is-open");
  if (icon) {
    icon.style.transform = panel.classList.contains("is-open") ? "rotate(180deg)" : "rotate(0deg)";
  }
}

// ---------------------------------------------------------------------------
// EMERGENCY CONTEXT PACKET EXPORT & CLIPBOARD CONTROLS
// ---------------------------------------------------------------------------
function copyEmergencyPacket() {
  const data = SCENARIOS[currentScenario];
  const payload = JSON.stringify({
    service: "Aegis Ambient Care CAD Integration",
    version: "2.4.0",
    hackathon: "Amazon Developer Hackathon 2026",
    incident: data.incident,
    patient: {
      name: "Eleanor Vance",
      age: 79,
      residence: "Beacon Hill Unit 4B, Boston MA",
      medical_notes: "Mild osteoporosis, penicillin allergy, DNR on file",
      door_lock_pin: "8492"
    },
    sensor_evidence: {
      location: data.room,
      heart_rate: data.vitals.hr,
      post_fall_movement: data.incident.movement,
      voice_response: data.incident.verification
    },
    escalation_status: data.cadPacket
  }, null, 2);

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(payload).then(() => {
      showToast("Emergency Context Packet copied to clipboard!");
    }).catch(() => {
      showToast("Failed to copy automatically. Please select text manually.");
    });
  } else {
    showToast("Clipboard API not available in this environment.");
  }
}

function downloadEmergencyPacket() {
  const data = SCENARIOS[currentScenario];
  const textContent = `===============================================================
AEGIS AMBIENT CARE — EMERGENCY DISPATCH CONTEXT SUMMARY
Amazon Developer Hackathon 2026
===============================================================
Incident ID:       ${data.incident.id}
Timestamp:         ${data.incident.time}
Triage Severity:   ${data.incident.riskLevel}
Patient:           Eleanor Vance (Age 79)
Address:           Beacon Hill, Unit 4B, Boston MA
Smart Door Lock:   ${data.incident.doorLock} (PIN: 8492)

CLINICAL & SENSOR TELEMETRY:
- Room Location:   ${capitalize(data.room)}
- Heart Rate:      ${data.vitals.hr} (${data.vitals.hrSub})
- Body Ambulation: ${data.incident.movement}
- Voice Verification: ${data.incident.verification}

DISPATCH & ESCALATION:
- Action Status:   ${data.incident.escalation}
- Units Dispatched: ${data.cadPacket.units}
- Caregiver:       David Vance (Primary Guardian)

Allergies on File: Penicillin
Code Status:       DNR on file
===============================================================`;

  const blob = new Blob([textContent], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Aegis_CAD_Packet_${data.incident.id}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showToast("Downloaded clinical dispatch packet (.txt)");
}

// ---------------------------------------------------------------------------
// NOTIFICATIONS POPOVER
// ---------------------------------------------------------------------------
function toggleNotifications() {
  const popover = document.getElementById("notificationsPopover");
  if (!popover) return;
  popover.classList.toggle("is-open");
}

window.addEventListener("click", (e) => {
  const popover = document.getElementById("notificationsPopover");
  const bell = document.getElementById("btnNotifications");
  if (popover && bell && !popover.contains(e.target) && !bell.contains(e.target)) {
    popover.classList.remove("is-open");
  }
});

// ---------------------------------------------------------------------------
// USER SESSION MANAGEMENT
// ---------------------------------------------------------------------------
function initUserSession() {
  const sessionStr = localStorage.getItem("aegis_auth_user");
  let user = null;
  if (sessionStr) {
    try {
      user = JSON.parse(sessionStr);
    } catch (e) {}
  }

  if (!user) {
    user = {
      name: "David Vance (Son)",
      role: "Primary Guardian",
      email: "david.vance@example.com"
    };
    localStorage.setItem("aegis_auth_user", JSON.stringify(user));
  }

  const nameEl = document.getElementById("userName");
  const roleEl = document.getElementById("userRole");

  if (nameEl) nameEl.textContent = user.name || "David Vance (Son)";
  if (roleEl) roleEl.textContent = user.role || "Primary Guardian";
}

function logoutUser() {
  localStorage.removeItem("aegis_auth_user");
  window.location.href = "/login";
}

// ---------------------------------------------------------------------------
// MODALS (Video Demo & Operation Guide)
// ---------------------------------------------------------------------------
function openVideoDemoModal() {
  playChime("info");
  const modal = document.getElementById("videoDemoModal");
  if (modal) modal.classList.add("is-open");
  if (window.videoReel) {
    setTimeout(() => {
      window.videoReel.play();
    }, 150);
  }
}

function closeVideoDemoModal() {
  const modal = document.getElementById("videoDemoModal");
  if (modal) modal.classList.remove("is-open");
  if (window.videoReel) {
    window.videoReel.pause();
  }
}

function openVideoGuideModal() {
  playChime("info");
  const modal = document.getElementById("videoGuideModal");
  if (modal) modal.classList.add("is-open");
}

function closeVideoGuideModal() {
  const modal = document.getElementById("videoGuideModal");
  if (modal) modal.classList.remove("is-open");
}

// ---------------------------------------------------------------------------
// 3D DIGITAL TWIN APARTMENT MODEL (Three.js WebGL)
// ---------------------------------------------------------------------------
class Main3DDigitalTwin {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas || typeof THREE === "undefined") return;

    const w = this.canvas.parentElement.clientWidth || 600;
    const h = this.canvas.parentElement.clientHeight || 340;

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);
    this.scene.fog = new THREE.FogExp2(0x060913, 0.03);

    // Camera
    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    this.camera.position.set(0, 12, 16);
    this.targetLook = new THREE.Vector3(0, 1, 0);
    this.camera.lookAt(this.targetLook);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    // Lights
    const amb = new THREE.AmbientLight(0x223355, 1.4);
    this.scene.add(amb);

    this.dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    this.dirLight.position.set(10, 20, 10);
    this.scene.add(this.dirLight);

    this.statusLight = new THREE.PointLight(0xdc2626, 2, 20);
    this.statusLight.position.set(-5, 4, 0);
    this.scene.add(this.statusLight);

    // Build Model
    this.buildApartment();
    this.buildEleanor();
    this.setupOrbitControls();

    this.isAnimating = true;
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  buildApartment() {
    this.modelGroup = new THREE.Group();

    // Floor Grid
    const grid = new THREE.GridHelper(28, 28, 0x5eead4, 0x1e293b);
    this.modelGroup.add(grid);

    // Room Floors
    const roomMat = new THREE.MeshStandardMaterial({ color: 0x0d1527, roughness: 0.7 });
    const bathMat = new THREE.MeshStandardMaterial({ color: 0x0a2a38, roughness: 0.2, metalness: 0.3 });

    // Living Room (Center)
    const living = new THREE.Mesh(new THREE.BoxGeometry(8, 0.2, 8), roomMat);
    living.position.set(0, -0.1, 0);
    this.modelGroup.add(living);

    // Bathroom (Left)
    const bath = new THREE.Mesh(new THREE.BoxGeometry(6, 0.2, 6), bathMat);
    bath.position.set(-6, -0.1, 0);
    this.modelGroup.add(bath);

    // Kitchen (Right)
    const kitchen = new THREE.Mesh(new THREE.BoxGeometry(6, 0.2, 6), roomMat);
    kitchen.position.set(6, -0.1, 0);
    this.modelGroup.add(kitchen);

    // Walls
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      roughness: 0.1
    });

    const wall1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 6), wallMat);
    wall1.position.set(-3, 1.5, 0);
    this.modelGroup.add(wall1);

    const wall2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 6), wallMat);
    wall2.position.set(3, 1.5, 0);
    this.modelGroup.add(wall2);

    // Radar Pod
    const podGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.2, 32);
    const podMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.8 });
    const pod = new THREE.Mesh(podGeo, podMat);
    pod.position.set(0, 4.2, 0);
    this.modelGroup.add(pod);

    this.radarRing = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.8, 32),
      new THREE.MeshBasicMaterial({ color: 0x5eead4, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
    );
    this.radarRing.rotation.x = Math.PI / 2;
    this.radarRing.position.set(0, 4.0, 0);
    this.modelGroup.add(this.radarRing);

    this.scene.add(this.modelGroup);
  }

  buildEleanor() {
    this.eleanor = new THREE.Group();
    const clothesMat = new THREE.MeshStandardMaterial({ color: 0x0284c7 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfbd0b8 });

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 16), skinMat);
    head.position.y = 2.4;
    this.eleanor.add(head);

    // Torso
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.32, 1.1, 16), clothesMat);
    body.position.y = 1.6;
    this.eleanor.add(body);

    // Legs
    const legGeo = new THREE.CylinderGeometry(0.12, 0.1, 1.0, 12);
    const legMat = new THREE.MeshStandardMaterial({ color: 0x475569 });
    const leftLeg = new THREE.Mesh(legGeo, legMat);
    leftLeg.position.set(-0.2, 0.5, 0);
    this.eleanor.add(leftLeg);

    const rightLeg = new THREE.Mesh(legGeo, legMat);
    rightLeg.position.set(0.2, 0.5, 0);
    this.eleanor.add(rightLeg);

    this.eleanor.position.set(-5, 0.3, 0);
    this.eleanor.rotation.x = -Math.PI / 2; // Fallen on floor
    this.scene.add(this.eleanor);
  }

  setupOrbitControls() {
    let isDown = false;
    let prevX = 0, prevY = 0;

    this.canvas.addEventListener("mousedown", (e) => {
      isDown = true;
      prevX = e.clientX;
      prevY = e.clientY;
    });

    window.addEventListener("mouseup", () => (isDown = false));

    window.addEventListener("mousemove", (e) => {
      if (!isDown || !is3DModeActive) return;
      const dx = (e.clientX - prevX) * 0.008;
      const dy = (e.clientY - prevY) * 0.008;
      prevX = e.clientX;
      prevY = e.clientY;

      const radius = this.camera.position.length();
      let theta = Math.atan2(this.camera.position.x, this.camera.position.z) - dx;
      let phi = Math.acos(this.camera.position.y / radius) + dy;
      phi = Math.max(0.2, Math.min(Math.PI / 2 - 0.05, phi));

      this.camera.position.x = radius * Math.sin(phi) * Math.sin(theta);
      this.camera.position.y = radius * Math.cos(phi);
      this.camera.position.z = radius * Math.sin(phi) * Math.cos(theta);
      this.camera.lookAt(this.targetLook);
    });
  }

  setRoomFocus(room) {
    if (room === "bathroom") {
      this.targetLook.set(-5, 1, 0);
    } else if (room === "kitchen") {
      this.targetLook.set(5, 1, 0);
    } else {
      this.targetLook.set(0, 1, 0);
    }
  }

  updateState(scenarioKey) {
    if (scenarioKey === "silent") {
      this.eleanor.position.set(-5, 0.3, 0);
      this.eleanor.rotation.x = -Math.PI / 2;
      this.statusLight.color.setHex(0xdc2626);
      this.statusLight.position.set(-5, 3, 0);
      this.targetLook.set(-5, 1, 0);
    } else if (scenarioKey === "responsive") {
      this.eleanor.position.set(5, 0.6, 0);
      this.eleanor.rotation.x = -Math.PI / 4;
      this.statusLight.color.setHex(0xf59e0b);
      this.statusLight.position.set(5, 3, 0);
      this.targetLook.set(5, 1, 0);
    } else if (scenarioKey === "false_alarm") {
      this.eleanor.position.set(0, 0, 0);
      this.eleanor.rotation.x = 0;
      this.statusLight.color.setHex(0x10b981);
      this.statusLight.position.set(0, 3, 0);
      this.targetLook.set(0, 1, 0);
    }
  }

  animate() {
    if (!this.isAnimating) return;
    const t = performance.now() * 0.002;

    if (this.radarRing) {
      const scale = ((t * 1.5) % 4) + 0.5;
      this.radarRing.scale.set(scale, scale, 1);
      this.radarRing.material.opacity = Math.max(0, 0.7 - scale / 4.5);
    }

    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this.animate);
  }

  resize() {
    if (!this.renderer || !this.camera || !this.canvas) return;
    const w = this.canvas.parentElement.clientWidth;
    const h = this.canvas.parentElement.clientHeight || 340;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }
}

function toggleMain3DMode() {
  const cam2D = document.getElementById("cameraCanvas");
  const cam3D = document.getElementById("threeDCanvas");
  const btn = document.getElementById("btnToggle3DMode");

  is3DModeActive = !is3DModeActive;

  if (is3DModeActive) {
    if (cam2D) cam2D.style.display = "none";
    if (cam3D) cam3D.style.display = "block";
    if (btn) btn.innerHTML = "2D Camera View";

    if (!main3DTwin) {
      main3DTwin = new Main3DDigitalTwin("threeDCanvas");
    }
    if (main3DTwin) {
      main3DTwin.resize();
      main3DTwin.updateState(currentScenario);
    }
    showToast("3D Digital Twin Active: Click and drag to inspect in 360°");
  } else {
    if (cam2D) cam2D.style.display = "block";
    if (cam3D) cam3D.style.display = "none";
    if (btn) btn.innerHTML = "3D Digital Twin View";
    showToast("Switched back to 2D Camera View");
  }
}

// ---------------------------------------------------------------------------
// INITIALIZATION
// ---------------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  initUserSession();

  // Restore sidebar state
  if (localStorage.getItem("aegis_sidebar_collapsed") === "true") {
    const sidebar = document.getElementById("appSidebar");
    if (sidebar) sidebar.classList.add("is-collapsed");
  }

  // Set default scenario
  switchScenario("silent");

  console.log("Aegis Ambient Care — Production UI/UX System Initialized.");
});
