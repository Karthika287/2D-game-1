// Grab the canvas element and its 2D drawing context
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// Simple game states:
// "title", "playing", "won", "level1GameOver", "level2Intro", "level2Playing", "level2Won", "gameOver", "final"
let gameState = "title";

// Level 1 configuration
const LEVEL_1 = {
  startTemp: 100,
  targetTemp: 400,
  tempPerPump: 50,
  timeLimitSeconds: 60,
};

// Level 2 configuration
const LEVEL_2 = {
  startWater: 45,
  targetWater: 75,
  fillRate: 0.22, // Water level gain per frame when beam is aligned and gate is open
  drainRate: 0.035, // Gradual drying rate (~21s from 45% to 0%) before irrigation starts
};

// Current Level 1 progress
let forgeTemp = LEVEL_1.startTemp;
let pumpCount = 0;
let level1TimeLeft = LEVEL_1.timeLimitSeconds;
let lastFrameTime = null;
let bellowsPress = 0; // 0 = resting, 1 = fully squeezed (animates back to 0)
let forgeFlare = 0; // Visual flash when air hits the forge
let airPuffs = []; // Animated wind puffs traveling from bellows to forge

// Current Level 2 progress
let waterLevel = LEVEL_2.startWater;
let sluiceOpen = false;
let gateSlide = 0; // 0 = closed (down), 1 = open (raised)
let waterFlowOffset = 0; // Animates water droplets flowing down the channel
let mirrorAngle = 45; // Degrees; 135 (or 315) aligns the beam with the sluice gate
let beamPulse = 0; // Animates subtle pulse along the forge energy beam
let gateLockedFlash = 0; // Visual feedback when clicking sluice gate before beam is aligned

// Interactive buttons and clickable objects
const startButton = {
  x: canvas.width / 2 - 105,
  y: canvas.height / 2 + 24,
  width: 210,
  height: 54,
  isHovered: false,
};

const continueButton = {
  x: canvas.width / 2 - 105,
  y: canvas.height / 2 + 42,
  width: 210,
  height: 48,
  isHovered: false,
};

const startLevel2Button = {
  x: canvas.width / 2 - 110,
  y: canvas.height / 2 + 44,
  width: 220,
  height: 54,
  isHovered: false,
};

const bellowsBox = {
  x: 70,
  y: 235,
  width: 170,
  height: 135,
  isHovered: false,
};

const sluiceGateBox = {
  x: 245,
  y: 178,
  width: 78,
  height: 112,
  isHovered: false,
};

const mirrorBox = {
  x: 244,
  y: 328,
  width: 80,
  height: 80,
  isHovered: false,
};

const level2ContinueButton = {
  x: canvas.width / 2 - 105,
  y: canvas.height / 2 + 26,
  width: 210,
  height: 48,
  isHovered: false,
};

const tryAgainButton = {
  x: canvas.width / 2 - 105,
  y: canvas.height / 2 + 34,
  width: 210,
  height: 48,
  isHovered: false,
};

const finalPlayAgainButton = {
  x: canvas.width / 2 - 225,
  y: canvas.height / 2 + 28,
  width: 210,
  height: 50,
  isHovered: false,
};

const finalTitleButton = {
  x: canvas.width / 2 + 15,
  y: canvas.height / 2 + 28,
  width: 210,
  height: 50,
  isHovered: false,
};

// Decorative raindrop particles for the background atmosphere
const raindrops = Array.from({ length: 45 }, () => ({
  x: Math.random() * canvas.width,
  y: Math.random() * canvas.height,
  length: 10 + Math.random() * 14,
  speed: 4 + Math.random() * 4,
}));

// Convert browser mouse coordinates into canvas coordinates
function getMousePos(event) {
  const rect = canvas.getBoundingClientRect();
  const contentWidth = canvas.clientWidth || rect.width;
  const contentHeight = canvas.clientHeight || rect.height;
  const borderLeft = canvas.clientLeft || 0;
  const borderTop = canvas.clientTop || 0;
  const scaleX = canvas.width / contentWidth;
  const scaleY = canvas.height / contentHeight;

  return {
    x: (event.clientX - rect.left - borderLeft) * scaleX,
    y: (event.clientY - rect.top - borderTop) * scaleY,
  };
}

// Check if a point (x, y) is inside a rectangle
function isInsideRect(x, y, rect) {
  return (
    x >= rect.x &&
    x <= rect.x + rect.width &&
    y >= rect.y &&
    y <= rect.y + rect.height
  );
}

// Reset all hover states and cursor when changing screens
function clearHoverStates() {
  startButton.isHovered = false;
  continueButton.isHovered = false;
  startLevel2Button.isHovered = false;
  bellowsBox.isHovered = false;
  sluiceGateBox.isHovered = false;
  mirrorBox.isHovered = false;
  level2ContinueButton.isHovered = false;
  tryAgainButton.isHovered = false;
  finalPlayAgainButton.isHovered = false;
  finalTitleButton.isHovered = false;
  canvas.style.cursor = "default";
}

// Reset Level 1 back to its starting state
function resetLevel() {
  forgeTemp = LEVEL_1.startTemp;
  pumpCount = 0;
  level1TimeLeft = LEVEL_1.timeLimitSeconds;
  lastFrameTime = null;
  bellowsPress = 0;
  forgeFlare = 0;
  airPuffs = [];
  clearHoverStates();
}

// Reset Level 2 back to its starting state
function resetLevel2() {
  waterLevel = LEVEL_2.startWater;
  sluiceOpen = false;
  gateSlide = 0;
  waterFlowOffset = 0;
  mirrorAngle = 45;
  beamPulse = 0;
  gateLockedFlash = 0;
  clearHoverStates();
}

// Check whether the mirror reflects the forge energy beam straight up into the sluice gate
function isBeamAligned() {
  return mirrorAngle % 180 === 135;
}

function startGame() {
  resetLevel();
  gameState = "playing";
}

function openLevel2Intro() {
  clearHoverStates();
  gameState = "level2Intro";
}

function startLevel2() {
  resetLevel2();
  gameState = "level2Playing";
}

function toggleSluiceGate() {
  if (gameState !== "level2Playing") return;

  // Sluice gate requires the aligned forge energy beam to operate
  if (!isBeamAligned()) {
    gateLockedFlash = 1;
    return;
  }

  sluiceOpen = !sluiceOpen;
}

function rotateMirror() {
  if (gameState !== "level2Playing") return;
  mirrorAngle = (mirrorAngle + 45) % 360;

  // If the beam is rotated away from the gate, power is lost and the gate closes
  if (!isBeamAligned()) {
    sluiceOpen = false;
  }
}

function restartFromLevel1() {
  resetLevel();
  resetLevel2();
  gameState = "playing";
}

function returnToTitle() {
  if (
    gameState === "gameOver" ||
    gameState === "level1GameOver" ||
    gameState === "final"
  ) {
    resetLevel();
    resetLevel2();
  } else {
    clearHoverStates();
  }
  lastFrameTime = null;
  gameState = "title";
}

function openFinalScreen() {
  clearHoverStates();
  gameState = "final";
}

function resetAndReturnToTitle() {
  resetLevel();
  resetLevel2();
  gameState = "title";
}

// Pump air from the bellows toward the forge
function pumpBellows() {
  if (gameState !== "playing") return;

  pumpCount += 1;
  bellowsPress = 1;
  forgeFlare = 1;

  // Spawn a few visible air puffs along the airflow path
  airPuffs.push({
    x: bellowsBox.x + bellowsBox.width + 18,
    y: 315 + (Math.random() * 14 - 7),
    radius: 8,
    speed: 6.5,
    alpha: 1,
  });

  // Increase forge temperature and check win condition
  forgeTemp = Math.min(LEVEL_1.targetTemp, forgeTemp + LEVEL_1.tempPerPump);
  if (forgeTemp >= LEVEL_1.targetTemp) {
    gameState = "won";
    bellowsBox.isHovered = false;
    canvas.style.cursor = "default";
  }
}

// Update mouse hover states
canvas.addEventListener("mousemove", (event) => {
  const mouse = getMousePos(event);

  if (gameState === "title") {
    startButton.isHovered = isInsideRect(mouse.x, mouse.y, startButton);
    canvas.style.cursor = startButton.isHovered ? "pointer" : "default";
  } else if (gameState === "playing") {
    bellowsBox.isHovered = isInsideRect(mouse.x, mouse.y, bellowsBox);
    canvas.style.cursor = bellowsBox.isHovered ? "pointer" : "default";
  } else if (gameState === "won") {
    continueButton.isHovered = isInsideRect(mouse.x, mouse.y, continueButton);
    canvas.style.cursor = continueButton.isHovered ? "pointer" : "default";
  } else if (gameState === "level2Intro") {
    startLevel2Button.isHovered = isInsideRect(
      mouse.x,
      mouse.y,
      startLevel2Button
    );
    canvas.style.cursor = startLevel2Button.isHovered ? "pointer" : "default";
  } else if (gameState === "level2Playing") {
    sluiceGateBox.isHovered = isInsideRect(mouse.x, mouse.y, sluiceGateBox);
    mirrorBox.isHovered = isInsideRect(mouse.x, mouse.y, mirrorBox);
    canvas.style.cursor =
      sluiceGateBox.isHovered || mirrorBox.isHovered ? "pointer" : "default";
  } else if (gameState === "level2Won") {
    level2ContinueButton.isHovered = isInsideRect(
      mouse.x,
      mouse.y,
      level2ContinueButton
    );
    canvas.style.cursor = level2ContinueButton.isHovered
      ? "pointer"
      : "default";
  } else if (gameState === "gameOver" || gameState === "level1GameOver") {
    tryAgainButton.isHovered = isInsideRect(mouse.x, mouse.y, tryAgainButton);
    canvas.style.cursor = tryAgainButton.isHovered ? "pointer" : "default";
  } else if (gameState === "final") {
    finalPlayAgainButton.isHovered = isInsideRect(
      mouse.x,
      mouse.y,
      finalPlayAgainButton
    );
    finalTitleButton.isHovered = isInsideRect(
      mouse.x,
      mouse.y,
      finalTitleButton
    );
    canvas.style.cursor =
      finalPlayAgainButton.isHovered || finalTitleButton.isHovered
        ? "pointer"
        : "default";
  } else {
    canvas.style.cursor = "default";
  }
});

// Handle mouse clicks
canvas.addEventListener("click", (event) => {
  const mouse = getMousePos(event);

  if (gameState === "title") {
    if (isInsideRect(mouse.x, mouse.y, startButton)) {
      startGame();
    }
  } else if (gameState === "playing") {
    if (isInsideRect(mouse.x, mouse.y, bellowsBox)) {
      pumpBellows();
    }
  } else if (gameState === "won") {
    if (isInsideRect(mouse.x, mouse.y, continueButton)) {
      openLevel2Intro();
    }
  } else if (gameState === "level2Intro") {
    if (isInsideRect(mouse.x, mouse.y, startLevel2Button)) {
      startLevel2();
    }
  } else if (gameState === "level2Playing") {
    if (isInsideRect(mouse.x, mouse.y, sluiceGateBox)) {
      toggleSluiceGate();
    } else if (isInsideRect(mouse.x, mouse.y, mirrorBox)) {
      rotateMirror();
    }
  } else if (gameState === "level2Won") {
    if (isInsideRect(mouse.x, mouse.y, level2ContinueButton)) {
      openFinalScreen();
    }
  } else if (gameState === "gameOver" || gameState === "level1GameOver") {
    if (isInsideRect(mouse.x, mouse.y, tryAgainButton)) {
      restartFromLevel1();
    }
  } else if (gameState === "final") {
    if (
      isInsideRect(mouse.x, mouse.y, finalPlayAgainButton) ||
      isInsideRect(mouse.x, mouse.y, finalTitleButton)
    ) {
      resetAndReturnToTitle();
    }
  }
});

// Keyboard shortcuts: Enter/Space to advance from Title, Esc to return to Title
window.addEventListener("keydown", (event) => {
  if (gameState === "title" && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    startGame();
  } else if (gameState !== "title" && event.key === "Escape") {
    returnToTitle();
  }
});

// Update animations every frame
function update(dtSeconds = 1 / 60) {
  // Update Level 1 countdown timer while actively playing
  if (gameState === "playing") {
    level1TimeLeft = Math.max(0, level1TimeLeft - dtSeconds);
    if (level1TimeLeft <= 0 && forgeTemp < LEVEL_1.targetTemp) {
      level1TimeLeft = 0;
      gameState = "level1GameOver";
      clearHoverStates();
    }
  }

  // Update falling rain
  for (const drop of raindrops) {
    drop.y += drop.speed;
    drop.x -= drop.speed * 0.25;

    if (drop.y > canvas.height) {
      drop.y = -drop.length;
      drop.x = Math.random() * (canvas.width + 100);
    }
  }

  // Smoothly release the bellows squeeze animation
  if (bellowsPress > 0) {
    bellowsPress = Math.max(0, bellowsPress - 0.08);
  }

  // Smoothly fade out the forge flare
  if (forgeFlare > 0) {
    forgeFlare = Math.max(0, forgeFlare - 0.04);
  }

  // Move air puffs along the airflow path toward the forge
  for (const puff of airPuffs) {
    puff.x += puff.speed;
    puff.radius += 0.15;
    if (puff.x > 520) {
      puff.alpha -= 0.12;
    }
  }

  // Remove puffs that reached the forge or faded out
  airPuffs = airPuffs.filter((puff) => puff.x < 565 && puff.alpha > 0);

  // Update Level 2 sluice gate animation, beam pulse, and paddy field water level
  if (
    gameState === "level2Playing" ||
    gameState === "level2Won" ||
    gameState === "gameOver"
  ) {
    const beamAligned = isBeamAligned();
    const isFlowing = sluiceOpen && beamAligned;
    const targetSlide = isFlowing ? 1 : 0;
    gateSlide += (targetSlide - gateSlide) * 0.18;
    beamPulse = (beamPulse + 0.08) % (Math.PI * 2);

    if (gateLockedFlash > 0) {
      gateLockedFlash = Math.max(0, gateLockedFlash - 0.04);
    }

    if (isFlowing) {
      waterFlowOffset = (waterFlowOffset + 2.5) % 30;
    }

    if (gameState === "level2Playing") {
      if (isFlowing) {
        waterLevel = Math.min(
          LEVEL_2.targetWater,
          waterLevel + LEVEL_2.fillRate
        );
      } else {
        waterLevel = Math.max(0, waterLevel - LEVEL_2.drainRate);
      }

      if (waterLevel <= 0 && !isFlowing) {
        waterLevel = 0;
        gameState = "gameOver";
        clearHoverStates();
      } else if (waterLevel >= LEVEL_2.targetWater && isFlowing) {
        waterLevel = LEVEL_2.targetWater;
        gameState = "level2Won";
        clearHoverStates();
      }
    }
  }
}

// Draw the background and subtle monsoon rain
function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, "#0f172a");
  gradient.addColorStop(1, "#1e293b");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const drop of raindrops) {
    ctx.moveTo(drop.x, drop.y);
    ctx.lineTo(drop.x - drop.length * 0.25, drop.y + drop.length);
  }
  ctx.stroke();
}

// Draw a consistent centered UI card for title, intro, win, and final screens
function drawPanelCard(cardW, cardH, borderColor) {
  const cardX = canvas.width / 2 - cardW / 2;
  const cardY = canvas.height / 2 - cardH / 2;

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;

  ctx.fillStyle = "rgba(30, 41, 59, 0.94)";
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 16);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 16);
  ctx.stroke();

  return { x: cardX, y: cardY, width: cardW, height: cardH };
}

// Draw a consistent bottom instruction bar for active gameplay levels
function drawFooterBar(text) {
  const barHeight = 42;
  const barY = canvas.height - barHeight;

  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.fillRect(0, barY, canvas.width, barHeight);

  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, barY);
  ctx.lineTo(canvas.width, barY);
  ctx.stroke();

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "14px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, barY + barHeight / 2);
}

// Draw a reusable rounded button
function drawButton(button, label, fillNormal, fillHover, strokeColor) {
  ctx.save();
  ctx.shadowColor = button.isHovered
    ? "rgba(56, 189, 248, 0.25)"
    : "rgba(0, 0, 0, 0.3)";
  ctx.shadowBlur = button.isHovered ? 14 : 8;
  ctx.shadowOffsetY = 4;

  ctx.fillStyle = button.isHovered ? fillHover : fillNormal;
  ctx.beginPath();
  ctx.roundRect(button.x, button.y, button.width, button.height, 10);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(button.x, button.y, button.width, button.height, 10);
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 19px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    label,
    button.x + button.width / 2,
    button.y + button.height / 2
  );
}

// Draw the Title Screen
function drawTitleScreen() {
  const card = drawPanelCard(560, 272, "#38bdf8");

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 40px system-ui, -apple-system, sans-serif";
  ctx.fillText("G1748: Monsoon Bellows", canvas.width / 2, card.y + 66);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "18px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "A 2D Strategy Puzzle Game",
    canvas.width / 2,
    card.y + 114
  );

  drawButton(startButton, "Start", "#0284c7", "#38bdf8", "#7dd3fc");

  ctx.fillStyle = "#94a3b8";
  ctx.font = "14px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "Click Start or press Enter / Space",
    canvas.width / 2,
    startButton.y + startButton.height + 28
  );
}

// Draw the top HUD showing level title and temperature progress
function drawHUD() {
  // HUD background strip
  ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
  ctx.fillRect(0, 0, canvas.width, 84);
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 84);
  ctx.lineTo(canvas.width, 84);
  ctx.stroke();

  // Level name on the left
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 20px system-ui, -apple-system, sans-serif";
  ctx.fillText("Level 1: Wake the Forge", 28, 30);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "14px system-ui, -apple-system, sans-serif";
  ctx.fillText(`Pumps used: ${pumpCount}`, 28, 58);

  // Visible countdown timer pill in the center of the HUD
  const secondsDisplay = Math.ceil(level1TimeLeft);
  const timerBoxX = 338;
  const timerBoxY = 14;
  const timerBoxW = 120;
  const timerBoxH = 56;
  const timerCenterX = timerBoxX + timerBoxW / 2;
  const isCritical = secondsDisplay <= 5;
  const isWarning = secondsDisplay <= 15 && !isCritical;

  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.roundRect(timerBoxX, timerBoxY, timerBoxW, timerBoxH, 10);
  ctx.fill();

  ctx.strokeStyle = isCritical
    ? "#ef4444"
    : isWarning
    ? "#f59e0b"
    : "#38bdf8";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#94a3b8";
  ctx.font = "bold 11px system-ui, -apple-system, sans-serif";
  ctx.fillText("TIME LEFT", timerCenterX, timerBoxY + 16);

  ctx.fillStyle = isCritical
    ? "#f87171"
    : isWarning
    ? "#fbbf24"
    : "#38bdf8";
  ctx.font = "bold 22px system-ui, -apple-system, sans-serif";
  ctx.fillText(`${secondsDisplay}s`, timerCenterX, timerBoxY + 39);

  // Temperature readout on the right
  ctx.textAlign = "right";
  ctx.fillStyle = forgeTemp >= LEVEL_1.targetTemp ? "#4ade80" : "#fbbf24";
  ctx.font = "bold 17px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `Temp: ${forgeTemp}°C / Target: ${LEVEL_1.targetTemp}°C`,
    canvas.width - 28,
    28
  );

  // Temperature progress bar
  const barX = canvas.width - 298;
  const barY = 48;
  const barWidth = 270;
  const barHeight = 16;
  const progress = Math.min(1, forgeTemp / LEVEL_1.targetTemp);

  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.roundRect(barX, barY, barWidth, barHeight, 8);
  ctx.fill();

  ctx.fillStyle = forgeTemp >= LEVEL_1.targetTemp ? "#22c55e" : "#f97316";
  ctx.beginPath();
  ctx.roundRect(barX, barY, barWidth * progress, barHeight, 8);
  ctx.fill();

  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(barX, barY, barWidth, barHeight, 8);
  ctx.stroke();
}

// Draw the workshop floor and airflow path between bellows and forge
function drawWorkshopAndAirflowPath() {
  // Workshop floor
  ctx.fillStyle = "#172033";
  ctx.fillRect(0, 390, canvas.width, canvas.height - 390);
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 390);
  ctx.lineTo(canvas.width, 390);
  ctx.stroke();

  // Airflow pipe / channel from bellows (x=245) to forge (x=555)
  const pipeX = 245;
  const pipeY = 295;
  const pipeWidth = 310;
  const pipeHeight = 40;

  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.roundRect(pipeX, pipeY, pipeWidth, pipeHeight, 6);
  ctx.fill();

  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Directional arrows inside the airflow path
  ctx.strokeStyle = "rgba(125, 211, 252, 0.45)";
  ctx.lineWidth = 2.5;
  for (let x = 285; x <= 515; x += 55) {
    ctx.beginPath();
    ctx.moveTo(x - 8, pipeY + 13);
    ctx.lineTo(x + 4, pipeY + 20);
    ctx.lineTo(x - 8, pipeY + 27);
    ctx.stroke();
  }

  // Animated air puffs moving from left to right
  for (const puff of airPuffs) {
    ctx.fillStyle = `rgba(186, 230, 253, ${puff.alpha * 0.85})`;
    ctx.beginPath();
    ctx.arc(puff.x, puff.y, puff.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Airflow label
  ctx.fillStyle = "#7dd3fc";
  ctx.font = "13px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Airflow Path", pipeX + pipeWidth / 2, pipeY - 14);
}

// Draw the clickable bellows on the left
function drawBellows() {
  const squeeze = bellowsPress * 18; // Top board dips down when pumped
  const x = bellowsBox.x;
  const y = bellowsBox.y;
  const w = bellowsBox.width;
  const h = bellowsBox.height;

  // Interactive highlight outline (subtle dashed idle cue, bright solid on hover)
  if (gameState === "playing") {
    ctx.save();
    if (bellowsBox.isHovered) {
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 3;
    } else {
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
      ctx.lineWidth = 1.5;
    }
    ctx.beginPath();
    ctx.roundRect(x - 8, y - 8, w + 16, h + 16, 12);
    ctx.stroke();
    ctx.restore();
  }

  // Brass nozzle pointing into the airflow path
  ctx.fillStyle = "#d97706";
  ctx.beginPath();
  ctx.roundRect(x + w - 10, 303, 28, 24, 4);
  ctx.fill();

  // Leather accordion body (compresses when clicked)
  const topY = y + 26 + squeeze;
  const bottomY = y + h - 18;
  ctx.fillStyle = "#7c2d12";
  ctx.strokeStyle = "#431407";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 20, topY);
  ctx.lineTo(x + w - 16, topY + 20);
  ctx.lineTo(x + w - 16, bottomY - 16);
  ctx.lineTo(x + 20, bottomY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Accordion pleat lines
  ctx.strokeStyle = "#9a3412";
  ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    const px = x + 20 + i * 32;
    ctx.beginPath();
    ctx.moveTo(px, topY + i * 4);
    ctx.lineTo(px, bottomY - i * 3);
    ctx.stroke();
  }

  // Top wooden handle board (moves down on squeeze)
  ctx.fillStyle = bellowsBox.isHovered ? "#b45309" : "#92400e";
  ctx.beginPath();
  ctx.roundRect(x, topY - 16, w - 12, 18, 6);
  ctx.fill();

  // Bottom wooden base board
  ctx.fillStyle = "#78350f";
  ctx.beginPath();
  ctx.roundRect(x, bottomY, w - 12, 18, 6);
  ctx.fill();

  // Labels
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 16px system-ui, -apple-system, sans-serif";
  ctx.fillText("Bellows", x + w / 2, y + h + 42);

  if (gameState === "playing") {
    ctx.fillStyle = bellowsBox.isHovered ? "#7dd3fc" : "#38bdf8";
    ctx.font = "bold 13px system-ui, -apple-system, sans-serif";
    ctx.fillText("Click to pump air", x + w / 2, y - 22);
  }
}

// Draw the forge on the right, glowing brighter as temperature rises
function drawForge() {
  const forgeX = 555;
  const forgeY = 195;
  const forgeW = 175;
  const forgeH = 195;

  // Heat ratio from 0 (start) to 1 (target reached)
  const heatRatio = Math.min(
    1,
    (forgeTemp - LEVEL_1.startTemp) / (LEVEL_1.targetTemp - LEVEL_1.startTemp)
  );

  // Chimney
  ctx.fillStyle = "#334155";
  ctx.fillRect(forgeX + 52, forgeY - 52, 70, 56);
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2;
  ctx.strokeRect(forgeX + 52, forgeY - 52, 70, 56);

  // Main stone forge body
  ctx.fillStyle = "#475569";
  ctx.beginPath();
  ctx.roundRect(forgeX, forgeY, forgeW, forgeH, 10);
  ctx.fill();
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Fire chamber opening
  const chamberX = forgeX + 32;
  const chamberY = forgeY + 72;
  const chamberW = forgeW - 64;
  const chamberH = 96;

  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.roundRect(chamberX, chamberY, chamberW, chamberH, [36, 36, 8, 8]);
  ctx.fill();

  // Glow inside the chamber based on heat + recent pump flare
  const glowStrength = Math.min(1, 0.25 + heatRatio * 0.75 + forgeFlare * 0.25);
  const glowColor =
    heatRatio >= 1
      ? `rgba(253, 224, 71, ${glowStrength})`
      : `rgba(249, 115, 22, ${glowStrength})`;

  ctx.fillStyle = glowColor;
  ctx.beginPath();
  ctx.arc(
    chamberX + chamberW / 2,
    chamberY + chamberH - 18,
    24 + heatRatio * 20 + forgeFlare * 8,
    Math.PI,
    0
  );
  ctx.fill();

  // Flame tongue rising inside the chamber
  const flameHeight = 22 + heatRatio * 42 + forgeFlare * 14;
  const flameCenterX = chamberX + chamberW / 2;
  const flameBaseY = chamberY + chamberH - 12;

  ctx.fillStyle = heatRatio >= 0.8 ? "#fef08a" : "#fb923c";
  ctx.beginPath();
  ctx.moveTo(flameCenterX - 20, flameBaseY);
  ctx.quadraticCurveTo(
    flameCenterX,
    flameBaseY - flameHeight,
    flameCenterX + 20,
    flameBaseY
  );
  ctx.closePath();
  ctx.fill();

  // Forge label and temperature badge
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 16px system-ui, -apple-system, sans-serif";
  ctx.fillText("Forge", forgeX + forgeW / 2, forgeY + forgeH + 24);

  ctx.fillStyle = forgeTemp >= LEVEL_1.targetTemp ? "#4ade80" : "#fbbf24";
  ctx.font = "bold 16px system-ui, -apple-system, sans-serif";
  ctx.fillText(`${forgeTemp}°C`, forgeX + forgeW / 2, forgeY + 38);
}

// Draw the bottom control hint
function drawFooterHint() {
  drawFooterBar(
    `Click the bellows to pump air (+${LEVEL_1.tempPerPump}°C per pump) and heat the forge to ${LEVEL_1.targetTemp}°C.`
  );
}

// Draw the Win overlay when target temperature is reached
function drawWinOverlay() {
  ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const card = drawPanelCard(530, 240, "#22c55e");

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#4ade80";
  ctx.font = "bold 28px system-ui, -apple-system, sans-serif";
  ctx.fillText("Forge Lit! Level 1 Complete", canvas.width / 2, card.y + 48);

  ctx.fillStyle = "#e2e8f0";
  ctx.font = "16px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `Target temperature (${LEVEL_1.targetTemp}°C) reached in ${pumpCount} pumps.`,
    canvas.width / 2,
    card.y + 88
  );

  ctx.fillStyle = "#93c5fd";
  ctx.font = "15px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "The forge is now hot! Its energy can power the village's irrigation system.",
    canvas.width / 2,
    card.y + 122
  );

  drawButton(continueButton, "Continue", "#16a34a", "#22c55e", "#86efac");
}

// Draw the Level 2 introduction screen
function drawLevel2IntroScreen() {
  const card = drawPanelCard(680, 272, "#38bdf8");

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 36px system-ui, -apple-system, sans-serif";
  ctx.fillText("Level 2: Guide the Monsoon", canvas.width / 2, card.y + 52);

  ctx.fillStyle = "#fbbf24";
  ctx.font = "bold 16px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "The village's paddy field is drying up! Use the forge's energy to restore its water.",
    canvas.width / 2,
    card.y + 98
  );

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "16px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "Manage the water sluices and redirect airflow with rotating mirror panels.",
    canvas.width / 2,
    card.y + 134
  );

  drawButton(
    startLevel2Button,
    "Start Level 2",
    "#0284c7",
    "#38bdf8",
    "#7dd3fc"
  );
}

// Draw Level 2 top HUD showing gate state, beam alignment, and water progress
function drawLevel2HUD() {
  const roundedWater = Math.round(waterLevel);
  const beamAligned = isBeamAligned();

  ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
  ctx.fillRect(0, 0, canvas.width, 84);
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 84);
  ctx.lineTo(canvas.width, 84);
  ctx.stroke();

  // Level name, gate state, and beam alignment on the left
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 20px system-ui, -apple-system, sans-serif";
  ctx.fillText("Level 2: Guide the Monsoon", 28, 28);

  ctx.fillStyle = !beamAligned
    ? "#f59e0b"
    : sluiceOpen
    ? "#38bdf8"
    : "#93c5fd";
  ctx.font = "bold 14px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    !beamAligned
      ? "Sluice Gate: LOCKED"
      : `Sluice Gate: ${sluiceOpen ? "OPEN" : "READY"}`,
    28,
    58
  );

  ctx.fillStyle = beamAligned ? "#4ade80" : "#fb923c";
  ctx.fillText(
    `Forge Beam: ${beamAligned ? "ALIGNED" : "NOT ALIGNED"}`,
    205,
    58
  );

  // Water level readout on the right
  ctx.textAlign = "right";
  ctx.fillStyle =
    roundedWater >= LEVEL_2.targetWater
      ? "#4ade80"
      : roundedWater <= 15
      ? "#f87171"
      : "#38bdf8";
  ctx.font = "bold 18px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `Paddy Water: ${roundedWater}% / Target: ${LEVEL_2.targetWater}%`,
    canvas.width - 28,
    28
  );

  // Water level progress bar with target marker
  const barX = canvas.width - 298;
  const barY = 48;
  const barWidth = 270;
  const barHeight = 16;
  const fillProgress = Math.min(1, waterLevel / 100);
  const targetMarkerX = barX + barWidth * (LEVEL_2.targetWater / 100);

  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.roundRect(barX, barY, barWidth, barHeight, 8);
  ctx.fill();

  ctx.fillStyle =
    roundedWater >= LEVEL_2.targetWater ? "#22c55e" : "#0ea5e9";
  ctx.beginPath();
  ctx.roundRect(barX, barY, barWidth * fillProgress, barHeight, 8);
  ctx.fill();

  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(barX, barY, barWidth, barHeight, 8);
  ctx.stroke();

  // Target marker tick
  ctx.strokeStyle = "#fde047";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(targetMarkerX, barY - 3);
  ctx.lineTo(targetMarkerX, barY + barHeight + 3);
  ctx.stroke();
}

// Draw the hillside terrain, upper water source, and irrigation channel
function drawHillsideAndWaterSource() {
  // Distant hillside slope
  ctx.fillStyle = "#1e3a2f";
  ctx.beginPath();
  ctx.moveTo(0, 170);
  ctx.lineTo(290, 215);
  ctx.lineTo(420, 360);
  ctx.lineTo(canvas.width, 360);
  ctx.lineTo(canvas.width, canvas.height);
  ctx.lineTo(0, canvas.height);
  ctx.closePath();
  ctx.fill();

  // Lower terraced earth
  ctx.fillStyle = "#162822";
  ctx.fillRect(0, 420, canvas.width, canvas.height - 420);

  // Upper mountain cliff / water source ledge
  ctx.fillStyle = "#334155";
  ctx.beginPath();
  ctx.roundRect(45, 130, 175, 95, 12);
  ctx.fill();
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Monsoon reservoir pool at the top
  ctx.fillStyle = "#0284c7";
  ctx.beginPath();
  ctx.roundRect(62, 148, 140, 44, 10);
  ctx.fill();

  // Water surface highlights
  ctx.strokeStyle = "#7dd3fc";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(76, 164);
  ctx.lineTo(126, 164);
  ctx.moveTo(142, 174);
  ctx.lineTo(186, 174);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 14px system-ui, -apple-system, sans-serif";
  ctx.fillText("Water Source", 132, 114);

  // Irrigation channel from upper reservoir through the sluice gate to the paddy field
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.moveTo(202, 174);
  ctx.lineTo(368, 260);
  ctx.lineTo(368, 296);
  ctx.lineTo(202, 210);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Upstream water always filling up to the gate
  ctx.fillStyle = "#0ea5e9";
  ctx.beginPath();
  ctx.moveTo(202, 180);
  ctx.lineTo(278, 219);
  ctx.lineTo(278, 244);
  ctx.lineTo(202, 204);
  ctx.closePath();
  ctx.fill();

  // Downstream flowing water when sluice gate is open and powered by the beam
  if ((sluiceOpen && isBeamAligned()) || (gateSlide > 0.15 && isBeamAligned())) {
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.moveTo(278, 219);
    ctx.lineTo(368, 265);
    ctx.lineTo(368, 290);
    ctx.lineTo(278, 244);
    ctx.closePath();
    ctx.fill();

    // Animated flow streaks along the channel
    ctx.strokeStyle = "#bae6fd";
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const t = ((waterFlowOffset + i * 10) % 30) / 30;
      const sx = 282 + t * 76;
      const sy = 230 + t * 40;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 12, sy + 6);
      ctx.stroke();
    }
  }
}

// Draw the clickable sluice gate controlling water flow
function drawSluiceGate() {
  const x = sluiceGateBox.x;
  const y = sluiceGateBox.y;
  const w = sluiceGateBox.width;
  const h = sluiceGateBox.height;

  // Interactive highlight outline (subtle dashed idle cue, bright solid on hover)
  const beamAligned = isBeamAligned();
  if (gameState === "level2Playing") {
    ctx.save();
    if (gateLockedFlash > 0) {
      ctx.strokeStyle = `rgba(248, 113, 113, ${gateLockedFlash})`;
      ctx.lineWidth = 3;
    } else if (sluiceGateBox.isHovered) {
      ctx.strokeStyle = beamAligned ? "#38bdf8" : "#f59e0b";
      ctx.lineWidth = 3;
    } else {
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = beamAligned
        ? "rgba(74, 222, 128, 0.55)"
        : "rgba(245, 158, 11, 0.45)";
      ctx.lineWidth = 1.5;
    }
    ctx.beginPath();
    ctx.roundRect(x - 6, y - 6, w + 12, h + 12, 10);
    ctx.stroke();
    ctx.restore();
  }

  // Left and right stone gate pillars
  ctx.fillStyle = "#475569";
  ctx.fillRect(x + 8, y + 18, 14, h - 22);
  ctx.fillRect(x + w - 22, y + 18, 14, h - 22);

  // Top crossbar frame
  ctx.fillStyle = "#64748b";
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 8, w - 8, 14, 4);
  ctx.fill();

  // Sliding wooden/iron gate panel (moves upward when opened)
  const gateY = y + 32 - gateSlide * 38;
  ctx.fillStyle = sluiceOpen ? "#0284c7" : "#b45309";
  ctx.beginPath();
  ctx.roundRect(x + 20, gateY, w - 40, 44, 4);
  ctx.fill();

  ctx.strokeStyle = sluiceOpen ? "#7dd3fc" : "#f59e0b";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Gate handle wheel / crossbar
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(x + w / 2 - 3, y - 4, 6, 16);
  ctx.beginPath();
  ctx.roundRect(x + w / 2 - 14, y - 8, 28, 6, 3);
  ctx.fill();

  // Beam receptor on the bottom of the sluice gate
  ctx.fillStyle = beamAligned ? "#4ade80" : "#334155";
  ctx.strokeStyle = beamAligned ? "#bbf7d0" : "#64748b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h - 4, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Labels above the gate so the beam path below stays clear
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 14px system-ui, -apple-system, sans-serif";
  ctx.fillText("Sluice Gate", x + w / 2, y - 34);

  if (gameState === "level2Playing") {
    if (!beamAligned) {
      ctx.fillStyle = gateLockedFlash > 0 ? "#f87171" : "#fbbf24";
      ctx.font = "bold 13px system-ui, -apple-system, sans-serif";
      ctx.fillText("Needs forge beam!", x + w / 2, y - 18);
    } else {
      ctx.fillStyle = sluiceGateBox.isHovered ? "#7dd3fc" : "#4ade80";
      ctx.font = "bold 13px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        sluiceOpen ? "Powered • Click to close" : "Powered! Click to open",
        x + w / 2,
        y - 18
      );
    }
  }
}

// Draw the activated forge energy conduit, visible beam, and rotatable mirror panel
function drawEnergyBeamAndMirror() {
  const sourceX = 44;
  const sourceY = 334;
  const sourceW = 104;
  const sourceH = 68;
  const beamStartX = sourceX + sourceW;
  const mirrorCenterX = mirrorBox.x + mirrorBox.width / 2;
  const mirrorCenterY = mirrorBox.y + mirrorBox.height / 2;
  const beamAligned = isBeamAligned();

  // Activated forge conduit housing on the lower-left
  ctx.fillStyle = "#475569";
  ctx.beginPath();
  ctx.roundRect(sourceX, sourceY, sourceW, sourceH, 10);
  ctx.fill();
  ctx.strokeStyle = "#f97316";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Hot forge hearth core & glowing brass nozzle pointing right
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.arc(sourceX + 42, mirrorCenterY, 20, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#fb923c";
  ctx.beginPath();
  ctx.arc(sourceX + 42, mirrorCenterY, 15, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.arc(sourceX + 42, mirrorCenterY, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#fbbf24";
  ctx.beginPath();
  ctx.roundRect(sourceX + sourceW - 10, mirrorCenterY - 10, 16, 20, 4);
  ctx.fill();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fde68a";
  ctx.font = "bold 14px system-ui, -apple-system, sans-serif";
  ctx.fillText("Forge Energy", sourceX + sourceW / 2, sourceY + sourceH + 18);

  // Calculate reflected beam endpoint based on mirrorAngle (incoming ray is rightward: 0 rad)
  // For mirror angle theta, reflected direction is 2 * theta
  const twoTheta = ((mirrorAngle * 2) * Math.PI) / 180;
  const dirX = Math.cos(twoTheta);
  const dirY = Math.sin(twoTheta);

  let beamEndX = mirrorCenterX + dirX * 260;
  let beamEndY = mirrorCenterY + dirY * 260;

  // Snap vertical upward beam cleanly to the sluice gate receptor when aligned
  if (beamAligned) {
    beamEndX = sluiceGateBox.x + sluiceGateBox.width / 2;
    beamEndY = sluiceGateBox.y + sluiceGateBox.height - 4;
  } else {
    // Keep reflected beam comfortably inside the canvas area
    beamEndX = Math.max(30, Math.min(canvas.width - 30, beamEndX));
    beamEndY = Math.max(96, Math.min(canvas.height - 52, beamEndY));
  }

  // Draw incoming and reflected airflow/energy beam
  const pulseAlpha = 0.72 + Math.sin(beamPulse) * 0.2;
  ctx.save();
  ctx.lineCap = "round";

  // Soft outer glow (warm forge gold before alignment, green when powering the gate)
  ctx.strokeStyle = beamAligned
    ? `rgba(74, 222, 128, ${pulseAlpha * 0.35})`
    : `rgba(251, 146, 60, ${pulseAlpha * 0.34})`;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(beamStartX, mirrorCenterY);
  ctx.lineTo(mirrorCenterX, mirrorCenterY);
  ctx.lineTo(beamEndX, beamEndY);
  ctx.stroke();

  // Bright core beam
  ctx.strokeStyle = beamAligned
    ? `rgba(134, 239, 172, ${pulseAlpha})`
    : `rgba(253, 224, 71, ${pulseAlpha})`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(beamStartX, mirrorCenterY);
  ctx.lineTo(mirrorCenterX, mirrorCenterY);
  ctx.lineTo(beamEndX, beamEndY);
  ctx.stroke();

  // Arrowhead at the end of the reflected beam
  const tipAngle = Math.atan2(beamEndY - mirrorCenterY, beamEndX - mirrorCenterX);
  ctx.fillStyle = beamAligned ? "#4ade80" : "#fde047";
  ctx.beginPath();
  ctx.moveTo(beamEndX, beamEndY);
  ctx.lineTo(
    beamEndX - Math.cos(tipAngle - 0.45) * 12,
    beamEndY - Math.sin(tipAngle - 0.45) * 12
  );
  ctx.lineTo(
    beamEndX - Math.cos(tipAngle + 0.45) * 12,
    beamEndY - Math.sin(tipAngle + 0.45) * 12
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Mirror interactive outline (subtle dashed idle cue, bright solid on hover)
  if (gameState === "level2Playing") {
    ctx.save();
    if (mirrorBox.isHovered) {
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 3;
    } else {
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = beamAligned
        ? "rgba(74, 222, 128, 0.55)"
        : "rgba(56, 189, 248, 0.45)";
      ctx.lineWidth = 1.5;
    }
    ctx.beginPath();
    ctx.roundRect(
      mirrorBox.x - 4,
      mirrorBox.y - 4,
      mirrorBox.width + 8,
      mirrorBox.height + 8,
      12
    );
    ctx.stroke();
    ctx.restore();
  }

  // Mirror base pedestal
  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.arc(mirrorCenterX, mirrorCenterY, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Rotating mirror panel rotated by mirrorAngle degrees
  ctx.save();
  ctx.translate(mirrorCenterX, mirrorCenterY);
  ctx.rotate((mirrorAngle * Math.PI) / 180);

  ctx.fillStyle = mirrorBox.isHovered ? "#e0f2fe" : "#bae6fd";
  ctx.beginPath();
  ctx.roundRect(-28, -5, 56, 10, 4);
  ctx.fill();

  ctx.strokeStyle = beamAligned ? "#4ade80" : "#0284c7";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  // Mirror labels & rotation hint
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 14px system-ui, -apple-system, sans-serif";
  ctx.fillText(`Mirror (${mirrorAngle}°)`, mirrorCenterX, mirrorBox.y + mirrorBox.height + 12);

  if (gameState === "level2Playing") {
    ctx.fillStyle = beamAligned
      ? "#4ade80"
      : mirrorBox.isHovered
      ? "#7dd3fc"
      : "#38bdf8";
    ctx.font = "bold 13px system-ui, -apple-system, sans-serif";
    ctx.fillText(
      beamAligned ? "Beam aligned!" : "Click to rotate 45°",
      mirrorCenterX,
      mirrorBox.y + mirrorBox.height + 30
    );
  }
}

// Draw the hillside paddy field with rising/falling water and target line
function drawPaddyField() {
  const fieldX = 365;
  const fieldY = 235;
  const fieldW = 365;
  const fieldH = 185;

  const innerX = fieldX + 14;
  const innerY = fieldY + 12;
  const innerW = fieldW - 28;
  const innerH = fieldH - 28;

  // Outer earthen terrace bunds
  ctx.fillStyle = "#5c4033";
  ctx.beginPath();
  ctx.roundRect(fieldX, fieldY, fieldW, fieldH, 10);
  ctx.fill();
  ctx.strokeStyle = "#785545";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Dark soil basin inside the paddy field (looks noticeably drier as water drops)
  const dryRatio = Math.max(0, 1 - waterLevel / 35);
  ctx.fillStyle = waterLevel < 20 ? "#443022" : "#2b2118";
  ctx.beginPath();
  ctx.roundRect(innerX, innerY, innerW, innerH, 6);
  ctx.fill();

  // Subtle dry soil cracks when the paddy water runs low
  if (dryRatio > 0.25) {
    ctx.strokeStyle = `rgba(120, 85, 69, ${dryRatio * 0.65})`;
    ctx.lineWidth = 1.5;
    for (let cx = innerX + 35; cx < innerX + innerW - 35; cx += 75) {
      ctx.beginPath();
      ctx.moveTo(cx, innerY + innerH - 6);
      ctx.lineTo(cx + 12, innerY + innerH - 18);
      ctx.lineTo(cx + 26, innerY + innerH - 10);
      ctx.stroke();
    }
  }

  // Rice shoots planted across the paddy bed (shift from lush green to dry straw if low)
  ctx.strokeStyle = waterLevel < 15 ? "#ca8a04" : "#4ade80";
  ctx.lineWidth = 2;
  for (let rx = innerX + 26; rx < innerX + innerW - 16; rx += 38) {
    const baseY = innerY + innerH - 4;
    ctx.beginPath();
    ctx.moveTo(rx, baseY);
    ctx.lineTo(rx - 6, baseY - 22);
    ctx.moveTo(rx, baseY);
    ctx.lineTo(rx, baseY - 26);
    ctx.moveTo(rx, baseY);
    ctx.lineTo(rx + 6, baseY - 20);
    ctx.stroke();
  }

  // Rising/falling water fill inside the paddy basin
  const fillRatio = Math.max(0, Math.min(1, waterLevel / 100));
  const waterHeight = innerH * fillRatio;
  if (waterHeight > 0) {
    const waterTopY = innerY + innerH - waterHeight;

    ctx.fillStyle = "rgba(14, 165, 233, 0.72)";
    ctx.beginPath();
    ctx.roundRect(innerX, waterTopY, innerW, waterHeight, [0, 0, 6, 6]);
    ctx.fill();

    // Bright water surface line
    ctx.strokeStyle = "#7dd3fc";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(innerX, waterTopY);
    ctx.lineTo(innerX + innerW, waterTopY);
    ctx.stroke();
  }

  // Target water level dashed line (75%)
  const targetY = innerY + innerH * (1 - LEVEL_2.targetWater / 100);
  ctx.save();
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle =
    waterLevel >= LEVEL_2.targetWater ? "#4ade80" : "#fde047";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(innerX, targetY);
  ctx.lineTo(innerX + innerW, targetY);
  ctx.stroke();
  ctx.restore();

  // Target label badge on the right side of the line
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillStyle =
    waterLevel >= LEVEL_2.targetWater ? "#4ade80" : "#fde047";
  ctx.font = "bold 13px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `Target: ${LEVEL_2.targetWater}%`,
    innerX + innerW - 8,
    targetY - 4
  );

  // Clear percentage meter inside the paddy basin
  const roundedWater = Math.round(waterLevel);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle =
    roundedWater >= LEVEL_2.targetWater
      ? "#4ade80"
      : roundedWater <= 15
      ? "#f87171"
      : "#e0f2fe";
  ctx.font = "bold 15px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `Paddy Water: ${roundedWater}%${roundedWater <= 15 && !sluiceOpen ? " (Drying!)" : ""}`,
    innerX + 10,
    innerY + 8
  );

  // Paddy field label
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 16px system-ui, -apple-system, sans-serif";
  ctx.fillText("Hillside Paddy Field", fieldX + fieldW / 2, fieldY + fieldH + 22);
}

// Draw Level 2 bottom hint
function drawLevel2FooterHint() {
  drawFooterBar(
    "1. Click mirror to aim forge beam at sluice gate.   2. Click gate to irrigate before paddy dries!"
  );
}

// Draw Level 2 success overlay when target water level is reached
function drawLevel2WinOverlay() {
  ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const card = drawPanelCard(460, 210, "#22c55e");

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#4ade80";
  ctx.font = "bold 28px system-ui, -apple-system, sans-serif";
  ctx.fillText("Paddy Irrigated! Level 2 Complete", canvas.width / 2, card.y + 52);

  ctx.fillStyle = "#e2e8f0";
  ctx.font = "16px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `Target water level (${LEVEL_2.targetWater}%) reached.`,
    canvas.width / 2,
    card.y + 96
  );

  drawButton(
    level2ContinueButton,
    "Continue",
    "#16a34a",
    "#22c55e",
    "#86efac"
  );
}

// Draw the final completion screen after Level 2
function drawFinalScreen() {
  const card = drawPanelCard(560, 240, "#22c55e");

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#4ade80";
  ctx.font = "bold 40px system-ui, -apple-system, sans-serif";
  ctx.fillText("Monsoon Mastered!", canvas.width / 2, card.y + 60);

  ctx.fillStyle = "#e2e8f0";
  ctx.font = "18px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "The forge is lit and the paddy fields are irrigated.",
    canvas.width / 2,
    card.y + 108
  );

  drawButton(
    finalPlayAgainButton,
    "Play Again",
    "#16a34a",
    "#22c55e",
    "#86efac"
  );

  drawButton(
    finalTitleButton,
    "Return to Title",
    "#0284c7",
    "#38bdf8",
    "#7dd3fc"
  );
}

// Draw Game Over overlay when Level 1 timer runs out
function drawLevel1GameOverOverlay() {
  ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const card = drawPanelCard(480, 224, "#ef4444");

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#f87171";
  ctx.font = "bold 32px system-ui, -apple-system, sans-serif";
  ctx.fillText("Game Over", canvas.width / 2, card.y + 50);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 18px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "The forge went cold! Time ran out.",
    canvas.width / 2,
    card.y + 92
  );

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "14px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `Reach ${LEVEL_1.targetTemp}°C before the ${LEVEL_1.timeLimitSeconds}s timer runs out.`,
    canvas.width / 2,
    card.y + 122
  );

  drawButton(tryAgainButton, "Try Again", "#dc2626", "#ef4444", "#fca5a5");
}

// Draw the Level 1 puzzle scene
function drawLevelScene() {
  drawHUD();
  drawWorkshopAndAirflowPath();
  drawBellows();
  drawForge();
  drawFooterHint();

  if (gameState === "won") {
    drawWinOverlay();
  } else if (gameState === "level1GameOver") {
    drawLevel1GameOverOverlay();
  }
}

// Draw Game Over overlay when the paddy field dries up to 0%
function drawGameOverOverlay() {
  ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const card = drawPanelCard(480, 224, "#ef4444");

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#f87171";
  ctx.font = "bold 32px system-ui, -apple-system, sans-serif";
  ctx.fillText("Game Over", canvas.width / 2, card.y + 50);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 18px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "The paddy field has dried up!",
    canvas.width / 2,
    card.y + 92
  );

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "14px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "Restart from Level 1 to reheat the forge and save the crops.",
    canvas.width / 2,
    card.y + 122
  );

  drawButton(tryAgainButton, "Try Again", "#dc2626", "#ef4444", "#fca5a5");
}

// Draw the Level 2 puzzle scene
function drawLevel2Scene() {
  drawLevel2HUD();
  drawHillsideAndWaterSource();
  drawPaddyField();
  drawEnergyBeamAndMirror();
  drawSluiceGate();
  drawLevel2FooterHint();

  if (gameState === "level2Won") {
    drawLevel2WinOverlay();
  } else if (gameState === "gameOver") {
    drawGameOverOverlay();
  }
}

// Main render function
function draw() {
  drawBackground();

  if (gameState === "title") {
    drawTitleScreen();
  } else if (gameState === "level2Intro") {
    drawLevel2IntroScreen();
  } else if (
    gameState === "level2Playing" ||
    gameState === "level2Won" ||
    gameState === "gameOver"
  ) {
    drawLevel2Scene();
  } else if (gameState === "final") {
    drawFinalScreen();
  } else {
    drawLevelScene();
  }
}

// Main game loop (runs ~60 times per second with frame-rate independent delta time)
function gameLoop(timestamp) {
  let dtSeconds = 1 / 60;
  if (typeof timestamp === "number") {
    if (lastFrameTime !== null) {
      dtSeconds = Math.min(0.1, Math.max(0, (timestamp - lastFrameTime) / 1000));
    }
    lastFrameTime = timestamp;
  }

  update(dtSeconds);
  draw();
  requestAnimationFrame(gameLoop);
}

// Start the loop
requestAnimationFrame(gameLoop);
