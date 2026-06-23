/* Volley Scout
   GitHub Pages / iPad-friendly volleyball rally tracker
   Version: functional MVP with advanced feature scaffolding
*/

const ROLES = [
  "Setter", "Setter 2", "Outside 1", "Outside 2", "Middle 1", "Middle 2",
  "Right Side 1", "Right Side 2", "Libero 1", "Libero 2",
  "Defensive Specialist", "Serving Specialist"
];

const ROLE_SHORT = {
  "Setter": "S",
  "Setter 2": "S2",
  "Outside 1": "OH1",
  "Outside 2": "OH2",
  "Middle 1": "MB1",
  "Middle 2": "MB2",
  "Right Side 1": "RS1",
  "Right Side 2": "RS2",
  "Libero 1": "L1",
  "Libero 2": "L2",
  "Defensive Specialist": "DS",
  "Serving Specialist": "SS"
};

const ATTACKER_ROLES = new Set(["Outside 1", "Outside 2", "Middle 1", "Middle 2", "Right Side 1", "Right Side 2"]);
const BACK_ROW_POS = new Set([1, 5, 6]);
const FRONT_ROW_POS = new Set([2, 3, 4]);

const emptyMatch = () => ({
  appName: "Volley Scout",
  createdAt: new Date().toISOString(),
  format: "best3",
  currentSet: 1,
  trackingMode: "quick",
  servingTeam: "home",
  rallyNumber: 1,
  scores: { home: 0, away: 0 },
  teams: {
    home: makeDefaultTeam("Home", "home"),
    away: makeDefaultTeam("Opponent", "away")
  },
  rallies: [],
  events: [],
  settings: {
    alignmentWarnings: true,
    autoRating: true,
    showSuggestions: true
  }
});

let match = emptyMatch();
let currentRally = null;
let currentStep = "idle";
let editFormationMode = false;
let drawing = null;
let actionHistory = [];
let selectedPasser = null;
let selectedSetter = null;
let selectedHitter = null;

function makeDefaultTeam(name, id) {
  const defaults = id === "home"
    ? [
      { number: "12", role: "Setter" },
      { number: "4", role: "Outside 1" },
      { number: "22", role: "Outside 2" },
      { number: "15", role: "Middle 1" },
      { number: "7", role: "Right Side 1" },
      { number: "9", role: "Libero 1" }
    ]
    : [
      { number: "8", role: "Setter" },
      { number: "2", role: "Outside 1" },
      { number: "5", role: "Outside 2" },
      { number: "10", role: "Middle 1" },
      { number: "14", role: "Right Side 1" },
      { number: "1", role: "Libero 1" }
    ];

  const lineup = id === "home"
    ? { 1: "12", 2: "7", 3: "15", 4: "4", 5: "9", 6: "22" }
    : { 1: "8", 2: "14", 3: "10", 4: "2", 5: "1", 6: "5" };

  return {
    id,
    name,
    system: "5-1",
    systemMode: "auto",
    roster: defaults,
    baseLineup: lineup,
    rotations: [],
    currentRotation: 1,
    receivePreset: "three",
    formations: { serve: {}, receive: {} },
    substitutions: [],
    liberoSettings: {
      liberoReplaces: "Middle 1",
      liberoCanServe: true
    },
    timeoutsUsed: 0
  };
}

function $(id) {
  return document.getElementById(id);
}

function cleanRole(role) {
  return String(role || "").replace(/\s+/g, "");
}

function getTeam(teamId) {
  return match.teams[teamId];
}

function detectSystem(team) {
  const setterCount = team.roster.filter(p => p.role === "Setter" || p.role === "Setter 2").length;
  const rightSideCount = team.roster.filter(p => p.role === "Right Side 1" || p.role === "Right Side 2").length;
  return (setterCount >= 2 || rightSideCount >= 2) ? "6-2" : "5-1";
}

function setSystemFromSelection(team, selectionValue) {
  team.systemMode = selectionValue || team.systemMode || "auto";
  team.system = team.systemMode === "auto" ? detectSystem(team) : team.systemMode;
}

function refreshSetupServingReceivingLabels() {
  const servingId = $("startingServer")?.value || match.servingTeam || "home";
  const receivingId = otherTeam(servingId);
  const homeName = $("homeName")?.value.trim() || match.teams.home.name || "Home";
  const awayName = $("awayName")?.value.trim() || match.teams.away.name || "Opponent";
  const names = { home: homeName, away: awayName };

  if ($("setupServingLabel")) $("setupServingLabel").textContent = names[servingId];
  if ($("setupReceivingLabel")) $("setupReceivingLabel").textContent = names[receivingId];
  if ($("servingLineupLabel")) $("servingLineupLabel").textContent = `${names[servingId]} serving lineup`;
  if ($("receivingLineupLabel")) $("receivingLineupLabel").textContent = `${names[receivingId]} receiving lineup`;
}

function syncServingReceivingLineupUI() {
  const servingId = $("startingServer")?.value || "home";
  const receivingId = otherTeam(servingId);

  const servingSource = $(`${servingId}Lineup`);
  const receivingSource = $(`${receivingId}Lineup`);
  const servingTarget = $("servingLineup");
  const receivingTarget = $("receivingLineup");

  if (!servingSource || !receivingSource || !servingTarget || !receivingTarget) return;

  servingTarget.innerHTML = servingSource.innerHTML;
  receivingTarget.innerHTML = receivingSource.innerHTML;

  // Mark copied selects as serving/receiving and preserve values.
  [...servingTarget.querySelectorAll(".lineup-select")].forEach(sel => sel.dataset.lineupOwner = servingId);
  [...receivingTarget.querySelectorAll(".lineup-select")].forEach(sel => sel.dataset.lineupOwner = receivingId);
  refreshSetupServingReceivingLabels();
}

function copyFlowLineupsBackToTeams() {
  const servingId = $("startingServer").value;
  const receivingId = otherTeam(servingId);
  getTeam(servingId).baseLineup = readLineup("servingLineup");
  getTeam(receivingId).baseLineup = readLineup("receivingLineup");
}

function getSystemSelectValueForTeam(teamId) {
  const servingId = $("startingServer").value;
  if (teamId === servingId) return $("servingSystem").value;
  return $("receivingSystem").value;
}

function setSystemSelectValueForTeam(teamId, value) {
  const servingId = $("startingServer").value;
  if (teamId === servingId) $("servingSystem").value = value || "auto";
  else $("receivingSystem").value = value || "auto";
}

function otherTeam(teamId) {
  return teamId === "home" ? "away" : "home";
}

function playerByNumber(team, number) {
  return team.roster.find(p => String(p.number) === String(number)) || { number: String(number), role: "Unknown" };
}

function getCurrentRotation(team) {
  return team.rotations[team.currentRotation - 1] || { rotationNumber: team.currentRotation, positions: { ...team.baseLineup } };
}

function getPlayerPosition(rotation, number) {
  for (const [pos, num] of Object.entries(rotation.positions)) {
    if (String(num) === String(number)) return Number(pos);
  }
  return null;
}

function isFrontRow(pos) {
  return FRONT_ROW_POS.has(Number(pos));
}

function isBackRow(pos) {
  return BACK_ROW_POS.has(Number(pos));
}

function isAttacker(player) {
  return ATTACKER_ROLES.has(player.role);
}

function generateRotations(baseLineup) {
  const rotations = [];
  let current = { ...baseLineup };

  for (let i = 1; i <= 6; i++) {
    rotations.push({
      rotationNumber: i,
      positions: { ...current }
    });

    current = {
      1: current[2],
      2: current[3],
      3: current[4],
      4: current[5],
      5: current[6],
      6: current[1]
    };
  }

  return rotations;
}

function rotateTeam(team) {
  team.currentRotation = team.currentRotation === 6 ? 1 : team.currentRotation + 1;
  match.events.push({
    type: "Rotation Change",
    rallyNumber: match.rallyNumber,
    set: match.currentSet,
    team: team.id,
    text: `${team.name} rotates to Rotation ${team.currentRotation}.`,
    timestamp: new Date().toISOString()
  });
}

function getServer(team) {
  const rotation = getCurrentRotation(team);
  return playerByNumber(team, rotation.positions[1]);
}

function getSetters(team) {
  return team.roster.filter(p => p.role === "Setter" || p.role === "Setter 2");
}

function getActiveSetter(team) {
  const rotation = getCurrentRotation(team);
  const setters = getSetters(team);

  if (team.system === "6-2" && setters.length > 1) {
    const backSetter = setters.find(s => isBackRow(getPlayerPosition(rotation, s.number)));
    if (backSetter) return backSetter;
  }

  return setters[0] || playerByNumber(team, rotation.positions[1]);
}

function getFrontRowPlayers(team) {
  const rotation = getCurrentRotation(team);
  return [2, 3, 4].map(pos => playerByNumber(team, rotation.positions[pos]));
}

function getAvailableHitters(team, passZone = "perfect") {
  let hitters = getFrontRowPlayers(team).filter(p => isAttacker(p));

  if (team.system === "5-1") {
    const setter = getActiveSetter(team);
    const setterPos = getPlayerPosition(getCurrentRotation(team), setter.number);
    if (isFrontRow(setterPos)) {
      hitters = hitters.filter(h => String(h.number) !== String(setter.number));
    }
  }

  if (passZone === "perfect") return hitters;
  if (passZone === "playable") return hitters.slice(0, Math.min(2, hitters.length));
  if (passZone === "poor") return hitters.slice(0, Math.min(1, hitters.length));
  return [];
}

function setterRow(team) {
  const setter = getActiveSetter(team);
  const pos = getPlayerPosition(getCurrentRotation(team), setter.number);
  return isFrontRow(pos) ? "Front Row" : "Back Row";
}

function calculatePassRating(passZone, availableHittersCount) {
  if (passZone === "error") return 0;
  if (passZone === "perfect" && availableHittersCount >= 3) return 3;
  if (passZone === "perfect" && availableHittersCount === 2) return 2;
  if (passZone === "playable" && availableHittersCount >= 2) return 2;
  return 1;
}

function passReason(rating, hitterCount) {
  if (rating === 3) return `Setter was on target with full offense available (${hitterCount} hitters).`;
  if (rating === 2) return `Setter could set the ball, but options were limited (${hitterCount} hitters).`;
  if (rating === 1) return "Ball stayed in play, but the offense was very limited.";
  return "Serve receive error, ace, or unplayable pass.";
}

function passZoneFromPoint(point, receivingTeamId) {
  // Simple geometry-based target grading.
  // Home receive target is near lower half/net area; away target is upper half/net area.
  const y = point.y;
  const x = point.x;
  const homeReceiving = receivingTeamId === "home";
  const idealY = homeReceiving ? 53 : 47;
  const dist = Math.hypot(x - 56, y - idealY);

  if (dist < 9) return "perfect";
  if (dist < 20) return "playable";
  if (dist < 36) return "poor";
  return "error";
}

function courtPointFromEvent(evt) {
  const rect = $("courtSurface").getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(100, ((evt.clientX - rect.left) / rect.width) * 100)),
    y: Math.max(0, Math.min(100, ((evt.clientY - rect.top) / rect.height) * 100))
  };
}

function pointToStyle(point) {
  return `left:${point.x}%; top:${point.y}%;`;
}

function zoneCenterForOfficialPosition(teamId, position, serving = false) {
  // Court coordinates. Home is bottom half; Away is top half.
  const home = teamId === "home";
  const yTop = home ? 56 : 7;
  const yBottom = home ? 82 : 32;

  const centers = {
    4: { x: 16.6, y: yTop },
    3: { x: 50, y: yTop },
    2: { x: 83.3, y: yTop },
    5: { x: 16.6, y: yBottom },
    6: { x: 50, y: yBottom },
    1: { x: 83.3, y: yBottom }
  };

  if (serving && Number(position) === 1) {
    return home ? { x: 83, y: 96 } : { x: 83, y: 4 };
  }
  return centers[position];
}

function presetReceiveLocations(team, presetName, rotationNumber) {
  // Volley Scout defaults to a clean 3-person receive.
  // Coaches can switch any rotation to 2-person or 4-person receive at setup or live.
  const rotation = team.rotations[rotationNumber - 1];
  const locations = {};
  const home = team.id === "home";

  const passerY = home ? 82 : 18;
  const secondY = home ? 68 : 32;
  const frontY = home ? 56 : 44;

  const roleByPos = pos => playerByNumber(team, rotation.positions[pos]);
  const players = [1,2,3,4,5,6].map(pos => ({ pos, player: roleByPos(pos) }));

  // Start everyone in legal rotation locations first.
  for (const item of players) {
    locations[item.player.number] = zoneCenterForOfficialPosition(team.id, item.pos, false);
  }

  // Preferred receive order: libero(s), outsides, DS/SS, right sides, middles, setters.
  const priority = playerItem => {
    const role = playerItem.player.role || "";
    if (role.includes("Libero")) return 1;
    if (role.includes("Outside")) return 2;
    if (role.includes("Defensive") || role.includes("Serving")) return 3;
    if (role.includes("Right Side")) return 4;
    if (role.includes("Middle")) return 5;
    if (role.includes("Setter")) return 6;
    return 7;
  };

  const receiveOrder = [...players].sort((a, b) => priority(a) - priority(b));
  const setter = players.find(x => x.player.role === "Setter" || x.player.role === "Setter 2");

  const shapes = {
    two: [
      { x: 30, y: passerY },
      { x: 70, y: passerY }
    ],
    three: [
      { x: 18, y: passerY },
      { x: 50, y: passerY },
      { x: 82, y: passerY }
    ],
    four: [
      { x: 15, y: passerY },
      { x: 38, y: passerY },
      { x: 62, y: passerY },
      { x: 85, y: passerY }
    ]
  };

  const shape = shapes[presetName] || shapes.three;
  receiveOrder.slice(0, shape.length).forEach((item, idx) => {
    locations[item.player.number] = shape[idx];
  });

  // If the setter is not one of the passers, place them near the target area.
  const passers = new Set(receiveOrder.slice(0, shape.length).map(item => String(item.player.number)));
  if (setter && !passers.has(String(setter.player.number))) {
    locations[setter.player.number] = { x: 65, y: frontY };
  }

  // Keep non-passers visible in realistic support/start spots.
  const nonPassers = players.filter(item => !passers.has(String(item.player.number)) && (!setter || String(item.player.number) !== String(setter.player.number)));
  const supportSpots = [
    { x: 25, y: secondY },
    { x: 50, y: secondY },
    { x: 78, y: secondY },
    { x: 50, y: frontY }
  ];
  nonPassers.forEach((item, idx) => {
    if (supportSpots[idx]) locations[item.player.number] = supportSpots[idx];
  });

  return locations;
}

function applyReceivePresetToCurrentReceivingTeam(presetName) {
  const receivingId = otherTeam(match.servingTeam);
  const receivingTeam = getTeam(receivingId);
  receivingTeam.receivePreset = presetName;
  receivingTeam.formations.receive[receivingTeam.currentRotation] = presetReceiveLocations(receivingTeam, presetName, receivingTeam.currentRotation);
  match.events.push({
    type: "Receive Shape Change",
    rallyNumber: match.rallyNumber,
    set: match.currentSet,
    team: receivingId,
    text: `${receivingTeam.name} changed to ${presetName === "two" ? "2-person" : presetName === "four" ? "4-person" : "3-person"} receive in Rotation ${receivingTeam.currentRotation}.`,
    timestamp: new Date().toISOString()
  });
  saveMatch();
  setPrompt(`${receivingTeam.name} is now in ${presetName === "two" ? "2-person" : presetName === "four" ? "4-person" : "3-person"} receive.`);
  renderAll();
}

function normalizeReceivePreset(team) {
  if (!["two", "three", "four"].includes(team.receivePreset)) {
    team.receivePreset = "three";
  }
}

function buildFormationsForTeamfunction buildFormationsForTeam(team) {
  normalizeReceivePreset(team);
  team.formations = { serve: {}, receive: {} };

  for (let r = 1; r <= 6; r++) {
    const rotation = team.rotations[r - 1];
    const serveLocs = {};
    for (let pos = 1; pos <= 6; pos++) {
      const num = rotation.positions[pos];
      serveLocs[num] = zoneCenterForOfficialPosition(team.id, pos, true);
    }
    team.formations.serve[r] = serveLocs;
    team.formations.receive[r] = presetReceiveLocations(team, team.receivePreset, r);
  }
}

function rebuildMatchFromSetup() {
  match.teams.home.name = $("homeName").value.trim() || "Home";
  match.teams.away.name = $("awayName").value.trim() || "Opponent";
  match.format = $("matchFormat").value;
  match.trackingMode = $("trackingMode").value;
  match.servingTeam = $("startingServer").value;
  match.teams.home.receivePreset = $("homePreset").value;
  match.teams.away.receivePreset = $("awayPreset").value;
  match.scores = { home: 0, away: 0 };
  match.currentSet = 1;
  match.rallyNumber = 1;
  match.rallies = [];
  match.events = [];

  match.teams.home.roster = readRoster("homeRoster");
  match.teams.away.roster = readRoster("awayRoster");
  copyFlowLineupsBackToTeams();

  for (const teamId of ["home", "away"]) {
    const team = getTeam(teamId);
    setSystemFromSelection(team, getSystemSelectValueForTeam(teamId));
    team.currentRotation = 1;
    team.rotations = generateRotations(team.baseLineup);
    buildFormationsForTeam(team);
  }

  match.events.push({
    type: "Set Start",
    set: match.currentSet,
    rallyNumber: match.rallyNumber,
    text: `Set ${match.currentSet} started. ${getTeam(match.servingTeam).name} serves first.`,
    timestamp: new Date().toISOString()
  });

  saveMatch();
  renderAll();
  switchTab("court");
  setPrompt("Match built. Tap Start Rally when ready.");
}

function readRoster(containerId) {
  return [...$(containerId).querySelectorAll(".roster-row")].map(row => ({
    number: row.querySelector(".player-number").value.trim(),
    role: row.querySelector(".player-role").value
  })).filter(p => p.number);
}

function readLineup(containerId) {
  const result = {};
  [...$(containerId).querySelectorAll(".lineup-select")].forEach(sel => {
    result[sel.dataset.position] = sel.value;
  });
  return result;
}

function setupRosterUI(teamId) {
  const team = getTeam(teamId);
  const container = $(`${teamId}Roster`);
  container.innerHTML = "";
  team.roster.forEach(player => addRosterRow(teamId, player.number, player.role));
}

function roleOptions(selected) {
  return ROLES.map(role => `<option value="${role}" ${role === selected ? "selected" : ""}>${role}</option>`).join("");
}

function addRosterRow(teamId, number = "", role = "Outside 1") {
  const container = $(`${teamId}Roster`);
  const row = document.createElement("div");
  row.className = "roster-row";
  row.innerHTML = `
    <label>#<input class="player-number" value="${escapeHtml(number)}" /></label>
    <label>Role<select class="player-role">${roleOptions(role)}</select></label>
    <button class="danger remove-row">×</button>
  `;
  row.querySelector(".remove-row").addEventListener("click", () => {
    row.remove();
    refreshLineupSelects();
  });
  row.querySelector(".player-number").addEventListener("input", refreshLineupSelects);
  row.querySelector(".player-role").addEventListener("change", refreshLineupSelects);
  container.appendChild(row);
}

function setupLineupUI(teamId) {
  const container = $(`${teamId}Lineup`);
  container.innerHTML = "";
  const labels = {
    1: "1. Back Right / Server",
    2: "2. Right Front",
    3: "3. Middle Front",
    4: "4. Left Front",
    5: "5. Back Left",
    6: "6. Middle Back"
  };
  for (let pos = 1; pos <= 6; pos++) {
    const row = document.createElement("div");
    row.className = "lineup-row";
    row.innerHTML = `
      <div><strong>${labels[pos]}</strong></div>
      <select class="lineup-select" data-position="${pos}"></select>
    `;
    container.appendChild(row);
  }
}

function refreshLineupSelects() {
  for (const teamId of ["home", "away"]) {
    const roster = readRoster(`${teamId}Roster`);
    const selects = [...$(`${teamId}Lineup`).querySelectorAll(".lineup-select")];
    const currentLineup = getTeam(teamId).baseLineup;
    selects.forEach(sel => {
      const pos = sel.dataset.position;
      const current = sel.value || currentLineup[pos];
      sel.innerHTML = roster.map(p => `<option value="${escapeHtml(p.number)}">${escapeHtml(p.number)} - ${escapeHtml(ROLE_SHORT[p.role] || p.role)}</option>`).join("");
      if (roster.some(p => String(p.number) === String(current))) sel.value = current;
    });
  }
  syncServingReceivingLineupUI();
}

function initSetupUI() {
  setupRosterUI("home");
  setupRosterUI("away");

  // Hidden team-specific lineup containers are created in memory so the serving/receiving flow
  // can swap which lineup is shown first based on who serves.
  for (const id of ["homeLineup", "awayLineup"]) {
    if (!$(id)) {
      const hidden = document.createElement("div");
      hidden.id = id;
      hidden.style.display = "none";
      document.body.appendChild(hidden);
    }
  }

  setupLineupUI("home");
  setupLineupUI("away");
  refreshLineupSelects();

  for (const teamId of ["home", "away"]) {
    const team = getTeam(teamId);
    Object.entries(team.baseLineup).forEach(([pos, num]) => {
      const sel = $(`${teamId}Lineup`).querySelector(`[data-position="${pos}"]`);
      if (sel) sel.value = num;
    });
  }

  $("homeName").value = match.teams.home.name;
  $("awayName").value = match.teams.away.name;
  $("homePreset").value = match.teams.home.receivePreset;
  $("awayPreset").value = match.teams.away.receivePreset;
  $("startingServer").value = match.servingTeam;
  $("matchFormat").value = match.format;
  $("trackingMode").value = match.trackingMode;

  setSystemSelectValueForTeam("home", match.teams.home.systemMode || "auto");
  setSystemSelectValueForTeam("away", match.teams.away.systemMode || "auto");
  syncServingReceivingLineupUI();
}

function renderCourt() {
  const playersLayer = $("playersLayer");
  playersLayer.innerHTML = "";
  clearLines();

  const servingTeamId = match.servingTeam;
  const receivingTeamId = otherTeam(servingTeamId);
  const servingTeam = getTeam(servingTeamId);
  const receivingTeam = getTeam(receivingTeamId);

  renderTeamPlayers(servingTeam, "serve");
  renderTeamPlayers(receivingTeam, "receive");

  if (currentRally) {
    drawRallyLines(currentRally);
  }

  highlightAvailableHitters();
  updateScoreboard();
}

function renderTeamPlayers(team, phase) {
  const rotation = getCurrentRotation(team);
  const positions = rotation.positions;
  const formation = team.formations[phase]?.[team.currentRotation] || {};
  const serverNum = phase === "serve" ? positions[1] : null;

  for (let pos = 1; pos <= 6; pos++) {
    const number = positions[pos];
    const player = playerByNumber(team, number);
    const location = formation[number] || zoneCenterForOfficialPosition(team.id, pos, phase === "serve");
    const div = document.createElement("div");
    div.className = `player ${team.id} ${cleanRole(player.role)} ${String(number) === String(serverNum) ? "server" : ""}`;
    div.dataset.team = team.id;
    div.dataset.number = number;
    div.dataset.position = pos;
    div.dataset.phase = phase;
    div.style = pointToStyle(location);
    div.innerHTML = `<span>#${escapeHtml(number)}<span class="role">${escapeHtml(ROLE_SHORT[player.role] || player.role)}</span></span>`;
    div.addEventListener("pointerdown", playerPointerDown);
    div.addEventListener("click", onPlayerTap);
    $("playersLayer").appendChild(div);
  }
}

function playerPointerDown(evt) {
  const el = evt.currentTarget;
  if (editFormationMode && el.dataset.phase === "receive") {
    startDraggingPlayer(evt, el);
    return;
  }

  if (["select-passer", "select-attack-end", "select-serve-target"].includes(currentStep)) {
    startDrawing(evt, el);
  }
}

function startDraggingPlayer(evt, el) {
  evt.preventDefault();
  el.setPointerCapture(evt.pointerId);
  const move = (e) => {
    const p = courtPointFromEvent(e);
    el.style.left = `${p.x}%`;
    el.style.top = `${p.y}%`;
  };
  const up = (e) => {
    const p = courtPointFromEvent(e);
    const team = getTeam(el.dataset.team);
    const num = el.dataset.number;
    if (!team.formations.receive[team.currentRotation]) team.formations.receive[team.currentRotation] = {};
    team.formations.receive[team.currentRotation][num] = p;
    el.releasePointerCapture(evt.pointerId);
    el.removeEventListener("pointermove", move);
    el.removeEventListener("pointerup", up);
  };
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
}

function startDrawing(evt, el) {
  if (!currentRally) return;
  evt.preventDefault();

  const from = courtPointFromEvent(evt);
  const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
  line.setAttribute("x1", `${from.x}%`);
  line.setAttribute("y1", `${from.y}%`);
  line.setAttribute("x2", `${from.x}%`);
  line.setAttribute("y2", `${from.y}%`);
  line.setAttribute("stroke", currentStep === "select-attack-end" ? "#ef4444" : "#2563eb");
  line.setAttribute("stroke-width", "4");
  line.setAttribute("marker-end", "url(#arrow)");
  $("lineLayer").appendChild(line);

  drawing = {
    from,
    line,
    fromTeam: el.dataset.team,
    fromNumber: el.dataset.number,
    type: currentStep === "select-attack-end" ? "attack" : "serve"
  };

  $("courtSurface").addEventListener("pointermove", pointerMoveDraw);
  $("courtSurface").addEventListener("pointerup", pointerUpDraw, { once: true });
}

function pointerMoveDraw(evt) {
  if (!drawing) return;
  const p = courtPointFromEvent(evt);
  drawing.line.setAttribute("x2", `${p.x}%`);
  drawing.line.setAttribute("y2", `${p.y}%`);
}

function pointerUpDraw(evt) {
  if (!drawing) return;
  const to = courtPointFromEvent(evt);
  drawing.line.remove();
  $("courtSurface").removeEventListener("pointermove", pointerMoveDraw);

  const target = findPlayerNearPoint(to);
  if (currentStep === "select-passer") {
    if (target && target.dataset.team === otherTeam(match.servingTeam)) {
      selectedPasser = {
        team: target.dataset.team,
        number: target.dataset.number,
        location: to
      };
      currentRally.serve = {
        server: drawing.fromNumber,
        serverTeam: drawing.fromTeam,
        targetPasser: target.dataset.number,
        start: drawing.from,
        end: to,
        serveType: null,
        serveZone: zoneFromPoint(to)
      };
      currentRally.pass = { passer: target.dataset.number };
      addTimeline(`Serve: ${getTeam(drawing.fromTeam).name} #${drawing.fromNumber} → #${target.dataset.number}`);
      pushHistory();
      if (match.trackingMode === "detailed") promptServeType();
      else setStep("select-pass-location");
    } else {
      setPrompt("Draw must end near a receiving player.");
    }
  } else if (currentStep === "select-attack-end") {
    currentRally.attack = currentRally.attack || {};
    currentRally.attack.end = to;
    currentRally.attack.landingZone = zoneFromPoint(to);
    addTimeline(`Attack location selected: Zone ${currentRally.attack.landingZone}`);
    pushHistory();
    promptAttackResult();
  }

  drawing = null;
  renderCourt();
}

function findPlayerNearPoint(point) {
  const players = [...document.querySelectorAll(".player")];
  let best = null;
  let bestDist = Infinity;
  for (const el of players) {
    const x = parseFloat(el.style.left);
    const y = parseFloat(el.style.top);
    const dist = Math.hypot(point.x - x, point.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = el;
    }
  }
  return bestDist <= 9 ? best : null;
}

function onPlayerTap(evt) {
  const el = evt.currentTarget;
  if (!currentRally) return;

  if (currentStep === "select-setter") {
    selectedSetter = { team: el.dataset.team, number: el.dataset.number };
    currentRally.set = {
      setter: el.dataset.number,
      setterTeam: el.dataset.team
    };
    addTimeline(`Setter: #${el.dataset.number}`);
    promptSetTarget();
    pushHistory();
    renderCourt();
  } else if (currentStep === "select-hitter") {
    selectedHitter = { team: el.dataset.team, number: el.dataset.number };
    currentRally.set.target = el.dataset.number;
    currentRally.attack = {
      hitter: el.dataset.number,
      hitterTeam: el.dataset.team,
      start: {
        x: parseFloat(el.style.left),
        y: parseFloat(el.style.top)
      }
    };
    addTimeline(`Set target: #${el.dataset.number}`);
    promptShotType();
    pushHistory();
    renderCourt();
  }
}

function startRally() {
  const servingTeam = getTeam(match.servingTeam);
  const receivingTeam = getTeam(otherTeam(match.servingTeam));
  const server = getServer(servingTeam);
  currentRally = {
    id: match.rallyNumber,
    set: match.currentSet,
    timestamp: new Date().toISOString(),
    servingTeam: match.servingTeam,
    receivingTeam: receivingTeam.id,
    rotations: {
      home: match.teams.home.currentRotation,
      away: match.teams.away.currentRotation
    },
    scoreboardBefore: { ...match.scores },
    timeline: []
  };
  actionHistory = [];
  addTimeline(`Rally ${match.rallyNumber} started. ${servingTeam.name} #${server.number} serving.`);
  setStep("select-passer");
  renderCourt();
}

function setStep(step) {
  currentStep = step;
  $("actionButtons").innerHTML = "";

  const servingTeam = getTeam(match.servingTeam);
  const receivingTeam = getTeam(otherTeam(match.servingTeam));
  const server = getServer(servingTeam);

  const prompts = {
    idle: "Start a rally.",
    "select-passer": `Draw from server #${server.number} to the passer.`,
    "select-pass-location": "Tap where the pass went.",
    "select-setter": "Tap the setter.",
    "select-hitter": "Tap who was set.",
    "select-attack-end": "Draw from the hitter to where the ball landed or was dug.",
    "select-rally-winner": "Select who won the rally."
  };
  setPrompt(prompts[step] || "Continue tracking.");
}

function setPrompt(text) {
  $("currentPrompt").textContent = text;
}

function promptServeType() {
  setPrompt("Select serve type.");
  setButtons(["Float", "Jump Float", "Topspin", "Standing Float", "Short Serve", "Deep Serve", "Aggressive Serve", "Easy Serve"], type => {
    currentRally.serve.serveType = type;
    addTimeline(`Serve type: ${type}`);
    setStep("select-pass-location");
    pushHistory();
  });
}

function promptPassZone(point) {
  const receivingTeamId = currentRally.receivingTeam;
  const receivingTeam = getTeam(receivingTeamId);
  let zone = passZoneFromPoint(point, receivingTeamId);

  if (!$("autoRating").checked) {
    setPrompt("Choose pass quality.");
    setButtons(["3 - Perfect", "2 - Playable", "1 - Poor", "0 - Error"], choice => {
      const rating = Number(choice[0]);
      zone = rating === 3 ? "perfect" : rating === 2 ? "playable" : rating === 1 ? "poor" : "error";
      savePass(point, zone, rating);
    });
  } else {
    const available = getAvailableHitters(receivingTeam, zone);
    const rating = calculatePassRating(zone, available.length);
    savePass(point, zone, rating);
  }
}

function savePass(point, zone, rating) {
  const receivingTeam = getTeam(currentRally.receivingTeam);
  const available = getAvailableHitters(receivingTeam, zone);
  currentRally.pass = {
    ...currentRally.pass,
    location: point,
    zone,
    rating,
    availableHitters: available.map(p => p.number),
    reason: passReason(rating, available.length)
  };
  addTimeline(`Pass: #${currentRally.pass.passer}, ${rating}-point pass. ${currentRally.pass.reason}`);
  pushHistory();

  if (rating === 0) {
    currentRally.outcome = {
      result: "Ace / Receive Error",
      endReason: "Ace",
      winner: currentRally.servingTeam
    };
    finishRally(currentRally.servingTeam, "Ace");
    return;
  }

  promptSetter();
  renderCourt();
}

function promptSetter() {
  const receivingTeam = getTeam(currentRally.receivingTeam);
  const activeSetter = getActiveSetter(receivingTeam);
  setPrompt(`Tap setter. Suggested setter: #${activeSetter.number}.`);
  setStep("select-setter");
}

function promptSetTarget() {
  const receivingTeam = getTeam(currentRally.receivingTeam);
  const options = getAvailableHitters(receivingTeam, currentRally.pass.zone);
  setPrompt("Select set type, then tap the hitter.");
  setButtons(["Outside", "Go", "Hut", "Middle Quick", "Slide", "Back One", "Right Side", "Bic", "Pipe", "D Ball", "Setter Dump", "Free Ball", "Emergency Set"], type => {
    currentRally.set.setType = type;
    addTimeline(`Set type: ${type}`);
    if (type === "Setter Dump") {
      selectedHitter = selectedSetter;
      currentRally.attack = {
        hitter: currentRally.set.setter,
        hitterTeam: currentRally.set.setterTeam,
        attackType: "Setter dump",
        shotType: "Setter Dump"
      };
      promptAttackResult();
    } else if (type === "Free Ball") {
      currentRally.attack = {
        hitter: currentRally.set.setter,
        hitterTeam: currentRally.set.setterTeam,
        attackType: "Free ball",
        shotType: "Free Ball"
      };
      promptAttackResult();
    } else {
      setStep("select-hitter");
      highlightAvailableHitters(options.map(p => p.number));
    }
    pushHistory();
    renderCourt();
  });
}

function promptShotType() {
  setPrompt("Select shot type, then draw attack line.");
  setButtons(["Hard-driven", "Line", "Cross", "Deep Cross", "Deep Corner", "Seam", "Sharp Cross", "Tip", "Roll Shot", "Tool", "Off-Speed", "Free Ball"], shot => {
    currentRally.attack.shotType = shot;
    currentRally.attack.attackType = ["Tip", "Roll Shot", "Free Ball"].includes(shot) ? shot : "Hard-driven";
    addTimeline(`Shot type: ${shot}`);
    setStep("select-attack-end");
    pushHistory();
  });
}

function promptAttackResult() {
  setPrompt("Select attack / touch result.");
  setButtons([
    "Kill", "Dug", "Blocked", "Block Touch", "Attack Error",
    "Tip Kill", "Tip Dug", "Roll Shot Kill", "Roll Shot Dug",
    "Free Ball", "Overpass", "Setter Dump Kill", "Setter Dump Dug",
    "Covered", "Continuation"
  ], result => {
    currentRally.attack = currentRally.attack || {};
    currentRally.attack.result = result;
    addTimeline(`Attack result: ${result}`);

    if (["Dug", "Block Touch", "Covered", "Continuation", "Tip Dug", "Roll Shot Dug", "Setter Dump Dug", "Free Ball"].includes(result)) {
      promptContinuation();
    } else {
      const winner = result.includes("Error") || result === "Blocked" ? otherTeam(currentRally.receivingTeam) : currentRally.receivingTeam;
      finishRally(winner, result);
    }
    pushHistory();
  });
}

function promptContinuation() {
  setPrompt("Rally continued. Choose next action or end rally.");
  setButtons(["Track Dig", "Track Block", "Track Cover", "Track Free Ball", "New Set/Attack", "End Rally"], choice => {
    if (!currentRally.extraActions) currentRally.extraActions = [];

    if (choice === "End Rally") {
      setStep("select-rally-winner");
      promptRallyWinner("Continuation");
      return;
    }

    if (choice === "New Set/Attack") {
      promptSetter();
      return;
    }

    const type = choice.replace("Track ", "");
    promptExtraAction(type);
  });
}

function promptExtraAction(type) {
  setPrompt(`${type}: select result.`);
  const options = type === "Dig"
    ? ["Good Dig", "Poor Dig", "Dig Error", "In-System Dig"]
    : type === "Block"
      ? ["Solo Block", "Assist Block", "Block Touch", "Block Error"]
      : type === "Cover"
        ? ["Covered", "Cover Error", "Continuation"]
        : ["Good Free Ball", "Free Ball Error", "Opponent Out of System"];

  setButtons(options, result => {
    currentRally.extraActions = currentRally.extraActions || [];
    currentRally.extraActions.push({ type, result, timestamp: new Date().toISOString() });
    addTimeline(`${type}: ${result}`);

    if (result.includes("Error")) {
      const loser = result.includes("Opponent") ? otherTeam(currentRally.receivingTeam) : currentRally.receivingTeam;
      finishRally(otherTeam(loser), result);
    } else {
      promptContinuation();
    }
    pushHistory();
  });
}

function promptRallyWinner(reason = "Manual") {
  const home = match.teams.home.name;
  const away = match.teams.away.name;
  setButtons([home, away], choice => {
    const winner = choice === home ? "home" : "away";
    finishRally(winner, reason);
  });
}

function finishRally(winnerTeamId, endReason) {
  currentRally.outcome = {
    ...(currentRally.outcome || {}),
    winner: winnerTeamId,
    pointScoredBy: winnerTeamId,
    endReason,
    nextServingTeam: winnerTeamId,
    rotationChanged: winnerTeamId !== currentRally.servingTeam
  };
  currentRally.scoreboardAfter = { ...match.scores };
  currentRally.scoreboardAfter[winnerTeamId]++;

  match.scores[winnerTeamId]++;
  addTimeline(`Point: ${getTeam(winnerTeamId).name}. Reason: ${endReason}.`);

  match.rallies.push(JSON.parse(JSON.stringify(currentRally)));

  if (winnerTeamId !== match.servingTeam) {
    rotateTeam(getTeam(winnerTeamId));
    match.servingTeam = winnerTeamId;
  }

  match.rallyNumber++;
  selectedPasser = selectedSetter = selectedHitter = null;
  setStep("idle");
  setPrompt("Rally saved. Tap Start Rally for the next rally.");
  saveMatch();
  renderAll();
}

function setButtons(labels, handler) {
  const container = $("actionButtons");
  container.innerHTML = "";
  labels.forEach(label => {
    const btn = document.createElement("button");
    btn.className = "secondary";
    btn.textContent = label;
    btn.addEventListener("click", () => handler(label));
    container.appendChild(btn);
  });
}

function addTimeline(text) {
  if (!currentRally) return;
  currentRally.timeline.push(text);
}

function pushHistory() {
  actionHistory.push(JSON.stringify(currentRally));
}

function undoLastAction() {
  if (!currentRally || actionHistory.length <= 1) {
    setPrompt("Nothing to undo.");
    return;
  }
  actionHistory.pop();
  currentRally = JSON.parse(actionHistory[actionHistory.length - 1]);
  setPrompt("Last action undone.");
  renderCourt();
}

$("courtSurface").addEventListener("click", evt => {
  if (!currentRally) return;
  if (evt.target.closest(".player")) return;

  const point = courtPointFromEvent(evt);

  if (currentStep === "select-pass-location") {
    promptPassZone(point);
  }
});

function drawRallyLines(rally) {
  if (!rally) return;
  if (rally.serve?.start && rally.serve?.end) {
    drawLine(rally.serve.start, rally.serve.end, "#2563eb");
  }
  if (rally.pass?.location && selectedPasser) {
    drawDot(rally.pass.location, "#22c55e");
  }
  if (rally.attack?.start && rally.attack?.end) {
    drawLine(rally.attack.start, rally.attack.end, "#ef4444");
  }
}

function clearLines() {
  const svg = $("lineLayer");
  svg.innerHTML = `
    <defs>
      <marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto" markerUnits="strokeWidth">
        <path d="M0,0 L0,6 L9,3 z" fill="currentColor"></path>
      </marker>
    </defs>
  `;
}

function drawLine(start, end, color) {
  const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
  line.setAttribute("x1", `${start.x}%`);
  line.setAttribute("y1", `${start.y}%`);
  line.setAttribute("x2", `${end.x}%`);
  line.setAttribute("y2", `${end.y}%`);
  line.setAttribute("stroke", color);
  line.setAttribute("stroke-width", "4");
  line.setAttribute("marker-end", "url(#arrow)");
  $("lineLayer").appendChild(line);
}

function drawDot(point, color) {
  const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  c.setAttribute("cx", `${point.x}%`);
  c.setAttribute("cy", `${point.y}%`);
  c.setAttribute("r", "6");
  c.setAttribute("fill", color);
  c.setAttribute("stroke", "white");
  c.setAttribute("stroke-width", "2");
  $("lineLayer").appendChild(c);
}

function zoneFromPoint(point) {
  const top = point.y < 50;
  const xZone = point.x < 33.3 ? "left" : point.x < 66.6 ? "middle" : "right";
  const yFront = top ? point.y > 25 : point.y < 75;
  if (top) {
    if (yFront && xZone === "left") return 4;
    if (yFront && xZone === "middle") return 3;
    if (yFront && xZone === "right") return 2;
    if (!yFront && xZone === "left") return 5;
    if (!yFront && xZone === "middle") return 6;
    return 1;
  }
  if (yFront && xZone === "left") return 4;
  if (yFront && xZone === "middle") return 3;
  if (yFront && xZone === "right") return 2;
  if (!yFront && xZone === "left") return 5;
  if (!yFront && xZone === "middle") return 6;
  return 1;
}

function updateScoreboard() {
  $("scoreHomeName").textContent = match.teams.home.name;
  $("scoreAwayName").textContent = match.teams.away.name;
  $("homeScore").textContent = match.scores.home;
  $("awayScore").textContent = match.scores.away;
  $("currentSet").textContent = match.currentSet;

  const serving = getTeam(match.servingTeam);
  const receiving = getTeam(otherTeam(match.servingTeam));
  const server = getServer(serving);
  $("serveInfo").textContent = `Serving: ${serving.name} #${server.number}`;
  $("rotationInfo").textContent = `${serving.name} R${serving.currentRotation} serving | ${receiving.name} R${receiving.currentRotation} receiving`;
}

function highlightAvailableHitters(numbers = null) {
  document.querySelectorAll(".player").forEach(el => el.classList.remove("available"));
  if (!currentRally || !currentRally.pass) return;
  const nums = numbers || currentRally.pass.availableHitters || [];
  document.querySelectorAll(".player").forEach(el => {
    if (nums.map(String).includes(String(el.dataset.number)) && el.dataset.team === currentRally.receivingTeam) {
      el.classList.add("available");
    }
  });
}

function renderRotations() {
  const container = $("rotationCards");
  container.innerHTML = "";

  for (const teamId of ["home", "away"]) {
    const team = getTeam(teamId);
    const title = document.createElement("div");
    title.className = "rotation-card";
    title.innerHTML = `<h3>${escapeHtml(team.name)} — ${escapeHtml(team.system)}</h3><p>Current Rotation: ${team.currentRotation}</p><p class="hint">System mode: ${escapeHtml(team.systemMode || "auto")}</p>`;
    container.appendChild(title);

    team.rotations.forEach(rot => {
      const active = rot.rotationNumber === team.currentRotation;
      const setter = getActiveSetterForRotation(team, rot);
      const setterPos = setter ? getPlayerPosition(rot, setter.number) : null;
      const front = [4,3,2].map(pos => playerByNumber(team, rot.positions[pos]));
      const back = [5,6,1].map(pos => playerByNumber(team, rot.positions[pos]));
      const hitters = [2,3,4].map(pos => playerByNumber(team, rot.positions[pos])).filter(isAttacker);
      const stats = rotationStats(teamId, rot.rotationNumber);

      const card = document.createElement("div");
      card.className = "rotation-card";
      card.innerHTML = `
        <h3>${active ? "▶ " : ""}${escapeHtml(team.name)} Rotation ${rot.rotationNumber}</h3>
        <div class="mini-court">
          <div>P4<br>#${front[0].number}</div><div>P3<br>#${front[1].number}</div><div>P2<br>#${front[2].number}</div>
          <div>P5<br>#${back[0].number}</div><div>P6<br>#${back[1].number}</div><div>P1<br>#${back[2].number}</div>
        </div>
        <p><strong>Setter:</strong> #${setter ? setter.number : "-"} ${setterPos ? (isFrontRow(setterPos) ? "Front Row" : "Back Row") : ""}</p>
        <p><strong>Front-row attackers:</strong> ${hitters.map(h => `#${h.number}`).join(", ") || "None"}</p>
        <p><strong>Pass Avg:</strong> ${fmt(stats.passAvg)} | <strong>Side-Out:</strong> ${fmtPct(stats.sideoutPct)}</p>
        <p><strong>Most Used Hitter:</strong> ${stats.mostUsedHitter || "-"}</p>
        <p><strong>Best Scoring Shot:</strong> ${stats.bestShot || "-"}</p>
        <button class="secondary" data-sub="${teamId}:${rot.rotationNumber}">Substitution</button>
      `;
      container.appendChild(card);
    });
  }

  container.querySelectorAll("[data-sub]").forEach(btn => {
    btn.addEventListener("click", () => {
      const [teamId, rotation] = btn.dataset.sub.split(":");
      openSubstitutionModal(teamId, Number(rotation));
    });
  });
}

function getActiveSetterForRotation(team, rotation) {
  const setters = getSetters(team);
  if (team.system === "6-2" && setters.length > 1) {
    const backSetter = setters.find(s => isBackRow(getPlayerPosition(rotation, s.number)));
    if (backSetter) return backSetter;
  }
  return setters[0] || null;
}

function getStats() {
  const stats = {
    passing: {},
    hitting: {},
    serving: {},
    rotations: {},
    setter: {},
    defense: {},
    scouting: {}
  };

  for (const rally of match.rallies) {
    const recv = rally.receivingTeam;
    const rotation = rally.rotations?.[recv];
    const passer = rally.pass?.passer;
    const rating = rally.pass?.rating;
    if (passer && rating !== undefined) {
      const key = `${recv}:${passer}`;
      initPassing(stats.passing, key, recv, passer);
      stats.passing[key].attempts++;
      stats.passing[key].total += rating;
      stats.passing[key].ratings[rating]++;

      const rkey = `${recv}:R${rotation}:#${passer}`;
      initPassing(stats.passing, rkey, recv, passer, rotation);
      stats.passing[rkey].attempts++;
      stats.passing[rkey].total += rating;
      stats.passing[rkey].ratings[rating]++;
    }

    const hitter = rally.attack?.hitter;
    if (hitter) {
      const hkey = `${rally.attack.hitterTeam || recv}:${hitter}`;
      initHitting(stats.hitting, hkey, rally.attack.hitterTeam || recv, hitter);
      stats.hitting[hkey].attempts++;
      const result = rally.attack.result || "";
      if (result.includes("Kill")) stats.hitting[hkey].kills++;
      if (result.includes("Error")) stats.hitting[hkey].errors++;
      if (result.includes("Dug")) stats.hitting[hkey].dug++;
      if (result.includes("Blocked")) stats.hitting[hkey].blocked++;
      const shot = rally.attack.shotType || result || "Unknown";
      stats.hitting[hkey].shots[shot] = (stats.hitting[hkey].shots[shot] || 0) + 1;
      if (result.includes("Kill")) stats.hitting[hkey].scoringShots[shot] = (stats.hitting[hkey].scoringShots[shot] || 0) + 1;
    }
  }

  return stats;
}

function initPassing(obj, key, team, passer, rotation = null) {
  if (!obj[key]) obj[key] = { team, passer, rotation, attempts: 0, total: 0, ratings: { 0:0, 1:0, 2:0, 3:0 } };
}

function initHitting(obj, key, team, hitter) {
  if (!obj[key]) obj[key] = { team, hitter, attempts: 0, kills: 0, errors: 0, dug: 0, blocked: 0, shots: {}, scoringShots: {} };
}

function rotationStats(teamId, rotationNumber) {
  const rallies = match.rallies.filter(r => r.rotations?.[teamId] === rotationNumber);
  const receiveRallies = rallies.filter(r => r.receivingTeam === teamId);
  const passRatings = receiveRallies.map(r => r.pass?.rating).filter(x => x !== undefined);
  const passAvg = passRatings.length ? sum(passRatings) / passRatings.length : null;
  const sideouts = receiveRallies.filter(r => r.outcome?.winner === teamId).length;
  const sideoutPct = receiveRallies.length ? sideouts / receiveRallies.length : null;

  const hitterCounts = {};
  const shotWins = {};
  for (const r of rallies) {
    if (r.attack?.hitterTeam === teamId || r.receivingTeam === teamId) {
      if (r.attack?.hitter) hitterCounts[`#${r.attack.hitter}`] = (hitterCounts[`#${r.attack.hitter}`] || 0) + 1;
      if (r.outcome?.winner === teamId && r.attack?.shotType) {
        shotWins[r.attack.shotType] = (shotWins[r.attack.shotType] || 0) + 1;
      }
    }
  }

  return {
    passAvg,
    sideoutPct,
    mostUsedHitter: topKey(hitterCounts),
    bestShot: topKey(shotWins)
  };
}

function renderStats() {
  const stats = getStats();
  let html = "";

  html += `<h3>Passing</h3>${passingTable(stats.passing)}`;
  html += `<h3>Hitting</h3>${hittingTable(stats.hitting)}`;
  html += `<h3>Rotations</h3>${rotationTable()}`;
  html += `<h3>Setter Distribution</h3>${setterDistributionTable()}`;
  html += `<h3>Defensive / Extra Actions</h3>${extraActionsTable()}`;

  $("statsContent").innerHTML = html;
  renderLiveSnapshot();
}

function passingTable(passing) {
  const rows = Object.values(passing).filter(p => p.rotation === null).map(p => `
    <tr>
      <td>${escapeHtml(getTeam(p.team).name)}</td>
      <td>#${escapeHtml(p.passer)}</td>
      <td>${p.attempts}</td>
      <td>${fmt(p.total / p.attempts)}</td>
      <td>${fmtPct(p.ratings[3] / p.attempts)}</td>
      <td>${fmtPct(p.ratings[0] / p.attempts)}</td>
    </tr>
  `).join("");
  return `<div class="table-wrap"><table><thead><tr><th>Team</th><th>Passer</th><th>Attempts</th><th>Avg</th><th>3-Pass %</th><th>0-Pass %</th></tr></thead><tbody>${rows || emptyRow(6)}</tbody></table></div>`;
}

function hittingTable(hitting) {
  const rows = Object.values(hitting).map(h => {
    const eff = h.attempts ? (h.kills - h.errors) / h.attempts : 0;
    return `
      <tr>
        <td>${escapeHtml(getTeam(h.team).name)}</td>
        <td>#${escapeHtml(h.hitter)}</td>
        <td>${h.attempts}</td>
        <td>${h.kills}</td>
        <td>${h.errors}</td>
        <td>${fmt(eff)}</td>
        <td>${escapeHtml(topKey(h.scoringShots) || "-")}</td>
      </tr>
    `;
  }).join("");
  return `<div class="table-wrap"><table><thead><tr><th>Team</th><th>Hitter</th><th>Att</th><th>K</th><th>E</th><th>Eff</th><th>Best Shot</th></tr></thead><tbody>${rows || emptyRow(7)}</tbody></table></div>`;
}

function rotationTable() {
  let rows = "";
  for (const teamId of ["home", "away"]) {
    for (let r = 1; r <= 6; r++) {
      const s = rotationStats(teamId, r);
      rows += `<tr><td>${escapeHtml(getTeam(teamId).name)}</td><td>R${r}</td><td>${fmt(s.passAvg)}</td><td>${fmtPct(s.sideoutPct)}</td><td>${escapeHtml(s.mostUsedHitter || "-")}</td><td>${escapeHtml(s.bestShot || "-")}</td></tr>`;
    }
  }
  return `<div class="table-wrap"><table><thead><tr><th>Team</th><th>Rotation</th><th>Pass Avg</th><th>Side-Out %</th><th>Most Used Hitter</th><th>Best Shot</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function setterDistributionTable() {
  const counts = {};
  for (const r of match.rallies) {
    if (r.set?.setter && r.set?.target) {
      const key = `${r.set.setter} → ${r.set.target}`;
      counts[key] = (counts[key] || 0) + 1;
    }
  }
  const rows = Object.entries(counts).sort((a,b) => b[1]-a[1]).map(([k,v]) => `<tr><td>${escapeHtml(k)}</td><td>${v}</td></tr>`).join("");
  return `<div class="table-wrap"><table><thead><tr><th>Set Pattern</th><th>Count</th></tr></thead><tbody>${rows || emptyRow(2)}</tbody></table></div>`;
}

function extraActionsTable() {
  const counts = {};
  for (const r of match.rallies) {
    for (const a of r.extraActions || []) {
      const key = `${a.type}: ${a.result}`;
      counts[key] = (counts[key] || 0) + 1;
    }
  }
  const rows = Object.entries(counts).map(([k,v]) => `<tr><td>${escapeHtml(k)}</td><td>${v}</td></tr>`).join("");
  return `<div class="table-wrap"><table><thead><tr><th>Action</th><th>Count</th></tr></thead><tbody>${rows || emptyRow(2)}</tbody></table></div>`;
}

function renderScouting() {
  const opponentId = "away";
  const serveTargets = {};
  const attackShots = {};
  const usedHitters = {};

  for (const r of match.rallies) {
    if (r.servingTeam === opponentId && r.serve?.serveZone) {
      serveTargets[`Zone ${r.serve.serveZone}`] = (serveTargets[`Zone ${r.serve.serveZone}`] || 0) + 1;
    }
    if ((r.attack?.hitterTeam === opponentId || r.receivingTeam === opponentId) && r.attack) {
      if (r.attack.hitter) usedHitters[`#${r.attack.hitter}`] = (usedHitters[`#${r.attack.hitter}`] || 0) + 1;
      if (r.attack.shotType) attackShots[r.attack.shotType] = (attackShots[r.attack.shotType] || 0) + 1;
    }
  }

  $("scoutingContent").innerHTML = `
    <h3>${escapeHtml(match.teams.away.name)} Tendencies</h3>
    <p><strong>Most common serve zone:</strong> ${escapeHtml(topKey(serveTargets) || "-")}</p>
    <p><strong>Most used hitter:</strong> ${escapeHtml(topKey(usedHitters) || "-")}</p>
    <p><strong>Most common shot:</strong> ${escapeHtml(topKey(attackShots) || "-")}</p>
    <h3>Timeout Suggestion</h3>
    <div class="summary-box">${timeoutSuggestion()}</div>
  `;
}

function timeoutSuggestion() {
  if (!match.rallies.length) return "Not enough rally data yet.";
  const receivingId = otherTeam(match.servingTeam);
  const rot = getTeam(receivingId).currentRotation;
  const s = rotationStats(receivingId, rot);
  const team = getTeam(receivingId).name;
  const parts = [`${team} is currently in Rotation ${rot}.`];
  if (s.passAvg !== null) parts.push(`Pass average in this rotation is ${fmt(s.passAvg)}.`);
  if (s.mostUsedHitter) parts.push(`Most used hitter: ${s.mostUsedHitter}.`);
  if (s.bestShot) parts.push(`Best scoring shot: ${s.bestShot}.`);
  if (s.passAvg !== null && s.passAvg < 2) parts.push("Suggested adjustment: protect the weakest passer or move the libero into a larger passing lane.");
  else parts.push("Suggested adjustment: stay aggressive and keep using the best scoring pattern.");
  return parts.join(" ");
}

function renderLog() {
  const entries = [];
  for (const event of match.events) {
    entries.push(`<div class="log-entry"><strong>${escapeHtml(event.type)}</strong><br>${escapeHtml(event.text || "")}</div>`);
  }
  for (const r of match.rallies) {
    entries.push(`
      <div class="log-entry">
        <strong>Rally #${r.id} — Set ${r.set}</strong><br>
        ${escapeHtml(r.timeline.join(" | "))}
      </div>
    `);
  }
  $("matchLog").innerHTML = entries.reverse().join("") || "No events yet.";
}

function renderLastRally() {
  const r = match.rallies[match.rallies.length - 1];
  if (!r) {
    $("lastRallySummary").textContent = "No rally saved yet.";
    return;
  }
  $("lastRallySummary").innerHTML = `
    <strong>Rally #${r.id}</strong><br>
    ${escapeHtml(r.timeline.join("<br>")).replaceAll("&lt;br&gt;", "<br>")}
    <hr>
    <strong>Winner:</strong> ${escapeHtml(getTeam(r.outcome.winner).name)}<br>
    <strong>Score:</strong> ${escapeHtml(match.teams.home.name)} ${match.scores.home}, ${escapeHtml(match.teams.away.name)} ${match.scores.away}
  `;
}

function renderLiveSnapshot() {
  const homePass = teamPassAverage("home");
  const awayPass = teamPassAverage("away");
  $("liveStats").innerHTML = `
    <strong>${escapeHtml(match.teams.home.name)} Pass Avg:</strong> ${fmt(homePass)}<br>
    <strong>${escapeHtml(match.teams.away.name)} Pass Avg:</strong> ${fmt(awayPass)}<br>
    <strong>Total Rallies:</strong> ${match.rallies.length}<br>
    <strong>Suggestion:</strong> ${escapeHtml(timeoutSuggestion())}
  `;
}

function teamPassAverage(teamId) {
  const vals = match.rallies.filter(r => r.receivingTeam === teamId).map(r => r.pass?.rating).filter(x => x !== undefined);
  return vals.length ? sum(vals) / vals.length : null;
}

function renderHeatMap() {
  const filter = $("heatFilter").value;
  const court = $("heatCourt");
  court.innerHTML = "";
  for (const r of match.rallies) {
    const points = [];
    if ((filter === "all" || filter === "serve") && r.serve?.end) points.push(r.serve.end);
    if ((filter === "all" || filter === "pass") && r.pass?.location) points.push(r.pass.location);
    if ((filter === "all" || filter === "attack") && r.attack?.end) points.push(r.attack.end);
    for (const p of points) {
      const dot = document.createElement("div");
      dot.className = "heat-point";
      dot.style.left = `${p.x}%`;
      dot.style.top = `${p.y}%`;
      court.appendChild(dot);
    }
  }
}

function renderAll() {
  updateScoreboard();
  renderCourt();
  renderRotations();
  renderStats();
  renderScouting();
  renderLog();
  renderLastRally();
  renderHeatMap();
  checkAlignmentWarnings();
}

function checkAlignmentWarnings() {
  if (!$("alignmentWarnings").checked) return;
  // Basic placeholder: warns if receive formation has unusually close players.
  for (const teamId of ["home", "away"]) {
    const team = getTeam(teamId);
    const locs = team.formations.receive?.[team.currentRotation] || {};
    const nums = Object.keys(locs);
    for (let i = 0; i < nums.length; i++) {
      for (let j = i + 1; j < nums.length; j++) {
        const d = Math.hypot(locs[nums[i]].x - locs[nums[j]].x, locs[nums[i]].y - locs[nums[j]].y);
        if (d < 7) {
          setPrompt(`Warning: #${nums[i]} and #${nums[j]} may be overlapping visually.`);
          return;
        }
      }
    }
  }
}

function openSubstitutionModal(teamId = match.servingTeam, rotationNumber = getTeam(teamId).currentRotation) {
  const team = getTeam(teamId);
  const options = team.roster.map(p => `<option value="${escapeHtml(p.number)}">#${escapeHtml(p.number)} - ${escapeHtml(p.role)}</option>`).join("");
  $("modalBody").innerHTML = `
    <h2>Substitution — ${escapeHtml(team.name)} Rotation ${rotationNumber}</h2>
    <label>Player Coming Out<select id="subOut">${options}</select></label>
    <label>Player Going In<input id="subIn" placeholder="New player number" /></label>
    <label>Subbed-In Player Position / Role<select id="subRole">${roleOptions("Right Side 1")}</select></label>
    <label>Official Court Position For This Sub
      <select id="subCourtPosition">
        <option value="same">Same position as player coming out</option>
        <option value="1">P1 - Back Right / Server</option>
        <option value="2">P2 - Right Front</option>
        <option value="3">P3 - Middle Front</option>
        <option value="4">P4 - Left Front</option>
        <option value="5">P5 - Back Left</option>
        <option value="6">P6 - Middle Back</option>
      </select>
    </label>
    <div class="sub-preview">
      <strong>System note:</strong> If this gives the team two setters or two right sides, Auto Detect will switch the team to a 6-2.
    </div>
    <button id="confirmSub" class="primary">Apply Substitution</button>
  `;
  showModal();
  $("confirmSub").addEventListener("click", () => {
    const outNum = $("subOut").value;
    const inNum = $("subIn").value.trim();
    const role = $("subRole").value;
    const selectedCourtPosition = $("subCourtPosition").value;
    if (!inNum) return;

    const rotation = team.rotations[rotationNumber - 1] || getCurrentRotation(team);
    let targetPosition = selectedCourtPosition === "same" ? getPlayerPosition(rotation, outNum) : Number(selectedCourtPosition);

    // Remove player coming out from active roster and add/update incoming player.
    team.roster = team.roster.filter(p => String(p.number) !== String(outNum));
    const existingIncoming = team.roster.find(p => String(p.number) === String(inNum));
    if (existingIncoming) existingIncoming.role = role;
    else team.roster.push({ number: inNum, role });

    // Replace in all future generated rotations if same-position substitution.
    if (selectedCourtPosition === "same") {
      for (const rot of team.rotations) {
        for (const pos of Object.keys(rot.positions)) {
          if (String(rot.positions[pos]) === String(outNum)) rot.positions[pos] = inNum;
        }
      }
      for (const pos of Object.keys(team.baseLineup)) {
        if (String(team.baseLineup[pos]) === String(outNum)) team.baseLineup[pos] = inNum;
      }
    } else {
      // Place the incoming player into a specific official position in the selected/current rotation.
      // The displaced player in that position is removed from the current generated rotation.
      if (targetPosition) {
        rotation.positions[targetPosition] = inNum;
      }
    }

    setSystemFromSelection(team, team.systemMode || "auto");

    team.substitutions.push({ rotationNumber, playerOut: outNum, playerIn: inNum, role, courtPosition: targetPosition, rallyNumber: match.rallyNumber, set: match.currentSet, resultingSystem: team.system });
    match.events.push({ type: "Substitution", rallyNumber: match.rallyNumber, set: match.currentSet, team: teamId, text: `${team.name}: #${outNum} out, #${inNum} in as ${role} at P${targetPosition}. System now: ${team.system}.`, timestamp: new Date().toISOString() });

    buildFormationsForTeam(team);
    saveMatch();
    hideModal();
    initSetupUI();
    renderAll();
  });
}

function openTimeoutModal() {
  $("modalBody").innerHTML = `
    <h2>Timeout View</h2>
    <div class="summary-box">${escapeHtml(timeoutSuggestion())}</div>
    <button id="homeTimeout" class="secondary">${escapeHtml(match.teams.home.name)} Timeout</button>
    <button id="awayTimeout" class="secondary">${escapeHtml(match.teams.away.name)} Timeout</button>
  `;
  showModal();
  $("homeTimeout").addEventListener("click", () => logTimeout("home"));
  $("awayTimeout").addEventListener("click", () => logTimeout("away"));
}

function logTimeout(teamId) {
  const team = getTeam(teamId);
  team.timeoutsUsed++;
  match.events.push({ type: "Timeout", rallyNumber: match.rallyNumber, set: match.currentSet, team: teamId, text: `${team.name} timeout. ${timeoutSuggestion()}`, timestamp: new Date().toISOString() });
  saveMatch();
  hideModal();
  renderAll();
}

function endSet() {
  match.events.push({ type: "Set End", set: match.currentSet, rallyNumber: match.rallyNumber, text: `Set ${match.currentSet} ended. Final score: ${match.teams.home.name} ${match.scores.home}, ${match.teams.away.name} ${match.scores.away}.`, timestamp: new Date().toISOString() });
  match.currentSet++;
  match.scores = { home: 0, away: 0 };
  match.rallyNumber = 1;
  match.teams.home.currentRotation = 1;
  match.teams.away.currentRotation = 1;
  match.events.push({ type: "Set Start", set: match.currentSet, rallyNumber: match.rallyNumber, text: `Set ${match.currentSet} started.`, timestamp: new Date().toISOString() });
  saveMatch();
  renderAll();
}

function showModal() {
  $("modal").classList.remove("hidden");
}

function hideModal() {
  $("modal").classList.add("hidden");
}

function saveCurrentFormation() {
  editFormationMode = false;
  saveMatch();
  setPrompt("Custom receive formation saved for this rotation.");
  renderAll();
}

function saveMatch() {
  localStorage.setItem("volleyScoutMatch", JSON.stringify(match));
}

function loadMatch() {
  const raw = localStorage.getItem("volleyScoutMatch");
  if (!raw) return;
  try {
    match = JSON.parse(raw);
  } catch {
    match = emptyMatch();
  }
}

function downloadJson() {
  const data = JSON.stringify(match, null, 2);
  const blob = new Blob([data], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "volley-scout-match.json";
  a.click();
  URL.revokeObjectURL(a.href);
}

function switchTab(tabId) {
  document.querySelectorAll(".tab").forEach(tab => tab.classList.toggle("active", tab.dataset.tab === tabId));
  document.querySelectorAll(".tab-panel").forEach(panel => panel.classList.toggle("active", panel.id === tabId));
  if (tabId === "heatmaps") renderHeatMap();
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  }[c]));
}

function sum(arr) {
  return arr.reduce((a,b) => a + b, 0);
}

function fmt(num) {
  return num === null || num === undefined || Number.isNaN(num) ? "-" : Number(num).toFixed(2);
}

function fmtPct(num) {
  return num === null || num === undefined || Number.isNaN(num) ? "-" : `${Math.round(num * 100)}%`;
}

function topKey(obj) {
  const entries = Object.entries(obj || {});
  if (!entries.length) return null;
  entries.sort((a,b) => b[1] - a[1]);
  return entries[0][0];
}

function emptyRow(cols) {
  return `<tr><td colspan="${cols}">No data yet.</td></tr>`;
}

function bindEvents() {
  document.querySelectorAll(".tab").forEach(tab => tab.addEventListener("click", () => switchTab(tab.dataset.tab)));

  $("addHomePlayer").addEventListener("click", () => addRosterRow("home"));
  $("addAwayPlayer").addEventListener("click", () => addRosterRow("away"));
  $("startingServer").addEventListener("change", () => {
    refreshSetupServingReceivingLabels();
    syncServingReceivingLineupUI();
  });
  $("homeName").addEventListener("input", refreshSetupServingReceivingLabels);
  $("awayName").addEventListener("input", refreshSetupServingReceivingLabels);
  $("servingSystem").addEventListener("change", () => {
    const servingId = $("startingServer").value;
    getTeam(servingId).systemMode = $("servingSystem").value;
  });
  $("receivingSystem").addEventListener("change", () => {
    const receivingId = otherTeam($("startingServer").value);
    getTeam(receivingId).systemMode = $("receivingSystem").value;
  });
  $("startMatchBtn").addEventListener("click", rebuildMatchFromSetup);
  $("startRallyBtn").addEventListener("click", startRally);
  $("undoBtn").addEventListener("click", undoLastAction);
  $("saveBtn").addEventListener("click", () => { saveMatch(); setPrompt("Saved."); });
  $("resetBtn").addEventListener("click", () => {
    if (confirm("Reset the entire match?")) {
      localStorage.removeItem("volleyScoutMatch");
      match = emptyMatch();
      initSetupUI();
      renderAll();
      switchTab("setup");
    }
  });

  $("editFormationBtn").addEventListener("click", () => {
    editFormationMode = !editFormationMode;
    setPrompt(editFormationMode ? "Edit mode on: drag receiving players, then tap Save Custom Formation." : "Edit mode off.");
  });
  $("saveFormationBtn").addEventListener("click", saveCurrentFormation);
  $("useThreeReceiveBtn").addEventListener("click", () => applyReceivePresetToCurrentReceivingTeam("three"));
  $("useTwoReceiveBtn").addEventListener("click", () => applyReceivePresetToCurrentReceivingTeam("two"));
  $("useFourReceiveBtn").addEventListener("click", () => applyReceivePresetToCurrentReceivingTeam("four"));
  $("subBtn").addEventListener("click", () => openSubstitutionModal());
  $("timeoutBtn").addEventListener("click", openTimeoutModal);
  $("endSetBtn").addEventListener("click", endSet);
  $("closeModal").addEventListener("click", hideModal);
  $("downloadJsonBtn").addEventListener("click", downloadJson);
  $("heatFilter").addEventListener("change", renderHeatMap);

  $("alignmentWarnings").addEventListener("change", () => {
    match.settings.alignmentWarnings = $("alignmentWarnings").checked;
    saveMatch();
  });
  $("autoRating").addEventListener("change", () => {
    match.settings.autoRating = $("autoRating").checked;
    saveMatch();
  });
  $("showSuggestions").addEventListener("change", () => {
    match.settings.showSuggestions = $("showSuggestions").checked;
    saveMatch();
  });
}

function ensureBuiltMatch() {
  for (const team of [match.teams.home, match.teams.away]) {
    normalizeReceivePreset(team);
    if (!team.rotations || !team.rotations.length) {
      team.rotations = generateRotations(team.baseLineup);
    }
    if (!team.formations || !team.formations.receive || !Object.keys(team.formations.receive).length) {
      buildFormationsForTeam(team);
    }
  }
}

function init() {
  loadMatch();
  ensureBuiltMatch();
  bindEvents();
  initSetupUI();
  $("alignmentWarnings").checked = match.settings?.alignmentWarnings !== false;
  $("autoRating").checked = match.settings?.autoRating !== false;
  $("showSuggestions").checked = match.settings?.showSuggestions !== false;
  renderAll();
}

document.addEventListener("DOMContentLoaded", init);
