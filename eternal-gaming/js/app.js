/* Eternal Gaming — interface : navigation, recherche, bibliothèque, favoris, consoles, fiches */
(function () {
  'use strict';
  const EG = window.EG, esc = EG.esc;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const view = $('#view');
  const TABS = ['recherche', 'bibliotheque', 'favoris', 'consoles'];
  const YEAR_MAX = Math.max(new Date().getFullYear(), 2026), YEAR_MIN = 1972;

  const S = {
    f: { q: '', c: '', y: '', g: '' },                              // recherche en cours
    remote: { key: null, items: [], next: null, state: 'idle' },    // résultats de l'encyclopédie en ligne
    lib: EG.store.get('libsort', 'pop'),
    con: { maker: '', asc: false },
    stack: [], scroll: {}, tab: 'recherche', gal: [], lbI: 0, tip: null
  };
  const byW = {};
  EG.games.forEach(g => { if (g.w) byW[g.w] = g; });
  const ranked = EG.games.slice().sort((a, b) => b.p - a.p || a.t.localeCompare(b.t, 'fr'));
  const rankOf = {};
  ranked.forEach((g, i) => { rankOf[g.id] = i + 1; });
  let favKeys = new Set(EG.favs.list().map(f => f.k));

  const ICON = {
    search: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M15.5 15.5L21 21" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.6l-1.4-1.3C5.5 14.7 2.5 12 2.5 8.6 2.5 5.9 4.6 3.8 7.3 3.8c1.6 0 3.1.7 4.1 1.9h1.2c1-1.2 2.5-1.9 4.1-1.9 2.7 0 4.8 2.1 4.8 4.8 0 3.4-3 6.1-8.1 10.7L12 20.6z" stroke-linejoin="round"/></svg>',
    clock: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>'
  };

  const plural = (n, one, many) => n + ' ' + (n > 1 ? many : one);
  const TYPE = { salon: 'Console de salon', portable: 'Console portable', hybride: 'Console hybride' };
  const gen = n => (n === 1 ? '1re' : n + 'e') + ' génération';

  /* ================= Images ================= */
  function cover(o) {
    const known = o.w ? EG.wiki.known(o.w) : null;
    const src = known && known.u;
    return `<span class="cover ${o.cls || ''}${known && known.l ? ' logo' : ''}"${o.w ? ` data-w="${esc(o.w)}"` : ''}${o.w && known === undefined ? ' data-pending' : ''}>` +
      `<span class="cover-fb" aria-hidden="true"><span class="cover-k" lang="ja">${esc(o.k || '遊')}</span><span class="cover-t">${esc(o.t || '')}</span></span>` +
      (src ? `<img loading="lazy" decoding="async" alt="${esc(o.alt || '')}" src="${esc(src)}">` : '') + '</span>';
  }
  function addImg(box, src) {
    const img = new Image();
    img.decoding = 'async'; img.alt = ''; img.src = src;
    box.appendChild(img);
    wireImg(img, box);
  }
  /* Une image peut échouer pour deux raisons : Wikimedia limite momentanément le débit (ça passe en réessayant un peu
     plus tard), ou bien le fichier a changé d'adresse (il faut alors redemander le lien à Wikipédia). On tente les deux,
     avec des délais décalés pour ne pas relancer toutes les jaquettes d'une page au même instant. */
  function wireImg(img, box) {
    const ok = () => { box.classList.add('ok'); box.style.setProperty('--img', 'url("' + (img.currentSrc || img.src) + '")'); };
    const ko = () => {
      const src = img.getAttribute('src'), w = box.dataset.w, n = +(box.dataset.tries || 0);
      img.remove();
      if (n >= 3 || !src) return;                      // on garde la jaquette de secours (kanji + titre)
      box.dataset.tries = n + 1;
      const again = u => { if (box.isConnected && !$('img', box)) addImg(box, u); };
      if (n === 1 && w) EG.wiki.cover(w, im => setTimeout(() => again(im && im.u ? im.u : src), 1500), true);
      else setTimeout(() => again(src), n ? 9000 + Math.random() * 6000 : 2500 + Math.random() * 3000);
    };
    if (img.complete && img.src) { if (img.naturalWidth) ok(); else ko(); }
    else { img.addEventListener('load', ok, { once: true }); img.addEventListener('error', ko, { once: true }); }
  }
  function hydrate(root) {
    $$('.cover', root).forEach(box => {
      if (box.dataset.h) return;
      box.dataset.h = '1';
      const img = $('img', box);
      if (img) wireImg(img, box);
      else if (box.hasAttribute('data-pending')) EG.wiki.cover(box.dataset.w, im => { if (im && im.u && box.isConnected) addImg(box, im.u); });
    });
  }

  /* ================= Cartes ================= */
  function heart(k, title, extra) {
    const on = favKeys.has(k);
    return `<button class="heart${on ? ' on' : ''}" type="button" data-fav="${esc(k)}"${extra || ''} aria-pressed="${on}" aria-label="${on ? 'Retirer des favoris' : 'Ajouter aux favoris'} : ${esc(title)}">${ICON.heart}</button>`;
  }
  function gameCard(g, opt) {
    opt = opt || {};
    const ge = EG.genresById[g.g];
    const con = EG.consoleName(g.c[0], true) + (g.c.length > 1 ? ' +' + (g.c.length - 1) : '');
    return `<article class="card${opt.rank && opt.rank <= 3 ? ' top' + opt.rank : ''}">` +
      `<a class="card-a" href="#jeu/${g.id}"><span class="card-c">${cover({ w: g.w, t: g.t, k: ge.k, alt: 'Jaquette de ' + g.t })}` +
      (opt.rank ? `<span class="rank" aria-label="numéro ${opt.rank}">${opt.rank}</span>` : '') + '</span>' +
      `<span class="card-b"><span class="card-t">${esc(g.t)}</span><span class="card-m">${g.y} · ${esc(con)}</span></span></a>` +
      `<span class="card-g" lang="ja" title="${esc(ge.n)}" aria-hidden="true">${ge.k}</span>${heart('g:' + g.id, g.t)}</article>`;
  }
  function wikiCard(it) {
    const data = ` data-w="${esc(it.w)}" data-t="${esc(it.t)}" data-y="${it.y || ''}"`;
    return '<article class="card">' +
      `<a class="card-a" href="#wiki/${encodeURIComponent(it.w)}"><span class="card-c">${cover({ w: it.w, t: it.t, k: '世', alt: 'Jaquette de ' + it.t })}</span>` +
      `<span class="card-b"><span class="card-t">${esc(it.t)}</span><span class="card-m">${it.y ? it.y + ' · ' : ''}Encyclopédie</span></span></a>` +
      heart('w:' + it.w, it.t, data) + '</article>';
  }
  const skeleton = n => Array.from({ length: n }, () => '<div class="card sk"><span class="cover"></span><span class="card-b"><span class="card-t"></span></span></div>').join('');

  /* ================= Recherche ================= */
  const hasFilter = () => !!(S.f.c || S.f.y || S.f.g);
  function filterLabel(f) {
    const p = [];
    if (f.c) p.push(EG.consoleName(f.c, true));
    if (f.y) p.push(f.y);
    if (f.g && EG.genresById[f.g]) p.push(EG.genresById[f.g].n);
    return p.join(' · ');
  }

  function viewSearch() {
    const f = S.f;
    const years = [];
    for (let y = YEAR_MAX; y >= YEAR_MIN; y--) years.push(y);
    return `<section class="page page-search">
      <div class="hero">
        <div class="hero-jp" lang="ja" aria-hidden="true">永遠のゲーム</div>
        <h1>Tous les jeux, toutes les consoles.</h1>
        <p class="hero-sub">De l'Odyssey de 1972 à aujourd'hui : tape un titre, choisis une console, une année ou un style.</p>
      </div>
      <form class="searchbar" id="sform" role="search" autocomplete="off">
        <label class="sb">${ICON.search}
          <input id="q" type="search" enterkeyhint="search" inputmode="search" autocapitalize="off" autocorrect="off" spellcheck="false"
            placeholder="Zelda, Gran Turismo, FIFA…" aria-label="Rechercher un jeu" aria-controls="sugg" value="${esc(f.q)}">
          <button class="sb-x" type="button" id="qx" aria-label="Effacer la saisie"${f.q ? '' : ' hidden'}>×</button>
        </label>
        <div class="sugg" id="sugg" hidden></div>
      </form>
      <div class="filters" aria-label="Filtres">
        <div class="frow"><span class="flabel"><b lang="ja" aria-hidden="true">機</b>Console</span>
          <div class="chips" id="fc">${EG.consoles.map(c => `<button class="chip" type="button" data-f="c" data-v="${c.id}" aria-pressed="${f.c === c.id}" title="${esc(c.n)} (${c.y})">${esc(c.court || c.n)} <small>${c.y}</small></button>`).join('')}</div></div>
        <div class="frow"><span class="flabel"><b lang="ja" aria-hidden="true">年</b>Année</span>
          <div><select class="sel${f.y ? ' on' : ''}" id="fy" aria-label="Filtrer par année"><option value="">Toutes les années</option>${years.map(y => `<option value="${y}"${+f.y === y ? ' selected' : ''}>${y}</option>`).join('')}</select></div></div>
        <div class="frow"><span class="flabel"><b lang="ja" aria-hidden="true">型</b>Style</span>
          <div class="chips" id="fg">${EG.GENRES.map(g => `<button class="chip" type="button" data-f="g" data-v="${g.id}" aria-pressed="${f.g === g.id}"><b lang="ja" aria-hidden="true">${g.k}</b>${esc(g.n)}</button>`).join('')}</div></div>
      </div>
      <div id="results"></div>
    </section>`;
  }

  function homeHtml() {
    const top = EG.games.filter(g => g.p >= 88);
    const day = EG.dayIndex();
    const pick = top[day % top.length];
    const legends = ranked.slice(0, 70).map((g, i) => ({ g, s: (i * 7919 + day * 104729) % 9973 }))
      .sort((a, b) => a.s - b.s).slice(0, 14).map(x => x.g);
    return `<section class="block">
        <a class="feature" href="#jeu/${pick.id}">
          ${cover({ w: pick.w, t: pick.t, k: EG.genresById[pick.g].k, alt: 'Jaquette de ' + pick.t })}
          <span><span class="k" lang="ja">今日の一本</span><br><span class="hint">Le jeu du jour</span>
            <h3>${esc(pick.t)}</h3><p>${esc(pick.histoire)}</p><span class="go">Découvrir</span></span>
        </a>
      </section>
      <section class="block" id="hist-block">${histHtml()}</section>
      <section class="block" id="tip-block">${tipHtml()}</section>
      <section class="block">
        <div class="block-h"><h2 class="t"><span class="jp" lang="ja">伝説</span>Des légendes à (re)découvrir</h2><a class="link" href="#bibliotheque">Tout voir</a></div>
        <div class="row">${legends.map(g => gameCard(g)).join('')}</div>
      </section>`;
  }
  function histHtml() {
    const list = EG.history.list();
    return `<div class="block-h"><h2 class="t"><span class="jp" lang="ja">履歴</span>Historique de recherche</h2>${list.length ? '<button class="link" type="button" data-act="hclear">Tout effacer</button>' : ''}</div>` +
      (list.length ? `<ul class="hist">${list.map(h => {
        const fl = filterLabel(h), label = [h.q, fl].filter(Boolean).join(' — ');
        return `<li><button class="hist-go" type="button" data-act="hgo" data-t="${h.t}">${ICON.clock}<span class="hist-q">${esc(h.q || fl)}</span>${h.q && fl ? `<span class="hist-f">${esc(fl)}</span>` : ''}</button>` +
          `<button class="hist-x" type="button" data-act="hdel" data-t="${h.t}" aria-label="Supprimer « ${esc(label)} » de l'historique">×</button></li>`;
      }).join('')}</ul>` : '<p class="empty"><span class="big" lang="ja" aria-hidden="true">探</span>Tes recherches apparaîtront ici. Tu pourras les relancer d\'un geste, les effacer une par une ou toutes d\'un coup.</p>');
  }
  function tipHtml() {
    if (!S.tip || !EG.gamesById[S.tip]) S.tip = EG.games[(EG.dayIndex() * 31) % EG.games.length].id;
    const g = EG.gamesById[S.tip];
    return `<div class="block-h"><h2 class="t"><span class="jp" lang="ja">豆知識</span>Le savais-tu ?</h2></div>
      <div class="scroll-card"><span class="seal" lang="ja" aria-hidden="true">文化</span>
        <span class="who">${esc(g.t)}</span><h3>${esc(g.culture.t)}</h3><p>${esc(g.culture.x)}</p>
        <div class="acts"><a class="link" href="#jeu/${g.id}">Voir la fiche du jeu</a><button class="link" type="button" data-act="tip">Une autre anecdote</button></div>
      </div>`;
  }

  let localTimer = null, remoteTimer = null;
  function renderResults() {
    const box = $('#results');
    if (!box) return;
    const f = S.f, q = f.q.trim();
    if (!q && !hasFilter()) { S.remote = { key: null, items: [], next: null, state: 'idle' }; box.innerHTML = homeHtml(); hydrate(box); return; }
    const local = EG.searchLocal(q, f), fl = filterLabel(f);
    box.innerHTML = `<p class="active-f"><span>Recherche : ${q ? `<strong>« ${esc(q)} »</strong>` : ''}${q && fl ? ' · ' : ''}${fl ? `<strong>${esc(fl)}</strong>` : ''}</span><button class="link" type="button" data-act="reset">Réinitialiser</button></p>
      <section class="block" style="margin-top:14px">
        <div class="block-h"><h2 class="t"><span class="jp" lang="ja">蔵</span>Dans la bibliothèque Eternal Gaming</h2><span class="hint">${plural(local.length, 'jeu', 'jeux')}</span></div>
        ${local.length ? `<div class="grid">${local.slice(0, 80).map(g => gameCard(g)).join('')}</div>`
          : '<p class="empty">Aucun jeu de la bibliothèque maison ne correspond. Regarde juste en dessous : l\'encyclopédie mondiale connaît (presque) tous les jeux.</p>'}
      </section>
      <section class="block" id="remote"></section>`;
    hydrate(box);
    scheduleRemote();
  }
  const remoteKey = () => [S.f.q.trim().toLowerCase(), S.f.c, S.f.y, S.f.g].join('|');
  function scheduleRemote() {
    const key = remoteKey(), q = S.f.q.trim();
    if (S.remote.key === key) return renderRemote();
    clearTimeout(remoteTimer);
    if (q.length < 2 && !hasFilter()) { S.remote = { key, items: [], next: null, state: 'short' }; return renderRemote(); }
    S.remote = { key, items: [], next: null, state: 'loading' };
    renderRemote();
    remoteTimer = setTimeout(() => loadRemote(key, null), 550);
  }
  function loadRemote(key, cursor) {
    EG.wiki.search(S.f.q, S.f, cursor).then(res => {
      if (S.remote.key !== key) return;
      const fresh = res.items.filter(it => !byW[it.w] && !S.remote.items.some(x => x.w === it.w));
      S.remote.items = S.remote.items.concat(fresh);
      S.remote.next = res.next;
      S.remote.state = 'ok';
      renderRemote();
    }).catch(() => {
      if (S.remote.key !== key) return;
      S.remote.state = S.remote.items.length ? 'ok' : 'error';
      renderRemote();
    });
  }
  function renderRemote() {
    const box = $('#remote');
    if (!box) return;
    const R = S.remote;
    let body;
    if (R.state === 'short') body = '<p class="hint">Tape au moins deux lettres pour chercher aussi dans l\'encyclopédie mondiale.</p>';
    else if (R.state === 'loading' && !R.items.length) body = `<div class="grid">${skeleton(6)}</div>`;
    else if (R.state === 'error') body = '<p class="empty">Impossible de joindre l\'encyclopédie en ligne pour le moment. Vérifie ta connexion, puis <button class="link" type="button" data-act="retry">réessaie</button>.</p>';
    else if (!R.items.length && !R.next) body = '<p class="empty">Aucun autre jeu trouvé dans l\'encyclopédie. Essaie le titre anglais, ou enlève un filtre.</p>';
    else body = `<div class="grid">${R.items.map(wikiCard).join('')}${R.state === 'loading' ? skeleton(3) : ''}</div>` +
      (R.next && R.state !== 'loading' ? '<div class="center"><button class="btn" type="button" data-act="more">Afficher plus de jeux</button></div>' : '');
    box.innerHTML = `<div class="block-h"><h2 class="t"><span class="jp" lang="ja">世界</span>Dans l'encyclopédie mondiale</h2></div>
      <p class="hint" style="margin:-6px 0 14px">En direct de Wikipédia : des dizaines de milliers de jeux, sur toutes les machines.</p>${body}`;
    hydrate(box);
  }

  /* ----- suggestions pendant la frappe ----- */
  let suggTimer = null, suggSeq = 0, suggList = [], suggAct = -1;
  function hl(title, q) {                       // met en valeur les lettres tapées, sans tenir compte des accents
    const flat = Array.from(title).map(c => c.normalize('NFD')[0].toLowerCase()).join('');
    const marks = new Array(flat.length).fill(false);
    EG.norm(q).split(' ').filter(Boolean).forEach(w => {
      const i = flat.indexOf(w);
      if (i >= 0) for (let k = i; k < i + w.length; k++) marks[k] = true;
    });
    let out = '', open = false;
    Array.from(title).forEach((c, i) => {
      if (marks[i] && !open) { out += '<mark>'; open = true; }
      if (!marks[i] && open) { out += '</mark>'; open = false; }
      out += esc(c);
    });
    return out + (open ? '</mark>' : '');
  }
  function drawSugg(q, remoteState) {
    const box = $('#sugg');
    if (!box) return;
    const loc = suggList.filter(s => s.g), rem = suggList.filter(s => s.it);
    let html = '', i = 0;
    if (loc.length) {
      html += '<div class="sugg-h">Bibliothèque Eternal Gaming</div>';
      loc.forEach(s => {
        const g = s.g;
        html += `<button class="sugg-i" type="button" role="option" data-i="${i++}">${cover({ w: g.w, t: g.t, k: EG.genresById[g.g].k })}<span class="sugg-tx"><span class="sugg-t">${hl(g.t, q)}</span><span class="sugg-m">${g.y} · ${esc(EG.consoleName(g.c[0], true))} · ${esc(EG.genresById[g.g].n)}</span></span></button>`;
      });
    }
    if (rem.length) {
      html += '<div class="sugg-h">Encyclopédie mondiale</div>';
      rem.forEach(s => {
        html += `<button class="sugg-i" type="button" role="option" data-i="${i++}">${cover({ w: s.it.w, t: s.it.t, k: '世' })}<span class="sugg-tx"><span class="sugg-t">${hl(s.it.t, q)}</span><span class="sugg-m">${esc(EG.wiki.frDesc(s.it.desc))}</span></span><span class="sugg-tag">Wiki</span></button>`;
      });
    }
    if (!suggList.length) html = `<div class="sugg-empty">${remoteState === 'wait' ? 'Recherche dans l\'encyclopédie…' : 'Pas de suggestion. Appuie sur Entrée pour lancer la recherche complète.'}</div>`;
    box.innerHTML = html;
    box.hidden = false;
    suggAct = -1;
    hydrate(box);
  }
  function renderSugg() {
    const box = $('#sugg'), input = $('#q');
    if (!box || !input) return;
    const q = input.value.trim();
    clearTimeout(suggTimer);
    suggSeq++;
    if (!q) { box.hidden = true; suggList = []; return; }
    const local = EG.searchLocal(q, S.f).slice(0, 6).map(g => ({ g }));
    suggList = local;
    drawSugg(q, q.length >= 2 ? 'wait' : null);
    if (q.length < 2) return;
    const seq = suggSeq;
    suggTimer = setTimeout(() => {
      EG.wiki.suggest(q).then(items => {
        if (seq !== suggSeq || document.activeElement !== input) return;
        suggList = local.concat(items.filter(it => !byW[it.w]).slice(0, 5).map(it => ({ it })));
        drawSugg(q, null);
      }).catch(() => { if (seq === suggSeq && !suggList.length) drawSugg(q, null); });
    }, 260);
  }
  function hideSugg() { const b = $('#sugg'); if (b) b.hidden = true; clearTimeout(suggTimer); suggSeq++; }
  function pickSugg(i) {
    const s = suggList[i];
    if (!s) return;
    EG.history.add(S.f);
    hideSugg();
    location.hash = s.g ? '#jeu/' + s.g.id : '#wiki/' + encodeURIComponent(s.it.w);
  }
  function syncFilterUi() {
    $$('.chip[data-f]').forEach(b => b.setAttribute('aria-pressed', String(S.f[b.dataset.f] === b.dataset.v)));
    const sel = $('#fy'), input = $('#q'), x = $('#qx');
    if (sel) { sel.value = S.f.y || ''; sel.classList.toggle('on', !!S.f.y); }
    if (input && input.value !== S.f.q) input.value = S.f.q;
    if (x) x.hidden = !S.f.q;
    const on = $('.chip[data-f="c"][aria-pressed="true"]');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  function setSearch(f, go) {
    S.f = { q: f.q || '', c: f.c || '', y: f.y ? String(f.y) : '', g: f.g || '' };
    if (go && currentRoute().name !== 'recherche') { S.scroll['#recherche'] = 0; location.hash = '#recherche'; return; }
    syncFilterUi();
    renderResults();
    if (go) window.scrollTo(0, 0);
  }

  /* ================= Bibliothèque ================= */
  const SORTS = [['pop', 'Popularité'], ['az', 'A – Z'], ['console', 'Console'], ['annee', 'Année'], ['style', 'Style']];
  function viewLibrary() {
    return `<section class="page">
      <header class="phead"><span class="phead-k" lang="ja" aria-hidden="true">蔵</span><h1>Bibliothèque</h1>
        <p>${EG.games.length} jeux cultes, de 1972 à aujourd'hui. Classe-les comme tu veux.</p></header>
      <div class="seg" role="tablist" aria-label="Classer la bibliothèque">${SORTS.map(s => `<button type="button" role="tab" data-sort="${s[0]}" aria-selected="${S.lib === s[0]}">${s[1]}</button>`).join('')}</div>
      <div id="lib"></div>
    </section>`;
  }
  const sortTitle = t => EG.norm(t.replace(/^(the|les|le|la|l')\s*/i, ''));
  function libGroups(sort) {
    const groups = [];
    if (sort === 'az') {
      const map = {};
      EG.games.forEach(g => {
        const st = sortTitle(g.t), k = /^[a-z]/.test(st) ? st[0].toUpperCase() : '0–9';
        (map[k] = map[k] || []).push(g);
      });
      Object.keys(map).sort((a, b) => (a === '0–9' ? -1 : b === '0–9' ? 1 : a.localeCompare(b))).forEach(k => {
        groups.push({ id: 'l-' + k.replace(/\W/g, ''), jump: k, title: k, games: map[k].sort((a, b) => sortTitle(a.t).localeCompare(sortTitle(b.t))) });
      });
    } else if (sort === 'console') {
      EG.consoles.forEach(c => {
        const games = EG.gamesOfConsole(c.id).sort((a, b) => b.p - a.p);
        if (games.length) groups.push({ id: 'c-' + c.id, jump: c.court || c.n, title: c.n, sub: c.f + ' · ' + c.y, href: '#console/' + c.id, games });
      });
    } else if (sort === 'annee') {
      const map = {};
      EG.games.forEach(g => { (map[g.y] = map[g.y] || []).push(g); });
      let lastDec = null;
      Object.keys(map).map(Number).sort((a, b) => b - a).forEach(y => {
        const dec = Math.floor(y / 10) * 10;
        groups.push({ id: 'y-' + y, jump: dec !== lastDec ? 'Années ' + dec : null, title: String(y), fun: true, games: map[y].sort((a, b) => b.p - a.p) });
        lastDec = dec;
      });
    } else {
      EG.GENRES.forEach(ge => {
        const games = EG.games.filter(g => g.g === ge.id).sort((a, b) => b.p - a.p);
        if (games.length) groups.push({ id: 'g-' + ge.id, jump: ge.n, jk: ge.k, k: ge.k, title: ge.n, sub: `${ge.mot} · ${ge.r} · « ${ge.s} »`, games });
      });
    }
    return groups;
  }
  function renderLib() {
    const box = $('#lib');
    if (!box) return;
    if (S.lib === 'pop') {
      box.innerHTML = `<p class="hint" style="margin:18px 0 16px">Classement selon l'indice Eternal Gaming : ventes, critiques et empreinte dans la culture du jeu vidéo.</p>
        <div class="grid">${ranked.map((g, i) => gameCard(g, { rank: i + 1 })).join('')}</div>`;
    } else {
      const groups = libGroups(S.lib);
      box.innerHTML = `<div class="chips jump" aria-label="Aller à">${groups.filter(g => g.jump).map(g => `<button class="chip" type="button" data-act="jump" data-to="${g.id}">${g.jk ? `<b lang="ja" aria-hidden="true">${g.jk}</b>` : ''}${esc(g.jump)}</button>`).join('')}</div>` +
        groups.map(g => `<section class="group" id="${g.id}">
          <div class="group-h">${g.k ? `<span class="gk" lang="ja" aria-hidden="true">${g.k}</span>` : ''}
            ${g.href ? `<a href="${g.href}"><h2${g.fun ? ' style="font-family:var(--f-fun);font-weight:400"' : ''}>${esc(g.title)}</h2></a>` : `<h2${g.fun ? ' style="font-family:var(--f-fun);font-weight:400"' : ''}>${esc(g.title)}</h2>`}
            ${g.sub ? `<span class="sub">${esc(g.sub)}</span>` : ''}<span class="n">${plural(g.games.length, 'jeu', 'jeux')}</span></div>
          <div class="grid">${g.games.map(x => gameCard(x)).join('')}</div></section>`).join('');
    }
    hydrate(box);
  }

  /* ================= Favoris ================= */
  function viewFavs() {
    const list = EG.favs.list();
    const cards = list.map(f => {
      if (f.k.indexOf('g:') === 0) { const g = EG.gamesById[f.k.slice(2)]; return g ? gameCard(g) : ''; }
      return wikiCard({ w: f.w, t: f.t, y: f.y });
    }).join('');
    return `<section class="page">
      <header class="phead"><span class="phead-k" lang="ja" aria-hidden="true">愛</span><h1>Favoris</h1>
        <p>${list.length ? plural(list.length, 'jeu garde une place dans ton cœur.', 'jeux gardent une place dans ton cœur.') : 'Ta collection personnelle.'}</p></header>
      ${list.length ? `<div class="grid">${cards}</div>` : `<p class="empty"><span class="big" lang="ja" aria-hidden="true">愛</span>Aucun favori pour l'instant.<br>Touche le cœur d'un jeu pour le garder ici, même hors connexion.</p>
        <div class="center"><a class="btn primary" href="#bibliotheque">Parcourir la bibliothèque</a></div>`}
    </section>`;
  }

  /* ================= Consoles ================= */
  const MAKERS = ['Nintendo', 'Sony', 'Sega', 'Microsoft', 'Atari'];
  function conCard(c) {
    return `<a class="ccard" href="#console/${c.id}">${cover({ w: c.w, t: c.court, k: '機', cls: 'con', alt: 'Photo de la ' + c.n })}
      <span><span class="ccard-y">${c.y}${c.yfin ? ' – ' + c.yfin : ' – …'}</span><span class="ccard-n">${esc(c.n)}</span>
      <span class="ccard-f">${esc(c.f)} · ${TYPE[c.type].replace('Console ', '')} · ${gen(c.gen)}</span><span class="ccard-a">${esc(c.accroche)}</span></span></a>`;
  }
  function viewConsoles() {
    return `<section class="page">
      <header class="phead"><span class="phead-k" lang="ja" aria-hidden="true">機</span><h1>Consoles</h1>
        <p>${EG.consoles.length} machines qui ont écrit l'histoire, de 1972 à aujourd'hui.</p></header>
      <div class="chips" id="makers">
        <button class="chip" type="button" data-maker="" aria-pressed="${!S.con.maker}">Toutes</button>
        ${MAKERS.concat('Autres').map(m => `<button class="chip" type="button" data-maker="${m}" aria-pressed="${S.con.maker === m}">${m}</button>`).join('')}
        <button class="chip" type="button" data-act="order" id="order"></button>
      </div>
      <div id="clist"></div>
    </section>`;
  }
  function renderConsoles() {
    const box = $('#clist');
    if (!box) return;
    $('#order').textContent = S.con.asc ? '⇅ Des origines à aujourd\'hui' : '⇅ De la plus récente à la plus ancienne';
    $$('#makers [data-maker]').forEach(b => b.setAttribute('aria-pressed', String(S.con.maker === b.dataset.maker)));
    let list = EG.consoles.filter(c => !S.con.maker || (S.con.maker === 'Autres' ? MAKERS.indexOf(c.f) === -1 : c.f === S.con.maker));
    if (S.con.asc) list = list.slice().reverse();
    const eras = [];
    list.forEach(c => {
      const d = Math.floor(c.y / 10) * 10;
      if (!eras.length || eras[eras.length - 1].d !== d) eras.push({ d, list: [] });
      eras[eras.length - 1].list.push(c);
    });
    box.innerHTML = eras.map(e => `<section class="era"><div class="era-h"><h2>Années ${e.d}</h2></div><div class="clist">${e.list.map(conCard).join('')}</div></section>`).join('') ||
      '<p class="empty">Aucune console pour ce fabricant.</p>';
    hydrate(box);
  }

  function viewConsole(id) {
    const c = EG.consolesById[id];
    if (!c) return notFound();
    const all = EG.gamesOfConsole(id).sort((a, b) => b.p - a.p);
    const i = EG.consoles.indexOf(c), newer = EG.consoles[i - 1], older = EG.consoles[i + 1];
    const stars = c.jeux.map(x => EG.gamesById[x]).filter(Boolean);
    const others = all.filter(g => c.jeux.indexOf(g.id) === -1);
    return `<article class="page">
      <button class="back" type="button" data-act="back">${ICON.back}Retour</button>
      <div class="c-hero">
        ${cover({ w: c.w, t: c.n, k: '機', cls: 'con', alt: 'Photo de la ' + c.n })}
        <div class="d-id">
          <p class="kicker"><span lang="ja">機</span>${gen(c.gen)} · ${TYPE[c.type]}</p>
          <h1>${esc(c.n)}</h1>
          ${c.jp ? `<p class="d-jp" lang="ja">${esc(c.jp)}</p>` : ''}
          <p class="prose">${esc(c.accroche)}</p>
          <div class="tags" style="margin-top:14px"><span class="tag y">${c.y}${c.yfin ? ' – ' + c.yfin : ''}</span><span class="tag">${esc(c.f)}</span>${c.yfin ? '' : '<span class="tag">Toujours en vente</span>'}</div>
        </div>
      </div>
      <dl class="facts">
        <div class="fact"><dt>Sortie</dt><dd>${c.y}</dd></div>
        <div class="fact"><dt>Fabricant</dt><dd>${esc(c.f)}</dd></div>
        ${c.ventes ? `<div class="fact"><dt>Ventes</dt><dd>${esc(c.ventes)}</dd></div>` : ''}
        <div class="fact"><dt>Fin de production</dt><dd>${c.yfin || 'Toujours en vente'}</dd></div>
      </dl>
      <section class="block"><h2 class="t"><span class="jp" lang="ja">歴史</span>Son histoire</h2><p class="prose" style="margin-top:10px">${esc(c.histoire)}</p></section>
      <div class="two">
        <section class="block"><h2 class="t"><span class="jp" lang="ja">生みの親</span>Un mot sur son créateur</h2><p class="prose" style="margin-top:10px">${esc(c.createur)}</p></section>
        <section class="block"><h2 class="t"><span class="jp" lang="ja">終幕</span>${c.yfin ? 'La fin de son règne' : 'Où en est-elle ?'}</h2><p class="prose" style="margin-top:10px">${esc(c.declin)}</p></section>
      </div>
      <section class="block"><div class="scroll-card"><span class="seal" lang="ja" aria-hidden="true">豆知識</span><span class="who">Le savais-tu ?</span><p style="margin-top:6px;max-width:34em">${esc(c.anecdote)}</p></div></section>
      <section class="block"><div class="block-h"><h2 class="t"><span class="jp" lang="ja">名作</span>Trois jeux qui ont marqué la console</h2></div>
        <div class="grid trio">${stars.map(g => gameCard(g)).join('')}</div></section>
      <section class="block" id="gal-block" hidden><div class="block-h"><h2 class="t"><span class="jp" lang="ja">写真</span>Photos d'histoire</h2></div><div class="gal" id="gal"></div></section>
      ${others.length ? `<section class="block"><div class="block-h"><h2 class="t"><span class="jp" lang="ja">蔵</span>Aussi dans la bibliothèque</h2><span class="hint">${plural(others.length, 'jeu', 'jeux')}</span></div><div class="row">${others.map(g => gameCard(g)).join('')}</div></section>` : ''}
      <div class="center"><button class="btn primary" type="button" data-act="setf" data-k="c" data-v="${c.id}">${ICON.search}Chercher tous les jeux ${esc(c.court || c.n)}</button></div>
      <div class="d-actions" style="justify-content:space-between;margin-top:30px">
        ${older ? `<a class="btn" href="#console/${older.id}">← ${esc(older.court || older.n)} <small>${older.y}</small></a>` : '<span></span>'}
        ${newer ? `<a class="btn" href="#console/${newer.id}">${esc(newer.court || newer.n)} <small>${newer.y}</small> →</a>` : '<span></span>'}
      </div>
      <p class="src">Photos : Wikimedia Commons, via Wikipédia. <a href="https://fr.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(c.n)}" target="_blank" rel="noopener">En savoir plus sur Wikipédia ↗</a></p>
    </article>`;
  }

  /* ================= Fiche d'un jeu de la bibliothèque ================= */
  function popLabel(p) { return p >= 97 ? 'Légende absolue' : p >= 92 ? 'Monument' : p >= 85 ? 'Grand classique' : p >= 75 ? 'Jeu culte' : 'Pépite'; }
  function favBtn(k, title, extra) {
    const on = favKeys.has(k);
    return `<button class="btn fav-btn${on ? ' on' : ''}" type="button" data-fav="${esc(k)}"${extra || ''} aria-pressed="${on}">${ICON.heart}<span>${on ? 'Dans tes favoris' : 'Ajouter aux favoris'}</span></button>`;
  }
  const yt = q => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);
  function crt(label) {
    return `<div class="crt"><button class="crt-s" type="button" id="crt-s" data-act="zoom" data-i="0" aria-label="Agrandir la première image"><span class="wait"><b>CHARGEMENT…</b>Recherche des images d'archive</span></button>
      <div class="crt-f"><span>${esc(label)}</span><i></i></div></div>`;
  }
  function viewGame(id) {
    const g = EG.gamesById[id];
    if (!g) return notFound();
    const ge = EG.genresById[g.g];
    const saga = g.s ? EG.games.filter(x => x.s === g.s && x.id !== g.id).sort((a, b) => a.y - b.y) : [];
    const alike = EG.games.filter(x => x.g === g.g && x.id !== g.id && saga.indexOf(x) === -1)
      .sort((a, b) => (Math.abs(a.y - g.y) - a.p / 12) - (Math.abs(b.y - g.y) - b.p / 12)).slice(0, 10);
    return `<article class="page detail">
      <button class="back" type="button" data-act="back">${ICON.back}Retour</button>
      <div class="d-top">
        ${cover({ w: g.w, t: g.t, k: ge.k, alt: 'Jaquette de ' + g.t })}
        <div class="d-id">
          <p class="kicker"><span lang="ja">${ge.mot}</span>${esc(ge.n)}</p>
          <h1>${esc(g.t)}</h1>
          <div class="tags">
            <button class="tag y" type="button" data-act="setf" data-k="y" data-v="${g.y}" title="Voir les jeux de ${g.y}">${g.y}</button>
            ${g.c.map(c => `<a class="tag" href="#console/${c}">${esc(EG.consoleName(c, true))}</a>`).join('')}
            <button class="tag" type="button" data-act="setf" data-k="g" data-v="${g.g}" title="Voir les jeux de ce style"><span lang="ja" aria-hidden="true">${ge.k}</span>&nbsp;${esc(ge.n)}</button>
            ${g.averti ? '<span class="tag warn" title="Jeu classé 18+ : à voir avec un adulte">18+ · public averti</span>' : ''}
          </div>
          <div class="pop"><div class="pop-l"><span>${popLabel(g.p)} · n° ${rankOf[g.id]} du classement</span><b>${g.p}<small>/100</small></b></div><div class="pop-b"><i style="width:${g.p}%"></i></div></div>
          <div class="d-actions">${favBtn('g:' + g.id, g.t)}</div>
        </div>
      </div>

      <section class="block">
        <div class="block-h"><h2 class="t"><span class="jp" lang="ja">序章</span>Les premières images</h2></div>
        ${crt(g.t + ' · ' + g.y)}
        ${g.intro ? `<p class="intro-tx">${esc(g.intro)}</p>` : ''}
        <div class="d-actions"><a class="btn" href="${yt(g.t + ' ' + EG.consoleName(g.c[0]) + ' intro')}" target="_blank" rel="noopener">${ICON.play}Voir l'intro en vidéo</a></div>
      </section>

      <div class="two">
        <section class="block"><h2 class="t"><span class="jp" lang="ja">物語</span>De quoi ça parle ?</h2><p class="prose" style="margin-top:10px">${esc(g.histoire)}</p></section>
        <section class="block"><h2 class="t"><span class="jp" lang="ja">仕組み</span>Le concept</h2><p class="prose" style="margin-top:10px">${esc(g.concept)}</p></section>
      </div>

      <section class="block">
        <div class="block-h"><h2 class="t"><span class="jp" lang="ja">名場面</span>Images cultes</h2></div>
        <div class="gal" id="gal" hidden></div>
        <ol class="moments">${g.culte.map(c => `<li>${esc(c)}</li>`).join('')}</ol>
      </section>

      <div class="two">
        <section class="block"><h2 class="t"><span class="jp" lang="ja">作者</span>Un mot sur les créateurs</h2><p class="prose" style="margin-top:10px">${esc(g.createurs)}</p></section>
        <section class="block"><div class="scroll-card"><span class="seal" lang="ja" aria-hidden="true">文化</span><span class="who">Culture</span><h3>${esc(g.culture.t)}</h3><p>${esc(g.culture.x)}</p></div></section>
      </div>

      ${saga.length ? `<section class="block"><div class="block-h"><h2 class="t"><span class="jp" lang="ja">系譜</span>La saga ${esc(g.s)}</h2></div><div class="row">${saga.map(x => gameCard(x)).join('')}</div></section>` : ''}
      ${alike.length ? `<section class="block"><div class="block-h"><h2 class="t"><span class="jp" lang="ja">関連</span>Dans le même style</h2></div><div class="row">${alike.map(x => gameCard(x)).join('')}</div></section>` : ''}
      <p class="src">Jaquette et captures : Wikipédia (elles appartiennent à leurs éditeurs et sont montrées à titre d'illustration).${g.w ? ` <a href="https://en.wikipedia.org/wiki/${encodeURIComponent(g.w.replace(/ /g, '_'))}" target="_blank" rel="noopener">Source Wikipédia ↗</a>` : ''}</p>
    </article>`;
  }
  /* Galerie : la première capture va dans « l'écran », les autres dans le bandeau. */
  function loadGallery(w, mode, again) {
    const strip = $('#gal'), screen = $('#crt-s'), block = $('#gal-block');
    S.gal = [];
    const say = msg => { if (screen) screen.innerHTML = '<span class="wait"><b>PAS DE SIGNAL</b>' + msg + '</span>'; };
    const none = () => say('Aucune image d\'archive pour ce jeu. Lance la vidéo juste en dessous !');
    const down = () => {                               // Wikipédia ne répond pas : on retente une fois, puis on le dit simplement
      if (!strip || !strip.isConnected) return;
      if (!again) { say('Recherche du signal…'); setTimeout(() => { if (strip.isConnected) loadGallery(w, mode, true); }, 6000); }
      else say('Wikipédia ne répond pas pour l\'instant. Réessaie un peu plus tard, ou lance la vidéo juste en dessous !');
    };
    if (!w) return none();
    EG.wiki.gallery(w).then(items => {
      if (!strip || !strip.isConnected) return;
      let first = null, rest;
      if (mode === 'console') rest = items.filter(i => !i.lead);
      else {
        const shots = items.filter(i => !i.lead);
        first = shots.find(i => /screenshot|gameplay|title[ _]screen|intro|in[ _-]game/i.test(i.name)) || shots[0] || items[0] || null;
        rest = shots.filter(i => i !== first);
      }
      S.gal = (first ? [first] : []).concat(rest);
      if (screen) {
        if (!first) none();
        else {
          const img = new Image();
          img.alt = 'Première image du jeu';
          img.onerror = none;
          img.onload = () => { screen.innerHTML = ''; screen.appendChild(img); };
          img.src = first.big || first.u;
        }
      }
      if (rest.length) {
        const off = first ? 1 : 0;
        strip.innerHTML = rest.map((it, i) => `<button type="button" data-act="zoom" data-i="${i + off}" aria-label="Agrandir l'image ${i + 1}"><img loading="lazy" alt="" src="${esc(it.u)}"></button>`).join('');
        $$('img', strip).forEach(im => im.addEventListener('error', () => { const b = im.closest('button'); if (b) b.remove(); }, { once: true }));
        strip.hidden = false;
        if (block) block.hidden = false;
      }
    }).catch(down);
  }

  /* ================= Fiche d'un jeu de l'encyclopédie en ligne ================= */
  function viewWiki(title) {
    return `<article class="page detail" id="wiki-page">
      <button class="back" type="button" data-act="back">${ICON.back}Retour</button>
      <div class="d-top">${cover({ w: title, t: title, k: '世' })}
        <div class="d-id"><p class="kicker"><span lang="ja">世界</span>Encyclopédie mondiale</p><h1>${esc(title.replace(/ \((?:\d{4} )?video game\)$/i, ''))}</h1>
          <p class="hint" id="wiki-wait">Chargement de la fiche depuis Wikipédia…</p></div></div>
      <div id="wiki-body"></div>
    </article>`;
  }
  function loadWiki(title) {
    EG.wiki.details(title).then(d => {
      const page = $('#wiki-page');
      if (!page || currentRoute().arg !== title) return;
      document.title = d.t + ' — Eternal Gaming';
      const data = ` data-w="${esc(d.w)}" data-t="${esc(d.t)}" data-y="${d.y || ''}"`;
      $('.d-id', page).innerHTML = `<p class="kicker"><span lang="ja">世界</span>Encyclopédie mondiale</p><h1>${esc(d.tfr || d.t)}</h1>
        <div class="tags">${d.y ? `<button class="tag y" type="button" data-act="setf" data-k="y" data-v="${d.y}">${d.y}</button>` : ''}<span class="tag">${esc(EG.wiki.frDesc(d.desc))}</span></div>
        <div class="d-actions">${favBtn('w:' + d.w, d.t, data)}</div>`;
      const paras = d.extract.split(/\n+/).filter(Boolean).slice(0, 4);
      $('#wiki-body').innerHTML = `
        <section class="block"><div class="block-h"><h2 class="t"><span class="jp" lang="ja">序章</span>Les premières images</h2></div>${crt(d.t + (d.y ? ' · ' + d.y : ''))}
          <div class="d-actions"><a class="btn" href="${yt(d.t + ' intro')}" target="_blank" rel="noopener">${ICON.play}Voir l'intro en vidéo</a></div></section>
        <section class="block"><h2 class="t"><span class="jp" lang="ja">物語</span>De quoi ça parle ?</h2>
          ${paras.length ? paras.map(p => `<p class="prose"${d.lang === 'en' ? ' lang="en"' : ''} style="margin-top:10px">${esc(p)}</p>`).join('') : '<p class="prose" style="margin-top:10px">Pas encore de résumé disponible.</p>'}
          ${d.lang === 'en' && paras.length ? '<p class="note">Ce jeu n\'a pas encore d\'article en français sur Wikipédia : le résumé est en anglais. Un bon entraînement !</p>' : ''}</section>
        <section class="block"><div class="block-h"><h2 class="t"><span class="jp" lang="ja">名場面</span>Images du jeu</h2></div><div class="gal" id="gal" hidden></div><p class="hint" id="gal-none"></p></section>
        ${d.rows.length ? `<section class="block"><h2 class="t"><span class="jp" lang="ja">作者</span>Les créateurs et la fiche technique</h2><dl class="sheet" style="margin-top:12px">${d.rows.map(r => `<div><dt>${esc(r.k)}</dt><dd>${esc(r.v)}</dd></div>`).join('')}</dl></section>` : ''}
        <p class="src">Cette fiche vient en direct de Wikipédia : le jeu ne fait pas (encore) partie de la bibliothèque maison, il n'a donc pas sa note « culture ». <a href="${esc(d.url)}" target="_blank" rel="noopener">Lire l'article complet ↗</a></p>`;
      if (d.img) { const box = $('.d-top .cover', page); if (box && !$('img', box)) addImg(box, d.img.u); }
      loadGallery(d.w, 'game');
    }).catch(() => {
      const w = $('#wiki-wait');
      if (w) w.innerHTML = 'Impossible de charger cette fiche pour le moment (pas de connexion, ou article introuvable). <button class="link" type="button" data-act="reload">Réessayer</button>';
    });
  }

  /* ================= Dédicace ================= */
  /* Le portrait peut venir de deux endroits : les fichiers assets/portrait-*.jpg s'ils accompagnent l'appli,
     ou une photo choisie sur l'appareil. Dans ce second cas elle est rangée dans le navigateur (localStorage)
     et ne quitte jamais le téléphone : rien n'est envoyé sur Internet. */
  function viewDedi() {
    const own = EG.store.get('dedi', null);
    const mine = !!(own && own.col);
    const col = mine ? own.col : 'assets/portrait-manga.jpg';
    const ink = mine ? (own.ink || '') : 'assets/portrait-encre.jpg';
    return `<section class="page dedi">
      <button class="back" type="button" data-act="back">${ICON.back}Retour</button>
      <div class="dedi-head"><p class="dedi-jp" lang="ja">父と子</p><h1>Pour mon fils</h1></div>
      <figure class="dedi-frame" id="dedi-frame">
        <span class="dedi-photo">
          <img class="col" src="${esc(col)}" alt="${mine ? 'Notre photo' : 'Portrait façon manga : un père et son fils, souriants, devant un champ de lotus entre les montagnes'}">
          ${ink ? `<img class="ink" src="${esc(ink)}" alt="" loading="lazy">` : ''}
        </span>
        <figcaption><span lang="ja">親子 · 蓮の夏</span>${ink ? '<button type="button" data-act="ink" aria-pressed="false">Version encre 墨</button>' : ''}</figcaption>
        <span class="hanko" lang="ja" aria-hidden="true">愛</span>
      </figure>
      <p class="dedi-own"${mine ? '' : ' hidden'}>Photo gardée sur cet appareil · <button type="button" data-act="dedi-add">Changer</button> · <button type="button" data-act="dedi-del">Retirer</button></p>
      <input type="file" id="dedi-file" accept="image/*" multiple hidden>
      <blockquote>
        <span>« Je serai toujours fier de toi, mon fiston.</span>
        <span>Crois en tes rêves et ton potentiel.</span>
        <span>Tout est dans ton Cœur. »</span>
      </blockquote>
      <p class="sign">Papa</p>
      <ul class="virtues" aria-label="Fierté, rêves, cœur">
        <li><b lang="ja">誇</b>Fierté<i>hokori</i></li>
        <li><b lang="ja">夢</b>Rêves<i>yume</i></li>
        <li><b lang="ja">心</b>Cœur<i>kokoro</i></li>
      </ul>
      <div class="petals" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<i style="left:${(i * 37 + 9) % 100}%;--dx:${(i % 2 ? -1 : 1) * (30 + (i * 23) % 90)}px;animation-duration:${9 + (i * 5) % 8}s;animation-delay:-${(i * 3.1) % 12}s;transform:scale(${0.7 + (i % 4) * 0.15})"></i>`).join('')}</div>
    </section>`;
  }

  function notFound() {
    return `<section class="page"><p class="empty" style="margin-top:30px"><span class="big" lang="ja" aria-hidden="true">迷</span>Cette page s'est perdue dans un donjon.<br>Elle n'existe pas (ou plus).</p>
      <div class="center"><a class="btn primary" href="#recherche">Retour à la recherche</a></div></section>`;
  }

  /* ================= Navigation ================= */
  function currentRoute() {
    const raw = location.hash.replace(/^#\/?/, '');
    const i = raw.indexOf('/');
    let arg = i < 0 ? '' : raw.slice(i + 1);
    try { arg = decodeURIComponent(arg); } catch (e) { /* on garde tel quel */ }
    return { name: (i < 0 ? raw : raw.slice(0, i)) || 'recherche', arg, hash: location.hash || '#recherche' };
  }
  let cur = null;
  function route() {
    const r = currentRoute();
    if (cur) S.scroll[cur.hash] = window.scrollY;
    if (r.name === 'wiki' && byW[r.arg]) { location.replace('#jeu/' + byW[r.arg].id); return; }
    const st = S.stack, isBack = st.length > 1 && st[st.length - 2] === r.hash;
    if (isBack) st.pop(); else if (st[st.length - 1] !== r.hash) st.push(r.hash);
    if (st.length > 60) st.splice(0, st.length - 60);
    closeLb();
    hideSugg();

    let html, title = 'Eternal Gaming — 永遠のゲーム', after = null;
    switch (r.name) {
      case 'recherche': html = viewSearch(); after = renderResults; S.tab = 'recherche'; break;
      case 'bibliotheque': html = viewLibrary(); after = renderLib; title = 'Bibliothèque — Eternal Gaming'; S.tab = 'bibliotheque'; break;
      case 'favoris': html = viewFavs(); title = 'Favoris — Eternal Gaming'; S.tab = 'favoris'; break;
      case 'consoles': html = viewConsoles(); after = renderConsoles; title = 'Consoles — Eternal Gaming'; S.tab = 'consoles'; break;
      case 'console': {
        const c = EG.consolesById[r.arg];
        html = viewConsole(r.arg); S.tab = 'consoles';
        if (c) { title = c.n + ' — Eternal Gaming'; after = () => loadGallery(c.w, 'console'); }
        break;
      }
      case 'jeu': {
        const g = EG.gamesById[r.arg];
        html = viewGame(r.arg);
        if (g) { title = g.t + ' — Eternal Gaming'; after = () => loadGallery(g.w, 'game'); }
        break;
      }
      case 'wiki': html = viewWiki(r.arg); after = () => loadWiki(r.arg); break;
      case 'dedicace': html = viewDedi(); title = 'Pour mon fils — Eternal Gaming'; after = wireDedi; break;
      default: html = notFound();
    }
    cur = r;
    document.title = title;
    view.innerHTML = html;
    hydrate(view);
    if (after) after();
    $$('.tabs a').forEach(a => { if (a.dataset.tab === S.tab && r.name !== 'dedicace') a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.body.dataset.route = r.name;
    const keep = TABS.indexOf(r.name) !== -1 || isBack;
    const y = keep ? (S.scroll[r.hash] || 0) : 0;
    window.scrollTo(0, y);
    if (y) requestAnimationFrame(() => window.scrollTo(0, y));
  }
  function goBack() {
    if (S.stack.length > 1) history.back();
    else location.hash = '#' + S.tab;
  }
  function wireDedi() {
    const frame = $('#dedi-frame'), file = $('#dedi-file');
    if (!frame) return;
    const noInk = () => { const b = $('[data-act="ink"]', frame); if (b) b.hidden = true; };
    $$('img', frame).forEach(img => img.addEventListener('error', () => {
      if (img.classList.contains('ink')) { img.hidden = true; noInk(); return; }
      // portrait absent : on propose de l'ajouter, sur cet appareil seulement
      img.parentNode.innerHTML = `<span class="dedi-empty"><b lang="ja" aria-hidden="true">親子</b>
        <button type="button" data-act="dedi-add">Ajouter notre photo</button>
        <small>Elle reste sur cet appareil : rien n'est envoyé sur Internet.</small></span>`;
      noInk();
    }, { once: true }));
    if (file) file.addEventListener('change', () => { addDediPhotos(file.files); file.value = ''; });
  }
  /* Réduit une photo (1280 px au plus) et regarde si elle est en noir et blanc : ce sera alors la « version encre ». */
  function shrinkPhoto(f) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(f), img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const t = document.createElement('canvas'); t.width = t.height = 24;
        const tx = t.getContext('2d'); tx.drawImage(img, 0, 0, 24, 24);
        const d = tx.getImageData(0, 0, 24, 24).data;
        let sat = 0;
        for (let i = 0; i < d.length; i += 4) sat += Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
        URL.revokeObjectURL(url);
        resolve({ url: c.toDataURL('image/jpeg', .86), gray: sat / (d.length / 4) < 8 });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image illisible')); };
      img.src = url;
    });
  }
  function addDediPhotos(files) {
    const list = Array.from(files || []).filter(f => /^image\//.test(f.type)).slice(0, 2);
    if (!list.length) return;
    Promise.all(list.map(shrinkPhoto)).then(arr => {
      const col = arr.find(a => !a.gray) || arr[0];
      const ink = arr.find(a => a !== col && a.gray);
      const val = { col: col.url, ink: ink ? ink.url : '' };
      EG.store.set('dedi', val);
      const saved = EG.store.get('dedi', null);
      if (!saved || saved.col !== val.col) { toast('Impossible de garder la photo sur cet appareil (mémoire du navigateur pleine ou désactivée).'); return; }
      route();
      toast(ink ? 'Photos ajoutées : couleur et version encre.' : 'Photo ajoutée. Elle reste sur cet appareil.');
    }).catch(() => toast('Cette image n\'a pas pu être lue. Essaie avec un fichier JPG ou PNG.'));
  }

  /* ================= Favoris, messages, visionneuse ================= */
  function refreshFavUi() {
    favKeys = new Set(EG.favs.list().map(f => f.k));
    $$('[data-fav]').forEach(b => {
      const on = favKeys.has(b.dataset.fav);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      const sp = $('span', b);
      if (b.classList.contains('fav-btn') && sp) sp.textContent = on ? 'Dans tes favoris' : 'Ajouter aux favoris';
      else b.setAttribute('aria-label', (on ? 'Retirer des favoris' : 'Ajouter aux favoris') + (b.getAttribute('aria-label') || '').replace(/^[^:]*/, ''));
    });
    const tab = $('.tabs a[data-tab="favoris"]');
    let badge = $('.badge', tab);
    if (favKeys.size) {
      if (!badge) { badge = document.createElement('span'); badge.className = 'badge'; tab.appendChild(badge); }
      badge.textContent = favKeys.size;
    } else if (badge) badge.remove();
  }
  function toggleFav(btn) {
    const k = btn.dataset.fav, item = { k };
    if (k.indexOf('w:') === 0) { item.w = btn.dataset.w; item.t = btn.dataset.t; item.y = +btn.dataset.y || null; }
    const on = EG.favs.toggle(item);
    refreshFavUi();
    btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop');
    toast(on ? 'Ajouté à tes favoris ♥' : 'Retiré de tes favoris');
    if (cur && cur.name === 'favoris' && !on) { const y = window.scrollY; view.innerHTML = viewFavs(); hydrate(view); window.scrollTo(0, y); }
  }
  let toastTimer = null;
  function toast(msg, undo) {
    const t = $('#toast');
    t.textContent = msg;
    if (undo) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = 'Annuler';
      b.addEventListener('click', () => { undo(); t.classList.remove('show'); });
      t.appendChild(b);
    }
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), undo ? 6000 : 2400);
  }
  function openLb(i) {
    const it = S.gal[i];
    if (!it) return;
    S.lbI = i;
    $('#lb-img').src = it.big || it.u;
    $('#lb-img').alt = 'Image ' + (i + 1) + ' sur ' + S.gal.length;
    $('#lb-cap').textContent = (i + 1) + ' / ' + S.gal.length + ' — image Wikipédia';
    $$('.lb-nav').forEach(b => { b.hidden = S.gal.length < 2; });
    $('#lightbox').hidden = false;
    $('.lb-close').focus();
  }
  function closeLb() { const lb = $('#lightbox'); if (lb && !lb.hidden) { lb.hidden = true; $('#lb-img').removeAttribute('src'); } }
  function stepLb(d) { if (S.gal.length) openLb((S.lbI + d + S.gal.length) % S.gal.length); }

  /* Petite fête : code Konami (↑↑↓↓←→←→BA) ou cinq touches rapides sur le logo EG. */
  function party() {
    const fx = $('#fx'), bits = ['1UP', '♥', '★', 'EG', '永遠', '+30', '◆'];
    for (let i = 0; i < 34; i++) {
      const s = document.createElement('span');
      s.textContent = bits[i % bits.length];
      s.style.left = (i * 29 % 100) + '%';
      s.style.animationDelay = (i % 12) * 0.09 + 's';
      s.style.setProperty('--rot', ((i % 2 ? -1 : 1) * (10 + i * 7 % 50)) + 'deg');
      fx.appendChild(s);
      setTimeout(() => s.remove(), 4200);
    }
    toast('Code Konami ! +30 vies. Ce code secret est né en 1986, dans Gradius sur NES.');
  }
  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let kPos = 0, sealTaps = 0, sealTimer = null;

  /* ================= Événements ================= */
  document.addEventListener('click', e => {
    const t = e.target;
    const favB = t.closest('[data-fav]');
    if (favB) { e.preventDefault(); toggleFav(favB); return; }

    const sg = t.closest('.sugg-i');
    if (sg) { pickSugg(+sg.dataset.i); return; }

    const chip = t.closest('.chip[data-f]');
    if (chip) {
      const k = chip.dataset.f, v = chip.dataset.v;
      S.f[k] = S.f[k] === v ? '' : v;
      syncFilterUi(); renderResults();
      return;
    }
    const sortB = t.closest('[data-sort]');
    if (sortB) {
      S.lib = sortB.dataset.sort; EG.store.set('libsort', S.lib);
      $$('[data-sort]').forEach(b => b.setAttribute('aria-selected', String(b === sortB)));
      renderLib(); return;
    }
    const mk = t.closest('[data-maker]');
    if (mk) { S.con.maker = mk.dataset.maker; renderConsoles(); return; }

    if (t.closest('.brand-seal')) {
      clearTimeout(sealTimer); sealTimer = setTimeout(() => { sealTaps = 0; }, 1800);
      if (++sealTaps >= 5) { sealTaps = 0; party(); }
    }
    const tabA = t.closest('.tabs a');
    if (tabA && cur && tabA.getAttribute('href') === cur.hash) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (t.closest('.card-a') && cur && cur.name === 'recherche') EG.history.add(S.f);

    if (t.id === 'qx' || t.closest('#qx')) { S.f.q = ''; syncFilterUi(); hideSugg(); renderResults(); $('#q').focus(); return; }
    if (t.closest('#dice')) {
      const d = $('#dice'); d.classList.add('roll'); setTimeout(() => d.classList.remove('roll'), 400);
      const pool = EG.games.filter(g => !cur || cur.arg !== g.id);
      location.hash = '#jeu/' + pool[Math.floor(Math.random() * pool.length)].id;
      return;
    }
    const lbB = t.closest('[data-lb]');
    if (lbB) { const a = lbB.dataset.lb; if (a === 'close') closeLb(); else stepLb(a === 'next' ? 1 : -1); return; }
    if (t.id === 'lightbox') { closeLb(); return; }

    const actB = t.closest('[data-act]');
    if (!actB) return;
    const act = actB.dataset.act;
    if (act === 'back') goBack();
    else if (act === 'reset') setSearch({});
    else if (act === 'more') { if (S.remote.next) { S.remote.state = 'loading'; renderRemote(); loadRemote(S.remote.key, S.remote.next); EG.history.add(S.f); } }
    else if (act === 'retry') { S.remote.key = null; scheduleRemote(); }
    else if (act === 'reload') route();
    else if (act === 'setf') { const f = {}; f[actB.dataset.k] = actB.dataset.v; setSearch(f, true); }
    else if (act === 'jump') { const el = document.getElementById(actB.dataset.to); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    else if (act === 'order') { S.con.asc = !S.con.asc; renderConsoles(); }
    else if (act === 'zoom') openLb(+actB.dataset.i);
    else if (act === 'tip') {
      let g; do { g = EG.games[Math.floor(Math.random() * EG.games.length)]; } while (g.id === S.tip);
      S.tip = g.id; $('#tip-block').innerHTML = tipHtml();
    }
    else if (act === 'dedi-add') { const f = $('#dedi-file'); if (f) f.click(); }
    else if (act === 'dedi-del') { EG.store.set('dedi', null); route(); toast('Photo retirée de cet appareil.'); }
    else if (act === 'ink') { const f = $('#dedi-frame'), on = f.classList.toggle('inked'); actB.setAttribute('aria-pressed', String(on)); actB.textContent = on ? 'Version couleur 彩' : 'Version encre 墨'; }
    else if (act === 'hgo') {
      const h = EG.history.list().find(x => x.t === +actB.dataset.t);
      if (h) { EG.history.add(h); setSearch(h); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    }
    else if (act === 'hdel') {
      EG.history.remove(+actB.dataset.t);
      const hb = $('#hist-block'); if (hb) hb.innerHTML = histHtml();
    }
    else if (act === 'hclear') {
      const old = EG.history.list();
      EG.history.clear();
      const hb = $('#hist-block'); if (hb) hb.innerHTML = histHtml();
      toast('Historique effacé', () => { EG.store.set('history', old); const b = $('#hist-block'); if (b) b.innerHTML = histHtml(); });
    }
  });

  document.addEventListener('input', e => {
    if (e.target.id !== 'q') return;
    S.f.q = e.target.value;
    $('#qx').hidden = !S.f.q;
    renderSugg();
    clearTimeout(localTimer);
    localTimer = setTimeout(renderResults, 140);
  });
  document.addEventListener('change', e => {
    if (e.target.id !== 'fy') return;
    S.f.y = e.target.value;
    syncFilterUi(); renderResults();
  });
  document.addEventListener('submit', e => {
    if (e.target.id !== 'sform') return;
    e.preventDefault();
    if (suggAct >= 0) return pickSugg(suggAct);
    hideSugg();
    EG.history.add(S.f);
    clearTimeout(localTimer);
    renderResults();
    const input = $('#q'); if (input) input.blur();
  });
  document.addEventListener('focusin', e => { if (e.target.id === 'q' && e.target.value.trim()) renderSugg(); });
  document.addEventListener('focusout', e => { if (e.target.id === 'q') setTimeout(() => { if (document.activeElement !== $('#q')) hideSugg(); }, 180); });

  document.addEventListener('keydown', e => {
    const lbOpen = !$('#lightbox').hidden;
    if (lbOpen) {
      if (e.key === 'Escape') closeLb();
      else if (e.key === 'ArrowRight') stepLb(1);
      else if (e.key === 'ArrowLeft') stepLb(-1);
      return;
    }
    if (e.target.id === 'q') {
      const box = $('#sugg'), items = $$('.sugg-i', box);
      if (e.key === 'Escape') { hideSugg(); return; }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !box.hidden && items.length) {
        e.preventDefault();
        suggAct = (suggAct + (e.key === 'ArrowDown' ? 1 : -1) + items.length + (suggAct < 0 && e.key === 'ArrowUp' ? 1 : 0)) % items.length;
        items.forEach((b, i) => b.classList.toggle('act', i === suggAct));
        items[suggAct].scrollIntoView({ block: 'nearest' });
      }
      return;
    }
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    kPos = key === KONAMI[kPos] ? kPos + 1 : (key === KONAMI[0] ? 1 : 0);
    if (kPos === KONAMI.length) { kPos = 0; party(); }
    if (e.key === '/' && cur && cur.name === 'recherche') { e.preventDefault(); $('#q').focus(); }
  });

  /* ================= Démarrage ================= */
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.addEventListener('hashchange', route);
  refreshFavUi();
  route();
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
})();
