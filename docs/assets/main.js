import * as THREE from '../vendor/three.module.min.js';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMobile = window.matchMedia('(max-width: 860px)').matches;
const coarse = window.matchMedia('(pointer: coarse)').matches;
const saveData = !!(navigator.connection && navigator.connection.saveData);
const memory = navigator.deviceMemory || 8;
const no3D = saveData || memory <= 2;
// tablets sit between phone and desktop: touch, a wide viewport, a high pixel ratio.
// treat them as low power so the canvas stays cheap.
const lowPower = isMobile || coarse || saveData || memory <= 4 ||
  (navigator.hardwareConcurrency || 8) <= 4 || window.innerWidth < 1180;
const canvas = document.getElementById('board');

/* ============================================================
   1. THE BOARD — three.js scene
   ============================================================ */

function makeBoardTexture() {
  const c = document.createElement('canvas');
  c.width = lowPower ? 896 : 1536; c.height = lowPower ? 504 : 864;
  const k = c.width / 2048; // keep chalk marks at a constant physical size
  const x = c.getContext('2d');
  x.fillStyle = '#121410';
  x.fillRect(0, 0, c.width, c.height);

  // chalk haze
  for (let i = 0; i < (lowPower ? 26 : 44); i++) {
    const r = (90 + Math.random() * 320) * k;
    const g = x.createRadialGradient(Math.random() * c.width, Math.random() * c.height, 0, 0, 0, r);
    g.addColorStop(0, 'rgba(220,220,205,0.014)');
    g.addColorStop(1, 'rgba(220,220,205,0)');
    x.fillStyle = g;
    x.beginPath();
    x.arc(Math.random() * c.width, Math.random() * c.height, r, 0, Math.PI * 2);
    x.fill();
  }

  // eraser arcs
  x.strokeStyle = 'rgba(210,208,190,0.035)';
  for (let i = 0; i < (lowPower ? 7 : 12); i++) {
    x.lineWidth = (18 + Math.random() * 40) * k;
    x.beginPath();
    const cy = Math.random() * c.height;
    x.moveTo(-100, cy);
    x.bezierCurveTo(c.width * 0.3, cy - 120, c.width * 0.6, cy + 140, c.width + 100, cy - 40);
    x.stroke();
  }

  // ghost equations
  const ghosts = [
    'lim n→∞ (1+1/n)ⁿ = e', '∇ × F = (∂Fz/∂y − ∂Fy/∂z)', 'f(x) = 2⁻ˣ + 1',
    'Σ 1/n² = π²/6', 'e^{iπ} + 1 = 0', '∂u/∂t = α ∇²u', '∫₀¹ x² dx = 1/3',
    'P(A|B) = P(B|A)P(A)/P(B)', 'x² + y² = r²', 'λx. x + 1', 'O(n log n)',
    'if (err) throw err', 'git push origin main', 'await agent.run(task)'
  ];
  x.textBaseline = 'middle';
  for (let i = 0; i < (lowPower ? 14 : 24); i++) {
    const s = (26 + Math.random() * 44) * k;
    x.font = `${Math.random() > 0.45 ? 'italic ' : ''}${s}px Georgia, "Times New Roman", serif`;
    x.fillStyle = `rgba(238,235,220,${0.03 + Math.random() * 0.05})`;
    x.save();
    x.translate(Math.random() * c.width, Math.random() * c.height);
    x.rotate((Math.random() - 0.5) * 0.16);
    x.fillText(ghosts[i % ghosts.length], 0, 0);
    x.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeGlyphTexture(label, accent) {
  const S = 384;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const x = c.getContext('2d');
  x.clearRect(0, 0, S, S);

  const mono = /[{}<>=;/]|^0x|^(async|await|null|git|npm|SELECT|type|if|const|let|def|return|class|import)/i.test(label);
  let size = mono ? 108 : 176;
  const fontOf = (s) => mono
    ? `500 ${s}px "Courier New", Courier, monospace`
    : `italic 600 ${s}px Georgia, "Times New Roman", serif`;

  x.font = fontOf(size);
  let w = x.measureText(label).width;
  if (w > S - 60) {
    size = Math.floor(size * (S - 60) / w);
    x.font = fontOf(size);
    w = x.measureText(label).width;
  }

  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = accent;
  x.globalAlpha = 0.94;
  x.filter = 'blur(0.35px)';
  x.fillText(label, S / 2, S / 2 + 4);

  // chalk tooth: punch tiny holes so the stroke reads dusty
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < (lowPower ? 260 : 520); i++) {
    x.globalAlpha = 0.05 + Math.random() * 0.35;
    x.beginPath();
    x.arc(Math.random() * S, Math.random() * S, Math.random() * 1.6, 0, Math.PI * 2);
    x.fill();
  }
  x.globalCompositeOperation = 'source-over';
  x.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeNoiseBump() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const x = c.getContext('2d');
  const img = x.createImageData(S, S);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 150 + Math.random() * 105;
    img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 4);
  return t;
}

class Board {
  constructor(canvasEl) {
    this.el = canvasEl;
    this.visible = true;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
    this.camera.position.set(0.45, 0.2, 5.5);

    this.renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: !lowPower, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.dpr = Math.min(window.devicePixelRatio || 1, lowPower ? 1 : 1.75);
    this.renderer.setPixelRatio(this.dpr);

    this.clock = new THREE.Clock();
    this.pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    this.scrollProgress = 0;

    this.build();
    this.resize();
    this.bind();
    this.loop = this.loop.bind(this);
    this.renderer.setAnimationLoop(this.loop);
  }

  build() {
    const { scene } = this;

    scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x0a0b08, 0.55));

    const key = new THREE.DirectionalLight(0xfff6e6, 1.75);
    key.position.set(-3.4, 4.2, 4.6);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x9db4ff, 1.25);
    rim.position.set(3.6, 1.2, -2.4);
    scene.add(rim);

    if (!lowPower) {
      const rim2 = new THREE.DirectionalLight(0xffd7b0, 0.55);
      rim2.position.set(-4.2, 0.4, -1.2);
      scene.add(rim2);

      const fill = new THREE.PointLight(0xefc94c, 0.3, 14, 2);
      fill.position.set(2.4, -0.4, 2.2);
      scene.add(fill);
    }

    // board surface
    const boardTex = makeBoardTexture();
    this.board = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 14),
      new THREE.MeshBasicMaterial({ map: boardTex })
    );
    this.board.position.set(0, 0.4, -3.4);
    scene.add(this.board);

    // no mannequin: the notation and the type carry the board
    this.figure = null;

    // floating chalk glyphs
    this.glyphs = new THREE.Group();
    const labels = [
      '∑', '∫₀¹', 'λ', '∂f/∂x', '∇×F', 'e^{iπ}+1=0', 'f(x)=x²', 'lim n→∞',
      '√', 'π', 'θ', 'P(A|B)', 'y=mx+b', '∞', 'Δ', 'dx/dt', 'Σ1/n²=π²/6',
      '{ }', '=>', 'async', '0x1F', 'git push', 'SELECT *', '// TODO', 'npm run build',
      '</>', 'await', 'O(n log n)', 'REST → MCP', 'let x =', 'null'
    ];
    const white = '#f3f0e5';
    // mostly white chalk, with the yellow / blue / red marks from the board
    const accents = [white, '#ffd60a', white, '#4dabf7', white, '#ff453a', white, '#ffd60a', '#4dabf7', white];
    const count = lowPower ? 12 : 24;
    const narrow = window.innerWidth / window.innerHeight < 0.85;

    for (let i = 0; i < count; i++) {
      const label = labels[i % labels.length];
      const tex = makeGlyphTexture(label, accents[i % accents.length]);
      const tinted = accents[i % accents.length] !== white;
      const mat = new THREE.MeshBasicMaterial({
        map: tex, transparent: true, depthWrite: false,
        opacity: (tinted ? 0.24 : 0.15) + Math.random() * 0.22
      });
      const w = narrow ? 0.44 + Math.random() * 0.3 : 0.62 + Math.random() * 0.58;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, w), mat);

      // scatter on a jittered grid so glyphs read as a composed board, not a pile.
      // phones see a narrow slice, so the grid narrows and repeats down the screen.
      const cols = narrow ? 3 : 6;
      const areaW = narrow ? 2.75 : 6.0;
      const areaH = narrow ? 5.2 : 3.4;
      const rows = Math.ceil(count / cols);
      const cw = areaW / cols;
      const ch = areaH / rows;
      const px = -areaW / 2 + (i % cols + 0.5) * cw + (Math.random() - 0.5) * cw * 0.3;
      const py = -areaH / 2 + (Math.floor(i / cols) + 0.5) * ch + (Math.random() - 0.5) * ch * 0.3;

      mesh.position.set(px, py, -1.4 + Math.random() * 2.6);
      mesh.rotation.z = (Math.random() - 0.5) * 0.35;
      if (!narrow && px < 0.35) mat.opacity *= 0.42;
      if (narrow) mat.opacity = Math.min(0.72, mat.opacity * 1.25);
      mesh.userData = {
        baseY: mesh.position.y,
        baseX: mesh.position.x,
        phase: Math.random() * Math.PI * 2,
        speed: 0.16 + Math.random() * 0.34,
        amp: 0.05 + Math.random() * 0.11,
        spin: (Math.random() - 0.5) * 0.05,
        depth: mesh.position.z
      };
      this.glyphs.add(mesh);
    }
    scene.add(this.glyphs);

    // chalk dust
    const dustCount = lowPower ? 70 : 340;
    const pos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 9;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 5.4;
      pos[i * 3 + 2] = -2.4 + Math.random() * 4.6;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(g, new THREE.PointsMaterial({
      color: 0xe9e4d4, size: 0.022, transparent: true, opacity: 0.42,
      depthWrite: false, sizeAttenuation: true
    }));
    scene.add(this.dust);

    this.cameraLook = new THREE.Vector3(0, 0.05, 0);
  }

  bind() {
    window.addEventListener('pointermove', (e) => {
      this.pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      this.pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });

    window.addEventListener('resize', () => this.resize());

    const io = new IntersectionObserver((entries) => {
      this.visible = entries[0].isIntersecting;
    }, { rootMargin: '120px' });
    io.observe(this.el);
  }

  resize() {
    const w = this.el.clientWidth || window.innerWidth;
    const h = this.el.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.9 ? 52 : 42;
    // narrow screens need to stand further back to see the same board
    this.baseZ = 5.5;
    // the silhouette only reads on wide screens; on phones it crowds the type
    if (this.figure) this.figure.visible = w / h >= 0.85;
    if (this.glyphs) this.glyphs.scale.setScalar(1);
    this.camera.updateProjectionMatrix();
  }

  setProgress(p) {
    this.scrollProgress = p;
  }

  loop() {
    if (!this.visible || document.hidden) return;
    const now = performance.now();
    const minGap = lowPower ? 1000 / 30 : 1000 / 60;
    if (now - (this.lastFrame || 0) < minGap) return;
    this.lastFrame = now;
    const t = this.clock.getElapsedTime();
    const p = this.scrollProgress;

    // pointer easing
    this.pointer.x += (this.pointer.tx - this.pointer.x) * 0.05;
    this.pointer.y += (this.pointer.ty - this.pointer.y) * 0.05;

    // camera dolly driven by scroll
    const z = (this.baseZ || 5.5) + p * 1.9;
    const camX = 0.45 - p * 0.2 + this.pointer.x * 0.14;
    const camY = 0.2 + p * 0.08 - this.pointer.y * 0.08;
    this.camera.position.x += (camX - this.camera.position.x) * 0.08;
    this.camera.position.y += (camY - this.camera.position.y) * 0.08;
    this.camera.position.z += (z - this.camera.position.z) * 0.08;
    this.camera.lookAt(this.cameraLook);


    // glyph drift
    this.glyphs.rotation.y = this.pointer.x * 0.05 + p * 0.07;
    this.glyphs.rotation.x = -this.pointer.y * 0.03;
    if (!reduceMotion) {
      this.glyphs.children.forEach((g) => {
        const d = g.userData;
        g.position.y = d.baseY + Math.sin(t * d.speed + d.phase) * d.amp;
        g.position.x = d.baseX + Math.cos(t * d.speed * 0.6 + d.phase) * d.amp * 0.6;
        g.rotation.z += d.spin * 0.006;
        g.material.opacity = THREE.MathUtils.lerp(
          g.material.opacity,
          (0.11 + Math.sin(t * 0.4 + d.phase) * 0.05) + p * 0.12,
          0.02
        );
      });
      this.dust.rotation.y = t * 0.008;
      this.dust.position.y = Math.sin(t * 0.2) * 0.05;
    }

    this.renderer.render(this.scene, this.camera);
  }
}

/* ============================================================
   1b. THE CHALK FIELD — notation drifting behind the page
   ============================================================ */

function initChalkField() {
  const field = document.getElementById('chalk-field');
  if (!field) return;

  // deterministic scatter: the same board every visit
  let seed = 20260419;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const marks = [
    ['dx/dt', 0], ['∫₀¹ f(x)dx', 1], ['λ', 2], ['θ', 0], ['∇×F', 3],
    ['∑', 1], ['√2', 0], ['e^{iπ}+1=0', 2], ['P(A|B)', 0], ['lim n→∞', 1],
    ['π', 0], ['Δ', 3], ['∂f/∂x', 2], ['∞', 0], ['sin²x + cos²x = 1', 1],
    ['{ }', 2], ['=>', 0], ['async', 3], ['git push', 1], ['0x1F', 0],
    ['O(n log n)', 2], ['</>', 0], ['npm run build', 1], ['SELECT *', 3],
    ['y = mx + b', 0], ['x ∈ ℝ', 2], ['1e-6', 1], ['loop()', 0],
    ['Σ 1/n² = π²/6', 3], ['const x =', 2], ['argmax', 0], ['∂/∂t', 1]
  ];
  const tones = ['var(--ink)', 'var(--yellow)', 'var(--blue)', 'var(--red)'];

  const wide = window.innerWidth >= 861;
  const total = wide ? marks.length : 14;
  const cols = wide ? 5 : 2;
  const rows = Math.ceil(total / cols);

  const groups = [0, 1, 2].map((k) => {
    const g = document.createElement('div');
    g.className = 'cf-group cf-group--' + ['a', 'b', 'c'][k];
    field.appendChild(g);
    return g;
  });

  for (let i = 0; i < total; i++) {
    const [label, tone] = marks[i];
    const el = document.createElement('span');
    el.className = 'cf' + (/[a-z]{4}/i.test(label) ? ' cf--mono' : '');
    const big = i % 9 === 0;
    const size = wide
      ? (big ? 38 + rnd() * 18 : 15 + rnd() * 16)
      : (big ? 26 + rnd() * 8 : 13 + rnd() * 11);
    el.textContent = label;
    el.style.setProperty('--x', ((i % cols) + 0.08 + rnd() * 0.84) / cols * 100 + '%');
    el.style.setProperty('--y', ((Math.floor(i / cols)) + 0.08 + rnd() * 0.84) / rows * 100 + '%');
    el.style.setProperty('--s', size.toFixed(0) + 'px');
    el.style.setProperty('--r', ((rnd() - 0.5) * 22).toFixed(1) + 'deg');
    el.style.setProperty('--tone', tones[tone % tones.length]);
    el.style.setProperty('--o', (big ? 0.05 : 0.07 + rnd() * 0.09).toFixed(3));
    groups[tone % groups.length].appendChild(el);
  }

  // depth: the field leans with the pointer and slides a little with the page
  let mx = 0;
  let my = 0;
  let sy = 0;
  let queued = false;
  const paint = () => {
    queued = false;
    field.style.transform = `translate3d(${mx.toFixed(1)}px, ${(my + sy).toFixed(1)}px, 0)`;
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(paint);
  };

  if (wide && !reduceMotion) {
    window.addEventListener('pointermove', (e) => {
      mx = (e.clientX / window.innerWidth - 0.5) * 20;
      my = (e.clientY / window.innerHeight - 0.5) * 12;
      queue();
    }, { passive: true });
  }
  if (!reduceMotion) {
    window.addEventListener('scroll', () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      sy = -(Math.min(1, window.scrollY / max)) * 46;
      queue();
    }, { passive: true });
  }
}

initChalkField();

let board = null;
function bootBoard() {
  if (!canvas || board) return;
  if (no3D) { canvas.style.display = 'none'; return; }
  try {
    board = new Board(canvas);
  } catch (err) {
    console.warn('3D board unavailable', err);
    canvas.style.display = 'none';
  }
}
// let the type paint first; the scene can arrive a beat later
if (canvas) {
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 240));
  if (document.readyState === 'complete') idle(bootBoard, { timeout: 900 });
  else window.addEventListener('load', () => idle(bootBoard, { timeout: 900 }), { once: true });
}

/* ============================================================
   2. SCROLL, METHOD STORY, INTERACTIONS
   ============================================================ */

const gsap = window.gsap;
const ScrollTrigger = window.ScrollTrigger;

function initScroll() {
  if (!gsap) return;

  gsap.registerPlugin(ScrollTrigger);

  let lenis = null;
  if (!reduceMotion && window.Lenis && !coarse) {
    lenis = new window.Lenis({ lerp: 0.1, wheelMultiplier: 1, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);

    document.querySelectorAll('a[href^="#"]').forEach((a) => {
      a.addEventListener('click', (e) => {
        const id = a.getAttribute('href');
        const target = document.querySelector(id);
        if (!target) return;
        e.preventDefault();
        lenis.scrollTo(target, { offset: -10, duration: 1.2 });
      });
    });
  }

  // header
  const head = document.getElementById('site-head');
  ScrollTrigger.create({
    start: 60,
    end: 'max',
    onToggle: (self) => head.classList.toggle('is-stuck', self.isActive)
  });

  // hero scrub
  const hero = document.querySelector('.hero');
  if (hero) {
    ScrollTrigger.create({
      trigger: hero,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      onUpdate: (self) => {
        if (board) board.setProgress(self.progress);
        const inner = hero.querySelector('.hero__inner');
        const foot = hero.querySelector('.hero__foot');
        const fade = Math.max(0, Math.min(1, (self.progress - 0.35) / 0.5));
        if (inner) {
          inner.style.opacity = String(1 - fade);
          inner.style.transform = `translateY(${fade * -40}px)`;
        }
        if (foot) foot.style.opacity = String(1 - Math.min(1, self.progress * 1.25));
        const portrait = hero.querySelector('.hero__portrait');
        if (portrait) {
          portrait.style.opacity = String(1 - fade);
          if (window.innerWidth > 860) {
            portrait.style.transform = `translateY(${fade * -26}px) rotate(-2deg)`;
          }
        }
      }
    });
  }

  // method story
  const method = document.querySelector('.method');
  const figures = [...document.querySelectorAll('.figure')];
  const steps = [...document.querySelectorAll('.step')];
  const railFill = document.querySelector('.rail__line i');
  const railLabel = document.getElementById('rail-label');
  const names = ['Draft', 'Shape', 'Build', 'Ship'];

  // exact path lengths for the "chalk becomes code" draw
  document.querySelectorAll('.figure .precise *').forEach((el) => {
    if (el.tagName !== 'g') el.setAttribute('pathLength', '1');
  });

  let active = 0;
  let lastMethod = 0;
  if (method && figures.length) {
    ScrollTrigger.create({
      trigger: method,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      onUpdate: (self) => {
        const p = self.progress;
        const now = performance.now();
        if (lowPower && now - (lastMethod || 0) < 33) return;
        lastMethod = now;
        if (railFill) railFill.style.width = `${Math.min(100, p * 100)}%`;

        const scaled = Math.min(3.999, p * 4);
        const next = Math.max(0, Math.min(3, Math.floor(scaled)));
        if (next !== active) {
          active = next;
          figures.forEach((f, i) => f.classList.toggle('is-on', i === active));
          steps.forEach((s, i) => s.classList.toggle('is-on', i === active));
          if (railLabel) railLabel.textContent = `0${active + 1} / ${names[active]}`;
        }
        figures.forEach((f, i) => {
          const lp = Math.max(0, Math.min(1, (scaled - i) * 1.05));
          f.style.setProperty('--lp', lp.toFixed(3));
          const chalk = f.querySelector('.chalk');
          if (chalk) chalk.style.opacity = String(1 - lp * 0.55);
        });
      }
    });
  }

  // agent graph
  const copy = {
    tools: ['TOOLS', 'An agent is only as capable as what it can call. I write the tools first: small, typed, and honest about what they change.'],
    context: ['STATE', 'State it can read beats instructions it must remember. Files, database rows, the last result — the loop needs ground truth.'],
    loop: ['LOOP', 'Plan, act, observe, stop. The stop condition is designed up front, not discovered after the fourth wrong turn.'],
    limits: ['LIMITS', 'Every action gets a boundary: what it may touch, spend, and undo. Permissions are part of the system, not a disclaimer.'],
    ship: ['SHIP', 'If it cannot run unattended on my machine, it is not done. Shipping is the test the rest of the design answers to.']
  };
  const edgeMap = {
    tools: [0, 4], context: [1, 4], loop: [0, 1, 2, 3], limits: [2, 5], ship: [3, 5]
  };
  const edges = [...document.querySelectorAll('.graph__edges path')];
  const nodes = [...document.querySelectorAll('.node')];
  const tag = document.getElementById('graph-tag');
  const copyEl = document.getElementById('graph-copy');

  const activate = (node) => {
    const key = node.dataset.node;
    if (!key || !copy[key]) return;
    nodes.forEach((n) => n.classList.toggle('is-active', n === node));
    edges.forEach((e, i) => e.classList.toggle('is-live', edgeMap[key].includes(i)));
    if (tag) tag.textContent = copy[key][0];
    if (copyEl) copyEl.textContent = copy[key][1];
  };

  nodes.forEach((n) => {
    n.addEventListener('click', () => activate(n));
    n.addEventListener('mouseenter', () => activate(n));
    n.addEventListener('focus', () => activate(n));
    n.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(n); }
    });
  });

  ScrollTrigger.refresh();
}

function boot() {
  if (window.gsap && window.ScrollTrigger) {
    initScroll();
  } else {
    window.addEventListener('load', () => initScroll(), { once: true });
  }
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}

window.addEventListener('load', () => {
  if (window.ScrollTrigger) window.ScrollTrigger.refresh();
});
