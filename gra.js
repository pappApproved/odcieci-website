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
// scena to { id, tytul, typ, opis, … } pierwszej nieskończonej sceny, którą widzi Fobis; null oznacza test
// skonczone: sceny, które Popcok oznacza jako skończone; zapisane false cofa też stary wybór
export const START = { scena: null, skonczone: {}, nazwa: "", trud: 1, zloz: 0, wlasny: false, wiele: false, cel: 2, tajny: false, tajneS: false, tajneF: false, wlasna: null, karma: 2, nr: 0, kto: "", ...czysty };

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
  // test zapisany przy scenie: nowa talia z gotową trudnością; nazwa dla Fobisa nie zdradza fabuły
  zeSceny: (g, t) => ({ ...g, ...czysty, scena: null, wlasny: false, trud: t.trud, zloz: t.zloz, wiele: t.cel > 1, cel: Math.max(2, t.cel), nazwa: t.nazwaFobis || "" }),
  test: (g) => g.scena ? { ...g, scena: null } : undefined,
  scena: (g, scena) => ({ ...g, scena }),
  popraw: (g, scena) => g.scena && JSON.stringify(g.scena) !== JSON.stringify(scena) ? { ...g, scena } : undefined,
  skoncz: (g, id, tak) => ({ ...g, skonczone: { ...g.skonczone, [id]: tak } }),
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

// Sceny z wyborem: potwierdzona opcja wpisuje się na kartę postaci, a karta pamięta w „wybory”, co dodała.
// Poziomy umiejętności: strzelanie, świetne strzelanie, mistrzowskie strzelanie.
function umiejetnosc(nazwa) {
  const n = nazwa.trim().toLowerCase(), m = n.match(/^(świetn|mistrzowsk)\S*\s+(.+)$/), c = n.match(/^(.+?)\s+([123])$/);
  return m ? { rdzen: m[2], poziom: m[1] === "świetn" ? 2 : 3 } : c ? { rdzen: c[1], poziom: +c[2] } : { rdzen: n, poziom: 1 };
}
function nazwaPoziomu(rdzen, poziom) {
  const slowo = rdzen.split(" ")[0], rodzaj = /^(ciężki|podsłuch)$/.test(slowo) ? 0 : /(a|ść|ń)$/.test(slowo) ? 1 : 2;
  const n = ["", ["świetny ", "świetna ", "świetne "][rodzaj], ["mistrzowski ", "mistrzowska ", "mistrzowskie "][rodzaj]][poziom - 1] + rdzen;
  return n[0].toUpperCase() + n.slice(1);
}
const jest = (lista, a) => lista.findIndex((w) => w.a.trim().toLowerCase() === a.toLowerCase());
const duza = (t) => t[0].toUpperCase() + t.slice(1);

// Dopisuje na kartę to, co daje wybór. Zwraca kartę i zapis tego, co naprawdę się zmieniło.
export function dodajDoKarty(karta, { um = [], zd = [], ce = [], historia = [], przed = "" }) {
  const k = { ...karta, umiejetnosci: [...(karta.umiejetnosci || [])], zdolnosci: [...(karta.zdolnosci || [])], cechy: [...(karta.cechy || [])] };
  // „Strzelanie 1” z pierwszej wersji strony było tylko wzorem; strzelanie dają dopiero wybory
  k.umiejetnosci = k.umiejetnosci.filter((w) => !(w.a === "Strzelanie 1" && w.b === "efekt do wyboru"));
  const zapis = { um: [], zd: [], ce: [], historia: [], przed, nazwy: [] }; // nazwy: umiejętności z poziomem, do pokazania po wyborze
  for (const n of um) {
    const i = k.umiejetnosci.findIndex((w) => umiejetnosc(w.a).rdzen === n), p = i < 0 ? 0 : umiejetnosc(k.umiejetnosci[i].a).poziom;
    if (p === 3) continue;
    if (i < 0) k.umiejetnosci.push({ a: nazwaPoziomu(n, 1), b: "" }); else k.umiejetnosci[i] = { ...k.umiejetnosci[i], a: nazwaPoziomu(n, p + 1) };
    zapis.um.push(n); zapis.nazwy.push(nazwaPoziomu(n, p + 1));
  }
  for (const [pole, dzial, nowe] of [["zd", "zdolnosci", zd], ["ce", "cechy", ce]])
    for (const n of nowe) if (jest(k[dzial], n) < 0) { k[dzial].push({ a: duza(n), b: "" }); zapis[pole].push(n); }
  let h = karta.historia || "";
  for (const t of historia) {
    if (h.includes(t)) continue;
    const i = przed ? h.indexOf(przed) : -1;
    h = i < 0 ? [h.trim(), t].filter(Boolean).join("\n\n") : h.slice(0, i) + t + "\n\n" + h.slice(i);
    zapis.historia.push(t);
  }
  return { karta: { ...k, historia: h }, zapis };
}

export function potwierdzWybor(karta, scena, idOpcji) {
  const o = scena.opcje?.find((x) => x.id === idOpcji);
  if (!o || karta.wybory?.[scena.id]) return undefined;
  const w = dodajDoKarty(karta, { ...o, historia: [scena.historia, o.historia].filter(Boolean), przed: scena.przed });
  return { ...w.karta, wybory: { ...karta.wybory, [scena.id]: { opcja: o.id, reczne: true, ...w.zapis } } };
}

// Niektóre opcje po potwierdzeniu dają jeszcze wybór umiejętności. Zwraca { ile, z }, dopóki nie zostały wybrane.
export function doDobrania(karta, scena) {
  const w = karta.wybory?.[scena.id];
  return w && !w.dobrane?.length ? scena.opcje?.find((x) => x.id === w.opcja)?.dobierz : undefined;
}
// Tylko to trafia do Fobisa: bez skrótu dla Popcoka i bez tytułu, który zdradza fabułę.
// Pola idą alfabetycznie, tak jak oddaje je baza, żeby dało się porównać zapis.
export function dlaFobisa({ skrot, testy, wstep, tytulFobis, ...s }) {
  if (s.typ === "wybor" || s.typ === "test") return { ...s, tytul: tytulFobis || s.tytul };
  return { id: s.id, ...(wstep && { opis: wstep }), tytul: tytulFobis || "Rozmowa z Mistrzem Gry", typ: "opisowa" };
}
// Scenę kończy tylko Popcok. Wybory sprzed tej zasady nie mają znaku „reczne” i zostają skończone jak dawniej.
export const skonczona = (g, karta, s) => {
  const w = karta.wybory?.[s.id];
  return g.skonczone[s.id] ?? (s.typ === "wybor" && !!w && !w.reczne && !doDobrania(karta, s));
};
export function dobierzUmiejetnosci(karta, scena, dobrane) {
  const z = doDobrania(karta, scena), wziete = z ? z.z.filter((n) => dobrane.includes(n)) : [];
  if (!z || wziete.length !== z.ile) return undefined;
  const w = karta.wybory[scena.id], d = dodajDoKarty(karta, { um: wziete });
  return { ...d.karta, wybory: { ...karta.wybory, [scena.id]: { ...w, reczne: true, dobrane: wziete, um: [...(w.um || []), ...d.zapis.um], nazwy: [...(w.nazwy || []), ...d.zapis.nazwy] } } };
}

export function cofnijWybor(karta, idSceny) {
  const { [idSceny]: w, ...wybory } = karta.wybory || {};
  if (!w) return undefined;
  const k = { ...karta, wybory, umiejetnosci: [...(karta.umiejetnosci || [])], zdolnosci: [...(karta.zdolnosci || [])], cechy: [...(karta.cechy || [])] };
  for (const n of w.um || []) {
    const i = k.umiejetnosci.findIndex((x) => umiejetnosc(x.a).rdzen === n);
    if (i < 0) continue;
    const p = umiejetnosc(k.umiejetnosci[i].a).poziom;
    if (p === 1) k.umiejetnosci.splice(i, 1); else k.umiejetnosci[i] = { ...k.umiejetnosci[i], a: nazwaPoziomu(n, p - 1) };
  }
  for (const [pole, dzial] of [["zd", "zdolnosci"], ["ce", "cechy"]])
    for (const n of w[pole] || []) { const i = jest(k[dzial], n); if (i >= 0) k[dzial].splice(i, 1); }
  k.historia = (w.historia || []).reduce((h, t) => h.replace(t, () => ""), karta.historia || "").replace(/\n{3,}/g, "\n\n").trim();
  return k;
}

// Ktoś potwierdził albo cofnął wybór, gdy karta jest właśnie edytowana: ta sama zmiana trafia do edytowanej wersji.
export function wyrownajWybory(edytowana, karta) {
  let k = edytowana;
  for (const id of Object.keys(k.wybory || {})) {
    const stary = k.wybory[id], nowy = karta.wybory?.[id];
    if (!nowy || nowy.opcja !== stary.opcja || (stary.um || []).some((n) => !nowy.um?.includes(n))) { k = cofnijWybor(k, id); continue; }
    const doszly = (nowy.um || []).filter((n) => !stary.um?.includes(n)); // umiejętności dobrane po potwierdzeniu
    if (doszly.length) k = { ...dodajDoKarty(k, { um: doszly }).karta, wybory: { ...k.wybory, [id]: nowy } };
  }
  for (const [id, w] of Object.entries(karta.wybory || {})) if (!k.wybory?.[id]) k = { ...dodajDoKarty(k, w).karta, wybory: { ...k.wybory, [id]: w } };
  return k;
}
