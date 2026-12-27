'use strict';
const $ = s => document.querySelector(s), form = $('#form');
const PAIRS = ['EURUSD','GBPUSD','XAUUSD','USDJPY','AUDUSD','NZDUSD','USDCAD','GBPJPY'];
const HARI = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
const KOLOM = ['id','tanggal','pair','arah','entry','sl','tp','lot','r','uang','status','catatan','ssA','ssB','demo'];

// Lapisan data: di tahap 2 cukup ganti isi objek ini dengan Supabase.
const store = {
  key: 'jurnalTrading.v2',
  async load() { const s = localStorage.getItem(this.key); return s ? JSON.parse(s) : null; },
  async save(d) { localStorage.setItem(this.key, JSON.stringify(d)); }
};
let trades = [], charts = {};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const sum = a => a.reduce((x, y) => x + y, 0);
const f = (n, d = 2) => Number.isFinite(n) ? n.toFixed(d) : n === Infinity ? '∞' : '-';
const warna = v => v > 0 ? 'up' : v < 0 ? 'down' : '';
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const hariIni = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);

function contoh() {
  return Array.from({length:30}, (_, i) => {
    const win = [0,2,3,6,8,11,12,15,18,21,23,26,28].includes(i), be = i % 10 === 9;
    const r = be ? 0 : win ? [1.5,2,3,2.5][i % 4] : -1;
    const d = new Date(Date.now() - (45 - i * 1.5) * 864e5);
    if (d.getUTCDay() % 6 === 0) d.setUTCDate(d.getUTCDate() - 2);
    const [e, j] = [[1.085,.002],[1.27,.0025],[2650,5],[150,.3]][i % 4], a = i % 3 ? 1 : -1;
    return {id:'demo' + i, tanggal:d.toISOString().slice(0, 10), pair:PAIRS[i % 4], arah:a > 0 ? 'Buy' : 'Sell', entry:e, sl:+(e - a * j).toFixed(4), tp:+(e + a * j * 2).toFixed(4), lot:.1, r, uang:r * 20, status:be ? 'Breakeven' : win ? 'Win' : 'Loss', catatan:'', ssA:'', ssB:'', demo:1};
  });
}

async function simpan() {
  try { await store.save(trades); }
  catch { alert('Penyimpanan browser penuh atau diblokir. Ekspor CSV sekarang dan gunakan link untuk screenshot.'); }
  const ada = [...$('#fPair').options].map(o => o.value);
  trades.forEach(t => { if (!ada.includes(t.pair)) { ada.push(t.pair); $('#fPair').add(new Option(t.pair)); $('#pairs').append(new Option(t.pair)); } });
  render();
}

function tersaring() {
  const [a, b, p] = ['#fDari','#fSampai','#fPair'].map(x => $(x).value);
  return trades.filter(t => (!a || t.tanggal >= a) && (!b || t.tanggal <= b) && (!p || t.pair === p))
    .sort((x, y) => x.tanggal.localeCompare(y.tanggal));
}

function hitung(ts) {
  const rs = ts.map(t => t.r), win = ts.filter(t => t.status === 'Win'), loss = ts.filter(t => t.status === 'Loss');
  const n = ts.length, gp = sum(rs.filter(r => r > 0)), gl = -sum(rs.filter(r => r < 0));
  const wr = n ? win.length / n : 0;
  const avgW = win.length ? sum(win.map(t => t.r)) / win.length : 0;
  const avgL = loss.length ? Math.abs(sum(loss.map(t => t.r)) / loss.length) : 0;
  let eq = 0, peak = 0, mdd = 0, w = 0, l = 0, maxW = 0, maxL = 0;
  const kurva = [], dd = [];
  for (const t of ts) {
    eq += t.r; peak = Math.max(peak, eq); mdd = Math.max(mdd, peak - eq);
    kurva.push(eq); dd.push(eq - peak);
    w = t.status === 'Win' ? w + 1 : 0; l = t.status === 'Loss' ? l + 1 : 0;
    maxW = Math.max(maxW, w); maxL = Math.max(maxL, l);
  }
  const rrs = ts.map(t => Math.abs(t.tp - t.entry) / Math.abs(t.entry - t.sl)).filter(Number.isFinite);
  return {n, wr, rr:rrs.length ? sum(rrs) / rrs.length : 0, pf:gl ? gp / gl : gp ? Infinity : 0, exp:wr * avgW - (n ? loss.length / n : 0) * avgL, total:eq, mdd, maxW, maxL, kurva, dd};
}

function grafik(id, type, labels, data, color) {
  if (!window.Chart) return;
  charts[id]?.destroy();
  charts[id] = new Chart($('#' + id), {type, data:{labels, datasets:[{data, backgroundColor:color, borderColor:color, pointRadius:2}]},
    options:{maintainAspectRatio:false, plugins:{legend:{display:false}}, interaction:{intersect:false, mode:'index'},
      scales:{x:{ticks:{color:css('--redup'), maxTicksLimit:10}}, y:{ticks:{color:css('--redup')}, grid:{color:css('--garis')}}}}});
}
const kartu = a => a.map(([k, v, c = '']) => `<div>${k}<b class="${c}">${v}</b></div>`).join('');
const tabel = (head, rows) => `<table><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.join('')}</table>`;

function render() {
  const ts = tersaring(), s = hitung(ts);
  $('#demo').hidden = !trades.some(t => t.demo);
  $('#kurang').textContent = s.n < 30 ? `Baru ${s.n} trade. Di bawah 30 trade, statistik belum signifikan.` : '';
  $('#stats').innerHTML = kartu([['Total trade', s.n], ['Win rate', f(s.wr * 100, 1) + '%'], ['Rata-rata RR (rencana)', f(s.rr)], ['Profit factor', f(s.pf)],
    ['Expectancy', f(s.exp) + 'R', warna(s.exp)], ['Total R', f(s.total) + 'R', warna(s.total)], ['Max drawdown', f(s.mdd) + 'R', s.mdd ? 'down' : ''], ['Win streak', s.maxW, 'up'], ['Loss streak', s.maxL, 'down']]);
  const lbl = ts.map(t => t.tanggal.slice(5));
  grafik('cEq', 'line', lbl, s.kurva, css(s.total < 0 ? '--merah' : '--hijau'));
  grafik('cDd', 'line', lbl, s.dd, css('--merah'));

  const mode = $('#grup').value, g = {};
  for (const t of ts) {
    const k = mode === 'hari' ? HARI[new Date(t.tanggal).getUTCDay()] : t[mode];
    (g[k] ||= []).push(t);
  }
  const rows = Object.entries(g).map(([k, v]) => [k, hitung(v)]);
  grafik('cGrup', 'bar', rows.map(x => x[0]), rows.map(x => x[1].total), rows.map(x => css(x[1].total < 0 ? '--merah' : '--hijau')));
  $('#tGrup').innerHTML = tabel(['Kelompok','Trade','Win rate','Expectancy','Total R'], rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v.n}</td><td>${f(v.wr * 100, 1)}%</td><td class="${warna(v.exp)}">${f(v.exp)}</td><td class="${warna(v.total)}">${f(v.total)}</td></tr>`));

  const [y, m] = $('#bulan').value.split('-').map(Number);
  let kal = ['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(h => `<span>${h}</span>`).join('') + '<span></span>'.repeat((new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7);
  for (let d = 1; d <= new Date(Date.UTC(y, m, 0)).getUTCDate(); d++) {
    const x = ts.filter(t => t.tanggal === `${$('#bulan').value}-${String(d).padStart(2, '0')}`);
    const r = sum(x.map(t => t.r)), u = sum(x.map(t => t.uang));
    kal += `<div>${d}${x.length ? `<b class="${warna(r)}">${f(r, 1)}R</b><span class="${warna(u)}">${f(u, 0)}</span>` : ''}</div>`;
  }
  $('#kal').innerHTML = kal;

  const link = (u, n) => /^(https?:|data:image\/)/.test(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener" ${u.startsWith('data:') ? `download="${n}.jpg"` : ''}>${n}</a>` : '';
  $('#list').innerHTML = tabel(['Tanggal','Pair','Arah','Status','R','Uang','Catatan','Foto',''], [...trades].sort((a, b) => b.tanggal.localeCompare(a.tanggal)).map(t =>
    `<tr><td>${esc(t.tanggal)}</td><td>${esc(t.pair)}</td><td>${esc(t.arah)}</td><td>${esc(t.status)}</td><td class="${warna(t.r)}">${f(t.r)}</td><td class="${warna(t.uang)}">${f(t.uang)}</td><td title="${esc(t.catatan)}">${esc(t.catatan.slice(0, 30))}</td><td>${link(t.ssA, 'sebelum')}${link(t.ssB, 'sesudah')}</td><td><button data-edit="${esc(t.id)}">Ubah</button> <button data-hapus="${esc(t.id)}">Hapus</button></td></tr>`));
}

function simulasi() {
  const manual = $('#mode').value === 'manual', p = $('#wr').value / 100, rr = +$('#rr').value;
  const rs = tersaring().map(t => t.r);
  const clamp = (id, a, b) => $(id).value = Math.min(b, Math.max(a, +$(id).value || a));
  const runs = clamp('#runs', 1000, 10000), n = clamp('#n', 1, 1000), risk = clamp('#risk', .1, 100) / 100, x = clamp('#ddx', 1, 100) / 100;
  if (!manual && !rs.length) return $('#simWarn').textContent = 'Belum ada data. Catat trade atau pakai mode manual.';
  $('#simWarn').textContent = !manual && rs.length < 30 ? 'Data kurang dari 30 trade, hasil simulasi belum signifikan.' : '';
  const acak = manual ? () => Math.random() < p ? rr : -1 : () => rs[Math.random() * rs.length | 0];
  const akhir = []; let kena = 0, untung = 0;
  for (let i = 0; i < runs; i++) {
    let e = 1, peak = 1, md = 0;
    for (let j = 0; j < n; j++) { e = Math.max(0, e * (1 + risk * acak())); peak = Math.max(peak, e); md = Math.max(md, 1 - e / peak); }
    akhir.push((e - 1) * 100); if (md >= x) kena++; if (e > 1) untung++;
  }
  akhir.sort((a, b) => a - b);
  const q = k => akhir[Math.floor(k * (runs - 1))];
  const mean = manual ? p * rr - (1 - p) : sum(rs) / rs.length;
  const vari = manual ? p * (1 - p) * (rr + 1) ** 2 : sum(rs.map(r => (r - mean) ** 2)) / rs.length;
  const ror = mean <= 0 ? 1 : vari ? Math.exp(-2 * mean * (x / risk) / vari) : 0;
  const exp = manual ? mean : hitung(tersaring()).exp;
  $('#hasilSim').innerHTML = kartu([['Expectancy', f(exp) + 'R', warna(exp)], ['Peluang profit', f(untung / runs * 100, 1) + '%'], [`Peluang drawdown ≥ ${x * 100}%`, f(kena / runs * 100, 1) + '%'], ['Risk of ruin', f(ror * 100, 1) + '%'],
    ...[[.05,'Persentil 5'], [.5,'Median'], [.95,'Persentil 95']].map(([k, l]) => [l, f(q(k), 1) + '%', warna(q(k))])]);
  const lo = akhir[0], w = (akhir[runs - 1] - lo) / 30 || 1, bin = Array(30).fill(0);
  akhir.forEach(v => bin[Math.min(29, (v - lo) / w | 0)]++);
  grafik('cHist', 'bar', bin.map((_, i) => f(lo + i * w, 0) + '%'), bin, bin.map((_, i) => css(lo + (i + .5) * w < 0 ? '--merah' : '--hijau')));
}

function lot() {
  const risiko = $('#modal').value * $('#lr').value / 100, v = risiko / ($('#pips').value * $('#pv').value);
  $('#lotOut').textContent = v > 0 && Number.isFinite(v) ? `${f(Math.floor(v * 100 + 1e-8) / 100)} lot (risiko maksimal $${f(risiko)})${v < .01 ? '. Risiko ini terlalu kecil untuk lot minimum 0.01.' : ''}` : 'Lengkapi semua isian. Nilai pip wajib diisi.';
}

function parseCsv(s) {
  const out = [[]]; let cur = '', q = false;
  s = s.replace(/^\ufeff/, '').replace(/\r/g, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c !== '"') cur += c; else if (s[i + 1] === '"') { cur += c; i++; } else q = false; }
    else if (c === '"') q = true;
    else if (c === ',' || c === '\n') { out.at(-1).push(cur); cur = ''; if (c === '\n') out.push([]); }
    else cur += c;
  }
  out.at(-1).push(cur);
  return out.filter(r => r.length > 1);
}

function rapikan(t) {
  for (const k of ['entry','sl','tp','lot','r','uang']) t[k] = +t[k] || 0;
  if (t.status === 'Loss') { t.r = -Math.abs(t.r); t.uang = -Math.abs(t.uang); }
  if (t.status === 'Win') { t.r = Math.abs(t.r); t.uang = Math.abs(t.uang); }
  t.pair = String(t.pair).toUpperCase().trim();
  return t;
}
function autoR() {
  const {status, entry, sl, tp, r} = form.elements;
  const rr = Math.abs(tp.value - entry.value) / Math.abs(entry.value - sl.value);
  r.value = status.value === 'Loss' ? -1 : status.value === 'Breakeven' ? 0 : Number.isFinite(rr) ? rr.toFixed(2) : '';
}
function kosongkan() {
  form.reset(); form.elements.id.value = ''; form.elements.tanggal.value = hariIni();
}
function tab(id) {
  document.querySelectorAll('section').forEach(s => s.classList.toggle('aktif', s.id === id));
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('aktif', b.dataset.tab === id));
  render();
}

form.onsubmit = e => {
  e.preventDefault();
  const t = Object.fromEntries(new FormData(form));
  t.id ||= Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const i = trades.findIndex(x => x.id === t.id);
  if (i < 0) trades.push(rapikan(t)); else trades[i] = rapikan(t);
  kosongkan(); simpan(); tab('jurnal');
};
form.onreset = () => setTimeout(() => { if (!form.elements.tanggal.value) kosongkan(); });
form.addEventListener('change', async e => {
  const el = e.target;
  if (['status','entry','sl','tp'].includes(el.name)) autoR();
  if (el.dataset.ke && el.files[0]) {
    try {
      const img = await createImageBitmap(el.files[0]), k = Math.min(1, 1000 / img.width), c = document.createElement('canvas');
      c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      form.elements[el.dataset.ke].value = c.toDataURL('image/jpeg', .7);
    } catch { alert('Gambar tidak bisa dibaca. Coba file JPG atau PNG.'); }
  }
});
document.addEventListener('click', e => {
  const d = e.target.dataset;
  if (d.tab) tab(d.tab);
  if (d.hapus && confirm('Hapus trade ini?')) { trades = trades.filter(t => t.id !== d.hapus); simpan(); }
  if (d.edit) {
    const t = trades.find(x => x.id === d.edit);
    kosongkan();
    for (const el of form.elements) if (el.name) el.value = t[el.name] ?? '';
    tab('catat');
  }
});
$('#hapusDemo').onclick = () => { trades = trades.filter(t => !t.demo); simpan(); };
$('#tema').onclick = () => {
  const el = document.documentElement;
  el.dataset.theme = el.dataset.theme === 'light' ? 'dark' : 'light';
  localStorage.setItem('tema', el.dataset.theme); render();
};
['#filter','#grup','#bulan'].forEach(s => $(s).onchange = render);
$('#jalan').onclick = simulasi;
$('#lp').oninput = () => { const p = $('#lp').value.toUpperCase(); $('#pv').value = p.endsWith('USD') ? 10 : ''; };
$('#lotBox').oninput = lot;
$('#ekspor').onclick = () => {
  const sel = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [KOLOM.join(','), ...trades.map(t => KOLOM.map(k => sel(t[k])).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], {type:'text/csv'})); a.download = `jurnal-trading-${hariIni()}.csv`; a.click();
};
$('#impor').onchange = async e => {
  const [head, ...rows] = parseCsv(await e.target.files[0].text());
  if (!head || !['pair','status','r'].every(k => head.includes(k)) || !(head.includes('tanggal') || head.includes('waktu'))) return alert('CSV harus punya kolom tanggal, pair, status, r.');
  let n = 0;
  rows.forEach((row, i) => {
    const t = Object.fromEntries(KOLOM.map(k => [k, row[head.indexOf(k)] ?? '']));
    t.tanggal = (t.tanggal || row[head.indexOf('waktu')] || '').slice(0, 10);
    t.id ||= `imp${Date.now()}-${i}`; t.demo = +t.demo || 0;
    if (/^\d{4}-\d\d-\d\d$/.test(t.tanggal) && ['Win','Loss','Breakeven'].includes(t.status) && !trades.some(x => x.id === t.id)) {
      trades.push(rapikan(t)); n++;
    }
  });
  e.target.value = ''; simpan(); alert(`${n} trade diimpor, ${rows.length - n} dilewati (duplikat atau tidak valid).`);
};

(async () => {
  const opsi = (a, semua) => (semua ? '<option value="">Semua</option>' : '') + a.map(x => `<option>${esc(x)}</option>`).join('');
  try { trades = await store.load(); document.documentElement.dataset.theme = localStorage.getItem('tema') || 'dark'; }
  catch { trades = null; alert('Data tersimpan tidak bisa dibaca. Data contoh ditampilkan.'); }
  trades ||= contoh();
  const pairs = [...new Set([...PAIRS, ...trades.map(t => t.pair)])];
  $('#pairs').innerHTML = opsi(pairs); $('#fPair').innerHTML = opsi(pairs, 1);
  $('#kolom').textContent = KOLOM.join(',');
  $('#bulan').value = hariIni().slice(0, 7);
  kosongkan(); lot(); tab('dash');
})();