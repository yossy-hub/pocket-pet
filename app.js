const STORAGE_KEY = "pixel-egg-pal-state-v2";
const TICK_MS = 3000;
const SIM_MINUTES_PER_TICK = 12;
const EVOLUTION_AGES = {
  baby: 30,
  child: 180,
  teen: 720,
  adult: 1800,
};

const defaultState = () => ({
  name: "PIP",
  bornAt: Date.now(),
  lastSeen: Date.now(),
  ageMinutes: 0,
  hunger: 72,
  happy: 68,
  energy: 78,
  clean: 82,
  discipline: 35,
  weight: 7,
  poop: 0,
  sick: false,
  asleep: false,
  lightsOff: false,
  stage: "egg",
  form: "egg",
  evolvedAt: {},
  care: {
    feeds: 0,
    snacks: 0,
    games: 0,
    wins: 0,
    cleans: 0,
    meds: 0,
    trainings: 0,
    poopEvents: 0,
    sickEvents: 0,
    neglect: 0,
    lowNeedTicks: 0,
  },
  log: ["たまごを見つけました。"],
});

let state = loadState();

const els = {
  clock: document.querySelector("#clock"),
  stage: document.querySelector("#stage"),
  mood: document.querySelector("#mood"),
  pet: document.querySelector("#pet"),
  message: document.querySelector("#message"),
  weather: document.querySelector("#weather"),
  floor: document.querySelector("#floor-items"),
  log: document.querySelector("#log"),
  modal: document.querySelector("#game-modal"),
  star: document.querySelector("#falling-star"),
  gameCopy: document.querySelector("#game-copy"),
  meters: {
    hunger: document.querySelector("#meter-hunger"),
    happy: document.querySelector("#meter-happy"),
    energy: document.querySelector("#meter-energy"),
    clean: document.querySelector("#meter-clean"),
  },
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const saved = JSON.parse(raw);
    const base = defaultState();
    return {
      ...base,
      ...saved,
      care: { ...base.care, ...(saved.care || {}) },
      evolvedAt: { ...base.evolvedAt, ...(saved.evolvedAt || {}) },
      form: saved.form || saved.stage || "egg",
      log: saved.log?.slice(0, 20) || [],
    };
  } catch {
    return defaultState();
  }
}

function saveState() {
  state.lastSeen = Date.now();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function clamp(value) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function addLog(text) {
  const stamp = new Intl.DateTimeFormat("ja-JP", { hour: "2-digit", minute: "2-digit" }).format(new Date());
  state.log.unshift(`${stamp} ${text}`);
  state.log = state.log.slice(0, 20);
}

function passTime(minutes) {
  if (minutes <= 0) return;
  const hours = minutes / 60;
  state.ageMinutes += minutes;
  const needsBefore = [state.hunger, state.happy, state.clean].filter((value) => value < 18).length;
  state.hunger = clamp(state.hunger - hours * 8);
  state.happy = clamp(state.happy - hours * 5);
  state.energy = clamp(state.energy - (state.asleep ? -hours * 16 : hours * 6));
  state.clean = clamp(state.clean - hours * 6 - state.poop * 2);
  const needsAfter = [state.hunger, state.happy, state.clean].filter((value) => value < 18).length;
  if (needsBefore || needsAfter) {
    state.care.lowNeedTicks += 1;
  }
  if ((state.hunger < 8 || state.happy < 8 || state.clean < 8) && Math.random() < Math.min(0.9, hours * 0.4)) {
    state.care.neglect += 1;
    addLog("世話を求めるサインを見逃しました。");
  }

  const poopChance = Math.min(0.75, hours * 0.18 + (100 - state.clean) / 220);
  if (Math.random() < poopChance) {
    state.poop = Math.min(4, state.poop + 1);
    state.care.poopEvents += 1;
    state.clean = clamp(state.clean - 11);
    addLog("床が汚れました。");
  }

  if (!state.sick && (state.hunger < 12 || state.clean < 10 || state.poop >= 4) && Math.random() < 0.35) {
    state.sick = true;
    state.care.sickEvents += 1;
    addLog("具合が悪そうです。");
  }

  evolve();
  autoSleep();
}

function evolve() {
  const previous = state.stage;
  const previousForm = state.form;
  if (state.ageMinutes < EVOLUTION_AGES.baby) state.stage = "egg";
  else if (state.ageMinutes < EVOLUTION_AGES.child) state.stage = "baby";
  else if (state.ageMinutes < EVOLUTION_AGES.teen) state.stage = "child";
  else if (state.ageMinutes < EVOLUTION_AGES.adult) state.stage = "teen";
  else state.stage = "adult";

  if (previous !== state.stage || !state.evolvedAt[state.stage]) {
    state.form = chooseForm(state.stage);
    state.evolvedAt[state.stage] = Date.now();
  }

  if (previous !== state.stage) {
    addLog(`${stageLabel()}の${formLabel()}に進化しました。`);
  } else if (previousForm !== state.form) {
    addLog(`${formLabel()}の姿になりました。`);
  }
}

function chooseForm(stage) {
  const careScore = careScoreValue();
  const playRatio = state.care.games ? state.care.wins / state.care.games : 0;
  if (stage === "egg") return "egg";
  if (stage === "baby") {
    if (state.clean < 35 || state.care.poopEvents > 2) return "smudge";
    if (state.happy > 72 || state.care.games > 1) return "spark";
    return "dot";
  }
  if (stage === "child") {
    if (state.care.neglect >= 3 || state.care.sickEvents >= 2) return "shade";
    if (state.discipline >= 58 && state.care.trainings >= 2) return "badge";
    if (state.care.games >= 3 && playRatio >= 0.45) return "sprite";
    if (state.weight >= 13 || state.care.snacks > state.care.feeds + 1) return "bun";
    if (state.clean >= 78 && careScore >= 55) return "sprout";
    return "dot";
  }
  if (stage === "teen") {
    if (state.care.neglect >= 6 || state.care.sickEvents >= 3) return "shadow";
    if (state.discipline >= 74 && state.care.trainings >= 4) return "scout";
    if (state.care.games >= 7 && playRatio >= 0.5) return "comet";
    if (state.weight >= 19 || state.care.snacks >= state.care.feeds + 3) return "round";
    if (state.clean >= 84 && careScore >= 68) return "bloom";
    return "rover";
  }
  if (stage === "adult") {
    if (state.care.neglect >= 9 || state.care.lowNeedTicks >= 18) return "wisp";
    if (state.discipline >= 84 && state.care.trainings >= 6) return "guardian";
    if (state.care.games >= 10 && playRatio >= 0.58) return "nova";
    if (state.weight >= 24 || state.care.snacks >= state.care.feeds + 4) return "chef";
    if (state.clean >= 88 && careScore >= 78) return "sage";
    if (state.care.meds >= 3) return "mender";
    return "mellow";
  }
  return "dot";
}

function careScoreValue() {
  const average = (state.hunger + state.happy + state.energy + state.clean + state.discipline) / 5;
  return clamp(average - state.care.neglect * 3 - state.care.sickEvents * 2);
}

function autoSleep() {
  const hour = new Date().getHours();
  const shouldSleep = hour >= 22 || hour < 7 || state.energy < 8;
  state.asleep = shouldSleep || state.lightsOff;
}

function stageLabel() {
  return {
    egg: "EGG",
    baby: "BABY",
    child: "CHILD",
    teen: "TEEN",
    adult: "ADULT",
  }[state.stage];
}

function formLabel() {
  return {
    egg: "たまご",
    dot: "ドット",
    spark: "スパーク",
    smudge: "スミッジ",
    sprout: "スプラウト",
    sprite: "スプライト",
    badge: "バッジ",
    bun: "バン",
    shade: "シェード",
    bloom: "ブルーム",
    comet: "コメット",
    scout: "スカウト",
    round: "ラウンド",
    shadow: "シャドウ",
    rover: "ローバー",
    guardian: "ガーディアン",
    nova: "ノヴァ",
    chef: "シェフ",
    sage: "セージ",
    mender: "メンダー",
    wisp: "ウィスプ",
    mellow: "メロウ",
  }[state.form] || "ドット";
}

function moodLabel() {
  if (state.sick) return "SICK";
  if (state.asleep) return "ZZZ";
  const average = (state.hunger + state.happy + state.energy + state.clean) / 4;
  if (average > 75) return "GREAT";
  if (average > 50) return "OK";
  if (average > 25) return "NEED";
  return "HELP";
}

function renderMessage() {
  if (state.sick) return "くすりが必要です";
  if (state.asleep) return "すやすや眠っています";
  if (state.poop > 0) return "掃除してほしそうです";
  if (state.hunger < 25) return "おなかが空いています";
  if (state.happy < 25) return "遊びたいみたいです";
  if (state.energy < 25) return "少し疲れています";
  if (state.stage === "egg") return "もうすぐ生まれそうです";
  return `${formLabel()} ${state.name} は元気です`;
}

function render() {
  els.clock.textContent = new Intl.DateTimeFormat("ja-JP", { hour: "2-digit", minute: "2-digit" }).format(new Date());
  els.stage.textContent = `${stageLabel()}-${formLabel()}`;
  els.mood.textContent = moodLabel();
  els.message.textContent = renderMessage();
  els.weather.className = `weather ${new Date().getHours() % 3 === 0 ? "cloud" : "sun"}`;

  els.pet.className = `pet ${state.stage} form-${state.form} ${state.sick ? "sick" : ""} ${state.asleep ? "sleeping" : "idle"}`;

  Object.entries(els.meters).forEach(([key, node]) => {
    node.style.setProperty("--fill", `${state[key]}%`);
  });

  els.floor.innerHTML = "";
  for (let i = 0; i < state.poop; i += 1) {
    const item = document.createElement("span");
    item.className = "poop";
    item.style.left = `${18 + i * 18}%`;
    els.floor.append(item);
  }

  els.log.innerHTML = "";
  state.log.forEach((entry) => {
    const li = document.createElement("li");
    li.textContent = entry;
    els.log.append(li);
  });
}

function showFood() {
  const dot = document.createElement("span");
  dot.className = "food-dot";
  dot.style.left = `${30 + Math.random() * 35}%`;
  els.floor.append(dot);
  window.setTimeout(() => dot.remove(), 1500);
}

function actionFeed() {
  if (state.asleep) return addLog("寝ていて食べません。");
  state.hunger = clamp(state.hunger + 28);
  state.care.feeds += 1;
  state.weight += 1;
  showFood();
  addLog("ごはんを食べました。");
}

function actionSnack() {
  if (state.asleep) return addLog("寝ていておやつに気づきません。");
  state.happy = clamp(state.happy + 18);
  state.hunger = clamp(state.hunger + 8);
  state.clean = clamp(state.clean - 6);
  state.care.snacks += 1;
  state.weight += 1;
  showFood();
  addLog("おやつでごきげんです。");
}

function actionClean() {
  if (state.poop === 0 && state.clean > 92) {
    addLog("もう十分きれいです。");
  } else {
    state.poop = 0;
    state.clean = 100;
    state.care.cleans += 1;
    addLog("部屋を掃除しました。");
  }
}

function actionMeds() {
  if (!state.sick) {
    state.happy = clamp(state.happy - 3);
    addLog("薬はまだ必要ありません。");
    return;
  }
  state.sick = false;
  state.care.meds += 1;
  state.happy = clamp(state.happy - 8);
  state.energy = clamp(state.energy + 8);
  addLog("薬で少し回復しました。");
}

function actionLights() {
  state.lightsOff = !state.lightsOff;
  autoSleep();
  addLog(state.lightsOff ? "ライトを消しました。" : "ライトをつけました。");
}

function actionStats() {
  const ageHours = Math.floor(state.ageMinutes / 60);
  addLog(`年齢${ageHours}h 形態${formLabel()} 体重${state.weight}g しつけ${state.discipline}`);
}

function actionDiscipline() {
  if (state.happy > 65 && state.hunger > 45) {
    state.happy = clamp(state.happy - 7);
    addLog("今は叱る理由がなさそうです。");
    return;
  }
  state.discipline = clamp(state.discipline + 14);
  state.care.trainings += 1;
  state.happy = clamp(state.happy - 4);
  addLog("少ししつけが身につきました。");
}

function openGame() {
  if (state.asleep) {
    addLog("寝ているので遊べません。");
    return;
  }
  const side = Math.random() < 0.5 ? "left" : "right";
  els.modal.dataset.answer = side;
  els.star.style.setProperty("--star-x", side === "left" ? "25%" : "68%");
  els.gameCopy.textContent = "左右どちらに落ちるか選んでください。";
  els.modal.hidden = false;
}

function finishGame(guess) {
  const win = guess === els.modal.dataset.answer;
  state.care.games += 1;
  if (win) {
    state.care.wins += 1;
    state.happy = clamp(state.happy + 24);
    state.energy = clamp(state.energy - 8);
    state.discipline = clamp(state.discipline + 3);
    addLog("星をキャッチしました。");
  } else {
    state.happy = clamp(state.happy + 6);
    state.energy = clamp(state.energy - 10);
    addLog("星を逃しました。");
  }
  els.modal.hidden = true;
  saveState();
  render();
}

function handleAction(action) {
  const actions = {
    feed: actionFeed,
    snack: actionSnack,
    play: openGame,
    clean: actionClean,
    meds: actionMeds,
    lights: actionLights,
    stats: actionStats,
    discipline: actionDiscipline,
  };
  actions[action]?.();
  saveState();
  render();
}

document.querySelectorAll("[data-action]").forEach((button) => {
  button.addEventListener("click", () => handleAction(button.dataset.action));
});

document.querySelectorAll("[data-guess]").forEach((button) => {
  button.addEventListener("click", () => finishGame(button.dataset.guess));
});

document.querySelector("#reset").addEventListener("click", () => {
  state = defaultState();
  saveState();
  render();
});

const offlineMinutes = Math.min(12 * 60, Math.floor((Date.now() - state.lastSeen) / 60000));
passTime(offlineMinutes);
evolve();
saveState();
render();

window.setInterval(() => {
  passTime(SIM_MINUTES_PER_TICK);
  saveState();
  render();
}, TICK_MS);
