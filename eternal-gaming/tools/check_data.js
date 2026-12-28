#!/usr/bin/env node
/* Vérifie la cohérence de la bibliothèque : identifiants, genres, consoles, longueurs de texte.
   Usage : node tools/check_data.js */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

global.window = global;
global.localStorage = { getItem: () => null, setItem: () => {} };
require(path.join(root, 'js/core.js'));
const EG = global.EG;
const files = fs.readdirSync(path.join(root, 'data')).filter(f => /^(consoles|games-\d+)\.js$/.test(f)).sort();
files.forEach(f => require(path.join(root, 'data', f)));

let errors = 0, warns = 0;
const err = m => { errors++; console.log('ERREUR  ' + m); };
const warn = m => { warns++; console.log('note    ' + m); };
const len = (s, min, max, label) => {
  if (typeof s !== 'string' || !s.trim()) return err(label + ' : texte manquant');
  if (/"/.test(s)) warn(label + ' : guillemet droit dans le texte');
  if (s.length < min || s.length > max) warn(`${label} : ${s.length} caractères (attendu ${min}–${max})`);
};

const ids = new Set();
EG.games.forEach(g => {
  const L = 'jeu ' + g.id;
  if (ids.has(g.id)) err(L + ' : identifiant en double');
  ids.add(g.id);
  if (!/^[a-z0-9-]+$/.test(g.id)) err(L + ' : identifiant invalide');
  if (!g.t) err(L + ' : titre manquant');
  if (!(g.y >= 1970 && g.y <= 2026)) err(L + ' : année ' + g.y);
  if (!Array.isArray(g.c) || !g.c.length) err(L + ' : consoles manquantes');
  (g.c || []).forEach(c => { if (!EG.consolesById[c]) err(L + ' : console inconnue ' + c); });
  if (!EG.genresById[g.g]) err(L + ' : genre inconnu ' + g.g);
  if (!(g.p >= 50 && g.p <= 100)) err(L + ' : popularité ' + g.p);
  if (g.w !== null && typeof g.w !== 'string') err(L + ' : champ w');
  len(g.histoire, 150, 380, L + ' histoire');
  len(g.concept, 140, 360, L + ' concept');
  len(g.createurs, 100, 320, L + ' createurs');
  if (g.intro != null) len(g.intro, 40, 230, L + ' intro');
  if (!Array.isArray(g.culte) || g.culte.length < 2 || g.culte.length > 3) err(L + ' : culte doit contenir 2 ou 3 éléments');
  (g.culte || []).forEach((c, i) => len(c, 8, 70, L + ' culte[' + i + ']'));
  if (!g.culture || !g.culture.t || !g.culture.x) err(L + ' : culture manquante');
  else { len(g.culture.t, 6, 60, L + ' culture.t'); len(g.culture.x, 170, 400, L + ' culture.x'); }
});

EG.consoles.forEach(c => {
  const L = 'console ' + c.id;
  ['n', 'court', 'f', 'w', 'accroche', 'histoire', 'createur', 'declin', 'anecdote'].forEach(k => {
    if (!c[k]) err(L + ' : champ ' + k + ' manquant');
  });
  if (c.cat === undefined) err(L + ' : champ cat manquant (null si Wikipédia n\'a pas de catégorie de jeux pour cette console)');
  if (!(c.y >= 1970 && c.y <= 2026)) err(L + ' : année ' + c.y);
  if (!['salon', 'portable', 'hybride'].includes(c.type)) err(L + ' : type ' + c.type);
  if (!Array.isArray(c.jeux) || c.jeux.length !== 3) err(L + ' : il faut 3 jeux marquants');
  (c.jeux || []).forEach(id => {
    const g = EG.gamesById[id];
    if (!g) err(L + ' : jeu marquant introuvable ' + id);
    else if (!g.c.includes(c.id)) err(L + ' : ' + id + ' ne liste pas cette console');
  });
  if (!EG.games.some(g => g.c.includes(c.id))) err(L + ' : aucun jeu dans la bibliothèque');
  len(c.histoire, 280, 620, L + ' histoire');
  len(c.createur, 140, 360, L + ' createur');
  len(c.declin, 120, 340, L + ' declin');
});

const byGenre = {};
EG.games.forEach(g => { byGenre[g.g] = (byGenre[g.g] || 0) + 1; });
console.log(`\n${EG.games.length} jeux, ${EG.consoles.length} consoles — fichiers : ${files.join(', ')}`);
console.log('par style : ' + EG.GENRES.map(g => `${g.id} ${byGenre[g.id] || 0}`).join(' · '));
console.log(`${errors} erreur(s), ${warns} note(s)`);
process.exit(errors ? 1 : 0);
