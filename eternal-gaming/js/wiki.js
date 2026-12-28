/* Eternal Gaming — encyclopédie en ligne.
   Tout ce qui n'est pas dans la bibliothèque maison (jaquettes, images cultes, jeux « du monde entier »)
   vient en direct de Wikipédia, via son API publique. Aucune clé, aucun compte, aucune donnée envoyée. */
(function () {
  'use strict';
  var EG = window.EG;
  var W = EG.wiki = {};
  var mem = {};                    // cache mémoire : url -> promesse
  var THUMB = 330;                 // largeurs de vignette standard chez Wikimedia : 120, 250, 330, 500, 960
  var IMG_TTL = 14 * 864e5;        // on revérifie une jaquette au bout de 14 jours

  function fetchJson(url) {
    if (mem[url]) return mem[url];
    var p = fetch(url, { credentials: 'omit' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
    mem[url] = p;
    p.catch(function () { delete mem[url]; });
    return p;
  }
  function api(lang, params) {
    var p = { format: 'json', formatversion: '2', origin: '*' };
    Object.keys(params).forEach(function (k) { p[k] = params[k]; });
    var qs = Object.keys(p).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(p[k]); }).join('&');
    return fetchJson('https://' + lang + '.wikipedia.org/w/api.php?' + qs);
  }
  function cleanUrl(u) { return u ? String(u).replace(/^\/\//, 'https://').replace(/\?utm_[^#]*$/, '') : u; }
  function thumbOf(page) {
    var t = page && page.thumbnail;
    return t && t.source ? { u: cleanUrl(t.source), w: t.width, h: t.height } : null;
  }
  function yearOf(text) {
    var m = /\b(19[5-9]\d|20[0-4]\d)\b/.exec(text || '');
    return m ? +m[1] : null;
  }
  /* « 1998 video game » -> « Jeu vidéo de 1998 » */
  W.frDesc = function (desc) {
    if (!desc) return 'Jeu vidéo';
    var y = yearOf(desc);
    if (/video game|game/i.test(desc)) return y ? 'Jeu vidéo de ' + y : 'Jeu vidéo';
    return desc;
  };

  /* ---------- Jaquettes : file d'attente + cache local ---------- */
  var imgCache = EG.store.get('img', {});          // titre -> [url, w, h, date] ou [0, 0, 0, date] si aucune image
  var queue = [], waiters = {}, timer = null;

  W.known = function (title) {
    if (!title) return null;
    if (EG.images[title]) return EG.images[title];
    var c = imgCache[title];
    if (c && Date.now() - c[3] < IMG_TTL) return c[0] ? { u: c[0], w: c[1], h: c[2] } : false;
    return undefined;                                // inconnu : il faut demander
  };
  function remember(title, img) {
    imgCache[title] = img ? [img.u, img.w, img.h, Date.now()] : [0, 0, 0, Date.now()];
  }
  function persist() {
    var keys = Object.keys(imgCache);
    if (keys.length > 900) {                         // on garde le cache léger
      keys.sort(function (a, b) { return imgCache[a][3] - imgCache[b][3]; })
        .slice(0, keys.length - 700).forEach(function (k) { delete imgCache[k]; });
    }
    EG.store.set('img', imgCache);
  }
  function flush() {
    timer = null;
    var titles = queue.splice(0, 50);
    if (queue.length) timer = setTimeout(flush, 120);
    if (!titles.length) return;
    api('en', {
      action: 'query', prop: 'pageimages', piprop: 'thumbnail', pithumbsize: THUMB, pilicense: 'any',
      pilimit: 50, redirects: 1, titles: titles.join('|')
    }).then(function (r) {
      var q = r.query || {}, alias = {};
      (q.normalized || []).concat(q.redirects || []).forEach(function (n) { alias[n.from] = n.to; });
      var byTitle = {};
      (q.pages || []).forEach(function (p) { byTitle[p.title] = thumbOf(p); });
      titles.forEach(function (t) {
        var to = t, hop = 0;
        while (alias[to] && hop++ < 4) to = alias[to];
        var img = byTitle[to] || null;
        remember(t, img);
        (waiters[t] || []).forEach(function (cb) { cb(img); });
        delete waiters[t];
      });
      persist();
    }).catch(function () {
      titles.forEach(function (t) {
        (waiters[t] || []).forEach(function (cb) { cb(null); });
        delete waiters[t];
      });
    });
  }
  /* Demande la jaquette d'un article ; cb(img | null). `force` ignore les URL déjà connues (lien cassé). */
  W.cover = function (title, cb, force) {
    if (!title) return cb(null);
    if (!force) {
      var k = W.known(title);
      if (k !== undefined) return cb(k || null);
    }
    if (waiters[title]) { waiters[title].push(cb); return; }
    waiters[title] = [cb];
    queue.push(title);
    if (!timer) timer = setTimeout(flush, 60);
  };

  /* ---------- Recherche ---------- */
  var TEMPLATE = 'hastemplate:"Infobox video game"';

  function pagesOf(r) {
    return ((r.query && r.query.pages) || []).slice().sort(function (a, b) { return (a.index || 0) - (b.index || 0); })
      .map(function (p) {
        var th = thumbOf(p);
        if (th) remember(p.title, th);
        return { w: p.title, t: p.title.replace(/ \((?:\d{4} )?video game\)$/i, ''), desc: p.description || '', y: yearOf(p.description), img: th };
      });
  }
  function sanitize(q) {
    return String(q || '').replace(/["*\\:()\[\]{}~^!]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  var NOT_A_GAME = /series|franchise|company|developer|publisher|console|character|magazine|genre|award|film|television|soundtrack|album|disambiguation|topics referred/i;
  function searchParams(expr, limit, extra) {
    var p = {
      action: 'query', generator: 'search', gsrsearch: expr, gsrlimit: limit, gsrnamespace: 0,
      prop: 'description|pageimages', piprop: 'thumbnail', pithumbsize: THUMB, pilicense: 'any', pilimit: limit
    };
    Object.keys(extra || {}).forEach(function (k) { p[k] = extra[k]; });
    return p;
  }
  function inTitle(q) { return q.split(' ').map(function (w) { return 'intitle:' + w; }).join(' '); }

  /* Suggestions pendant la frappe. Deux pistes en parallèle :
     1) la complétion de titres de Wikipédia (celle de sa propre barre de recherche), filtrée sur les jeux vidéo ;
     2) les jeux dont le titre contient les mots déjà tapés, les plus connus d'abord. */
  W.suggest = function (text) {
    var q = sanitize(text);
    if (q.length < 2) return Promise.resolve([]);
    var byPrefix = api('en', {
      action: 'query', generator: 'prefixsearch', gpssearch: q, gpslimit: 14, gpsnamespace: 0, redirects: 1,
      prop: 'description|pageimages', piprop: 'thumbnail', pithumbsize: THUMB, pilicense: 'any', pilimit: 14
    }).then(function (r) {
      return pagesOf(r).filter(function (it) { return /game/i.test(it.desc) && !NOT_A_GAME.test(it.desc); });
    }).catch(function () { return null; });
    var byWords = api('en', searchParams(TEMPLATE + ' ' + inTitle(q), 8, { gsrsort: 'incoming_links_desc' }))
      .then(pagesOf).catch(function () { return null; });
    return Promise.all([byWords, byPrefix]).then(function (res) {
      if (!res[0] && !res[1]) throw new Error('hors ligne');
      var seen = {}, out = [];
      (res[0] || []).concat(res[1] || []).forEach(function (it) {
        if (!seen[it.w]) { seen[it.w] = 1; out.push(it); }
      });
      persist();
      return out.slice(0, 8);
    });
  };

  /* Recherche complète avec filtres console / année / style.
     Renvoie { items, next } ; `next` se repasse tel quel pour obtenir la page suivante. */
  W.search = function (text, f, cursor) {
    f = f || {};
    cursor = cursor || { offset: 0, mode: 'title' };
    var q = sanitize(text), parts = [TEMPLATE];
    var con = f.c && EG.consolesById[f.c], gen = f.g && EG.genresById[f.g];
    if (con && !con.cat) return Promise.resolve({ items: [], next: null });      // console sans catégorie Wikipédia (Odyssey) : la bibliothèque maison suffit
    if (con) parts.push('incategory:"' + con.cat + '"');
    if (f.y) parts.push('incategory:"' + (+f.y) + ' video games"');
    if (gen && gen.wq) parts.push(gen.wq);
    var extra = { gsroffset: cursor.offset };
    if (q && cursor.mode === 'title') { parts.push(inTitle(q)); extra.gsrsort = 'incoming_links_desc'; }   // mots dans le titre, jeux les plus connus d'abord
    else if (q) parts.push(q);                                                                             // plein texte, par pertinence
    else extra.gsrsort = 'incoming_links_desc';
    return api('en', searchParams(parts.join(' '), 20, extra)).then(function (r) {
      var items = pagesOf(r);
      if (q && cursor.mode === 'title' && !cursor.offset && !items.length) return W.search(text, f, { offset: 0, mode: 'text' });
      persist();
      var off = r.continue && r.continue.gsroffset;
      return { items: items, next: off ? { offset: off, mode: cursor.mode } : null };
    });
  };

  /* ---------- Fiche détaillée d'un jeu hors bibliothèque ---------- */
  var FIELDS = [
    ['developer', 'Studio'], ['publisher', 'Éditeur'], ['director', 'Réalisation'], ['producer', 'Production'],
    ['designer', 'Conception'], ['writer', 'Scénario'], ['artist', 'Direction artistique'], ['composer', 'Musique'],
    ['series', 'Saga'], ['platforms', 'Plateformes'], ['genre', 'Genre'], ['modes', 'Modes de jeu']
  ];
  var FR = [
    [/action[- ]adventure/gi, 'Action-aventure'], [/action role[- ]playing/gi, 'Action-RPG'],
    [/tactical role[- ]playing/gi, 'RPG tactique'], [/role[- ]playing( video)?( game)?/gi, 'Jeu de rôle'],
    [/first[- ]person shooter/gi, 'FPS'], [/third[- ]person shooter/gi, 'TPS'],
    [/shoot ?'?em ?up|scrolling shooter/gi, 'Shoot\'em up'], [/beat ?'?em ?up/gi, 'Beat\'em up'],
    [/hack and slash/gi, 'Hack\'n\'slash'], [/survival horror/gi, 'Survival horror'], [/kart racing/gi, 'Course de kart'],
    [/turn[- ]based strategy/gi, 'Stratégie au tour par tour'], [/real[- ]time strategy/gi, 'Stratégie en temps réel'],
    [/life simulation/gi, 'Simulation de vie'], [/platform(er|ing)?( game)?/gi, 'Plateforme'],
    [/fighting( game)?/gi, 'Combat'], [/racing( game)?/gi, 'Course'], [/sports( game)?/gi, 'Sport'],
    [/puzzle( game)?/gi, 'Réflexion'], [/stealth( game)?/gi, 'Infiltration'], [/strategy/gi, 'Stratégie'],
    [/rhythm( game)?/gi, 'Rythme'], [/shooter/gi, 'Tir'], [/adventure/gi, 'Aventure'], [/simulation/gi, 'Simulation'],
    [/sandbox/gi, 'Bac à sable'], [/survival/gi, 'Survie'], [/party( game)?/gi, 'Party game'],
    [/single[- ]player/gi, 'Un joueur'], [/multiplayer/gi, 'Multijoueur'], [/co-?operative/gi, 'Coopératif']
  ];

  /* Découpe {{Infobox video game | a = … | b = … }} en respectant les accolades et crochets imbriqués. */
  function infoboxParams(wikitext) {
    var start = (wikitext || '').search(/\{\{\s*Infobox video game/i);
    if (start < 0) return {};
    var depth = 0, i = start, cur = '', parts = [], n = wikitext.length;
    for (; i < n; i++) {
      var two = wikitext.substr(i, 2);
      if (two === '{{' || two === '[[') { depth++; cur += two; i++; continue; }
      if (two === '}}' || two === ']]') {
        depth--;
        if (depth === 0) { parts.push(cur); break; }
        cur += two; i++; continue;
      }
      if (wikitext[i] === '|' && depth === 1) { parts.push(cur); cur = ''; continue; }
      cur += wikitext[i];
    }
    var out = {};
    parts.slice(1).forEach(function (p) {
      var eq = p.indexOf('=');
      if (eq > 0) out[p.slice(0, eq).trim().toLowerCase()] = p.slice(eq + 1).trim();
    });
    return out;
  }
  function cleanValue(v) {
    v = String(v || '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<ref[^>]*\/>/gi, '').replace(/<ref[\s\S]*?<\/ref>/gi, '')
      .replace(/<br\s*\/?>/gi, ', ').replace(/<[^>]+>/g, '');
    for (var pass = 0; pass < 6 && /\{\{/.test(v); pass++) {       // on déplie les modèles de liste, du plus profond au moins profond
      v = v.replace(/\{\{([^{}]*)\}\}/g, function (_, body) {
        var args = body.split('|');
        var name = args.shift().trim().toLowerCase();
        if (/^(efn|refn|sfn|cite|citation|r$|ref)/.test(name)) return '';
        return args.filter(function (a) { return !/^\s*[a-z_ ]+\s*=/.test(a) || /\[\[/.test(a); })
          .map(function (a) { return a.replace(/^\s*\d+\s*=\s*/, ''); }).join(', ');
      });
    }
    v = v.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
      .replace(/\[https?:[^\s\]]+\s?([^\]]*)\]/g, '$1')
      .replace(/'{2,}/g, '').replace(/^[*#]+\s*/gm, '').replace(/\n+/g, ', ')
      .replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').replace(/(,\s*)+/g, ', ').replace(/^[,\s]+|[,\s]+$/g, '');
    return v;
  }
  W.parseInfobox = function (wikitext) {
    var p = infoboxParams(wikitext), rows = [];
    FIELDS.forEach(function (f) {
      var raw = p[f[0]];
      if (!raw) return;
      var val = cleanValue(raw);
      if (f[0] === 'genre' || f[0] === 'modes') FR.forEach(function (x) { val = val.replace(x[0], x[1]); });
      if (val && val.length < 260) rows.push({ k: f[1], v: val });
    });
    return { rows: rows, year: yearOf(cleanValue(p.released || p.release || '')) };
  };

  W.details = function (title) {
    return api('en', {
      action: 'query', titles: title, redirects: 1,
      prop: 'extracts|pageimages|langlinks|description|revisions|info',
      exintro: 1, explaintext: 1, piprop: 'thumbnail', pithumbsize: 500, pilicense: 'any',
      lllang: 'fr', lllimit: 1, rvprop: 'content', rvslots: 'main', rvsection: 0, inprop: 'url'
    }).then(function (r) {
      var p = ((r.query && r.query.pages) || [])[0];
      if (!p || p.missing) throw new Error('introuvable');
      var wikitext = p.revisions && p.revisions[0] && p.revisions[0].slots && p.revisions[0].slots.main
        ? p.revisions[0].slots.main.content : '';
      var info = W.parseInfobox(wikitext);
      var d = {
        w: p.title, t: p.title.replace(/ \((?:\d{4} )?video game\)$/i, ''), desc: p.description || '',
        y: info.year || yearOf(p.description), img: thumbOf(p), rows: info.rows,
        extract: (p.extract || '').trim(), lang: 'en', url: p.fullurl
      };
      var fr = p.langlinks && p.langlinks[0] && p.langlinks[0].title;
      if (!fr) return d;
      return api('fr', {
        action: 'query', titles: fr, redirects: 1, prop: 'extracts|info', exintro: 1, explaintext: 1, inprop: 'url'
      }).then(function (r2) {
        var p2 = ((r2.query && r2.query.pages) || [])[0];
        if (p2 && p2.extract && p2.extract.trim().length > 80) {
          d.extract = p2.extract.trim(); d.lang = 'fr'; d.url = p2.fullurl || d.url; d.tfr = p2.title;
        }
        return d;
      }).catch(function () { return d; });
    });
  };

  /* ---------- Galerie d'images d'un article (captures d'écran, photos de consoles…) ---------- */
  var JUNK = /logo|icon|symbol|flag|commons|wiki|edit-|question|padlock|ambox|\bstar\b|crystal|nuvola|folder|increase|decrease|steady|speaker|portal|stub|disambig|\.svg$/i;

  /* Nom de fichier d'une adresse Wikimedia (…/1/1d/Nom.jpg ou …/thumb/1/1d/Nom.jpg/330px-Nom.jpg) */
  function fileKey(u) {
    var parts = String(u || '').split('?')[0].split('/'), i = parts.indexOf('thumb');
    var name = i > 0 && parts.length > i + 3 ? parts[i + 3] : parts[parts.length - 1];
    try { name = decodeURIComponent(name); } catch (e) { /* nom déjà décodé */ }
    return name.replace(/ /g, '_').toLowerCase();
  }
  W.gallery = function (title) {
    var enc = encodeURIComponent(title.replace(/ /g, '_'));
    var known = W.known(title), coverKey = known && known.u ? fileKey(known.u) : '';
    return fetchJson('https://en.wikipedia.org/api/rest_v1/page/media-list/' + enc + '?redirect=true')
      .then(function (r) {
        var out = [];
        (r.items || []).forEach(function (it) {
          if (it.type !== 'image' || it.showInGallery === false || JUNK.test(it.title || '')) return;
          var set = it.srcset || [];
          if (!set.length) return;
          var small = cleanUrl(set[0].src), big = cleanUrl(set[set.length - 1].src);
          var name = (it.title || '').replace(/^File:/, '');
          out.push({ u: small, big: big, lead: !!it.leadImage || (!!coverKey && fileKey(name) === coverKey), name: name });
        });
        return out;
      })
      .catch(function () { return galleryFallback(title, coverKey); });
  };
  function galleryFallback(title, coverKey) {
    return api('en', {
      action: 'query', titles: title, redirects: 1, generator: 'images', gimlimit: 40,
      prop: 'imageinfo', iiprop: 'url|size|mime', iiurlwidth: 500
    }).then(function (r) {
      var out = [];
      ((r.query && r.query.pages) || []).forEach(function (p) {
        var ii = p.imageinfo && p.imageinfo[0];
        if (!ii || !/^image\/(jpeg|png|webp|gif)$/.test(ii.mime) || ii.width < 200 || ii.height < 140 || JUNK.test(p.title)) return;
        var name = p.title.replace(/^File:/, '');
        out.push({ u: cleanUrl(ii.thumburl || ii.url), big: cleanUrl(ii.url), lead: !!coverKey && fileKey(name) === coverKey, name: name });
      });
      return out;
    });                                             // si Wikipédia ne répond pas, la promesse échoue : l'écran le dira
  }
})();
