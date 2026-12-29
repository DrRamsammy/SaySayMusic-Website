const singalongSchema = [
  'CREATE TABLE IF NOT EXISTS singalong_lyrics (id TEXT PRIMARY KEY, cues TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS singalong_feature (slot INTEGER PRIMARY KEY CHECK(slot=1), song TEXT NOT NULL)'
];
export async function singalongApi(request, env, { withCors, getSessionUser, guessAudioContentType }) {
  const url = new URL(request.url);
  const path = url.pathname;
  const reply = (body, status = 200) => withCors(request, new Response(JSON.stringify(body), {
    status, headers: {'Content-Type':'application/json', 'Cache-Control':'no-store'}
  }));
  if (request.method === 'OPTIONS') return withCors(request, new Response(null,{status:204}));
  if (path !== '/api/singalong/current' && path !== '/api/singalong/audio') {
    const user = await getSessionUser(request, env);
    if (String(user?.role).toLowerCase() !== 'admin') return reply({error:'Administrator access required.'},403);
    if (request.method === 'POST' && request.headers.get('Origin') !== 'https://app.saysaymusic.com')
      return reply({error:'Open the editor in SaySayMusic Studio.'},403);
  }
  const db = env.DB;
  await db.batch(singalongSchema.map(sql => db.prepare(sql)));
  if (path === '/api/singalong/current' && request.method === 'GET') {
    const row = await db.prepare('SELECT song FROM singalong_feature WHERE slot=1').first();
    return reply({song:row ? JSON.parse(row.song) : null});
  }
  if (path === '/api/singalong/audio' && request.method === 'GET') {
    const row = await db.prepare('SELECT song FROM singalong_feature WHERE slot=1').first();
    const id = url.searchParams.get('id');
    if (!row || JSON.parse(row.song).id !== id) return reply({error:'Featured recording changed. Reload this page.'},404);
    const track = await db.prepare('SELECT audio_key FROM tracks WHERE id=?').bind(id).first();
    if (!track?.audio_key) return reply({error:'Recording unavailable.'},404);
    const range = request.headers.get('Range');
    const object = await env.AUDIO_USER.get(track.audio_key, range ? {range:request.headers} : {});
    if (!object) return reply({error:'Recording unavailable.'},404);
    const headers = new Headers({'Content-Type':guessAudioContentType(track.audio_key),
      'Accept-Ranges':'bytes','Cache-Control':'private, no-store'});
    const bytes = object.range;
    if (bytes && range) {
      const offset = bytes.offset ?? (object.size - Math.min(bytes.suffix ?? object.size, object.size));
      const length = Math.min(bytes.length ?? bytes.suffix ?? object.size, object.size - offset);
      if (length <= 0) return withCors(request, new Response(null,{status:416,headers:{'Content-Range':'bytes */'+object.size}}));
      headers.set('Content-Range','bytes '+offset+'-'+(offset+length-1)+'/'+object.size);
      headers.set('Content-Length',length);
      return withCors(request,new Response(object.body,{status:206,headers}));
    }
    headers.set('Content-Length',object.size);
    return withCors(request,new Response(object.body,{headers}));
  }
  if (path === '/api/singalong/lyrics' && request.method === 'GET') {
    const row = await db.prepare('SELECT cues FROM singalong_lyrics WHERE id=?').bind(url.searchParams.get('id') || '').first();
    return reply({cues:row ? JSON.parse(row.cues) : []});
  }
  if (path === '/api/singalong/publish' && request.method === 'POST') {
    const raw = await request.text();
    if (raw.length > 1500000) return reply({error:'Cover and lyrics are too large.'},413);
    let draft;
    try { draft = JSON.parse(raw); } catch { return reply({error:'Invalid publication.'},400); }
    if (!draft || typeof draft.id !== 'string' || !draft.id || draft.id.length > 128)
      return reply({error:'Choose a recording.'},400);
    const {id, cues, cover} = draft;
    const clean = value => typeof value === 'string' ? value.trim() : '';
    const title = clean(draft.title);
    if (!title || title.length > 160 || typeof cover !== 'string' ||
        (cover && !/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/]+=*$/i.test(cover)))
      return reply({error:'Enter a title and choose a JPG, PNG, or WebP cover.'},400);
    if (!Array.isArray(cues) || !cues.length || cues.length > 400 ||
        cues.some((cue,i) => !cue || !Number.isFinite(cue.time) || cue.time < 0 || cue.time > 86400 ||
        (i && cue.time <= cues[i-1].time) || !clean(cue.english) || !clean(cue.phonetic) ||
        clean(cue.english).length > 500 || clean(cue.phonetic).length > 500))
      return reply({error:'Each line needs English, phonetics, and an increasing start time.'},400);
    const track = await db.prepare('SELECT id, artist, audio_key FROM tracks WHERE id=?').bind(id).first();
    if (!track?.audio_key || !await env.AUDIO_USER.head(track.audio_key)) return reply({error:'Recording unavailable.'},404);
    const lines = cues.map(({time,english,phonetic}) => ({time,english:clean(english),phonetic:clean(phonetic)}));
    const song = {id,title,artist:track.artist,cover,cues:lines};
    await db.batch([
      db.prepare('INSERT INTO singalong_lyrics(id,cues) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET cues=excluded.cues').bind(id,JSON.stringify(lines)),
      db.prepare('INSERT INTO singalong_feature(slot,song) VALUES(1,?) ON CONFLICT(slot) DO UPDATE SET song=excluded.song').bind(JSON.stringify(song))
    ]);
    return reply({ok:true});
  }
  return reply({error:'Method or endpoint unavailable.'},405);
}
