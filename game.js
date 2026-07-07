(() => {
  const CELL = 20;
  const COLS = 20;
  const ROWS = 20;
  const BASE_TICK = 140; // ms per step at 1.0x speed
  const COMBO_WINDOW = 4000; // ms to keep combo alive
  const POWERUP_CHANCE = 0.0035; // per tick, when none on board
  const POWERUP_DURATION = 6000;

  const POWERUPS = [
    { id: "speed", icon: "⚡", en: "Speed Boost", cn: "加速冲刺", color: "#ffd166" },
    { id: "slow", icon: "🐢", en: "Slow-Mo", cn: "时间慢放", color: "#6dd3ff" },
    { id: "double", icon: "x2", en: "Double Score", cn: "分数加倍", color: "#c084fc" },
    { id: "shield", icon: "🛡", en: "Shield", cn: "护盾", color: "#7fd8a6" },
    { id: "magnet", icon: "🧲", en: "Magnet", cn: "磁铁", color: "#ff8fa3" },
    { id: "shrink", icon: "✂", en: "Shrink", cn: "缩短", color: "#f4978e" },
    { id: "ghost", icon: "👻", en: "Ghost", cn: "幽灵", color: "#cdb4db" },
    { id: "bonus", icon: "💎", en: "Bonus +50", cn: "奖励分", color: "#35e0a8" },
    { id: "freeze", icon: "❄", en: "Freeze", cn: "冻结", color: "#90e0ef" },
  ];

  const I18N = {
    en: {
      mode: "ARCADE MODE",
      titleCn: "",
      score: "SCORE",
      best: "BEST",
      combo: "COMBO",
      stage: "STAGE",
      speed: "SPEED",
      powerup: "POWER UP",
      none: "None",
      pause: "Pause",
      resume: "Resume",
      restart: "Restart",
      hint: "ARROW KEYS / WASD / SWIPE",
      rushOver: "Rush Over",
      tryAgain: "Try Again",
      langBtn: "中文",
      stageName: "Neon Grid",
    },
    cn: {
      mode: "竞速街机模式",
      titleCn: "灵蛇冲刺",
      score: "当前得分",
      best: "最佳记录",
      combo: "连击数",
      stage: "关卡主题",
      speed: "速度倍率",
      powerup: "道具状态",
      none: "暂无",
      pause: "暂停",
      resume: "继续",
      restart: "重新开始",
      hint: "方向键 / WASD / 滑动",
      rushOver: "挑战结束",
      tryAgain: "再来一局",
      langBtn: "EN",
      stageName: "霓虹方格",
    },
  };

  let lang = "en";

  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const comboEl = document.getElementById("combo");
  const speedEl = document.getElementById("speedValue");
  const stageNameEl = document.getElementById("stageName");
  const powerupValueEl = document.getElementById("powerupValue");
  const powerupGridEl = document.getElementById("powerupGrid");
  const overlayEl = document.getElementById("overlay");
  const overlayTitleEl = document.getElementById("overlayTitle");
  const overlayDotsEl = document.getElementById("overlayDots");
  const pauseBtn = document.getElementById("pauseBtn");
  const restartBtn = document.getElementById("restartBtn");
  const tryAgainBtn = document.getElementById("tryAgainBtn");
  const langToggle = document.getElementById("langToggle");
  const speedUpBtn = document.getElementById("speedUp");
  const speedDownBtn = document.getElementById("speedDown");

  const MIN_SPEED_ADJUST = 0.5;
  const MAX_SPEED_ADJUST = 2.0;
  let speedAdjust = 1.0;

  let snake, dir, nextDir, food, powerup, score, best, combo, comboTimer;
  let speedMult, active, activeTimer, shieldCharges, ghostActive, doubleActive, freezeActive;
  let unlocked, tickHandle, paused, gameOver, lastStepTime;

  function buildPowerupGrid() {
    powerupGridEl.innerHTML = "";
    POWERUPS.forEach((p) => {
      const slot = document.createElement("div");
      slot.className = "powerup-slot";
      slot.dataset.id = p.id;
      slot.textContent = p.icon;
      slot.title = lang === "en" ? p.en : p.cn;
      powerupGridEl.appendChild(slot);
    });
  }

  function refreshPowerupTitles() {
    [...powerupGridEl.children].forEach((slot) => {
      const p = POWERUPS.find((x) => x.id === slot.dataset.id);
      slot.title = lang === "en" ? p.en : p.cn;
    });
  }

  function translateAll() {
    const dict = I18N[lang];
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (key in dict) el.textContent = dict[key];
    });
    if (!gameOver) pauseBtn.textContent = paused ? dict.resume : dict.pause;
    langToggle.textContent = dict.langBtn;
    stageNameEl.textContent = dict.stageName;
    if (!active) powerupValueEl.textContent = dict.none;
    else powerupValueEl.textContent = lang === "en" ? active.def.en : active.def.cn;
    refreshPowerupTitles();
  }

  function resetState() {
    const mid = Math.floor(COLS / 2);
    snake = [
      { x: mid - 1, y: Math.floor(ROWS / 2) },
      { x: mid - 2, y: Math.floor(ROWS / 2) },
      { x: mid - 3, y: Math.floor(ROWS / 2) },
    ];
    dir = { x: 1, y: 0 };
    nextDir = { x: 1, y: 0 };
    score = 0;
    combo = 1;
    comboTimer = 0;
    speedMult = 1.0;
    active = null;
    activeTimer = 0;
    shieldCharges = 0;
    ghostActive = false;
    doubleActive = false;
    freezeActive = false;
    unlocked = new Set();
    powerup = null;
    paused = false;
    gameOver = false;
    lastStepTime = performance.now();
    food = randomEmptyCell();
    overlayEl.classList.add("hidden");
    [...powerupGridEl.children].forEach((s) => s.classList.remove("unlocked"));
    updateHUD();
  }

  function randomEmptyCell() {
    let cell;
    do {
      cell = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * ROWS) };
    } while (
      snake.some((s) => s.x === cell.x && s.y === cell.y) ||
      (food && food.x === cell.x && food.y === cell.y)
    );
    return cell;
  }

  function updateHUD() {
    scoreEl.textContent = score;
    best = Math.max(best, score);
    bestEl.textContent = best;
    comboEl.textContent = "x" + combo;
    speedEl.textContent = (speedMult * speedAdjust).toFixed(1) + "x";
    const dict = I18N[lang];
    powerupValueEl.textContent = active ? (lang === "en" ? active.def.en : active.def.cn) : dict.none;
  }

  function step() {
    if (paused || gameOver) return;
    dir = nextDir;
    const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

    const hitWall = head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS;
    const hitSelf = !ghostActive && snake.some((s) => s.x === head.x && s.y === head.y);

    if (hitWall || hitSelf) {
      if (shieldCharges > 0) {
        shieldCharges -= 1;
        if (shieldCharges === 0 && active && active.def.id === "shield") clearActive();
        return;
      }
      endGame();
      return;
    }

    snake.unshift(head);

    let ate = false;
    if (head.x === food.x && head.y === food.y) {
      ate = true;
      const gained = 10 * combo * (doubleActive ? 2 : 1);
      score += gained;
      combo = Math.min(combo + 1, 8);
      comboTimer = COMBO_WINDOW;
      food = randomEmptyCell();
      speedMult = 1 + Math.floor(score / 50) * 0.1;
    }

    if (powerup && head.x === powerup.x && head.y === powerup.y) {
      collectPowerup(powerup.def);
      powerup = null;
    }

    if (!ate) {
      snake.pop();
    }

    updateHUD();
  }

  function collectPowerup(def) {
    unlocked.add(def.id);
    const slot = powerupGridEl.querySelector(`[data-id="${def.id}"]`);
    if (slot) slot.classList.add("unlocked");

    if (def.id === "bonus") {
      score += 50;
      updateHUD();
      return;
    }

    active = { def };
    activeTimer = POWERUP_DURATION;
    if (def.id === "shield") shieldCharges = 1;
    if (def.id === "ghost") ghostActive = true;
    if (def.id === "double") doubleActive = true;
    if (def.id === "freeze") freezeActive = true;
    if (def.id === "shrink" && snake.length > 5) snake.splice(-2, 2);
    updateHUD();
  }

  function clearActive() {
    if (active) {
      if (active.def.id === "ghost") ghostActive = false;
      if (active.def.id === "double") doubleActive = false;
      if (active.def.id === "freeze") freezeActive = false;
      if (active.def.id === "shield") shieldCharges = 0;
    }
    active = null;
    activeTimer = 0;
    updateHUD();
  }

  function endGame() {
    gameOver = true;
    overlayTitleEl.textContent = I18N[lang].rushOver;
    overlayDotsEl.innerHTML = "";
    const pips = Math.min(5, Math.max(1, Math.round(combo / 2)));
    for (let i = 0; i < 5; i++) {
      const dot = document.createElement("span");
      if (i < pips) dot.classList.add("filled");
      overlayDotsEl.appendChild(dot);
    }
    overlayEl.classList.remove("hidden");
  }

  function draw() {
    ctx.fillStyle = "#0a1a14";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "rgba(53, 224, 168, 0.05)";
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * CELL, 0);
      ctx.lineTo(x * CELL, ROWS * CELL);
      ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * CELL);
      ctx.lineTo(COLS * CELL, y * CELL);
      ctx.stroke();
    }

    // food
    ctx.fillStyle = "#ffd166";
    ctx.shadowColor = "#ffd166";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, CELL / 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // powerup
    if (powerup) {
      ctx.fillStyle = powerup.def.color;
      ctx.shadowColor = powerup.def.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(powerup.x * CELL + CELL / 2, powerup.y * CELL + CELL / 2, CELL / 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // snake (drawn tail-to-head so the head's glow sits on top)
    for (let i = snake.length - 1; i >= 0; i--) {
      const seg = snake[i];
      const isHead = i === 0;
      const cx = seg.x * CELL + CELL / 2;
      const cy = seg.y * CELL + CELL / 2;
      const radius = isHead ? CELL / 2.1 : CELL / 2.4;
      ctx.fillStyle = isHead ? "#35e0a8" : ghostActive ? "rgba(205,180,219,0.6)" : "#1f7a5c";
      ctx.shadowColor = isHead ? "#35e0a8" : "transparent";
      ctx.shadowBlur = isHead ? 8 : 0;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }

  function loop(now) {
    tickHandle = requestAnimationFrame(loop);
    if (paused || gameOver) return;

    const dt = now - lastStepTime;
    const interval = BASE_TICK / (speedMult * speedAdjust);

    // combo decay
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        combo = 1;
        updateHUD();
      }
    }

    // active power-up decay
    if (active) {
      activeTimer -= dt;
      if (activeTimer <= 0) clearActive();
    }

    // power-up spawn
    if (!powerup && Math.random() < POWERUP_CHANCE) {
      const def = POWERUPS[Math.floor(Math.random() * POWERUPS.length)];
      const cell = randomEmptyCell();
      powerup = { x: cell.x, y: cell.y, def };
    }

    if (dt >= interval) {
      lastStepTime = now;
      step();
    }

    draw();
  }

  function setDirection(x, y) {
    if (dir.x === -x && dir.y === -y) return; // no reverse
    nextDir = { x, y };
  }

  window.addEventListener("keydown", (e) => {
    switch (e.key) {
      case "ArrowUp":
      case "w":
      case "W":
        setDirection(0, -1);
        break;
      case "ArrowDown":
      case "s":
      case "S":
        setDirection(0, 1);
        break;
      case "ArrowLeft":
      case "a":
      case "A":
        setDirection(-1, 0);
        break;
      case "ArrowRight":
      case "d":
      case "D":
        setDirection(1, 0);
        break;
      case " ":
        togglePause();
        break;
      default:
        return;
    }
    e.preventDefault();
  });

  let touchStart = null;
  canvas.addEventListener("touchstart", (e) => {
    const t = e.changedTouches[0];
    touchStart = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  canvas.addEventListener("touchend", (e) => {
    if (!touchStart) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStart.x;
    const dy = t.clientY - touchStart.y;
    if (Math.abs(dx) > Math.abs(dy)) {
      setDirection(dx > 0 ? 1 : -1, 0);
    } else if (Math.abs(dy) > 10 || Math.abs(dx) > 10) {
      setDirection(0, dy > 0 ? 1 : -1);
    }
    touchStart = null;
  }, { passive: true });

  function togglePause() {
    if (gameOver) return;
    paused = !paused;
    pauseBtn.textContent = paused ? I18N[lang].resume : I18N[lang].pause;
  }

  pauseBtn.addEventListener("click", togglePause);
  restartBtn.addEventListener("click", () => resetState());
  tryAgainBtn.addEventListener("click", () => resetState());

  speedUpBtn.addEventListener("click", () => {
    speedAdjust = Math.min(MAX_SPEED_ADJUST, Math.round((speedAdjust + 0.1) * 10) / 10);
    updateHUD();
  });
  speedDownBtn.addEventListener("click", () => {
    speedAdjust = Math.max(MIN_SPEED_ADJUST, Math.round((speedAdjust - 0.1) * 10) / 10);
    updateHUD();
  });

  langToggle.addEventListener("click", () => {
    lang = lang === "en" ? "cn" : "en";
    translateAll();
  });

  best = Number(localStorage.getItem("snakerush_best") || 0);
  bestEl.textContent = best;
  window.addEventListener("beforeunload", () => {
    localStorage.setItem("snakerush_best", String(best));
  });

  buildPowerupGrid();
  translateAll();
  resetState();
  tickHandle = requestAnimationFrame(loop);
})();
