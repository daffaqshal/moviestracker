(() => {
  const KEY = 'moviestracker.v1';
  const IMG = 'https://image.tmdb.org/t/p/w342';
  const STATUS = { watching: 'Sedang ditonton', want: 'Ingin ditonton', done: 'Selesai' };
  const $ = (s) => document.querySelector(s);

  let items = [];
  try { items = JSON.parse(localStorage.getItem(KEY)) || []; } catch { items = []; }
  const save = () => localStorage.setItem(KEY, JSON.stringify(items));

  function el(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) e.setAttribute(k, v);
    }
    for (const kid of kids.flat()) {
      if (kid == null) continue;
      e.append(kid);
    }
    return e;
  }

  const clamp = (n, min, max) => {
    n = Number.isFinite(n) ? n : min;
    if (max != null && max > 0) n = Math.min(n, max);
    return Math.max(min, n);
  };
  const toast = (msg) => {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('show'), 2200);
  };
  const initPos = (i) => (i.type === 'tv' ? { season: 1, episode: 1, minute: 0 } : { minute: 0 });
  const typeLabel = (i) => (i.type === 'tv' ? 'Series' : 'Film');

  // ---------- progres ----------
  function epsOf(i, season) {
    const s = (i.seasons || []).find((x) => x.n === season);
    return s ? s.eps : 0;
  }
  function progress(i) {
    if (!i.pos) return 0;
    if (i.type === 'movie') return i.runtime ? Math.min(1, i.pos.minute / i.runtime) : 0;
    const total = (i.seasons || []).reduce((a, s) => a + s.eps, 0);
    if (!total) return 0;
    const before = (i.seasons || []).filter((s) => s.n < i.pos.season).reduce((a, s) => a + s.eps, 0);
    return Math.min(1, (before + i.pos.episode - 1) / total);
  }
  function posText(i) {
    if (i.status === 'done') return i.finishedAt ? 'Selesai ' + i.finishedAt : 'Selesai';
    if (!i.pos) return '';
    if (i.type === 'movie') return 'Menit ' + i.pos.minute + (i.runtime ? ' / ' + i.runtime : '');
    return 'S' + i.pos.season + ' E' + i.pos.episode + (i.pos.minute ? ' · menit ' + i.pos.minute : '');
  }

  // ---------- komponen form ----------
  function segmented(value) {
    let cur = value;
    const btns = Object.entries(STATUS).map(([v, l]) => {
      const b = el('button', {
        type: 'button', class: 'seg-btn' + (v === cur ? ' on' : ''), 'aria-pressed': String(v === cur),
        onclick: () => {
          cur = v;
          btns.forEach((x) => {
            const on = x.dataset.v === cur;
            x.classList.toggle('on', on);
            x.setAttribute('aria-pressed', String(on));
          });
        },
      }, l);
      b.dataset.v = v;
      return b;
    });
    return { el: el('div', { class: 'seg', role: 'group' }, btns), get: () => cur };
  }

  function stepper(label, input, { hint = '', chips = [] } = {}) {
    const hintEl = el('em', {}, hint);
    const bump = (d) => {
      const lo = input.min !== '' ? Number(input.min) : 0;
      const hi = input.max !== '' ? Number(input.max) : Infinity;
      let v = parseInt(input.value, 10);
      if (!Number.isFinite(v)) v = lo;
      input.value = Math.min(hi, Math.max(lo, v + d));
      input.dispatchEvent(new Event('input'));
    };
    const wrap = el('div', { class: 'field' },
      el('span', { class: 'flabel' }, label, hintEl),
      el('div', { class: 'stepper' },
        el('button', { type: 'button', class: 'sbtn', 'aria-label': 'Kurangi ' + label, onclick: () => bump(-1) }, '−'),
        input,
        el('button', { type: 'button', class: 'sbtn', 'aria-label': 'Tambah ' + label, onclick: () => bump(1) }, '+')),
      chips.length ? el('div', { class: 'chips' },
        chips.map((d) => el('button', { type: 'button', class: 'chip', onclick: () => bump(d) }, (d > 0 ? '+' : '−') + Math.abs(d)))) : null);
    wrap.hintEl = hintEl;
    return wrap;
  }

  // ---------- tampilan daftar ----------
  function card(i) {
    const open = () => openEdit(i.key);
    const poster = i.poster
      ? el('img', { src: IMG + i.poster, alt: i.title, loading: 'lazy' })
      : el('div', { class: 'noposter' }, el('span', { class: 'initial' }, i.title.charAt(0).toUpperCase()), el('span', {}, i.title));
    return el('article', { class: 'card', tabindex: '0', onclick: open, onkeydown: (e) => { if (e.key === 'Enter') open(); } },
      el('div', { class: 'thumb' },
        poster,
        el('span', { class: 'badge' }, typeLabel(i)),
        i.status === 'watching' ? el('div', { class: 'bar overlay' }, el('i', { style: 'width:' + Math.round(progress(i) * 100) + '%' })) : null),
      el('div', { class: 'info' },
        el('strong', {}, i.title),
        i.year ? el('span', { class: 'meta' }, i.year) : null,
        i.status !== 'want' ? el('span', { class: 'pos' }, posText(i)) : null,
        i.status === 'watching' ? el('button', { class: 'btn primary sm', type: 'button' }, '▶ Lanjut') : null));
  }

  function hero(i) {
    const open = () => openEdit(i.key);
    const big = i.poster ? 'https://image.tmdb.org/t/p/w500' + i.poster : null;
    return el('section', { class: 'hero' },
      big ? el('div', { class: 'hero-bg', style: "background-image:url('" + big + "')" }) : null,
      el('div', { class: 'hero-body' },
        el('span', { class: 'eyebrow' }, 'Lanjutkan tontonanmu'),
        el('h2', {}, i.title),
        el('p', { class: 'meta' }, [typeLabel(i), i.year].filter(Boolean).join(' · ')),
        el('p', { class: 'hero-pos' }, posText(i)),
        el('div', { class: 'bar big' }, el('i', { style: 'width:' + Math.round(progress(i) * 100) + '%' })),
        el('div', { class: 'hero-actions' },
          el('button', { class: 'btn primary lg', type: 'button', onclick: open }, '▶  Lanjut'))),
      big ? el('img', { class: 'hero-poster', src: big, alt: i.title }) : null);
  }

  function row(label, g) {
    const track = el('div', { class: 'track' }, g.map(card));
    const go = (d) => track.scrollBy({ left: d * track.clientWidth * 0.8, behavior: 'smooth' });
    return el('section', { class: 'row' },
      el('h2', {}, label, el('span', { class: 'count' }, String(g.length))),
      el('div', { class: 'track-wrap' },
        el('button', { type: 'button', class: 'arrow left', 'aria-label': 'Geser kiri', onclick: () => go(-1) }, '‹'),
        track,
        el('button', { type: 'button', class: 'arrow right', 'aria-label': 'Geser kanan', onclick: () => go(1) }, '›')));
  }

  function render() {
    const q = $('#cari').value.trim().toLowerCase();
    const list = items.filter((i) => !q || i.title.toLowerCase().includes(q));
    const top = q ? null : items.filter((i) => i.status === 'watching').sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
    $('#hero').replaceChildren(...(top ? [hero(top)] : []));
    const root = $('#rows');
    root.replaceChildren();
    const groups = [['watching', 'Lanjut nonton'], ['want', 'Ingin ditonton'], ['done', 'Sudah ditonton']];
    let any = false;
    for (const [st, label] of groups) {
      const g = list.filter((i) => i.status === st).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      if (!g.length) continue;
      any = true;
      root.append(row(label, g));
    }
    const k = $('#kosong');
    k.hidden = any;
    k.textContent = items.length ? 'Tidak ada judul yang cocok.' : 'Belum ada judul. Klik "+ Tambah" untuk mulai.';
  }

  // ---------- edit / update posisi ----------
  function openEdit(key) {
    const i = items.find((x) => x.key === key);
    if (!i) return;
    const dlg = $('#dlgEdit');
    const f = $('#formEdit');
    f.replaceChildren();

    const seg = segmented(i.status);
    const pos = i.pos || initPos(i);
    let fields;
    let readPos;

    if (i.type === 'movie') {
      const minute = el('input', { type: 'number', min: '0', max: i.runtime || false, value: pos.minute, inputmode: 'numeric' });
      const parts = [stepper('Menit terakhir', minute, { hint: i.runtime ? 'dari ' + i.runtime + ' menit' : '', chips: [-10, 10, 30] })];
      if (i.runtime) {
        const range = el('input', { type: 'range', class: 'range', min: '0', max: String(i.runtime), value: String(pos.minute), 'aria-label': 'Geser menit' });
        range.addEventListener('input', () => { minute.value = range.value; });
        minute.addEventListener('input', () => { range.value = minute.value; });
        parts.push(range);
      }
      fields = el('div', {}, parts);
      readPos = () => ({ minute: clamp(parseInt(minute.value, 10), 0, i.runtime) });
    } else {
      const maxSeason = (i.seasons || []).length;
      const season = el('input', { type: 'number', min: '1', max: maxSeason || false, value: pos.season, inputmode: 'numeric' });
      const episode = el('input', { type: 'number', min: '1', value: pos.episode, inputmode: 'numeric' });
      const minute = el('input', { type: 'number', min: '0', value: pos.minute || 0, inputmode: 'numeric' });
      const sSeason = stepper('Season', season, { hint: maxSeason ? 'dari ' + maxSeason : '' });
      const sEpisode = stepper('Episode', episode);
      const syncMax = () => {
        const s = clamp(parseInt(season.value, 10), 1, maxSeason);
        const m = epsOf(i, s);
        if (m) {
          episode.setAttribute('max', m);
          sEpisode.hintEl.textContent = 'dari ' + m;
          if (parseInt(episode.value, 10) > m) episode.value = m;
        } else {
          episode.removeAttribute('max');
          sEpisode.hintEl.textContent = '';
        }
      };
      season.addEventListener('input', syncMax);
      syncMax();
      fields = el('div', {},
        el('div', { class: 'grid2' }, sSeason, sEpisode),
        stepper('Menit', minute, { chips: [-10, 10, 30] }));
      readPos = () => {
        const s = clamp(parseInt(season.value, 10), 1, maxSeason);
        return {
          season: s,
          episode: clamp(parseInt(episode.value, 10), 1, epsOf(i, s)),
          minute: clamp(parseInt(minute.value, 10), 0),
        };
      };
    }

    const apply = (st) => {
      i.status = st;
      i.pos = st === 'want' ? i.pos : readPos();
      if (st === 'done') i.finishedAt = i.finishedAt || new Date().toISOString().slice(0, 10);
      else delete i.finishedAt;
      i.updatedAt = Date.now();
      save();
      render();
      dlg.close();
    };

    f.append(
      el('div', { class: 'edit-head' },
        i.poster ? el('img', { src: IMG + i.poster, alt: '' }) : el('div', { class: 'thumb-ph' }, i.title.charAt(0).toUpperCase()),
        el('div', {}, el('h3', {}, i.title), el('span', { class: 'meta' }, [typeLabel(i), i.year].filter(Boolean).join(' · ')))),
      el('div', { class: 'field' }, el('span', { class: 'flabel' }, 'Status'), seg.el),
      fields,
      el('div', { class: 'actions' },
        el('button', { type: 'button', class: 'btn danger spacer', onclick: () => {
          if (!confirm('Hapus "' + i.title + '" dari daftar?')) return;
          items = items.filter((x) => x.key !== i.key);
          save(); render(); dlg.close();
        } }, 'Hapus'),
        el('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, 'Batal'),
        el('button', { type: 'button', class: 'btn', onclick: () => apply('done') }, 'Tandai selesai'),
        el('button', { type: 'submit', class: 'btn primary' }, 'Simpan')));
    f.onsubmit = (e) => { e.preventDefault(); apply(seg.get()); };
    dlg.showModal();
  }

  // ---------- tambah judul (TMDB lewat /api/tmdb) ----------
  async function api(params) {
    const r = await fetch('/api/tmdb?' + new URLSearchParams(params));
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Gagal (' + r.status + ')');
    return d;
  }

  const segBaru = segmented('watching');
  $('#segBaru').append(segBaru.el);

  let searchId = 0;
  async function cariTmdb() {
    const q = $('#qTmdb').value.trim();
    const box = $('#hasil');
    const my = ++searchId;
    box.replaceChildren();
    if (q.length < 2) { box.append(el('p', { class: 'hint' }, 'Ketik minimal 2 huruf untuk mencari.')); return; }
    box.append(el('p', { class: 'hint' }, 'Mencari…'));
    try {
      const d = await api({ action: 'search', q });
      if (my !== searchId) return;
      box.replaceChildren();
      if (!d.results.length) { box.append(el('p', { class: 'hint' }, 'Tidak ditemukan. Coba kata kunci lain.')); return; }
      d.results.forEach((r) => {
        const exists = items.some((x) => x.key === r.type + ':' + r.id);
        box.append(el('button', { type: 'button', class: 'hasil-item', onclick: () => tambah(r) },
          r.poster ? el('img', { src: IMG + r.poster, alt: '' }) : el('span', { class: 'thumb-ph' }, r.title.charAt(0).toUpperCase()),
          el('div', { class: 'hasil-teks' },
            el('strong', {}, r.title),
            el('span', { class: 'meta' }, [typeLabel(r), r.year].filter(Boolean).join(' · '))),
          el('span', { class: 'hasil-aksi' }, exists ? 'Sudah ada' : '+ Tambah')));
      });
    } catch (e) {
      if (my !== searchId) return;
      box.replaceChildren(el('p', { class: 'hint err' }, e.message));
    }
  }

  async function tambah(r) {
    const key = r.type + ':' + r.id;
    $('#dlgAdd').close();
    if (items.some((x) => x.key === key)) { toast('Sudah ada di daftar'); openEdit(key); return; }
    toast('Menambahkan…');
    try {
      const d = await api({ action: 'detail', type: r.type, id: r.id });
      const status = segBaru.get();
      const item = {
        key, type: r.type, tmdbId: r.id, title: r.title, year: r.year, poster: r.poster,
        status, runtime: d.runtime || null, seasons: d.seasons || [], updatedAt: Date.now(),
      };
      if (status !== 'want') item.pos = initPos(item);
      if (status === 'done') item.finishedAt = new Date().toISOString().slice(0, 10);
      items.push(item);
      save(); render();
      toast('Ditambahkan: ' + r.title);
    } catch (e) {
      toast('Gagal: ' + e.message);
    }
  }

  // ---------- event ----------
  $('#cari').addEventListener('input', render);
  $('#btnTambah').addEventListener('click', () => {
    $('#qTmdb').value = '';
    searchId++;
    $('#hasil').replaceChildren(el('p', { class: 'hint' }, 'Ketik minimal 2 huruf untuk mencari.'));
    $('#dlgAdd').showModal();
    $('#qTmdb').focus();
  });
  let timer;
  $('#qTmdb').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(cariTmdb, 400); });
  document.querySelectorAll('dialog').forEach((d) => {
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    d.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => d.close()));
  });

  render();
})();
