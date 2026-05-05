const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const scoreEl = document.getElementById('scoreVal');
const levelEl = document.getElementById('levelVal');
const livesEl = document.getElementById('livesVal');
const distEl = document.getElementById('distVal');
const levelBadge = document.getElementById('levelBadge');

let W, H;
function resize() {
  W = canvas.width = window.innerWidth;
  H = canvas.height = window.innerHeight;
}
resize();
window.addEventListener('resize', () => { resize(); if(game) game.init(); });

const LANES = 3;
const ROAD_TOP_FRAC = 0.35;

function laneY(lane) {
  const roadTop = H * ROAD_TOP_FRAC;
  const roadH = H * 0.55;
  const laneHeight = roadH / LANES;
  return roadTop + laneHeight * lane + laneHeight * 0.5;
}

const COLORS = {
  sky2: '#4A90D9', sky1: '#87CEEB',
  road: '#555', road2: '#444',
  grass: '#4CAF50', grassDark: '#388E3C',
  biker: '#FF6B35', wheel: '#333', visor: '#00BCD4',
  dog: '#8B4513', dogEar: '#6D3410', dogTongue: '#FF69B4',
  star: '#FFD700', cloud: 'rgba(255,255,255,0.85)'
};

let game;

class Game {
  constructor() { this.init(); }

  init() {
    this.running = false;
    this.score = 0;
    this.level = 1;
    this.lives = 3;
    this.dist = 0;
    this.speed = 4;
    this.spawnRate = 120;
    this.frameCount = 0;
    this.levelDist = [0, 600, 1400, 2500, 4000];
    this.bgX = 0;
    this.roadMarkX = 0;
    this.biker = { lane: 1, x: 110, y: laneY(1), vy: 0, jumping: false, invincible: 0, flash: false };
    this.dogs = [];
    this.obstacles = [];
    this.stars = [];
    this.clouds = [{x:100,y:40,w:90},{x:350,w:120,y:25},{x:600,w:70,y:55}];
    this.particles = [];
    this.finished = false;
    this.shaking = 0;
  }

  start() {
    this.running = true;
    overlay.style.display = 'none';
    this.loop();
  }

  loop() {
    if (!this.running) return;
    this.update();
    this.draw();
    requestAnimationFrame(() => this.loop());
  }

  update() {
    this.frameCount++;
    this.dist += this.speed * 0.15;
    this.score = Math.floor(this.dist * 1.5);
    scoreEl.textContent = this.score;
    distEl.textContent = Math.floor(this.dist) + 'm';

    // Level progression
    let newLevel = 1;
    for (let i = this.levelDist.length - 1; i >= 0; i--) {
      if (this.dist >= this.levelDist[i]) { newLevel = i + 1; break; }
    }
    if (newLevel > this.level) {
      this.level = newLevel;
      this.speed = 4 + (this.level - 1) * 1.2;
      this.spawnRate = Math.max(50, 120 - this.level * 15);
      levelEl.textContent = this.level;
      this.showLevelUp();
    }

    if (this.dist >= 5000 && !this.finished) {
      this.finished = true;
      this.win();
      return;
    }

    const b = this.biker;
    const groundY = laneY(b.lane);
    if (b.jumping) {
      b.y += b.vy;
      b.vy += 0.8;
      if (b.y >= groundY) { b.y = groundY; b.jumping = false; b.vy = 0; }
    } else {
      b.y += (groundY - b.y) * 0.2;
    }
    if (b.invincible > 0) { b.invincible--; b.flash = this.frameCount % 6 < 3; }
    else b.flash = false;

    this.clouds.forEach(c => { c.x -= this.speed * 0.3; if (c.x + c.w < 0) c.x = W + 20; });

    if (this.frameCount % this.spawnRate === 0) {
      const numDogs = Math.min(this.level, 3);
      const usedLanes = new Set();
      for (let i = 0; i < numDogs; i++) {
        let lane;
        do { lane = Math.floor(Math.random() * LANES); } while (usedLanes.has(lane));
        usedLanes.add(lane);
        this.dogs.push({ x: W + 60 + i * 40, lane, y: laneY(lane), phase: 0, catchAnim: 0 });
      }
    }

    if (this.level >= 2 && this.frameCount % 200 === 0) {
      const lane = Math.floor(Math.random() * LANES);
      this.obstacles.push({ x: W + 40, lane, y: laneY(lane) });
    }

    if (this.frameCount % 90 === 0) {
      const lane = Math.floor(Math.random() * LANES);
      this.stars.push({ x: W + 30, lane, y: laneY(lane) - 20, collected: false });
    }

    this.dogs = this.dogs.filter(d => {
      d.x -= this.speed * 1.4;
      d.phase += 0.25;
      d.y += (laneY(d.lane) - d.y) * 0.15;
      if (d.x < -80) return false;
      if (d.catchAnim > 0) d.catchAnim--;
      if (!b.invincible && !b.flash && Math.abs(d.x - b.x) < 38 && Math.abs(d.y - b.y) < 28) {
        d.catchAnim = 20;
        this.hit();
      }
      return true;
    });

    this.obstacles = this.obstacles.filter(o => {
      o.x -= this.speed;
      o.y += (laneY(o.lane) - o.y) * 0.15;
      if (o.x < -50) return false;
      if (!b.invincible && !b.flash && Math.abs(o.x - b.x) < 34 && Math.abs(o.y - b.y) < 24) {
        this.hit();
        return false;
      }
      return true;
    });

    this.stars = this.stars.filter(s => {
      s.x -= this.speed;
      s.y = laneY(s.lane) - 22 + Math.sin(this.frameCount * 0.08) * 5;
      if (s.x < -20) return false;
      if (!s.collected && Math.abs(s.x - b.x) < 30 && Math.abs(s.y - b.y) < 30) {
        s.collected = true;
        this.score += 50;
        this.spawnParticles(s.x, s.y, '#FFD700');
        return false;
      }
      return !s.collected;
    });

    this.particles = this.particles.filter(p => {
      p.x += p.vx; p.y += p.vy; p.vy += 0.15; p.life--;
      return p.life > 0;
    });

    if (this.shaking > 0) this.shaking--;
    this.bgX = (this.bgX - this.speed * 0.5) % W;
    this.roadMarkX = (this.roadMarkX - this.speed) % 120;
  }

  hit() {
    if (this.biker.invincible > 0) return;
    this.lives--;
    livesEl.textContent = this.lives;
    this.biker.invincible = 80;
    this.shaking = 15;
    this.spawnParticles(this.biker.x, this.biker.y, '#FF3333');
    if (this.lives <= 0) setTimeout(() => this.gameOver(), 200);
  }

  spawnParticles(x, y, color) {
    for (let i = 0; i < 12; i++) {
      const angle = (Math.PI * 2 / 12) * i;
      this.particles.push({
        x, y, vx: Math.cos(angle) * (2 + Math.random() * 3),
        vy: Math.sin(angle) * (2 + Math.random() * 3) - 2,
        color, life: 30 + Math.random() * 20, size: 3 + Math.random() * 4
      });
    }
  }

  showLevelUp() {
    levelBadge.style.opacity = '1';
    setTimeout(() => levelBadge.style.opacity = '0', 1500);
  }

  jump() {
    if (!this.biker.jumping) { this.biker.jumping = true; this.biker.vy = -13; }
  }

  changeLane(dir) {
    const b = this.biker;
    const newLane = Math.max(0, Math.min(LANES - 1, b.lane + dir));
    if (newLane !== b.lane) b.lane = newLane;
  }

  draw() {
    const shakeX = this.shaking > 0 ? (Math.random() - 0.5) * 6 : 0;
    const shakeY = this.shaking > 0 ? (Math.random() - 0.5) * 4 : 0;
    ctx.save();
    ctx.translate(shakeX, shakeY);

    const roadTop = H * ROAD_TOP_FRAC;
    const roadH = H * 0.55;

    ctx.fillStyle = COLORS.sky2;
    ctx.fillRect(0, 0, W, roadTop * 0.6);
    ctx.fillStyle = COLORS.sky1;
    ctx.fillRect(0, roadTop * 0.6, W, roadTop * 0.4 + 2);

    ctx.fillStyle = '#FFF176';
    ctx.beginPath(); ctx.arc(W * 0.85, 50, 35, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFEE58';
    ctx.beginPath(); ctx.arc(W * 0.85, 50, 28, 0, Math.PI * 2); ctx.fill();

    this.clouds.forEach(cl => this.drawCloud(cl.x, cl.y, cl.w));
    this.drawBuildings(roadTop);

    ctx.fillStyle = COLORS.grass;
    ctx.fillRect(0, roadTop - 2, W, 18);
    ctx.fillStyle = COLORS.grassDark;
    ctx.fillRect(0, roadTop + roadH, W, H - roadTop - roadH);

    ctx.fillStyle = COLORS.road;
    ctx.fillRect(0, roadTop + 14, W, roadH - 14);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, roadTop + 14, W, 8);

    ctx.setLineDash([60, 60]);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    for (let i = 1; i < LANES; i++) {
      const y = roadTop + 14 + (roadH - 14) * (i / LANES);
      ctx.beginPath(); ctx.moveTo(this.roadMarkX, y); ctx.lineTo(W + 120, y); ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, roadTop + 14); ctx.lineTo(W, roadTop + 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, roadTop + roadH); ctx.lineTo(W, roadTop + roadH); ctx.stroke();

    const progress = Math.min(this.dist / 5000, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(W * 0.1, roadTop - 12, W * 0.8, 6);
    ctx.fillStyle = '#FFD700';
    ctx.fillRect(W * 0.1, roadTop - 12, W * 0.8 * progress, 6);
    ctx.fillStyle = '#FF6B35';
    ctx.fillRect(W * 0.1 + W * 0.8 * progress - 3, roadTop - 16, 6, 14);

    this.stars.forEach(s => this.drawStar(s.x, s.y));
    this.obstacles.forEach(o => this.drawObstacle(o.x, o.y));
    this.dogs.forEach(d => this.drawDog(d.x, d.y, d.phase, d.catchAnim > 0));
    if (!this.biker.flash) this.drawBiker(this.biker.x, this.biker.y);

    this.particles.forEach(p => {
      ctx.globalAlpha = p.life / 50;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  drawCloud(x, y, w) {
    ctx.fillStyle = COLORS.cloud;
    const h = w * 0.45;
    ctx.beginPath(); ctx.ellipse(x + w * 0.3, y + h * 0.6, w * 0.3, h * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + w * 0.6, y + h * 0.5, w * 0.35, h * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + w * 0.85, y + h * 0.65, w * 0.22, h * 0.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x + w * 0.1, y + h * 0.55, w * 0.8, h * 0.45);
  }

  drawBuildings(roadTop) {
    const buildings = [
      {x:50,w:60,h:90,c:'#7986CB'},{x:120,w:45,h:70,c:'#5C6BC0'},
      {x:200,w:80,h:110,c:'#7E57C2'},{x:310,w:55,h:80,c:'#9575CD'},
      {x:400,w:70,h:95,c:'#6573C3'},{x:490,w:50,h:65,c:'#8559DA'},
      {x:570,w:90,h:105,c:'#5E35B1'},{x:680,w:55,h:75,c:'#673AB7'}
    ];
    buildings.forEach(b => {
      const bx = ((b.x + this.bgX * 0.4) % (W + 120)) - 60;
      ctx.fillStyle = b.c;
      ctx.fillRect(bx, roadTop - b.h, b.w, b.h);
      ctx.fillStyle = 'rgba(255,255,150,0.5)';
      for (let wx = bx + 8; wx < bx + b.w - 8; wx += 15) {
        for (let wy = roadTop - b.h + 10; wy < roadTop - 10; wy += 18) {
          if (Math.random() > 0.4) ctx.fillRect(wx, wy, 8, 10);
        }
      }
    });
  }

  drawBiker(x, y) {
    ctx.save(); ctx.translate(x, y);
    const bob = Math.sin(this.frameCount * 0.2) * 1.5;

    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(0, 16, 28, 7, 0, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = COLORS.wheel;
    ctx.beginPath(); ctx.arc(-24, 12, 11, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(24, 12, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#999';
    ctx.beginPath(); ctx.arc(-24, 12, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(24, 12, 5, 0, Math.PI * 2); ctx.fill();
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 3) {
      ctx.strokeStyle = '#bbb'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-24 + Math.cos(a + this.frameCount * 0.3) * 5, 12 + Math.sin(a + this.frameCount * 0.3) * 5);
      ctx.lineTo(-24 + Math.cos(a + this.frameCount * 0.3) * 10, 12 + Math.sin(a + this.frameCount * 0.3) * 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(24 + Math.cos(a + this.frameCount * 0.3) * 5, 12 + Math.sin(a + this.frameCount * 0.3) * 5);
      ctx.lineTo(24 + Math.cos(a + this.frameCount * 0.3) * 10, 12 + Math.sin(a + this.frameCount * 0.3) * 10);
      ctx.stroke();
    }

    ctx.fillStyle = COLORS.biker;
    ctx.beginPath(); ctx.roundRect(-20, -2 + bob, 40, 14, 6); ctx.fill();
    ctx.fillStyle = '#888';
    ctx.fillRect(-28, 4 + bob, 8, 4);
    ctx.fillStyle = '#FFEE58';
    ctx.beginPath(); ctx.arc(26, 2 + bob, 5, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#3F51B5';
    ctx.beginPath(); ctx.roundRect(-8, -22 + bob, 16, 22, 4); ctx.fill();
    ctx.fillStyle = '#FF7043';
    ctx.beginPath(); ctx.arc(3, -28 + bob, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#E53935';
    ctx.beginPath(); ctx.arc(3, -29 + bob, 10, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COLORS.visor;
    ctx.beginPath(); ctx.arc(5, -26 + bob, 6, -0.3, Math.PI * 0.5); ctx.fill();

    ctx.strokeStyle = '#3F51B5'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(4, -16 + bob); ctx.lineTo(18, -8 + bob); ctx.stroke();
    ctx.strokeStyle = '#555'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(18, -8 + bob); ctx.lineTo(26, -4 + bob); ctx.stroke();

    ctx.restore();
  }

  drawDog(x, y, phase, catching) {
    ctx.save(); ctx.translate(x, y);
    const legAnim = Math.sin(phase) * 8;

    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(0, 14, 22, 6, 0, 0, Math.PI * 2); ctx.fill();

    if (catching) {
      ctx.fillStyle = 'rgba(255,50,50,0.25)';
      ctx.beginPath(); ctx.arc(0, 0, 35, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = COLORS.dog;
    ctx.beginPath(); ctx.roundRect(-20, -10, 40, 22, 8); ctx.fill();
    ctx.fillStyle = '#6D3410';
    ctx.beginPath(); ctx.ellipse(-5, -2, 6, 4, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(10, 5, 5, 3, -0.2, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = COLORS.dog;
    ctx.beginPath(); ctx.ellipse(-18, -14, 14, 11, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#A0522D';
    ctx.beginPath(); ctx.ellipse(-24, -11, 8, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#333';
    ctx.beginPath(); ctx.ellipse(-27, -13, 3, 2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COLORS.dogTongue;
    ctx.beginPath(); ctx.ellipse(-27, -8 + Math.abs(Math.sin(phase)) * 3, 4, 5, 0.2, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-16, -17, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.arc(-15, -17, 2, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = COLORS.dogEar;
    ctx.beginPath(); ctx.moveTo(-10, -22); ctx.lineTo(-5, -10); ctx.lineTo(-18, -10); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-22, -22); ctx.lineTo(-18, -10); ctx.lineTo(-28, -12); ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#7A3B10';
    ctx.beginPath(); ctx.roundRect(-14, 10, 8, 12 + legAnim, 4); ctx.fill();
    ctx.beginPath(); ctx.roundRect(2, 10, 8, 12 - legAnim, 4); ctx.fill();
    ctx.beginPath(); ctx.roundRect(10, 10, 8, 12 + legAnim * 0.7, 4); ctx.fill();
    ctx.beginPath(); ctx.roundRect(-6, 10, 8, 12 - legAnim * 0.7, 4); ctx.fill();

    ctx.strokeStyle = COLORS.dog; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.quadraticCurveTo(30 + Math.sin(phase * 2) * 8, -15, 24 + Math.sin(phase * 2) * 6, -20);
    ctx.stroke();

    if (catching) {
      ctx.fillStyle = '#FF5252';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('ARF!', -30, -38);
    }
    ctx.restore();
  }

  drawObstacle(x, y) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = '#795548';
    ctx.fillRect(-16, -20, 32, 28);
    ctx.fillStyle = '#A1887F';
    ctx.fillRect(-18, -24, 36, 8);
    ctx.fillStyle = '#6D4C41';
    for (let i = 0; i < 3; i++) ctx.fillRect(-12 + i * 10, -18, 6, 22);
    ctx.restore();
  }

  drawStar(x, y) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = COLORS.star;
    ctx.shadowColor = '#FFD700'; ctx.shadowBlur = 8;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * 4 * Math.PI / 5) - Math.PI / 2;
      const b = (i * 4 * Math.PI / 5 + 2 * Math.PI / 5) - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
      else ctx.lineTo(Math.cos(a) * 10, Math.sin(a) * 10);
      ctx.lineTo(Math.cos(b) * 5, Math.sin(b) * 5);
    }
    ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  gameOver() {
    this.running = false;
    const h = overlay.querySelector('h1');
    const p = overlay.querySelector('p');
    const sl = overlay.querySelector('.slogan');
    const btn = overlay.querySelector('button');
    h.textContent = '💀 CAUGHT!';
    p.textContent = `You got caught by the dogs!\nFinal Score: ${this.score}`;
    sl.textContent = '"Vaada machi... inaikku un kaalu thaan enakku bajji!"';
    btn.textContent = 'TRY AGAIN';
    overlay.style.display = 'flex';
    btn.onclick = () => { game = new Game(); game.start(); };
  }

  win() {
    this.running = false;
    const h = overlay.querySelector('h1');
    const p = overlay.querySelector('p');
    const sl = overlay.querySelector('.slogan');
    const btn = overlay.querySelector('button');
    h.textContent = '🏆 YOU WON!';
    p.textContent = `You escaped all the dogs!\nFinal Score: ${this.score}`;
    sl.textContent = '"Chee po naaye... naan thaan inga king!"';
    btn.textContent = 'PLAY AGAIN';
    overlay.style.display = 'flex';
    btn.onclick = () => { game = new Game(); game.start(); };
  }
}

// Input handling
document.addEventListener('keydown', e => {
  if (!game || !game.running) return;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); game.jump(); }
  if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); game.changeLane(1); }
  if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); game.changeLane(1); }
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); game.changeLane(-1); }
});

document.getElementById('btnJump').addEventListener('touchstart', e => { e.preventDefault(); if(game) game.jump(); });
document.getElementById('btnLeft').addEventListener('touchstart', e => { e.preventDefault(); if(game) game.changeLane(-1); });
document.getElementById('btnRight').addEventListener('touchstart', e => { e.preventDefault(); if(game) game.changeLane(1); });
document.getElementById('btnJump').addEventListener('mousedown', () => { if(game) game.jump(); });
document.getElementById('btnLeft').addEventListener('mousedown', () => { if(game) game.changeLane(-1); });
document.getElementById('btnRight').addEventListener('mousedown', () => { if(game) game.changeLane(1); });

document.getElementById('startBtn').onclick = () => {
  game = new Game();
  game.start();
};

game = new Game();
