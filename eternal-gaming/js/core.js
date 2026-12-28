/* Eternal Gaming — noyau : espace de noms, genres, stockage local, recherche locale */
(function () {
  'use strict';

  var EG = window.EG = {
    games: [], gamesById: {},
    consoles: [], consolesById: {},
    images: {}          // titre Wikipédia -> { u: url, w: largeur, h: hauteur } (pré-résolu par tools/build_images.py)
  };

  /* ---------- Genres : un kanji par style de jeu ----------
     `wq` = fragment de requête Wikipédia (catégories) utilisé par la recherche en ligne. */
  EG.GENRES = [
    { id: 'plateforme',   n: 'Plateforme',            k: '跳', mot: '跳ぶ',  r: 'tobu',     s: 'sauter',             wq: 'deepcat:"Platformers" -deepcat:"Platform fighters"' },
    { id: 'aventure',     n: 'Action-aventure',       k: '冒', mot: '冒険',  r: 'bōken',    s: 'aventure',           wq: 'deepcat:"Action-adventure games"' },
    { id: 'action',       n: 'Action & beat\'em up',  k: '斬', mot: '斬る',  r: 'kiru',     s: 'trancher',           wq: 'deepcat:"Beat \'em ups"' },
    { id: 'rpg',          n: 'Jeu de rôle (RPG)',     k: '旅', mot: '旅',    r: 'tabi',     s: 'voyage',             wq: 'deepcat:"Role-playing video games"' },
    { id: 'combat',       n: 'Combat',                k: '闘', mot: '闘う',  r: 'tatakau',  s: 'combattre',          wq: 'deepcat:"Fighting games"' },
    { id: 'course',       n: 'Course & voitures',     k: '走', mot: '走る',  r: 'hashiru',  s: 'courir, rouler',     wq: 'deepcat:"Racing video games"' },
    { id: 'foot',         n: 'Football',              k: '蹴', mot: '蹴る',  r: 'keru',     s: 'frapper du pied',    wq: 'deepcat:"Association football video games"' },
    { id: 'sport',        n: 'Sport',                 k: '競', mot: '競う',  r: 'kisou',    s: 'rivaliser',          wq: 'deepcat:"Sports video games" -deepcat:"Fighting games" -deepcat:"Racing video games"' },
    { id: 'tir',          n: 'Tir (FPS / TPS)',       k: '撃', mot: '撃つ',  r: 'utsu',     s: 'tirer',              wq: 'deepcat:"First-person shooters"' },
    { id: 'horreur',      n: 'Horreur & survie',      k: '怖', mot: '怖い',  r: 'kowai',    s: 'effrayant',          wq: 'deepcat:"Horror video games"' },
    { id: 'infiltration', n: 'Infiltration',          k: '忍', mot: '忍ぶ',  r: 'shinobu',  s: 'se dissimuler',      wq: 'deepcat:"Stealth video games"' },
    { id: 'strategie',    n: 'Stratégie',             k: '策', mot: '策',    r: 'saku',     s: 'stratagème',         wq: 'deepcat:"Strategy video games"' },
    { id: 'simulation',   n: 'Simulation & vie',      k: '暮', mot: '暮らす', r: 'kurasu',  s: 'vivre au quotidien', wq: 'deepcat:"Life simulation games"' },
    { id: 'puzzle',       n: 'Réflexion',             k: '謎', mot: '謎',    r: 'nazo',     s: 'énigme',             wq: 'deepcat:"Puzzle video games"' },
    { id: 'rythme',       n: 'Musique & rythme',      k: '音', mot: '音',    r: 'oto',      s: 'son',                wq: 'deepcat:"Music video games"' },
    { id: 'shoot',        n: 'Shoot\'em up & arcade', k: '弾', mot: '弾',    r: 'tama',     s: 'projectile',         wq: 'deepcat:"Shoot \'em ups"' }
  ];
  EG.genresById = {};
  EG.GENRES.forEach(function (g) { EG.genresById[g.id] = g; });

  /* ---------- Chargement des données ---------- */
  EG.addGames = function (list) {
    list.forEach(function (g) {
      if (EG.gamesById[g.id]) return;
      g._n = EG.norm([g.t].concat(g.alt || [], g.s || []).join(' | '));
      g._t = EG.norm(g.t);
      EG.games.push(g);
      EG.gamesById[g.id] = g;
    });
  };
  EG.setConsoles = function (list) {
    EG.consoles = list.slice().sort(function (a, b) { return b.y - a.y; });   // de la plus récente à la plus ancienne
    EG.consoles.forEach(function (c) { EG.consolesById[c.id] = c; });
  };
  EG.setImages = function (map) { EG.images = map || {}; };

  /* ---------- Outils ---------- */
  EG.norm = function (s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^a-z0-9|]+/g, ' ').trim();
  };
  EG.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  EG.consoleName = function (id, short) {
    var c = EG.consolesById[id];
    return c ? (short ? (c.court || c.n) : c.n) : id;
  };
  EG.gamesOfConsole = function (id) {
    return EG.games.filter(function (g) { return g.c.indexOf(id) !== -1; });
  };
  /* numéro du jour (pour « le jeu du jour ») */
  EG.dayIndex = function () {
    var d = new Date();
    return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  };

  /* ---------- Stockage local (historique, favoris, préférences) ---------- */
  EG.store = {
    get: function (key, def) {
      try { var v = localStorage.getItem('eg.' + key); return v == null ? def : JSON.parse(v); }
      catch (e) { return def; }
    },
    set: function (key, val) {
      try { localStorage.setItem('eg.' + key, JSON.stringify(val)); } catch (e) { /* stockage indisponible */ }
    }
  };

  /* Historique des recherches : [{ q, c, y, g, t }] du plus récent au plus ancien */
  EG.history = {
    list: function () { return EG.store.get('history', []); },
    add: function (h) {
      if (!h.q && !h.c && !h.y && !h.g) return;
      var key = function (x) { return [EG.norm(x.q), x.c || '', x.y || '', x.g || ''].join('~'); };
      var list = EG.history.list().filter(function (x) { return key(x) !== key(h); });
      list.unshift({ q: h.q || '', c: h.c || '', y: h.y || '', g: h.g || '', t: Date.now() });
      EG.store.set('history', list.slice(0, 30));
    },
    remove: function (t) {
      EG.store.set('history', EG.history.list().filter(function (x) { return x.t !== t; }));
    },
    clear: function () { EG.store.set('history', []); }
  };

  /* Favoris : [{ k: clé, id | w, t, y, sub, img, at }] — k = "g:<id>" (bibliothèque) ou "w:<titre>" (encyclopédie) */
  EG.favs = {
    list: function () { return EG.store.get('favs', []); },
    has: function (k) { return EG.favs.list().some(function (f) { return f.k === k; }); },
    toggle: function (item) {
      var list = EG.favs.list(), had = list.some(function (f) { return f.k === item.k; });
      if (had) list = list.filter(function (f) { return f.k !== item.k; });
      else { item.at = Date.now(); list.unshift(item); }
      EG.store.set('favs', list);
      return !had;
    }
  };

  /* ---------- Recherche locale dans la bibliothèque ---------- */
  EG.matchFilters = function (g, f) {
    if (f.c && g.c.indexOf(f.c) === -1) return false;
    if (f.y && g.y !== +f.y) return false;
    if (f.g && g.g !== f.g) return false;
    return true;
  };
  EG.searchLocal = function (text, f) {
    f = f || {};
    var q = EG.norm(text), words = q ? q.split(' ') : [];
    var out = [];
    EG.games.forEach(function (g) {
      if (!EG.matchFilters(g, f)) return;
      var score = g.p / 10;
      if (words.length) {
        var hay = ' ' + g._n + ' ';
        for (var i = 0; i < words.length; i++) {
          var w = words[i];
          if (hay.indexOf(' ' + w) !== -1) score += 40;            // début de mot
          else if (hay.indexOf(w) !== -1) score += 15;             // au milieu d'un mot
          else return;
        }
        if (g._t.indexOf(q) === 0) score += 60;                    // le titre commence par la saisie
        else if ((' ' + g._t).indexOf(' ' + q) !== -1) score += 25;
      }
      out.push({ g: g, s: score });
    });
    out.sort(function (a, b) { return b.s - a.s || a.g.t.localeCompare(b.g.t, 'fr'); });
    return out.map(function (x) { return x.g; });
  };
})();
