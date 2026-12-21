// Perantara ke TMDB supaya kunci API tidak terlihat di browser.
// Kunci dibaca dari environment variable TMDB_API_KEY (diatur di Vercel, bukan di berkas).
const BASE = 'https://api.themoviedb.org/3';

async function tmdb(path, params) {
  const key = process.env.TMDB_API_KEY;
  const url = new URL(BASE + path);
  const headers = { accept: 'application/json' };
  // Mendukung API Read Access Token (v4, berawalan "eyJ") maupun API Key (v3).
  if (key.startsWith('eyJ')) headers.authorization = 'Bearer ' + key;
  else url.searchParams.set('api_key', key);
  for (const [k, v] of Object.entries(params || {})) url.searchParams.set(k, v);
  const r = await fetch(url, { headers });
  if (!r.ok) {
    const err = new Error('TMDB membalas ' + r.status);
    err.status = r.status;
    throw err;
  }
  return r.json();
}

module.exports = async (req, res) => {
  if (!process.env.TMDB_API_KEY) {
    res.status(500).json({ error: 'TMDB_API_KEY belum diatur di server' });
    return;
  }
  const { action, q, type, id } = req.query;
  try {
    if (action === 'search') {
      if (!q || q.length > 100) { res.status(400).json({ error: 'Kata kunci tidak valid' }); return; }
      const d = await tmdb('/search/multi', { query: q, include_adult: 'false' });
      const results = (d.results || [])
        .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
        .slice(0, 12)
        .map((r) => ({
          id: r.id,
          type: r.media_type,
          title: r.title || r.name,
          year: (r.release_date || r.first_air_date || '').slice(0, 4),
          poster: r.poster_path || null,
        }));
      res.setHeader('Cache-Control', 's-maxage=3600');
      res.status(200).json({ results });
      return;
    }
    if (action === 'detail') {
      if ((type !== 'movie' && type !== 'tv') || !/^\d+$/.test(id || '')) {
        res.status(400).json({ error: 'Parameter tidak valid' });
        return;
      }
      const d = await tmdb('/' + type + '/' + id);
      const out = type === 'movie'
        ? { runtime: d.runtime || null }
        : { seasons: (d.seasons || []).filter((s) => s.season_number > 0).map((s) => ({ n: s.season_number, eps: s.episode_count })) };
      res.setHeader('Cache-Control', 's-maxage=86400');
      res.status(200).json(out);
      return;
    }
    res.status(400).json({ error: 'action tidak dikenal' });
  } catch (e) {
    res.status(e.status === 404 ? 404 : 502).json({ error: 'Gagal mengambil data dari TMDB' });
  }
};
