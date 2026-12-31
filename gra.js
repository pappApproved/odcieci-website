// Zasady talii i testów. Bez ekranu i bez bazy, żeby dało się to sprawdzić osobno.

// ws = wyjątkowy sukces, s = sukces, ks = kosztowny sukces,
// pk = porażka z korzyścią, p = porażka, wp = wyjątkowa porażka
export const KARTY = {
  ws: { nazwa: "Wyjątkowy Sukces", opis: "Liczy się za 2 Sukcesy", s: 2, f: 0, xs: 0, xf: 0 },
  s: { nazwa: "Sukces", opis: "Udało się", s: 1, f: 0, xs: 0, xf: 0 },
  ks: { nazwa: "Kosztowny Sukces", opis: "Udało się, ale coś tracisz", s: 1, f: 0, xs: 0, xf: 4 },
  pk: { nazwa: "Porażka z korzyścią", opis: "Nie udało się, ale coś zyskujesz", s: 0, f: 1, xs: 4, xf: 0 },
  p: { nazwa: "Porażka", opis: "Nie udało się", s: 0, f: 1, xs: 0, xf: 0 },
  wp: { nazwa: "Wyjątkowa Porażka", opis: "Liczy się za 2 Porażki", s: 0, f: 2, xs: 0, xf: 0 }
};
export const RODZAJE = Object.keys(KARTY);
export const TRUDNOSC = ["Łatwy", "Średni", "Trudny"];
export const ZLOZONOSC = ["Niska", "Normalna", "Wysoka"];
export const MAX_KART = 40; // najwięcej kart jednego rodzaju w teście niestandardowym

export const sukces = (k) => k === "ws" || k === "s" || k === "ks";

// celF to liczba Porażek do przegranej: każdy nowy test zaczyna od trzech
const czysty = { celF: 3, ms: 0, mf: 0, conv: 0, s: 0, f: 0, xs: 0, xf: 0, karta: null, przed: null, bok: [], log: [] };
// tajny, tajneS i tajneF ukrywają przed Fobisem talię i oba limity; nowy test ich nie zmienia, żeby nic się nie odkryło
// scena to { id, tytul } tego, co widać zamiast testu; null oznacza test
export const START = { scena: null, nazwa: "", trud: 1, zloz: 0, wlasny: false, wiele: false, cel: 2, tajny: false, tajneS: false, tajneF: false, wlasna: null, karma: 2, nr: 0, kto: "", ...czysty };

// Baza usuwa puste listy i wartości null, więc przy odczycie je uzupełniamy.
export function uzupelnij(g) {
  const w = { ...START, ...(g || {}) };
  if (w.trud > 2) { w.trud = 1; w.wlasny = true; } // zapis z pierwszej wersji strony
  w.bok = Object.values(w.bok || {});
  w.log = Object.values(w.log || {});
  return w;
}

// Talia 24 kart z zasad: trudność i złożoność.
export function podstawa(trud, zloz) {
  const S = [18, 12, 6][trud], F = 24 - S;
  const wyj = zloz ? 1 : 0, posr = [0, 1, 3][zloz];
  const d = { ws: S / 6 * wyj, s: 0, ks: S / 6 * posr, pk: F / 6 * posr, p: 0, wp: F / 6 * wyj };
  d.s = S - d.ws - d.ks;
  d.p = F - d.wp - d.pk;
  return d;
}

export function talia(g) {
  const d = g.wlasny
    ? Object.fromEntries(RODZAJE.map((k) => [k, g.wlasna?.[k] || 0]))
    : podstawa(g.trud, g.zloz);
  // ms, mf i conv to suma kliknięć: plus dodaje, minus odejmuje.
  // W teście niestandardowym tych przycisków nie widać, więc nie działają.
  const { ms, mf, conv } = g.wlasny ? czysty : g;
  d.s += Math.max(0, ms) + g.xs;
  d.p += Math.max(0, mf) + g.xf;
  for (let i = 0; i < conv && mniejPorazek(d); i++) { d[zwyklaPorazka(d)]--; d.s++; }
  for (let i = conv; i < 0 && mniejSukcesow(d); i++) { d[zwyklySukces(d)]--; d.p++; }
  for (let i = ms; i < 0 && mniejSukcesow(d); i++) d[zwyklySukces(d)]--;
  for (let i = mf; i < 0 && mniejPorazek(d); i++) d[zwyklaPorazka(d)]--;
  for (const k of g.bok) d[k] = Math.max(0, d[k] - 1);
  return d;
}
// Najpierw ubywają zwykłe karty, potem kosztowne i z korzyścią, nigdy wyjątkowe. Zawsze zostaje min. 1 porażka.
const zwyklySukces = (d) => d.s > 0 ? "s" : "ks";
const zwyklaPorazka = (d) => d.p > 0 ? "p" : "pk";
const wolneSukcesy = (d) => d.s + d.ks;
const wolnePorazki = (d) => Math.min(d.p + d.pk, d.p + d.pk + d.wp - 1);
const mniejSukcesow = (d) => wolneSukcesy(d) > 0;
const mniejPorazek = (d) => wolnePorazki(d) > 0;

// Stan, z którego ciągnie się po użyciu karmy: licznik sprzed karty, a karta odłożona na bok.
const doPonowienia = (g) => ({ ...g, ...g.przed, bok: [...g.bok, g.karta] });

// Szansa na Sukces po użyciu karmy.
export function szansaKarma(g) {
  const d = talia(doPonowienia(g)), sukcesy = d.ws + d.s + d.ks, razem = sukcesy + d.pk + d.p + d.wp;
  return { sukcesy, razem, szansa: razem ? Math.round(sukcesy / razem * 100) : 0 };
}

export function opis(g) {
  const d = talia(g);
  const sukcesy = d.ws + d.s + d.ks, porazki = d.pk + d.p + d.wp, razem = sukcesy + porazki;
  const wygrana = g.wiele && g.s >= g.cel, przegrana = g.wiele && g.f >= g.celF;
  const koniec = wygrana || przegrana || (!g.wiele && !!g.karta);
  return {
    d, sukcesy, porazki, razem, wygrana, przegrana, koniec,
    szansa: razem ? Math.round(sukcesy / razem * 100) : 0,
    moznaCiagnac: !koniec && ile({ ...g, bok: [] }) > 0,
    moznaKarma: !!g.karta && !sukces(g.karta) && g.karma > 0 && !!g.przed && ile(doPonowienia(g)) > 0,
    mniejSukcesow: mniejSukcesow(d), mniejPorazek: mniejPorazek(d)
  };
}
const ile = (g) => Object.values(talia(g)).reduce((a, b) => a + b, 0);

function losuj(n) { // równe szanse dla każdej karty
  const max = Math.floor(2 ** 32 / n) * n, b = new Uint32Array(1);
  do crypto.getRandomValues(b); while (b[0] >= max);
  return b[0] % n;
}

function wyciagnij(g, kto) {
  const d = talia(g);
  let r = losuj(ile(g)), karta;
  for (karta of RODZAJE) { if (r < d[karta]) break; r -= d[karta]; }
  const e = KARTY[karta];
  const w = { ...g, karta, kto, nr: g.nr + 1, log: [...g.log, karta], przed: { s: g.s, f: g.f, xs: g.xs, xf: g.xf } };
  if (g.wiele) for (const k of ["s", "f", "xs", "xf"]) w[k] += e[k];
  return w;
}

// Każdy ruch dostaje stan i zwraca nowy albo undefined, gdy ruch jest niedozwolony.
const zakres = (n, a, b) => Math.min(b, Math.max(a, n));
const zmien = (g, pole, o, wolne) => { const n = Math.min(Math.abs(o), wolne); return n > 0 ? { ...g, [pole]: g[pole] + Math.sign(o) * n } : undefined; };
export const RUCHY = {
  tryb: (g, wlasny) => g.wlasny === wlasny ? undefined : { ...g, wlasny, wlasna: g.wlasna || podstawa(g.trud, g.zloz) },
  trudnosc: (g, n) => ({ ...g, trud: n }),
  zlozonosc: (g, n) => ({ ...g, zloz: n }),
  rodzaj: (g, wiele) => g.wiele === wiele ? undefined : { ...g, ...czysty, wiele },
  wlasna: (g, k, o) => ({ ...g, wlasna: { ...g.wlasna, [k]: zakres((g.wlasna?.[k] || 0) + o, 0, MAX_KART) } }),
  // ręczna poprawka licznika; „przed” też się zmienia, żeby ponowienie za karmę jej nie cofnęło
  licz: (g, k, o) => {
    const max = Math.max(g[k], k === "s" ? g.cel : g.celF);
    return { ...g, [k]: zakres(g[k] + o, 0, max), przed: g.przed && { ...g.przed, [k]: zakres(g.przed[k] + o, 0, max) } };
  },
  cel: (g, o) => ({ ...g, cel: zakres(g.cel + o, 2, 12) }),
  celF: (g, o) => ({ ...g, celF: zakres(g.celF + o, 1, 12) }),
  ukryj: (g, k, tak) => ["tajny", "tajneS", "tajneF"].includes(k) ? { ...g, [k]: tak } : undefined,
  // gdy w talii brakuje kart, przycisk zabiera albo zamienia tyle, ile się da
  sukcesy: (g, o) => zmien(g, "ms", o, o > 0 ? o : wolneSukcesy(talia(g))),
  porazki: (g, o) => zmien(g, "mf", o, o > 0 ? o : wolnePorazki(talia(g))),
  umiejetnosc: (g, o) => zmien(g, "conv", o, (o > 0 ? wolnePorazki : wolneSukcesy)(talia(g))),
  // „nr” to numer ostatniej karty, którą widział klikający: dwa kliknięcia naraz nie wyciągną dwóch kart
  ciagnij: (g, nr, kto) => g.nr === nr && opis(g).moznaCiagnac ? wyciagnij({ ...g, bok: [] }, kto) : undefined,
  ponow: (g, nr, kto) => g.nr === nr && opis(g).moznaKarma
    ? wyciagnij({ ...doPonowienia(g), karma: g.karma - 1 }, kto) : undefined,
  test: (g) => g.scena ? { ...g, scena: null } : undefined,
  scena: (g, id, tytul) => g.scena?.id === id && g.scena.tytul === tytul ? undefined : { ...g, scena: { id, tytul } },
  nazwa: (g, t) => ({ ...g, nazwa: t.trim().slice(0, 80) }),
  nowy: (g) => ({ ...g, ...czysty }),
  karma: (g, o) => ({ ...g, karma: Math.max(0, g.karma + o) })
};

export function odmiana(n, jeden, kilka, wiele) {
  if (n === 1) return jeden;
  const d = n % 10, s = n % 100;
  return d >= 2 && d <= 4 && (s < 12 || s > 14) ? kilka : wiele;
}

// Notatki: jedna zmiana między dwoma tekstami i łączenie zmian dwóch osób.
export function zmianaTekstu(a, b) {
  let od = 0, k = 0;
  const m = Math.min(a.length, b.length);
  while (od < m && a[od] === b[od]) od++;
  while (k < m - od && a[a.length - 1 - k] === b[b.length - 1 - k]) k++;
  return { od, usun: a.length - od - k, tekst: b.slice(od, b.length - k) };
}
// Nakłada zmianę baza→moje na tekst „ich”. Gdy obie osoby zmieniły to samo miejsce, zostają oba dopiski.
export function polacz(baza, moje, ich) {
  if (moje === baza || moje === ich) return ich;
  if (ich === baza) return moje;
  const m = zmianaTekstu(baza, moje), i = zmianaTekstu(baza, ich);
  const mk = m.od + m.usun, ik = i.od + i.usun, r = i.tekst.length - i.usun;
  if (mk < i.od || (mk === i.od && m.usun)) return ich.slice(0, m.od) + m.tekst + ich.slice(mk);
  if (m.od >= ik) return ich.slice(0, m.od + r) + m.tekst + ich.slice(mk + r);
  const od = Math.min(m.od, i.od), kon = Math.max(mk, ik);
  return baza.slice(0, od) + i.tekst + m.tekst + baza.slice(kon);
}
