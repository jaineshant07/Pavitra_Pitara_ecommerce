(function () {
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  function prefersReducedMotion() {
    return reducedMotionQuery.matches;
  }

  function initHeroPetals(canvas) {
    if (!canvas || prefersReducedMotion()) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const colors = ['#E2790B', '#F59E0B', '#D97706', '#B8862B'];
    const isMobile = window.innerWidth < 640;
    const count = isMobile ? 14 : 22;
    let width = 0;
    let height = 0;
    let rafId = null;
    let lastTime = 0;

    function resize() {
      const rect = canvas.parentElement.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const petals = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * 1000,
      y: Math.random() * 600,
      r: 4 + (idx % 4) * 1.4,
      vy: 18 + (idx % 5) * 6,
      vx: -8 + (idx % 3) * 8,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 1.4,
      color: colors[idx % colors.length],
      alpha: 0.45 + (idx % 4) * 0.1
    }));

    resize();
    window.addEventListener('resize', resize, { passive: true });

    function step(ts) {
      if (document.visibilityState === 'hidden' || prefersReducedMotion()) {
        rafId = null;
        return;
      }
      if (!lastTime) lastTime = ts;
      const dt = Math.min((ts - lastTime) / 1000, 0.05);
      lastTime = ts;

      ctx.clearRect(0, 0, width, height);
      for (const p of petals) {
        p.y += p.vy * dt;
        p.x += (p.vx + Math.sin(ts * 0.001 + p.r) * 10) * dt;
        p.rot += p.vrot * dt;

        if (p.y > height + 16) {
          p.y = -12;
          p.x = Math.random() * width;
        }
        if (p.x > width + 16) p.x = -12;
        if (p.x < -16) p.x = width + 12;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r * 1.3, p.r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = requestAnimationFrame(step);
    }

    function start() {
      if (rafId === null && document.visibilityState === 'visible' && !prefersReducedMotion()) {
        lastTime = 0;
        rafId = requestAnimationFrame(step);
      }
    }

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        start();
      }
    });

    start();
  }

  function triggerPetalBurst(canvas) {
    if (!canvas || prefersReducedMotion()) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ['#E2790B', '#F59E0B', '#B8862B', '#B01418'];
    const cx = width / 2;
    const cy = Math.min(height * 0.35, 280);
    const particles = Array.from({ length: 34 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 34 + (Math.random() - 0.5) * 0.25;
      const speed = 120 + Math.random() * 200;
      return {
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 70,
        r: 4 + (i % 4) * 1.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 4,
        color: colors[i % colors.length],
        life: 1.0
      };
    });

    let last = 0;
    function frame(ts) {
      if (document.visibilityState === 'hidden' || prefersReducedMotion()) {
        ctx.clearRect(0, 0, width, height);
        return;
      }
      if (!last) last = ts;
      const dt = Math.min((ts - last) / 1000, 0.05);
      last = ts;

      ctx.clearRect(0, 0, width, height);
      let alive = false;
      for (const p of particles) {
        p.vy += 260 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        p.life -= dt * 0.65;
        if (p.life > 0) {
          alive = true;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r * 1.35, p.r * 0.72, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      if (alive) {
        requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    }

    requestAnimationFrame(frame);
  }

  function initScrollReveal() {
    if (prefersReducedMotion() || !('IntersectionObserver' in window)) return;
    const targets = document.querySelectorAll('.reveal');
    if (!targets.length) return;

    document.documentElement.classList.add('motion-ready');
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -20px 0px' }
    );

    targets.forEach((node) => {
      const rect = node.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.95) {
        node.classList.add('is-visible');
      } else {
        observer.observe(node);
      }
    });
  }

  window.PPMotion = {
    initHeroPetals,
    triggerPetalBurst,
    initScrollReveal
  };
})();
