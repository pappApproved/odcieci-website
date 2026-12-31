import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getDatabase, connectDatabaseEmulator, ref, onValue, runTransaction, set, update, push, get, onDisconnect, query, limitToLast, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js";
import { KARTY, RODZAJE, TRUDNOSC, ZLOZONOSC, RUCHY, uzupelnij, opis, szansaKarma, sukces, odmiana, zmianaTekstu, polacz, potwierdzWybor, doDobrania, skonczona, dlaFobisa, dobierzUmiejetnosci, cofnijWybor, wyrownajWybory } from "./gra.js";

// Te dane są publiczne z założenia. Dostępu pilnują reguły bazy i tajny klucz stołu z linku.
const config = {
  apiKey: "AIzaSyBDnbsfJIsI4MLKyyAVOUxbtsQhVHOT6_4",
  authDomain: "odcieci-3642f.firebaseapp.com",
  databaseURL: "https://odcieci-3642f-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "odcieci-3642f",
  storageBucket: "odcieci-3642f.firebasestorage.app",
  messagingSenderId: "904419982089",
  appId: "1:904419982089:web:f2fc6ce2097b7ac370f1d8"
};

const KARTA_START = {
  imie: "Fobis", dane: "20 lat, USA, szeregowy",
  historia: "Kiedy Fobis miał dwadzieścia lat, jego ojciec poważnie zachorował. Leczenie kosztowało więcej, niż rodzina mogła zapłacić. Fobis zaciągnął się do armii, żeby zarobić na leki i terapię."
};
const DZIALY = [["umiejetnosci", "Umiejętności", "Efekt na talię"], ["zdolnosci", "Zdolności", "Opis"], ["cechy", "Cechy", "Opis"], ["sprzet", "Sprzęt", "Opis"], ["rany", "Rany", "Opis"], ["inne", "Inne", "Opis"]];
// Tych działów Fobis nie edytuje. Klasa „mg” w index.html ukrywa przed Fobisem resztę sterowania.
const zablokowany = (id) => ja === "Fobis" && ["umiejetnosci", "zdolnosci", "cechy"].includes(id);

const OSOBY = ["Popcok", "Fobis"];

const $ = (id) => document.getElementById(id);
const el = (tag, dane = {}, ...dzieci) => { const e = Object.assign(document.createElement(tag), dane); e.append(...dzieci); return e; };
const pamiec = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* tryb prywatny */ } } };
const info = (t) => { $("info").textContent = t; $("info").hidden = !t; };

// Klucz stołu jest tylko w linku po znaku #, nigdy w plikach strony.
const zLinku = location.hash.slice(1);
const klucz = /^[A-Za-z0-9_-]{20,}$/.test(zLinku) ? zLinku : pamiec.get("odcieci-stol");
// Wybór osoby pamięta tylko otwarta karta przeglądarki. Każde nowe wejście pyta od nowa.
const sesja = { get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* tryb prywatny */ } } };
let ja = sesja.get("odcieci-kto") === "Fobis" ? "Fobis" : null;
let sprawdzam = false, sceny = [], przygoda = null, moja = sesja.get("odcieci-scena"); // przygoda i scena wybrane w panelu Popcoka
let widziana = null, poprzednia = null; // ostatnia i poprzednia scena na ekranie Fobisa
let zaznaczone = {}, ostatniaScena = null; // opcja zaznaczona na tym urządzeniu, jeszcze niepotwierdzona
let gra = null, karta = null, kopia = null, online = false, ostatni = null, edycja = null;

const wszystkie = () => sceny.flatMap((p) => Object.values(p.sceny || {}));
// Popcok ogląda dowolną scenę, a Fobis zawsze pierwszą nieskończoną, czyli gra.scena.
const pierwsza = () => { const l = wszystkie(); return dlaFobisa(l.find((s) => !skonczona(gra, karta, s)) || l.at(-1)); };
// Podczas testu Popcok nadal widzi nad nim swoją scenę, chyba że to długa scena z wyborem.
const widok = () => {
  const s = ja === "Popcok" && wszystkie().find((x) => x.id === moja);
  return gra?.scena ? s || gra.scena : s && s.typ !== "wybor" ? s : null;
};
const nastepna = () => { const l = wszystkie(), i = l.findIndex((s) => s.id === moja); return i >= 0 && skonczona(gra, karta, l[i]) ? l[i + 1] : undefined; };

addEventListener("hashchange", () => location.reload());
if (klucz) { pamiec.set("odcieci-stol", klucz); start(); } else info("Otwórz stronę z pełnego linku do gry. Ten link nie ma klucza stołu.");

function start() {
  const db = getDatabase(initializeApp(config));
  if (location.hostname === "localhost") connectDatabaseEmulator(db, "localhost", 9000);
  const stol = (s) => ref(db, `stoly/${klucz}/${s}`);
  const blad = (e) => info(/permission/i.test(e.code + e.message) ? "Baza odmówiła dostępu. Sprawdź link i reguły w Firebase." : "Nie udało się zapisać: " + e.message);

  const ruch = (nazwa, ...a) => runTransaction(stol("gra"), (g) => RUCHY[nazwa](uzupelnij(g), ...a), { applyLocally: false }).catch(blad);

  // Tylko Popcok ma listę scen, więc to jego strona podaje Fobisowi następną, gdy bieżąca się skończy.
  const podaj = () => {
    if (ja !== "Popcok" || !gra?.scena || !karta || !sceny.length) return;
    if (!moja) { moja = gra.scena.id; rysujSceny(); rysuj(); }
    const s = pierwsza();
    if (JSON.stringify(s) !== JSON.stringify(gra.scena)) ruch("popraw", s);
  };
  const pokaz = (s) => { moja = s.id; sesja.set("odcieci-scena", moja); przygoda = null; rysujSceny(); rysuj(); ruch("scena", pierwsza()); };

  budujPrzyciski();
  onValue(stol("gra"), (s) => { gra = uzupelnij(s.val()); rysuj(); podaj(); }, blad);
  onValue(stol("karta"), (s) => { karta = s.val() || KARTA_START; if (edycja) { const e = wyrownajWybory(edycja, karta); if (e !== edycja) { edycja = e; rysujEdycje(); } } rysujKarte(); rysuj(); podaj(); }, blad);
  onValue(query(stol("kopie"), limitToLast(1)), (s) => { kopia = null; s.forEach((k) => { kopia = k.val(); }); rysujKarte(); }, blad);
  onValue(stol("obecni"), (s) => {
    const o = s.val() || {};
    for (const k of OSOBY) Object.assign($("ob-" + k), { className: o[k] ? "" : "nie", textContent: k + (o[k] ? " połączony" : " niepołączony") });
  }, blad);

  const notatniki = OSOBY.map((k) => notatnik(k, stol("notatki/" + k), blad));
  addEventListener("beforeunload", (e) => { if (notatniki.some((n) => n.niezapisane())) e.preventDefault(); });

  let wpis = null;
  function zglos() {
    if (!online || !ja) return;
    wpis = push(stol("obecni/" + ja));
    onDisconnect(wpis).remove().then(() => set(wpis, true)).catch(blad);
  }
  onValue(ref(db, ".info/connected"), (s) => { online = s.val() === true; zglos(); rysuj(); for (const n of notatniki) n.zapisz(); });

  // Hasła nie ma w plikach strony. Reguły bazy pozwalają czytać popcok/<klucz>/<hasło> tylko przy dobrym haśle.
  const dobreHaslo = async (h) => {
    if (!h || /[.#$[\]/\x00-\x1f\x7f]/.test(h)) return false;
    try { await get(ref(db, `popcok/${klucz}/${h}`)); return true; }
    catch (e) { if (/permission/i.test(e.code + e.message)) return false; throw e; }
  };
  const wejdz = (k, h = "") => { ja = k; sesja.set("odcieci-kto", k); sesja.set("odcieci-haslo", h); $("haslo").value = ""; zglos(); rysuj();
    // Tajne notatki leżą w części bazy, której bez hasła nie da się odczytać.
    // Lista przygód i scen też, bo tytuły zdradzają fabułę. Fobis dostaje tylko jedną scenę naraz.
    if (k === "Popcok") {
      notatniki.push(notatnik("Tajne", ref(db, `popcok/${klucz}/${h}/notatki`), blad));
      onValue(ref(db, `popcok/${klucz}/${h}/sceny`), (s) => { sceny = Object.values(s.val() || {}); rysujSceny(); rysuj(); podaj(); }, blad);
      $("plikB").onclick = () => $("plik").click();
      $("plik").onchange = async () => {
        const plik = $("plik").files[0];
        $("plik").value = "";
        let lista;
        try { lista = JSON.parse(await plik.text()); } catch { lista = null; }
        const dobra = (l) => Array.isArray(l) && l.length > 0 && l.every((x) => x && typeof x.id === "string" && typeof x.tytul === "string");
        if (!dobra(lista) || !lista.every((p) => dobra(p.sceny))) return info("Ten plik nie zawiera listy scen.");
        set(ref(db, `popcok/${klucz}/${h}/sceny`), lista).then(() => info(""), blad);
      };
    }
  };
  const logowanie = (tak) => { $("wybor").hidden = tak; $("logowanie").hidden = !tak; $("haslo").value = $("hasloT").textContent = ""; if (tak) $("haslo").focus(); };
  $("wybor").onclick = (e) => { const k = e.target.value; if (k === "Fobis") wejdz(k); else if (k === "Popcok") logowanie(true); };
  $("wroc").onclick = () => logowanie(false);
  $("kto").addEventListener("submit", async (e) => {
    e.preventDefault();
    if ($("logowanie").hidden || $("wejdz").disabled) return;
    const h = $("haslo").value;
    $("wejdz").disabled = true; $("hasloT").textContent = "";
    try {
      const ok = await dobreHaslo(h);
      if (ja || $("logowanie").hidden) return;
      if (ok) wejdz("Popcok", h); else { $("hasloT").textContent = "Złe hasło."; $("haslo").select(); }
    } catch { $("hasloT").textContent = "Brak połączenia. Spróbuj jeszcze raz."; }
    finally { $("wejdz").disabled = false; }
  });
  if (sesja.get("odcieci-kto") === "Popcok") {
    const h = sesja.get("odcieci-haslo");
    sprawdzam = true;
    dobreHaslo(h).catch(() => false).then((ok) => { sprawdzam = false; if (ok) wejdz("Popcok", h); else rysuj(); });
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-r]");
    if (!b) return;
    const { r, k, o, v } = b.dataset;
    ruch(r, ...(k ? [k] : []), ...(o ? [+o] : []), ...(v ? [JSON.parse(v)] : []))
      .then(() => { if (r === "zeSceny") { rysuj(); $("testT").scrollIntoView({ block: "center" }); } });
  });
  document.addEventListener("change", (e) => {
    const { u } = e.target.dataset;
    if (u) ruch("ukryj", u, e.target.checked).then(rysuj);
  });
  $("pTest").onclick = () => ruch("test");
  $("nastepna").onclick = () => { const s = nastepna(); if (s) pokaz(s); };
  $("skonczona").onchange = (e) => ruch("skoncz", widok().id, e.target.checked).then(rysuj);
  $("kategorie").onclick = (e) => {
    const p = e.target.dataset.p;
    if (!p) return;
    przygoda = p;
    rysujSceny(); rysuj();
    $("kategorie").querySelector(`[data-p="${CSS.escape(p)}"]`).focus();
  };
  $("sceny").onclick = (e) => { const b = e.target.closest("button"); if (b) { pokaz(wszystkie().find((s) => s.id === b.dataset.s)); $("sceny").querySelector(`[data-s="${CSS.escape(moja)}"]`).focus(); } };
  $("opcje").onclick = (e) => { const b = e.target.closest("button"); if (b && zaznaczone.opcja !== b.dataset.o) { zaznaczone = { ...zaznaczone, opcja: b.dataset.o, dobrane: [] }; rysujScene(); } };
  $("opcje").onchange = (e) => {
    const n = e.target.value, d = zaznaczone.dobrane;
    zaznaczone = { ...zaznaczone, dobrane: e.target.checked ? [...d, n] : d.filter((x) => x !== n) };
    rysujScene();
  };
  $("potwierdz").onclick = () => { const s = widok(), z = zaznaczone; $("potwierdz").disabled = true;
    if (doDobrania(karta, s)) zmienKarte((k) => dobierzUmiejetnosci(k, s, z.dobrane));
    else { zaznaczone = { ...z, dobrane: [] }; zmienKarte((k) => potwierdzWybor(k, s, z.opcja)); }
  };
  $("cofnij").onclick = () => { const { id } = widok(); zmienKarte((k) => cofnijWybor(k, id)); };
  $("nazwa").onchange = () => ruch("nazwa", $("nazwa").value).then(rysuj);
  $("nazwa").onkeydown = (e) => { if (e.key === "Enter") $("nazwa").blur(); };
  $("ciagnij").onclick = () => ruch("ciagnij", gra.nr, ja);
  $("ponow").onclick = () => ruch("ponow", gra.nr, ja);
  $("edytuj").onclick = () => { edycja = structuredClone(karta); rysujEdycje(); rysujKarte(); };
  $("edycja").addEventListener("submit", (e) => {
    e.preventDefault();
    const nowa = { ...edycja };
    for (const [id] of DZIALY) nowa[id] = ((zablokowany(id) ? karta : nowa)[id] || []).filter((w) => w.a.trim());
    const koniec = () => { edycja = null; rysujKarte(); };
    if (JSON.stringify(porzadek(nowa)) === JSON.stringify(porzadek(karta))) koniec();
    else podmien(nowa).then(koniec).catch(blad);
  });

  const kopiaKarty = (k) => ({ data: new Date().toLocaleString("sv-SE"), utworzono: serverTimestamp(), kto: ja, karma: gra.karma, karta: porzadek(k) });
  // Wybór w scenie: transakcja, więc z dwóch potwierdzeń naraz liczy się tylko pierwsze.
  const zmienKarte = (zmiana) => {
    let przed;
    return runTransaction(stol("karta"), (k) => { przed = k || KARTA_START; const n = zmiana(przed); return n && porzadek(n); }, { applyLocally: false })
      .then((w) => w.committed && set(push(stol("kopie")), kopiaKarty(przed))).catch(blad).then(() => { ostatniaScena = null; rysujScene(); });
  };
  // Zmiana karty i kopia poprzedniej wersji (z karmą, bez talii) zapisują się razem albo wcale.
  const podmien = (nowa, karma) => update(ref(db, `stoly/${klucz}`), {
    karta: porzadek(nowa),
    ["kopie/" + push(stol("kopie")).key]: kopiaKarty(karta),
    ...(karma === undefined ? {} : { "gra/karma": karma })
  });
  let wybrana = null;
  $("wczytaj").onclick = () => {
    wybrana = kopia;
    $("pytO").textContent = `Kopia z ${new Date(kopia.utworzono).toLocaleString("pl-PL", { dateStyle: "long", timeStyle: "short" })}, punkty karmy: ${kopia.karma}.`;
    $("pytanie").returnValue = "";
    $("pytanie").showModal();
  };
  $("pytanie").onclose = () => { if ($("pytanie").returnValue === "tak") podmien(wybrana.karta, wybrana.karma).catch(blad); };
}

// Jeden notatnik. Zapisuje się sam, a gdy piszą dwie osoby naraz, zmiany obu są łączone.
function notatnik(k, miejsce, blad) {
  const pole = $("nx-" + k), przycisk = $("nb-" + k), panel = $("n-" + k);
  let baza = null, zdalne = "", wyslane = null, czas = 0;
  const niezapisane = () => baza !== null && (wyslane !== null || pole.value !== baza);
  const stan = () => { $("ns-" + k).textContent = !niezapisane() ? (pole.value ? "Zapisano" : "") : online ? "Zapisuję…" : "Brak połączenia. Zapiszę po powrocie."; };
  // Przejmuje tekst z bazy: to, co dopisano tu po „odKad”, zostaje. Kursor nie skacze.
  const przejmij = (odKad) => {
    const nowy = polacz(odKad, pole.value, zdalne);
    baza = zdalne;
    if (nowy !== pole.value) {
      const z = zmianaTekstu(pole.value, nowy), gora = pole.scrollTop;
      const poz = (p) => p <= z.od ? p : p >= z.od + z.usun ? p - z.usun + z.tekst.length : z.od;
      const a = poz(pole.selectionStart), b = poz(pole.selectionEnd);
      pole.value = nowy; pole.scrollTop = gora;
      if (document.activeElement === pole) pole.setSelectionRange(a, b);
    }
    stan();
  };
  const zapisz = () => {
    clearTimeout(czas);
    if (baza !== null && online && wyslane === null && pole.value !== baza) {
      const b = baza, t = wyslane = pole.value;
      runTransaction(miejsce, (w) => polacz(b, t, w || ""), { applyLocally: false })
        .then((w) => { wyslane = null; zdalne = w.snapshot.val() || ""; przejmij(t); zapisz(); },
          (e) => { wyslane = null; przejmij(b); if (online) blad(e); });
    }
    stan();
  };
  onValue(miejsce, (s) => {
    zdalne = s.val() || "";
    przycisk.hidden = false;
    if (wyslane === null) przejmij(baza ?? "");
  }, blad);
  pole.oninput = () => { clearTimeout(czas); czas = setTimeout(zapisz, 400); stan(); };
  pole.onblur = zapisz;
  const pokaz = (tak) => { panel.hidden = !tak; przycisk.ariaExpanded = String(tak); (tak ? pole : przycisk).focus(); if (!tak) zapisz(); };
  przycisk.onclick = () => pokaz(panel.hidden);
  $("nz-" + k).onclick = () => pokaz(false);
  return { zapisz, niezapisane };
}

// Szerokość karty postaci: osobna na każdym urządzeniu, nie idzie do bazy.
{
  const u = $("uchwyt"), pasek = $("pasekKarty");
  const szer = (px) => {
    if (px) pasek.style.setProperty("--szer", px + "px"); else pasek.style.removeProperty("--szer");
    pamiec.set("odcieci-szer", px || "");
  };
  const teraz = () => pasek.getBoundingClientRect().width;
  const zapisana = +pamiec.get("odcieci-szer");
  if (zapisana > 0) szer(zapisana);
  let start = null;
  u.onpointerdown = (e) => { start = { x: e.clientX, w: teraz() }; u.setPointerCapture(e.pointerId); u.classList.add("ciagnie"); e.preventDefault(); };
  u.onpointermove = (e) => { if (start) szer(Math.round(start.w + start.x - e.clientX)); };
  u.onpointerup = u.onpointercancel = () => { if (start) szer(Math.round(teraz())); start = null; u.classList.remove("ciagnie"); };
  u.ondblclick = () => szer(0);
  u.onkeydown = (e) => { const o = { ArrowLeft: 20, ArrowRight: -20 }[e.key]; if (o) { e.preventDefault(); szer(Math.round(teraz() + o)); szer(Math.round(teraz())); } };
}

// Stała kolejność pól: do porównania i zapisu.
function porzadek(k) {
  const w = { imie: k.imie || "", dane: k.dane || "", historia: k.historia || "" };
  for (const [id] of DZIALY) w[id] = (k[id] || []).map(({ a, b }) => ({ a, b: b || "" }));
  w.wybory = k.wybory || null;
  return w;
}

function budujPrzyciski() {
  const b = (t, r, v) => { const x = el("button", { type: "button", textContent: t }); x.dataset.r = r; x.dataset.v = v; return x; };
  $("tryb").append(b("Standardowy", "tryb", false), b("Niestandardowy", "tryb", true));
  $("trud").append(...TRUDNOSC.map((t, i) => b(t, "trudnosc", i)));
  $("zloz").append(...ZLOZONOSC.map((t, i) => b(t, "zlozonosc", i)));
  $("rodzaj").append(b("Jedna karta", "rodzaj", false), b("Wieloetapowy", "rodzaj", true));
  $("wlasnaLista").append(...RODZAJE.map((k) => {
    const pm = (o, znak, slowo) => { const x = el("button", { type: "button", className: "kw", textContent: znak, ariaLabel: `${slowo}: ${KARTY[k].nazwa}` }); Object.assign(x.dataset, { r: "wlasna", k, o }); return x; };
    return el("div", {}, el("span", { textContent: KARTY[k].nazwa }), pm(-1, "−", "Mniej"), el("b", { id: "w-" + k }), pm(1, "+", "Więcej"));
  }));
}

// Panel Popcoka: najpierw przygoda, pod nią jej sceny.
function rysujSceny() {
  const b = (dane, t) => { const x = el("button", { type: "button", textContent: t }); Object.assign(x.dataset, dane); return x; };
  const p = sceny.find((p) => p.id === przygoda) || sceny.find((p) => Object.values(p.sceny || {}).some((s) => s.id === moja)) || sceny[0];
  przygoda = p?.id;
  $("kategorie").replaceChildren(...sceny.map((p) => b({ p: p.id }, p.tytul)));
  $("sceny").replaceChildren(...Object.values(p?.sceny || {}).map((x) => b({ s: x.id }, x.tytul)));
}

const TYPY = { opisowa: "Scena opisowa", wybor: "Scena z wyborem", test: "Scena z testem" };
function rysujScene() {
  const s = widok();
  if (!s || !karta) return;
  if (ja === "Fobis" && widziana?.id !== s.id) { poprzednia = widziana; widziana = s; if (poprzednia) requestAnimationFrame(() => $("scena").scrollIntoView()); }
  const pw = ja === "Fobis" && poprzednia && karta.wybory?.[poprzednia.id];
  if (zaznaczone.id !== s.id) zaznaczone = { id: s.id, opcja: null, dobrane: [] };
  const w = karta.wybory?.[s.id], stan = JSON.stringify([s, w, pw, zaznaczone, online, ja]);
  if (stan === ostatniaScena) return; // bez zmian: nie ruszamy przycisków, żeby nie gubić miejsca na klawiaturze
  ostatniaScena = stan;
  const wybrana = w ? w.opcja : zaznaczone.opcja, d = doDobrania(karta, s), dobrane = d ? zaznaczone.dobrane.filter((n) => d.z.includes(n)) : [];
  $("scenaTyp").textContent = TYPY[s.typ] || TYPY.opisowa;
  $("scenaT").textContent = s.tytul; $("scenaO").textContent = s.skrot || s.opis || "";
  $("scenaP").textContent = s.pytanie || (ja === "Fobis" && s.typ === "opisowa" ? "Teraz rozmawiasz z Mistrzem Gry. Mów, co robi twoja postać." : "");
  // Przyciski testów są tylko w scenie z listy Popcoka, Fobis ich nie dostaje.
  const testy = Object.values(s.testy || {});
  $("testy").replaceChildren(...(testy.length ? [el("span", { className: "et", textContent: "Otwórz test" }), el("div", { className: "rzad" }, ...testy.map((t) => {
    const b = el("button", { type: "button", disabled: !online }, t.nazwa, el("span", { textContent: `${TRUDNOSC[t.trud]}, złożoność ${ZLOZONOSC[t.zloz].toLowerCase()}, ${t.cel} ${odmiana(t.cel, "Sukces", "Sukcesy", "Sukcesów")}${t.spec ? ", specjalistyczny" : ""}` }));
    b.dataset.r = "zeSceny"; b.dataset.v = JSON.stringify(t);
    return b;
  }))] : []));
  const opcje = s.typ === "wybor" ? s.opcje || [] : [], aktywne = document.activeElement, fokus = $("opcje").contains(aktywne) && (aktywne.value || aktywne.dataset.o);
  // Co wybór dopisał na kartę: widać to dopiero po potwierdzeniu.
  const dodano = (w, skad = "") => el("div", { className: "dodano" }, el("b", { textContent: "Dodano na kartę postaci" + skad }),
    ...[["Umiejętności", w.nazwy || w.um], ["Zdolności", w.zd], ["Cechy", w.ce], ["Historia", w.historia && ["nowy akapit"]]].filter(([, l]) => l?.length).map(([t, l]) => el("span", { textContent: `${t}: ${l.join(", ").toLowerCase()}` })));
  $("poprzednia").replaceChildren(...(pw ? [dodano(pw, `: ${poprzednia.tytul}`)] : []));
  const kafel = (o) => {
    const on = o.id === wybrana;
    const b = el("button", { type: "button", disabled: !!w || !online, ariaPressed: String(on) }, el("b", { textContent: o.tytul }), el("span", { textContent: o.opis }));
    b.dataset.o = o.id;
    return el("div", { className: "opcja" + (on ? " on" : w ? " szara" : "") }, b, ...(w && on ? [dodano(w)] : []), ...(d && on ? [el("fieldset", { className: "dobierz" }, el("legend", { textContent: `Wybierz ${d.ile} umiejętności` }),
      ...d.z.map((n) => el("label", { className: "ptak" }, el("input", { type: "checkbox", value: n, checked: dobrane.includes(n), disabled: !online || (!dobrane.includes(n) && dobrane.length >= d.ile) }), n)))] : []));
  };
  const grupy = [...new Set(opcje.map((o) => o.grupa || ""))];
  $("opcje").replaceChildren(...grupy.flatMap((g) => [...(g ? [el("h3", { textContent: g })] : []), el("div", { className: "opcjeG" }, ...opcje.filter((o) => (o.grupa || "") === g).map(kafel))]));
  if (fokus) [...$("opcje").querySelectorAll("button,input")].find((x) => (x.value || x.dataset.o) === fokus)?.focus();
  const o = opcje.find((x) => x.id === wybrana);
  $("wyborBox").hidden = !opcje.length;
  $("potwierdz").hidden = !!w && !d; $("potwierdz").disabled = !online || !o || (!!d && dobrane.length !== d.ile);
  $("potwierdz").textContent = d ? "Potwierdź umiejętności" : "Potwierdź wybór";
  $("cofnij").hidden = !w; $("cofnij").disabled = !online;
  $("wyborT").textContent = w ? `Wybrano: ${o ? o.tytul : w.opcja}.` : "";
}

function rysuj() {
  const gotowe = gra && karta;
  document.body.classList.toggle("gosc", !ja);
  const fobis = ja === "Fobis";
  document.body.classList.toggle("fobis", fobis);
  $("kto").hidden = !!ja || !gotowe || sprawdzam;
  $("gra").hidden = !ja || !gotowe;
  if (gotowe) info(online ? "" : "Brak połączenia. Czekam na powrót internetu…");
  if (!gotowe) return;
  const g = gra, o = opis(g), sc = widok();
  $("test").hidden = !!g.scena && sc.typ !== "test"; $("scena").hidden = !sc;
  rysujScene();
  $("testT").textContent = g.nazwa || "Test";
  $("pTest").ariaPressed = String(!g.scena);
  for (const b of $("kategorie").children) {
    b.ariaPressed = String(b.dataset.p === przygoda);
  }
  $("nastepna").hidden = !sceny.length; $("nastepna").disabled = !online || !nastepna();
  $("skonczonaBox").hidden = !sc || sc.typ === "wybor"; $("skonczona").checked = !!sc && skonczona(g, karta, sc); $("skonczona").disabled = !online;
  $("plikB").disabled = !online;
  $("nazwaBox").hidden = !!g.scena;
  if (document.activeElement !== $("nazwa")) $("nazwa").value = g.nazwa;
  $("pTest").disabled = $("nazwa").disabled = !online;
  for (const b of $("sceny").querySelectorAll("button")) {
    const s = wszystkie().find((x) => x.id === b.dataset.s), ok = skonczona(g, karta, s);
    b.ariaPressed = String(b.dataset.s === sc?.id); b.disabled = !online;
    b.textContent = (ok ? "✓ " : "") + s.tytul; b.ariaLabel = s.tytul + (ok ? ", skończona" : "");
  }
  const wybor = (id, w) => { for (const b of $(id).children) b.ariaPressed = String(JSON.parse(b.dataset.v) === w); };
  wybor("tryb", g.wlasny); wybor("trud", g.trud); wybor("zloz", g.zloz); wybor("rodzaj", g.wiele);
  for (const x of document.querySelectorAll(".std")) x.hidden = g.wlasny;
  $("wlasna").hidden = !g.wlasny;
  for (const k of RODZAJE) $("w-" + k).textContent = g.wlasna?.[k] || 0;

  $("talia").textContent = o.razem ? `Talia: ${o.razem} ${odmiana(o.razem, "karta", "karty", "kart")}, szansa na Sukces ${o.szansa}%` : "Talia jest pusta. Dodaj karty.";
  $("ps").textContent = o.sukcesy ? `${o.sukcesy} ${odmiana(o.sukcesy, "Sukces", "Sukcesy", "Sukcesów")}` : "";
  $("pp").textContent = o.porazki ? `${o.porazki} ${odmiana(o.porazki, "Porażka", "Porażki", "Porażek")}` : "";
  $("ps").style.width = o.razem ? `clamp(${o.sukcesy ? 110 : 0}px, ${o.sukcesy / o.razem * 100}%, calc(100% - ${o.porazki ? 110 : 0}px))` : "0";
  const rozpiska = (id, typy) => $(id).replaceChildren(...typy.map((k) => el("div", {}, el("span", { textContent: KARTY[k].nazwa }), el("b", { textContent: o.d[k] }))));
  rozpiska("rs", ["ws", "s", "ks"]); rozpiska("rp", ["pk", "p", "wp"]);
  $("ps").tabIndex = o.sukcesy ? 0 : -1; $("pp").tabIndex = o.porazki ? 0 : -1;
  $("pasek").style.visibility = o.razem ? "" : "hidden";

  const e = KARTY[g.karta];
  $("kNazwa").textContent = e ? e.nazwa : "Czeka na kartę";
  $("kOpis").textContent = e ? e.opis : "Tu pojawi się wynik";
  const k = $("karta");
  k.className = e ? (sukces(g.karta) ? "tak" : "nie") + ({ ws: " wyj", wp: " wyj", ks: " posr", pk: " posr" }[g.karta] || "") : "";
  if (e && ostatni !== null && g.nr !== ostatni) { void k.offsetWidth; k.classList.add("nowa"); }
  ostatni = g.nr;

  $("licznik").hidden = !g.wiele;
  const pola = (id, n, ile) => $(id).replaceChildren(...Array.from({ length: n }, (_, i) => el("i", { className: i < ile ? "on" : "" })));
  // Przy tajnym limicie Fobis widzi tylko to, co już zdobyte.
  const limit = (l, t, n, max, ukryty) => { pola(l, ukryty ? n : max, n); $(t).textContent = ukryty ? n : `${n} z ${max}`; };
  limit("ls", "lsT", g.s, g.cel, fobis && g.tajneS); limit("lf", "lfT", g.f, g.celF, fobis && g.tajneF);
  $("cel").textContent = g.cel; $("celF").textContent = g.celF;
  $("status").textContent = (e ? `Ciągnie ${g.kto}. ` : "") + (o.wygrana ? "Wygrana!" : o.przegrana ? "Przegrana. O skutkach decyduje mistrz gry." : o.koniec ? "Test zakończony." : e ? "Kolejna scena: ciągnij następną kartę." : "Talia gotowa.");
  $("logT").textContent = g.log.map((x) => KARTY[x].nazwa).join(", ") || "jeszcze żadnej";
  $("karma").textContent = g.karma;

  for (const b of document.querySelectorAll("[data-r]")) b.disabled = !online;
  for (const b of document.querySelectorAll("[data-u]")) { b.checked = g[b.dataset.u]; b.disabled = !online; }
  for (const [s, ok] of [["[data-r=porazki][data-o^='-'],[data-r=umiejetnosc][data-o='2']", o.mniejPorazek], ["[data-r=sukcesy][data-o^='-'],[data-r=umiejetnosc][data-o='-2']", o.mniejSukcesow]])
    for (const b of document.querySelectorAll(s)) b.disabled ||= !ok;
  for (const b of document.querySelectorAll("[data-r=licz]")) b.disabled ||= +b.dataset.o < 0 ? g[b.dataset.k] <= 0 : g[b.dataset.k] >= (b.dataset.k === "s" ? g.cel : g.celF);
  $("edytuj").disabled = $("wczytaj").disabled = !online;
  $("ciagnij").disabled = !online || !o.moznaCiagnac;
  $("taliaBox").hidden = $("ponowT").hidden = fobis && g.tajny;
  $("ponowBox").hidden = !o.moznaKarma;
  if (o.moznaKarma) { const k = szansaKarma(g); $("ponowT").textContent = `Szansa na Sukces: ${k.szansa}% (${k.sukcesy} z ${k.razem} ${odmiana(k.razem, "karty", "kart", "kart")})`; }
  $("ponow").disabled = !online;
}

const wiersze = (l) => l?.length ? l.map((w) => el("div", { className: "wiersz" }, el("b", { textContent: w.a }), el("span", { textContent: w.b }))) : [el("div", { className: "pusto", textContent: "brak" })];

function rysujKarte() {
  if (!karta) return;
  $("wczytaj").hidden = !kopia;
  $("imie").textContent = karta.imie; $("dane").textContent = karta.dane;
  $("arkusz").hidden = $("kartaAkcje").hidden = !!edycja;
  $("edycja").hidden = !edycja;
  const otwarta = $("arkusz").querySelector("details")?.open;
  $("arkusz").replaceChildren(...DZIALY.map(([id, tytul]) => el("div", {}, el("h3", { textContent: tytul }),
    ...wiersze(karta[id]))),
  el("details", { open: !!otwarta }, el("summary", { textContent: "Historia" }), el("p", { textContent: karta.historia })));
}

function rysujEdycje() {
  const pole = (tag, obj, k, nazwa) => { const x = el(tag, { value: obj[k] || "", ariaLabel: nazwa }); x.oninput = () => { obj[k] = x.value; }; return x; };
  $("edycja").replaceChildren(
    el("div", {}, el("label", {}, "Imię", pole("input", edycja, "imie", "Imię")), el("label", {}, "Dane", pole("input", edycja, "dane", "Dane"))),
    ...DZIALY.map(([id, tytul, druga]) => {
      if (zablokowany(id)) return el("div", {}, el("h3", { textContent: tytul }), ...wiersze(karta[id]));
      const lista = edycja[id] ||= [];
      return el("div", {}, el("h3", { textContent: tytul }),
        ...lista.map((w, i) => el("div", { className: "poz" }, pole("input", w, "a", `${tytul}: nazwa`), pole("input", w, "b", `${tytul}: ${druga}`),
          el("button", { type: "button", className: "kw", textContent: "×", ariaLabel: "Usuń " + w.a, onclick: () => { lista.splice(i, 1); rysujEdycje(); } }))),
        el("button", { type: "button", textContent: "Dodaj", ariaLabel: "Dodaj: " + tytul, onclick: () => { lista.push({ a: "", b: "" }); rysujEdycje(); } }));
    }),
    el("label", {}, "Historia", pole("textarea", edycja, "historia", "Historia")),
    el("div", { className: "rzad" }, el("button", { type: "submit", className: "zapisz", textContent: "Zapisz kartę" }),
      el("button", { type: "button", textContent: "Anuluj", onclick: () => { edycja = null; rysujKarte(); } }))
  );
}
