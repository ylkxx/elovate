/* Elovate — извлечение палитры из картинки/видео и сборка темы */
(() => {
  const FZ = globalThis.FZ;

  function loadImage(src) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => res(img);
      img.onerror = () => rej(new Error('IMG_LOAD'));
      img.src = src;
    });
  }
  function loadVideoFrame(src) {
    return new Promise((res, rej) => {
      const v = document.createElement('video');
      v.crossOrigin = 'anonymous';
      v.muted = true;
      v.preload = 'auto';
      v.src = src;
      v.onloadeddata = () => {
        v.currentTime = Math.min(1, (v.duration || 2) / 3);
      };
      v.onseeked = () => res(v);
      v.onerror = () => rej(new Error('VIDEO_LOAD'));
    });
  }

  function pixels(source) {
    const W = 72, H = 72;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data; // бросит SecurityError если CORS
    const out = [];
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) out.push([d[i], d[i + 1], d[i + 2]]);
    return out;
  }

  function kmeans(px, k = 7, iters = 12) {
    if (!px.length) return [];
    let cents = [];
    for (let i = 0; i < k; i++) cents.push(px[Math.floor((i + 0.5) * px.length / k)].slice());
    let assign = new Array(px.length).fill(0);
    for (let it = 0; it < iters; it++) {
      const sums = cents.map(() => [0, 0, 0, 0]);
      for (let i = 0; i < px.length; i++) {
        const p = px[i];
        let best = 0, bd = Infinity;
        for (let j = 0; j < cents.length; j++) {
          const c = cents[j];
          const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
          if (d < bd) { bd = d; best = j; }
        }
        assign[i] = best;
        const s = sums[best];
        s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
      }
      cents = sums.map((s, j) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : cents[j]));
    }
    const counts = new Array(cents.length).fill(0);
    assign.forEach((a) => counts[a]++);
    return cents
      .map((c, j) => ({ rgb: { r: c[0], g: c[1], b: c[2] }, share: counts[j] / px.length }))
      .filter((c) => c.share > 0.01)
      .sort((a, b) => b.share - a.share);
  }

  const hueDist = (a, b) => {
    const d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
  };

  /** Из кластеров строит тему, которая сочетается с картинкой */
  FZ.buildTheme = (clusters) => {
    const cl = clusters.map((c) => ({ ...c, hsl: FZ.rgbToHsl(c.rgb), hex: FZ.rgbToHex(c.rgb) }));
    const dominant = cl[0] ? cl[0].hsl : { h: 220, s: 0.2, l: 0.2 };
    // акцент: самый «сочный» заметный цвет
    const scored = cl
      .map((c) => ({ c, score: c.hsl.s * (1 - Math.abs(c.hsl.l - 0.55) * 1.4) * Math.pow(c.share, 0.25) }))
      .sort((a, b) => b.score - a.score);
    let acc = scored[0] && scored[0].c.hsl.s > 0.22 ? scored[0].c.hsl : { h: (dominant.h + 180) % 360, s: 0.7, l: 0.55 };
    const accent = FZ.hslHex(acc.h, Math.max(0.6, Math.min(0.95, acc.s)), Math.max(0.5, Math.min(0.64, acc.l)));
    const second = scored.find((x) => hueDist(x.c.hsl.h, acc.h) > 28 && x.c.hsl.s > 0.2);
    const a2 = second ? second.c.hsl : { h: acc.h + 35, s: acc.s, l: acc.l };
    const accent2 = FZ.hslHex(a2.h, Math.max(0.55, Math.min(0.95, a2.s)), Math.max(0.55, Math.min(0.7, a2.l)));
    const darkest = [...cl].sort((a, b) => a.hsl.l - b.hsl.l)[0];
    const base = darkest && darkest.hsl.s > 0.08 ? darkest.hsl : dominant;
    const bs = Math.min(0.45, base.s);
    return {
      accent,
      accent2,
      bg: FZ.hslHex(base.h, bs, 0.06),
      surface: FZ.hslHex(base.h, Math.min(0.35, bs), 0.115),
      text: FZ.hslHex(base.h, 0.25, 0.95),
      muted: FZ.hslHex(base.h, 0.14, 0.66),
      swatches: cl.map((c) => c.hex),
    };
  };

  /** src: dataURL / blob / url; kind: 'image' | 'video' */
  FZ.extractTheme = async (src, kind = 'image') => {
    const media = kind === 'video' ? await loadVideoFrame(src) : await loadImage(src);
    const px = pixels(media);
    return FZ.buildTheme(kmeans(px));
  };
})();
