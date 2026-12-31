// Zasady talii i testów. Bez ekranu i bez bazy, żeby dało się to sprawdzić osobno.

// ws = wyjątkowy sukces, s = sukces, ks = kosztowny sukces,
// pk = porażka z korzyścią, p = porażka, wp = wyjątkowa porażka
export const KARTY = {
  ws: { nazwa: "Wyjątkowy sukces", opis: "Liczy się za 2 sukcesy", s: 2, f: 0, xs: 0, xf: 0 },
  s: { nazwa: "Sukces", opis: "Udało się", s: 1, f: 0, xs: 0, xf: 0 },
  ks: { nazwa: "Kosztowny sukces", opis: "Udało się, ale coś tracisz", s: 1, f: 0, xs: 0, xf: 2 },
  pk: { nazwa: "Porażka z korzyścią", opis: "Nie udało się, ale coś zyskujesz", s: 0, f: 1, xs: 2, xf: 0 },
  p: { nazwa: "Porażka", opis: "Nie udało się", s: 0, f: 1, xs: 0, xf: 0 },
  wp: { nazwa: "Wyjątkowa porażka", opis: "Liczy się za 2 porażki", s: 0, f: 2, xs: 0, xf: 0 }
};
export const RODZAJE = Object.keys(KARTY);
export const TRUDNOSC = ["Łatwy", "Średni", "Trudny", "Niestandardowy"];
export const ZLOZONOSC = ["Niska", "Normalna", "Wysoka"];
export const WLASNY = 3; // numer trudności „Niestandardowy”
export const MAX_KART = 40; // najwięcej kart jednego rodzaju w teście niestandardowym

export const sukces = (k) => k === "ws" || k === "s" || k === "ks";

const czysty = { ms: 0, mf: 0, conv: 0, s: 0, f: 0, xs: 0, xf: 0, karta: null, przed: null, bok: [], log: [] };
export const START = { trud: 1, zloz: 0, wiele: false, cel: 2, wlasna: null, karma: 2, nr: 0, kto: "", ...czysty };

// Baza usuwa puste listy i wartości null, więc przy odczycie je uzupełniamy.
export function uzupelnij(g) {
  const w = { ...START, ...(g || {}) };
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
  const d = g.trud === WLASNY
    ? Object.fromEntries(RODZAJE.map((k) => [k, g.wlasna?.[k] || 0]))
    : podstawa(g.trud, g.zloz);
  d.s += g.ms + g.xs;
  d.p += g.mf + g.xf;
  // zamiana porażki na sukces: najpierw zwykłe, potem z korzyścią; zawsze zostaje min. 1 porażka
  for (let i = 0; i < g.conv && moznaZamienic(d); i++) {
    d[d.p > 0 ? "p" : "pk"]--;
    d.s++;
  }
  for (const k of g.bok) d[k] = Math.max(0, d[k] - 1);
  return d;
}
const moznaZamienic = (d) => d.p + d.pk > 0 && d.p + d.pk + d.wp > 1;

export function opis(g) {
  const d = talia(g);
  const sukcesy = d.ws + d.s + d.ks, porazki = d.pk + d.p + d.wp, razem = sukcesy + porazki;
  const wygrana = g.wiele && g.s >= g.cel, przegrana = g.wiele && g.f >= 3;
  const koniec = wygrana || przegrana || (!g.wiele && !!g.karta);
  return {
    d, sukcesy, porazki, razem, wygrana, przegrana, koniec,
    szansa: razem ? Math.round(sukcesy / razem * 100) : 0,
    moznaCiagnac: !koniec && ile({ ...g, bok: [] }) > 0,
    moznaKarma: !!g.karta && !sukces(g.karta) && g.karma > 0 && !!g.przed && ile({ ...g, ...g.przed, bok: [...g.bok, g.karta] }) > 0,
    moznaZamienic: moznaZamienic(d)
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
export const RUCHY = {
  trudnosc: (g, n) => ({ ...g, trud: n, wlasna: n === WLASNY && !g.wlasna ? podstawa(g.trud === WLASNY ? 1 : g.trud, g.zloz) : g.wlasna }),
  zlozonosc: (g, n) => ({ ...g, zloz: n }),
  rodzaj: (g, wiele) => g.wiele === wiele ? undefined : { ...g, ...czysty, wiele },
  wlasna: (g, k, o) => ({ ...g, wlasna: { ...g.wlasna, [k]: zakres((g.wlasna?.[k] || 0) + o, 0, MAX_KART) } }),
  cel: (g, o) => ({ ...g, cel: zakres(g.cel + o, 2, 12) }),
  dodajPorazki: (g) => ({ ...g, mf: g.mf + 2 }),
  dodajSukcesy: (g) => ({ ...g, ms: g.ms + 2 }),
  zamien: (g) => opis(g).moznaZamienic ? { ...g, conv: g.conv + 1 } : undefined,
  // „nr” to numer ostatniej karty, którą widział klikający: dwa kliknięcia naraz nie wyciągną dwóch kart
  ciagnij: (g, nr, kto) => g.nr === nr && opis(g).moznaCiagnac ? wyciagnij({ ...g, bok: [] }, kto) : undefined,
  ponow: (g, nr, kto) => g.nr === nr && opis(g).moznaKarma
    ? wyciagnij({ ...g, ...g.przed, karma: g.karma - 1, bok: [...g.bok, g.karta] }, kto) : undefined,
  nowy: (g) => ({ ...g, ...czysty }),
  karma: (g, o) => ({ ...g, karma: Math.max(0, g.karma + o) })
};

export function odmiana(n, jeden, kilka, wiele) {
  if (n === 1) return jeden;
  const d = n % 10, s = n % 100;
  return d >= 2 && d <= 4 && (s < 12 || s > 14) ? kilka : wiele;
}
