let particles = [];
let mic;

// --- UI Elements ---
let saveButton, sensitivitySlider, paletteSelector, modeSelector;

// --- Logic variables ---
let sensitivity, palettes, currentPalette, currentMode;

// --- Flowfield variables ---
let flowfield;
let zoff = 0;
let scl = 20; // Scale of the grid

function setup() {
  let cnv = createCanvas(windowWidth, windowHeight);
  cnv.mousePressed(startAudio);

  // --- PALETTE DEFINITIONS ---
  palettes = {
    cool: [color(100, 150, 255), color(150, 200, 255), color(50, 100, 200)],
    warm: [color(255, 100, 100), color(255, 150, 100), color(255, 200, 100)],
    forest: [color(100, 200, 100), color(50, 150, 50), color(150, 255, 150)],
    mono: [color(200, 200, 200), color(150, 150, 150), color(255, 255, 255)]
  };

  // --- UI SETUP ---
  saveButton = select('#saveBtn');
  saveButton.mousePressed(saveArt);
  sensitivitySlider = select('#sensitivitySlider');
  paletteSelector = select('#paletteSelector');
  paletteSelector.changed(onPaletteChange);
  currentPalette = paletteSelector.value();
  modeSelector = select('#modeSelector');
  modeSelector.changed(onModeChange);
  currentMode = modeSelector.value();

  // --- AUDIO SETUP ---
  mic = new p5.AudioIn();
  mic.start();

  // --- PARTICLE & FLOWFIELD SETUP ---
  flowfield = new Array(floor((width / scl) * (height / scl)));
  for (let i = 0; i < 300; i++) {
    particles.push(new Particle());
  }
  
  background(10, 10, 10);
}

function draw() {
  sensitivity = map(sensitivitySlider.value(), 1, 100, 0.05, 0.5);
  let level = mic.getLevel();

  switch (currentMode) {
    case 'particles':
      drawParticlesMode(level, sensitivity);
      break;
    case 'flowfield':
      drawFlowfieldMode(level, sensitivity);
      break;
    case 'burst':
      drawBurstMode(level, sensitivity);
      break;
  }
}

// ===================================================================
//  DRAWING MODES
// ===================================================================

function drawParticlesMode(level, sensitivity) {
  background(10, 10, 10, 35);
  for (let particle of particles) {
    particle.update(level, sensitivity, 'particles');
    particle.show();
  }
}

function drawFlowfieldMode(level, sensitivity) {
  background(10, 10, 10, 25);
  let yoff = 0;
  for (let y = 0; y < floor(height / scl); y++) {
    let xoff = 0;
    for (let x = 0; x < floor(width / scl); x++) {
      let index = x + y * floor(width / scl);
      let angle = noise(xoff, yoff, zoff) * TWO_PI * 4;
      let v = p5.Vector.fromAngle(angle);
      v.setMag(1);
      flowfield[index] = v;
      xoff += 0.1;
    }
    yoff += 0.1;
  }
  zoff += map(level, 0, sensitivity, 0.001, 0.03);

  for (let particle of particles) {
    let x = floor(particle.pos.x / scl);
    let y = floor(particle.pos.y / scl);
    let index = x + y * floor(width / scl);
    let force = flowfield[index];
    if (force) particle.applyForce(force);
    particle.update(level, sensitivity, 'flowfield');
    particle.show();
  }
}

function drawBurstMode(level, sensitivity) {
  background(10, 10, 10, 45);
  for (let i = particles.length - 1; i >= 0; i--) {
    let p = particles[i];
    if (p.isDead()) {
      p.reset();
    }
    p.update(level, sensitivity, 'burst');
    p.show();
  }
}

// ===================================================================
//  EVENT HANDLERS
// ===================================================================

function startAudio() {
  if (getAudioContext().state !== 'running') getAudioContext().resume();
}

function saveArt() {
  saveCanvas('arte-sonora-' + currentMode, 'png');
}

function onPaletteChange() {
  currentPalette = paletteSelector.value();
  for (let particle of particles) {
    particle.recolor();
  }
}

function onModeChange() {
  currentMode = modeSelector.value();
  background(10, 10, 10); // Clear screen on mode change
  for (let particle of particles) {
    particle.reset();
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  flowfield = new Array(floor((width / scl) * (height / scl)));
  onModeChange();
}

// ===================================================================
//  PARTICLE CLASS
// ===================================================================

class Particle {
  constructor() {
    this.baseSize = random(1, 4);
    this.maxSpeed = random(2, 5);
    this.acc = createVector(0, 0);
    this.recolor();
    this.reset();
  }

  reset() {
    this.lifespan = 255;
    this.acc.mult(0);
    if (currentMode === 'burst') {
      this.pos = createVector(width / 2, height / 2);
      this.vel = p5.Vector.random2D().mult(random(0.1, 3));
    } else {
      this.pos = createVector(random(width), random(height));
      this.vel = createVector(0, 0);
    }
  }

  recolor() {
    this.color = random(palettes[currentPalette]);
  }

  applyForce(force) {
    this.acc.add(force);
  }

  isDead() {
    return this.lifespan < 0;
  }

  update(level, sensitivity, mode) {
    switch (mode) {
      case 'particles':
        this.vel = p5.Vector.random2D();
        let speedMultiplier = map(level, 0, sensitivity, 1, 8);
        this.pos.add(this.vel.copy().mult(speedMultiplier));
        break;
      case 'flowfield':
        this.vel.add(this.acc);
        this.vel.limit(this.maxSpeed * map(level, 0, sensitivity, 0.5, 2));
        this.pos.add(this.vel);
        break;
      case 'burst':
        let burstSpeed = map(level, 0, sensitivity, 0, 0.2);
        this.vel.mult(1 + burstSpeed);
        this.pos.add(this.vel);
        this.lifespan -= 1.5;
        break;
    }
    this.currentSize = map(level, 0, sensitivity, this.baseSize, this.baseSize * 12);
    if (mode !== 'burst') this.edges();
  }

  show() {
    let r = red(this.color);
    let g = green(this.color);
    let b = blue(this.color);
    let alpha = (currentMode === 'burst') ? this.lifespan : 150;
    noStroke();
    fill(r, g, b, alpha);
    ellipse(this.pos.x, this.pos.y, this.currentSize);
  }

  edges() {
    if (this.pos.x > width || this.pos.x < 0 || this.pos.y > height || this.pos.y < 0) {
      this.pos = createVector(random(width), random(height));
    }
  }
}