export function singalongPage(editor) {
  const body = editor ? `
    <p id="gate" role="status">Checking Studio access…</p>
    <section id="editor" hidden>
      <label for="search">Find a recording</label>
      <form id="lookup"><input id="search" type="search" required minlength="2"><button>Search</button></form>
      <div id="results"></div>
      <p id="selection"></p>
      <label for="title">Public song title</label><input id="title" maxlength="160">
      <label for="cover">Cover image (optional, up to 750 KB)</label>
      <input id="cover" type="file" accept="image/jpeg,image/png,image/webp">
      <details><summary>Paste lyric lines in bulk</summary>
        <label for="english">English, one lyric per line</label><textarea id="english"></textarea>
        <label for="phonetic">Phonetics, one corresponding line per lyric</label><textarea id="phonetic"></textarea>
        <button id="import" type="button">Replace lyric rows</button>
      </details>
      <div id="rows"></div>
      <button id="add" type="button">Add lyric line</button>
      <button id="publish" type="button">Publish Song of the Week</button>
      <a href="/free-song" target="_blank" rel="noopener">Open public page</a>
    </section>` : `<img id="art" alt="" hidden><p id="artist"></p>
    <button id="play" type="button" hidden>Play &amp; Sing Along</button>`;
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Song of the Week | SaySayMusic</title>
  <style>
  :root{color-scheme:dark;background:#10131b;color:#faf8ef;font:18px system-ui,sans-serif}
  *{box-sizing:border-box}main{width:min(900px,100% - 2rem);margin:2rem auto}
  h1{font-size:clamp(2rem,6vw,4rem);line-height:1.06;margin:.3em 0}a{color:#ffdb78}
  .brand{font-weight:750;color:#ffdb78}audio{width:100%;margin:.8rem 0}
  button,input,textarea{font:inherit;padding:.55rem .8rem;border:1px solid #8e94a4;border-radius:.45rem;min-height:44px}
  button{background:#ffdb78;color:#15120b;font-weight:700;cursor:pointer;margin:.3rem .3rem .3rem 0}
  input,textarea{background:#1d2230;color:#fff;width:100%}
  #lookup{display:flex;gap:.6rem}#lookup input{flex:1;min-width:0}
  :focus-visible{outline:3px solid #8de0ff;outline-offset:3px}
  label{display:block;margin:.8rem 0 .25rem}fieldset,details,.lyrics{border:1px solid #777e91;border-radius:.7rem;padding:1rem;margin:1rem 0;min-width:0}
  summary{cursor:pointer}#art{max-width:min(340px,100%);max-height:340px;border-radius:1rem}
  #line{font-size:clamp(1.55rem,5vw,3rem);font-weight:800;margin:.25rem 0}
  #pronunciation{color:#ffdb78;font-size:clamp(1.15rem,3.5vw,1.7rem);margin:.3rem 0}
  #next{color:#cdd2df}li p{margin:.35rem 0}small{color:#ffdb78;display:block;margin-bottom:.6rem}
  [hidden]{display:none!important}
  </style>
  <main><a class="brand" href="/">SaySayMusic</a>
  <p>Free Song of the Week${editor ? ' · Studio' : ''}</p><h1 id="heading">${editor ? 'Edit weekly sing-along' : 'Sing along'}</h1>
  ${body}
  <audio id="audio" controls preload="metadata" aria-label="${editor ? 'Recording preview' : 'Featured recording'}" hidden></audio>
  <section id="lyrics" class="lyrics" aria-label="Synchronized lyrics" hidden>
    <label><input style="width:auto;min-height:0" id="show" type="checkbox" checked> Show phonetic pronunciation</label>
    <p id="line"></p><p id="pronunciation"></p><p id="next"></p>
    <details><summary>Read full lyrics</summary><ol id="full"></ol></details>
  </section>
  <p id="status" role="status"></p><footer>Education Through Melody</footer></main>
  <script>(${singalongClient.toString()})(${editor});</script></html>`,{
    headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}
  });
}
function singalongClient(editor) {
  const api = 'https://stream.saysaymusic.com';
  const endpoint = api + '/api/singalong/';
  const $ = id => document.getElementById(id);
  const audio = $('audio');
  const status = message => { $('status').textContent = message; };
  const make = (tag,text) => { const el=document.createElement(tag); el.textContent=text; return el; };
  let cues = [], active = null;
  async function request(url, options = {}) {
    const response = await fetch(url,{credentials:'include',...options});
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Request failed. Try again.');
    return data;
  }
  function update() {
    const index = cues.findLastIndex(cue => cue.time <= audio.currentTime);
    if (index === active) return;
    active = index;
    $('line').textContent = cues[index]?.english || 'Get ready to sing along';
    $('pronunciation').textContent = cues[index]?.phonetic || '';
    $('next').textContent = cues[index+1] ? 'Next: ' + cues[index+1].english : '';
  }
  function showLyrics(lines) {
    cues = lines;
    active = null;
    $('full').replaceChildren(...lines.map(cue => {
      const li = make('li','');
      const phonetic = make('small',cue.phonetic);
      phonetic.hidden = !$('show').checked;
      li.append(make('p',cue.english),phonetic);
      return li;
    }));
    $('lyrics').hidden = !lines.length;
    update();
  }
  for (const event of ['timeupdate','seeking','seeked','loadedmetadata']) audio.addEventListener(event,update);
  audio.addEventListener('error',() => status('Audio could not be played. Try reloading this page.'));
  $('show').onchange = () => {
    $('pronunciation').hidden = !$('show').checked;
    $('full').querySelectorAll('small').forEach(el => { el.hidden = !$('show').checked; });
  };
  if (!editor) {
    $('play').onclick = () => audio.play().catch(() => status('Use the audio control to start playback.'));
    request(endpoint+'current').then(({song}) => {
      if (!song) return status('A sing-along has not been published yet.');
      document.title = song.title + ' | SaySayMusic';
      $('heading').textContent = song.title;
      $('artist').textContent = song.artist || 'SaySayMusic';
      if (song.cover) { $('art').src = song.cover; $('art').hidden = false; }
      audio.src = endpoint+'audio?id='+encodeURIComponent(song.id);
      audio.hidden = false;
      $('play').hidden = false;
      showLyrics(song.cues);
    }).catch(error => status(error.message));
    return;
  }
  let selected, selection = 0, searching = 0, rows = [];
  const rowsElement = $('rows');
  function entry(values = {}) {
    const group = make('fieldset','');
    const legend = make('legend','');
    group.append(legend);
    const fields = {};
    for (const [key,label] of [['time','Start time in seconds'],['english','English'],['phonetic','Phonetic pronunciation']]) {
      const wrapper=make('label',label);
      const input=make('input','');
      input.type = key === 'time' ? 'number' : 'text';
      if (key === 'time') { input.step = '.01'; input.min = 0; }
      else input.maxLength = 500;
      input.value = values[key] ?? '';
      wrapper.append(input); group.append(wrapper); fields[key]=input;
    }
    function button(label,action) {
      const el=make('button',label); el.type='button'; el.onclick=action; group.append(el);
    }
    const row = {group,legend,fields};
    button('Mark current time',() => { fields.time.value = audio.currentTime.toFixed(2); });
    button('Preview from here',() => {
      try {
        const index = rows.indexOf(row);
        showLyrics(readRows());
        audio.currentTime = cues[index].time;
        audio.play().catch(() => status('Use the recording preview controls to play.'));
      } catch (error) { status(error.message); }
    });
    button('Remove line',() => { rows = rows.filter(item => item !== row); group.remove(); numberRows(); });
    rows.push(row); rowsElement.append(group); numberRows();
    return fields.english;
  }
  function numberRows() { rows.forEach((row,i) => { row.legend.textContent = 'Lyric line '+(i+1); }); }
  function replaceRows(lines) { rows=[]; rowsElement.replaceChildren(); lines.forEach(entry); showLyrics([]); }
  function readRows() {
    if (!rows.length) throw Error('Add the lyrics first.');
    const lines = [];
    for (const {fields} of rows) {
      const cue = {time:fields.time.valueAsNumber,english:fields.english.value.trim(),phonetic:fields.phonetic.value.trim()};
      if (!Number.isFinite(cue.time) || cue.time < 0 || cue.time >= audio.duration ||
          (lines.length && cue.time <= lines.at(-1).time) || !cue.english || !cue.phonetic)
        throw Error('Check lyric line '+(lines.length+1)+'. Enter both texts and an increasing start time within the recording.');
      lines.push(cue);
    }
    return lines;
  }
  $('add').onclick = () => entry().focus();
  $('import').onclick = () => {
    const split = id => $(id).value.trim().split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const english = split('english'), phonetic = split('phonetic');
    if (!english.length || english.length !== phonetic.length || english.length > 400)
      return status('Paste the same number of English and phonetic lines, up to 400 each.');
    replaceRows(english.map((line,i) => ({english:line,phonetic:phonetic[i]})));
    status('Lyrics imported. Play the recording and mark each line’s start time.');
  };
  $('lookup').onsubmit = async event => {
    event.preventDefault();
    const token = ++searching;
    try {
      const {tracks=[]} = await request(api+'/api/tracks?limit=50&q='+encodeURIComponent($('search').value.trim()));
      if (token !== searching) return;
      $('results').replaceChildren(...tracks.map(track => {
        const button=make('button',track.title+' · '+(track.artist || 'SaySayMusic')+' · '+track.id.slice(-8));
        button.type='button';
        button.onclick=async () => {
          const choice=++selection;
          selected=track;
          $('selection').textContent='Selected recording: '+button.textContent;
          $('title').value=track.title;
          audio.src=api+'/api/stream/'+encodeURIComponent(track.id);
          rowsElement.inert=true;
          audio.hidden=false;
          replaceRows([]);
          $('english').value=''; $('phonetic').value=''; $('cover').value='';
          $('publish').disabled=true;
          try {
            const saved=await request(endpoint+'lyrics?id='+encodeURIComponent(track.id));
            if (choice === selection) replaceRows(saved.cues.length ? saved.cues : [{}]);
          } catch (error) { if (choice === selection) status(error.message); }
          finally { if (choice === selection) { rowsElement.inert=false; $('publish').disabled=false; } }
        };
        return button;
      }));
      if (!tracks.length) status('No recordings matched your search.');
      else status('Choose a recording and listen to verify the version.');
    } catch (error) { if (token === searching) status(error.message); }
  };
  $('publish').onclick = async () => {
    const button=$('publish');
    button.disabled=true;
    try {
      if (!selected) throw Error('Choose a recording first.');
      const id=selected.id, title=$('title').value.trim(), lines=readRows();
      if (!title) throw Error('Enter the public song title.');
      const file=$('cover').files[0];
      let cover='';
      if (file) {
        if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 750000) throw Error('Choose a JPG, PNG, or WebP cover up to 750 KB.');
        cover=await new Promise((resolve,reject) => {
          const reader=new FileReader();
          reader.onload=() => resolve(reader.result);
          reader.onerror=() => reject(Error('Cover could not be read.'));
          reader.readAsDataURL(file);
        });
      }
      await request(endpoint+'publish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,title,cover,cues:lines})});
      status('Published. The public page now shows this recording and both sets of lyrics.');
    } catch (error) { status(error.message); }
    finally { button.disabled=false; }
  };
  request(api+'/api/me').then(({user}) => {
    if (String(user?.role).toLowerCase() !== 'admin') throw Error('Sign in as a SaySayMusic administrator.');
    $('gate').hidden=true; $('editor').hidden=false;
  }).catch(error => { $('gate').textContent=error.message; });
}
