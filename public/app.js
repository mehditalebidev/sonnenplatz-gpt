const canvas = document.querySelector('#city');
const ctx = canvas.getContext('2d');
const slider = document.querySelector('#time');
const zone = 'Europe/Berlin';
const rad = Math.PI / 180;
const formatDate = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const offsetFormat = new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'shortOffset' });
let data, scenes, selected = 0, minute = 720, today, timer, size = { w: 0, h: 0, dpr: 1 };

function munichParts(date) {
  return Object.fromEntries(formatDate.formatToParts(date).filter(p => p.type !== 'literal').map(p => [p.type, +p.value]));
}
function munichDate(m) {
  const guess = Date.UTC(today.year, today.month - 1, today.day, Math.floor(m / 60), m % 60);
  const zoneName = offsetFormat.formatToParts(new Date(guess)).find(p => p.type === 'timeZoneName').value;
  const match = zoneName.match(/GMT([+-])(\d+)(?::(\d+))?/);
  const offset = match ? (match[1] === '+' ? 1 : -1) * (+match[2] * 60 + +(match[3] || 0)) : 0;
  return new Date(guess - offset * 60000);
}
function solar(date) {
  const d = date.getTime() / 86400000 + 2440587.5 - 2451545;
  const m = rad * (357.5291 + .98560028 * d);
  const l = m + rad * (1.9148 * Math.sin(m) + .02 * Math.sin(2 * m) + .0003 * Math.sin(3 * m)) + rad * 102.9372 + Math.PI;
  const decl = Math.asin(Math.sin(l) * Math.sin(rad * 23.4397));
  const ra = Math.atan2(Math.sin(l) * Math.cos(rad * 23.4397), Math.cos(l));
  const hour = rad * (280.16 + 360.9856235 * d + 11.576) - ra;
  const phi = 48.14 * rad;
  return {
    alt: Math.asin(Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(hour)),
    az: (Math.atan2(Math.sin(hour), Math.cos(hour) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi)) + Math.PI + 2 * Math.PI) % (2 * Math.PI)
  };
}
function inPolygon(point, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a[1] > point[1]) !== (b[1] > point[1]) && point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
function shadowed(point, sun, buildings) {
  if (sun.alt <= 0) return true;
  const vx = Math.sin(sun.az), vy = -Math.cos(sun.az), slope = Math.tan(sun.alt);
  const maxDistance = Math.min(450, 80 / slope);
  for (const b of buildings) {
    const [minX, minY, maxX, maxY] = b.box;
    if (point[0] < minX && vx <= 0 || point[0] > maxX && vx >= 0 || point[1] < minY && vy <= 0 || point[1] > maxY && vy >= 0) continue;
    if (Math.max(minX - point[0], point[0] - maxX, minY - point[1], point[1] - maxY) > maxDistance) continue;
    if (inPolygon(point, b.points)) return true;
    const p = b.points;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], c = p[(i + 1) % p.length], ex = c[0] - a[0], ey = c[1] - a[1];
      const divisor = vx * ey - vy * ex;
      if (Math.abs(divisor) < 1e-9) continue;
      const dx = a[0] - point[0], dy = a[1] - point[1];
      const distance = (dx * ey - dy * ex) / divisor;
      const edge = (dx * vy - dy * vx) / divisor;
      if (distance >= 0 && distance <= maxDistance && edge >= 0 && edge <= 1 && b.height > distance * slope) return true;
    }
  }
  return false;
}
function sunlight(scene, sun) {
  if (sun.alt <= 0) return false;
  return scene.samples.filter(p => !shadowed(p, sun, scene.nearby)).length > scene.samples.length / 2;
}
function clock(m) { return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
function forecast(scene, now, isSunny) {
  const until = isSunny ? 'Sun until ' : 'Sun from ';
  for (let m = Math.ceil((minute + 5) / 10) * 10; m < 1440; m += 10) {
    const sun = solar(munichDate(m));
    if (sun.alt <= 0 && isSunny) return 'Sun until ' + clock(m - 10);
    if (sun.alt <= 0) continue;
    if (sunlight(scene, sun) !== isSunny) return until + clock(m);
  }
  return isSunny ? 'Sun until sunset' : now.alt <= 0 ? 'After dark' : 'No more sun today';
}
function project(x, y, z = 0) {
  const scale = Math.min((size.w - 35) / 830, (size.h - 160) / 455) * (size.w < 740 ? 1.05 : 1.13);
  return [size.w * (size.w < 740 ? .5 : .51) + (x - y) * .82 * scale,
    size.h * (size.w < 740 ? .52 : .52) + (x + y) * .42 * scale - z * 1.12 * scale];
}
function shape(points, z = 0) {
  ctx.beginPath();
  points.forEach(([x, y], i) => { const [px, py] = project(x, y, z); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
  ctx.closePath();
}
function drawScene(scene, sun) {
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, sun.alt > 0 ? '#f5edd6' : '#d8ded9'); sky.addColorStop(1, '#e5ebdd');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  const corners = [[-340, -340], [340, -340], [340, 340], [-340, 340]];
  shape(corners.map(([x, y]) => [x, y + 11])); ctx.fillStyle = '#d0c7a8'; ctx.fill();
  shape(corners); ctx.fillStyle = '#e5e6cb'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fbf7df'; ctx.stroke();
  ctx.save(); shape(corners); ctx.clip();
  for (const [points, type] of scene.land) {
    shape(points); ctx.fillStyle = type === 'water' ? '#a5cdd0' : type === 'garden' ? '#c5d9a9' : '#c8d9ae'; ctx.fill();
  }
  for (const [points, width] of scene.roads) {
    if (points.length < 2) continue;
    ctx.beginPath(); points.forEach(([x, y], i) => { const p = project(x, y); i ? ctx.lineTo(...p) : ctx.moveTo(...p); });
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1, width * Math.min(w / 830, h / 600) * 1.1);
    ctx.strokeStyle = width === 2 ? '#f6f1d9' : '#faf6e8'; ctx.stroke();
  }
  const lit = sun.alt > .02;
  if (lit) {
    ctx.fillStyle = 'rgba(58,84,83,.20)';
    for (const b of scene.buildings) {
      const dx = Math.max(-240, Math.min(240, -Math.sin(sun.az) * b.height / Math.tan(sun.alt)));
      const dy = Math.max(-240, Math.min(240, Math.cos(sun.az) * b.height / Math.tan(sun.alt)));
      const p = b.points;
      for (let i = 0; i < p.length; i++) {
        const a = p[i], c = p[(i + 1) % p.length];
        shape([a, c, [c[0] + dx, c[1] + dy], [a[0] + dx, a[1] + dy]]); ctx.fill();
      }
    }
  }
  const ordered = [...scene.buildings].sort((a, b) => a.depth - b.depth);
  for (const b of ordered) {
    const p = b.points, height = b.height;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], c = p[(i + 1) % p.length];
      if (c[0] - a[0] + c[1] - a[1] < 0) continue;
      ctx.beginPath();
      for (const [j, v] of [a, c, c, a].entries()) { const q = project(v[0], v[1], j >= 2 ? height : 0); j ? ctx.lineTo(...q) : ctx.moveTo(...q); }
      ctx.closePath(); ctx.fillStyle = (c[0] - a[0]) > 0 ? '#d7bfa9' : '#c9b19d'; ctx.fill();
    }
    shape(p, height); ctx.fillStyle = height > 20 ? '#f9efe0' : '#f7ead8'; ctx.fill(); ctx.lineWidth = .7; ctx.strokeStyle = '#e1d1b6'; ctx.stroke();
  }
  for (const [x, y] of scene.trees) {
    const [px, py] = project(x, y);
    ctx.fillStyle = '#809e78'; ctx.beginPath(); ctx.ellipse(px, py - 4, 3.3, 2.2, -.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b1cca0'; ctx.beginPath(); ctx.arc(px - 1.2, py - 5.5, 2.5, 0, Math.PI * 2); ctx.fill();
  }
  const marker = scene.samples[Math.floor(scene.samples.length / 2)];
  const [gx, gy] = project(...marker);
  ctx.fillStyle = 'rgba(224,139,65,.2)'; ctx.beginPath(); ctx.ellipse(gx, gy, 29, 15, 0, 0, 2 * Math.PI); ctx.fill();
  ctx.fillStyle = '#e89447'; ctx.beginPath(); ctx.arc(gx, gy - 17, 12, 0, 2 * Math.PI); ctx.fill();
  ctx.fillStyle = '#fff9e8'; ctx.font = 'bold 17px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('✳', gx, gy - 18);
  ctx.beginPath(); ctx.moveTo(gx, gy - 5); ctx.lineTo(gx, gy + 6); ctx.lineWidth = 3; ctx.strokeStyle = '#bd7744'; ctx.stroke();
  ctx.restore();
}
function update() {
  if (!scenes) return;
  const sun = solar(munichDate(minute));
  const bright = sun.alt > 0;
  document.querySelector('#sun-angle').textContent = `${Math.max(0, Math.round(sun.alt / rad))}°`;
  document.querySelector('#sun-direction').textContent = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(sun.az / (Math.PI / 4)) % 8];
  document.querySelector('#sun-status').textContent = bright ? 'Above the horizon' : 'Below the horizon';
  document.querySelector('#time-label').textContent = clock(minute);
  document.querySelector('#map-title').textContent = scenes[selected].name;
  document.querySelector('#map-detail').textContent = `${scenes[selected].buildings.length} mapped buildings nearby`;
  const states = scenes.map(scene => sunlight(scene, sun));
  document.querySelector('#sunny-count').textContent = states.filter(Boolean).length;
  document.querySelector('#summary-label').textContent = bright ? 'gardens with sun potential' : 'gardens in direct sun';
  document.querySelector('#garden-list').innerHTML = scenes.map((scene, i) => `<button type="button" class="garden ${states[i] ? '' : 'is-shaded'}" data-index="${i}" aria-pressed="${i === selected}"><span class="garden-icon" aria-hidden="true">${states[i] ? '☀' : '☁'}</span><span class="garden-main"><span class="garden-name">${scene.name}</span><span class="garden-sub">${states[i] ? 'In the sun' : bright ? 'Building shade' : 'After dark'}</span></span><span class="garden-state">${forecast(scene, sun, states[i])}</span><span class="garden-arrow" aria-hidden="true">›</span></button>`).join('');
  drawScene(scenes[selected], sun);
}
function resize() {
  const rect = canvas.getBoundingClientRect();
  size = { w: rect.width, h: rect.height, dpr: Math.min(devicePixelRatio || 1, 2) };
  canvas.width = Math.round(size.w * size.dpr); canvas.height = Math.round(size.h * size.dpr);
  update();
}
function setNow() {
  today = munichParts(new Date());
  minute = today.hour * 60 + today.minute;
  slider.value = minute;
  update();
}
slider.addEventListener('input', () => { minute = +slider.value; update(); });
document.querySelector('#now').addEventListener('click', setNow);
document.querySelector('#garden-list').addEventListener('click', event => {
  const button = event.target.closest('.garden');
  if (button) { selected = +button.dataset.index; try { history.replaceState(null, '', `#${selected}`); } catch {} update(); }
});
document.addEventListener('keydown', event => {
  if (event.key.toLowerCase() === 'n' && event.target !== slider) setNow();
});
window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });
setNow();
fetch('./munich.json').then(response => { if (!response.ok) throw Error('Map unavailable'); return response.json(); }).then(json => {
  data = json;
  scenes = data.scenes.map(scene => {
    const buildings = scene.buildings.map(([points, height]) => ({ points, height, box: [Math.min(...points.map(p => p[0])), Math.min(...points.map(p => p[1])), Math.max(...points.map(p => p[0])), Math.max(...points.map(p => p[1]))], depth: Math.max(...points.map(p => p[0] + p[1])) }));
    const garden = scene.land.filter(([points, type]) => type === 'garden' && points.some(([x, y]) => Math.abs(x) < 100 && Math.abs(y) < 100)).map(([points]) => points)[0];
    const candidates = [];
    for (let x = -35; x <= 35; x += 14) for (let y = -35; y <= 35; y += 14) {
      const point = [x, y];
      if ((!garden || inPolygon(point, garden)) && !buildings.some(b => b.box[0] <= x && b.box[2] >= x && b.box[1] <= y && b.box[3] >= y && inPolygon(point, b.points))) candidates.push(point);
    }
    candidates.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);
    return { ...scene, buildings, samples: (candidates.length ? candidates : [[0, 0]]).slice(0, 9), nearby: buildings.filter(b => b.box[0] < 420 && b.box[2] > -420 && b.box[1] < 420 && b.box[3] > -420) };
  });
  selected = Math.max(0, Math.min(scenes.length - 1, Number(location.hash.slice(1)) || 0));
  document.querySelector('#data-date').textContent = `OSM snapshot ${data.fetched}`;
  resize();
}).catch(error => { console.error(error); document.querySelector('#garden-list').textContent = 'Map data could not load. Please refresh the page.'; });
fetch('https://api.open-meteo.com/v1/forecast?latitude=48.14&longitude=11.58&current=cloud_cover&timezone=Europe%2FBerlin').then(r => r.json()).then(weather => {
  const clouds = weather.current?.cloud_cover;
  if (typeof clouds === 'number') document.querySelector('#weather').textContent = `Cloud cover ${clouds}%`;
  else document.querySelector('#weather').textContent = 'Sky unavailable';
}).catch(() => { document.querySelector('#weather').textContent = 'Sky unavailable'; });
timer = setInterval(() => { if (!document.hidden) { const now = munichParts(new Date()); if (Math.abs(minute - (now.hour * 60 + now.minute)) < 2) setNow(); } }, 60000);
