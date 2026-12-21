import { Chess } from "https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm";

const DATA_BASE = "https://raw.githubusercontent.com/lichess-org/chess-openings/master/";
const STORAGE_KEYS = { repertoire: "opening-lab-repertoire-v1", stats: "opening-lab-stats-v1" };

const fallbackRows = [
  ["C50","Italian Game","1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5"],
  ["C50","Italian Game: Giuoco Piano","1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6"],
  ["C57","Two Knights Defense: Fried Liver Attack","1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7"],
  ["C55","Two Knights Defense","1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6"],
  ["C60","Ruy Lopez","1. e4 e5 2. Nf3 Nc6 3. Bb5 a6"],
  ["B20","Sicilian Defense","1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4"],
  ["B10","Caro-Kann Defense","1. e4 c6 2. d4 d5"],
  ["C00","French Defense","1. e4 e6 2. d4 d5"],
  ["D06","Queen's Gambit","1. d4 d5 2. c4 e6"],
  ["D02","London System","1. d4 d5 2. Nf3 Nf6 3. Bf4"],
  ["E60","King's Indian Defense","1. d4 Nf6 2. c4 g6 3. Nc3 Bg7"],
  ["D10","Slav Defense","1. d4 d5 2. c4 c6"]
];

const state = {
  openings: [],
  active: null,
  game: new Chess(),
  currentPly: 0,
  selectedSquare: null,
  legalTargets: [],
  flipped: false,
  manualMode: false,
  view: "train",
  search: "",
  eco: "all",
  listLimit: 80,
  repertoire: loadStored(STORAGE_KEYS.repertoire, []),
  stats: loadStored(STORAGE_KEYS.stats, { correct: 0, attempts: 0, streak: 0, bestStreak: 0 }),
  quiz: null,
  quizSide: "random",
  dataMode: "loading"
};

function loadStored(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch (error) {
    return fallback;
  }
}
function persist() {
  try {
    localStorage.setItem(STORAGE_KEYS.repertoire, JSON.stringify(state.repertoire));
    localStorage.setItem(STORAGE_KEYS.stats, JSON.stringify(state.stats));
  } catch (error) {
    showToast("Der Browser konnte den Fortschritt nicht speichern.");
  }
}
function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, function(char) {
    return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char];
  });
}
function parseSanLine(pgn) {
  const clean = String(pgn || "")
    .replace(/\{[^}]*\}/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\d+\.(?:\.\.)?/g, " ")
    .replace(/1-0|0-1|1\/2-1\/2|\*/g, " ");
  return clean.split(/\s+/).map(function(token) {
    return token.replace(/[!?+#]+$/g, "");
  }).filter(function(token) {
    return token && !/^\$\d+$/.test(token);
  });
}
function validatedMoves(pgn) {
  const game = new Chess();
  const valid = [];
  const tokens = parseSanLine(pgn);
  for (const token of tokens) {
    try {
      const result = game.move(token);
      if (!result) break;
      valid.push(result.san);
    } catch (error) {
      break;
    }
  }
  return valid;
}
function makeEntry(eco, name, pgn, id) {
  const moves = validatedMoves(pgn);
  if (!moves.length) return null;
  return { id: id || (eco + "|" + name + "|" + pgn), eco: eco || "—", name: name || "Unbenannte Eröffnung", pgn: pgn, moves: moves };
}
async function loadOpeningData() {
  const letters = ["a", "b", "c", "d", "e"];
  const results = await Promise.allSettled(letters.map(function(letter) {
    return fetch(DATA_BASE + letter + ".tsv", { cache: "force-cache" }).then(function(response) {
      if (!response.ok) throw new Error("Datenquelle nicht erreichbar: " + letter);
      return response.text();
    });
  }));
  const rows = [];
  results.forEach(function(result) {
    if (result.status !== "fulfilled") return;
    const lines = result.value.split(/\r?\n/);
    lines.slice(1).forEach(function(line) {
      if (!line.trim()) return;
      const parts = line.split("\t");
      if (parts.length < 3) return;
      const entry = makeEntry(parts[0], parts[1], parts.slice(2).join("\t"));
      if (entry) rows.push(entry);
    });
  });
  const seen = new Set();
  state.openings = rows.filter(function(entry) {
    if (seen.has(entry.id)) return false;
    seen.add(entry.id);
    return true;
  });
  if (state.openings.length) {
    state.dataMode = results.every(function(result) { return result.status === "fulfilled"; }) ? "online" : "partial";
  } else {
    state.openings = fallbackRows.map(function(row, index) {
      return makeEntry(row[0], row[1], row[2], "fallback-" + index);
    }).filter(Boolean);
    state.dataMode = "fallback";
  }
  const starter = state.openings.find(function(entry) {
    return /fried liver attack/i.test(entry.name) && entry.moves.length >= 8;
  }) || state.openings.find(function(entry) {
    return /italian game/i.test(entry.name) && entry.moves.length >= 6;
  }) || state.openings.find(function(entry) { return entry.moves.length >= 6; }) || state.openings[0];
  state.active = starter;
  state.game = new Chess();
  updateDataStatus();
  renderApp();
}
function updateDataStatus() {
  const status = document.getElementById("dataStatus");
  if (!status) return;
  if (state.dataMode === "online") status.textContent = state.openings.length.toLocaleString("de-DE") + " Eröffnungen geladen";
  else if (state.dataMode === "partial") status.textContent = state.openings.length.toLocaleString("de-DE") + " Eröffnungen · teilweise geladen";
  else status.textContent = "Offline-Auswahl · " + state.openings.length + " Linien";
}
function updateStats() {
  const node = document.getElementById("sidebarCorrect");
  const bar = document.getElementById("sidebarProgress");
  if (node) node.textContent = state.stats.correct;
  if (bar) bar.style.width = (state.stats.attempts ? Math.round((state.stats.correct / state.stats.attempts) * 100) : 0) + "%";
}
function showToast(message) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(function() { toast.classList.remove("show"); }, 2500);
}
function getViewMeta(view) {
  const map = {
    train: ["TRAINING", "DEIN SCHACHSTUDIO", "Die nächste Stellung gehört dir.", "Baue ein Repertoire auf, verstehe typische Züge und trainiere sie, bis sie sitzen."],
    library: ["BIBLIOTHEK", "DIE ERÖFFNUNGSDATENBANK", "Finde deine nächste Eröffnung.", "Durchsuche die ECO-Bereiche A bis E und öffne jede Linie direkt auf dem Brett."],
    quiz: ["ERÖFFNUNGSQUIZ", "WISSEN STATT AUSWENDIGLERNEN", "Kennst du den nächsten Zug?", "Erkenne die Stellung und finde den Zug, der zur Eröffnungslinie gehört."],
    repertoire: ["MEIN REPERTOIRE", "DEINE PERSÖNLICHE SAMMLUNG", "Dein Repertoire. Deine Entscheidungen.", "Speichere Eröffnungen, die du spielen möchtest, und exportiere deine Linien als PGN."]
  };
  return map[view] || map.train;
}
function renderApp() {
  const meta = getViewMeta(state.view);
  document.getElementById("crumbCurrent").textContent = meta[0];
  document.getElementById("viewEyebrow").textContent = meta[1];
  document.getElementById("viewTitle").textContent = meta[2];
  document.getElementById("viewSubtitle").textContent = meta[3];
  document.querySelectorAll(".nav-item").forEach(function(button) {
    button.classList.toggle("active", button.dataset.view === state.view);
  });
  updateStats();
  const content = document.getElementById("content");
  if (state.view === "train") content.innerHTML = renderTrain();
  else if (state.view === "library") content.innerHTML = renderLibrary();
  else if (state.view === "quiz") content.innerHTML = renderQuiz();
  else content.innerHTML = renderRepertoire();
}
function renderBoard() {
  const files = state.flipped ? ["h","g","f","e","d","c","b","a"] : ["a","b","c","d","e","f","g","h"];
  const ranks = state.flipped ? [1,2,3,4,5,6,7,8] : [8,7,6,5,4,3,2,1];
  const last = state.game.history({ verbose: true }).slice(-1)[0];
  const html = [];
  ranks.forEach(function(rank, rowIndex) {
    files.forEach(function(file, colIndex) {
      const square = file + rank;
      const piece = state.game.get(square);
      const light = (file.charCodeAt(0) - 97 + rank) % 2 === 0;
      const classes = ["square", light ? "light" : "dark"];
      if (state.selectedSquare === square) classes.push("selected");
      if (last && (last.from === square || last.to === square)) classes.push("last-move");
      if (state.legalTargets.indexOf(square) !== -1) classes.push("legal");
      if (piece) classes.push("has-piece");
      const glyphs = {
        wk:"♔", wq:"♕", wr:"♖", wb:"♗", wn:"♘", wp:"♙",
        bk:"♚", bq:"♛", br:"♜", bb:"♝", bn:"♞", bp:"♟"
      };
      const glyph = piece ? glyphs[piece.color + piece.type] : "";
      const pieceClass = piece ? (piece.color === "w" ? "white" : "black") : "";
      let coords = "";
      if (colIndex === 0) coords += '<span class="board-coord rank">' + rank + "</span>";
      if (rowIndex === 7) coords += '<span class="board-coord file">' + file + "</span>";
      html.push('<button class="' + classes.join(" ") + '" data-square="' + square + '" aria-label="' + square + '">' +
        (glyph ? '<span class="piece ' + pieceClass + '">' + glyph + "</span>" : "") + coords + "</button>");
    });
  });
  return '<div class="chessboard" role="group" aria-label="Interaktives Schachbrett">' + html.join("") + "</div>";
}
function boardPanel(title, counter, progress) {
  const controls = state.view === "quiz"
    ? '<div class="board-tools"><button class="tool-button" data-action="flip-board">Brett drehen ↻</button></div>'
    : '<div class="move-controls">' +
      '<button class="control-button" data-action="first-move" title="Anfang" aria-label="Anfang">⟪</button>' +
      '<button class="control-button" data-action="previous-move" title="Ein Zug zurück" aria-label="Ein Zug zurück">‹</button>' +
      '<button class="control-button" data-action="next-move" title="Ein Zug vor" aria-label="Ein Zug vor">›</button>' +
      '<button class="control-button" data-action="last-move" title="Ende" aria-label="Ende">⟫</button>' +
    '</div><div class="board-tools"><button class="tool-button" data-action="flip-board">Brett drehen ↻</button><button class="tool-button" data-action="reset-line">↺ Reset</button></div>';
  return '<section class="panel board-panel">' +
    '<div class="board-heading"><span class="position-label">' + escapeHtml(title) + '</span><span class="move-counter">' + escapeHtml(counter) + '</span></div>' +
    '<div class="board-stage">' + renderBoard() + '</div>' +
    '<div class="board-actions">' + controls + '</div>' +
    '<div class="line-progress"><span style="width:' + Math.max(0, Math.min(100, progress)) + '%"></span></div>' +
  '</section>';
}
function renderMoveList(entry) {
  if (!entry || !entry.moves.length) return '<p class="lesson-copy">Keine Züge vorhanden.</p>';
  const pairs = [];
  for (let i = 0; i < entry.moves.length; i += 2) {
    const whiteIndex = i;
    const blackIndex = i + 1;
    const whiteClass = state.currentPly === whiteIndex + 1 ? "move-cell active" : "move-cell";
    const blackClass = state.currentPly === blackIndex + 1 ? "move-cell active" : "move-cell";
    pairs.push('<div class="move-pair"><span class="move-number">' + (Math.floor(i / 2) + 1) + ".</span>" +
      '<button class="' + whiteClass + '" data-action="jump-move" data-ply="' + (whiteIndex + 1) + '">' + escapeHtml(entry.moves[whiteIndex]) + "</button>" +
      (entry.moves[blackIndex] ? '<button class="' + blackClass + '" data-action="jump-move" data-ply="' + (blackIndex + 1) + '">' + escapeHtml(entry.moves[blackIndex]) + "</button>" : '<span class="move-cell empty">—</span>') +
    "</div>");
  }
  return pairs.join("");
}
function findQuickEntries() {
  const targets = [
    /fried liver attack/i,
    /italian game/i,
    /sicilian defense/i,
    /caro-kann defense/i
  ];
  const output = [];
  targets.forEach(function(pattern) {
    const entry = state.openings.find(function(item) { return pattern.test(item.name) && item.moves.length >= 4; });
    if (entry && output.indexOf(entry) === -1) output.push(entry);
  });
  return output;
}
function renderTrain() {
  const entry = state.active || state.openings[0];
  if (!entry) return '<div class="empty-state"><strong>Keine Eröffnungsdaten gefunden.</strong>Prüfe deine Internetverbindung und lade die Seite neu.</div>';
  const played = state.game.history().length;
  const progress = entry.moves.length ? (played / entry.moves.length) * 100 : 0;
  const quick = findQuickEntries().map(function(item) {
    const index = state.openings.indexOf(item);
    return '<button class="quick-item" data-action="open-opening" data-index="' + index + '"><span>' + escapeHtml(item.name) + '</span><small>' + escapeHtml(item.eco) + " →</small></button>";
  }).join("");
  const modeText = state.manualMode ? "EIGENE ANALYSE" : "LINIE AUS DER DATENBANK";
  return '<div class="workspace">' +
    '<div>' +
      boardPanel(modeText, played + " / " + entry.moves.length + " Züge", progress) +
      '<div class="panel quick-panel" style="margin-top:14px"><div class="panel-head"><div><span class="panel-kicker">GUTE STARTPUNKTE</span><div class="panel-title">Eröffnungen zum Ausprobieren</div></div><button class="small-button" data-view="library">Alle ansehen ↗</button></div><div class="quick-list">' + (quick || '<span class="lesson-copy">Die Startauswahl ist noch nicht verfügbar.</span>') + "</div></div>" +
    "</div>" +
    '<aside class="right-stack">' +
      '<section class="panel lesson-panel"><span class="panel-kicker">AKTUELLE ERÖFFNUNG</span>' +
        '<h2 class="opening-name">' + escapeHtml(entry.name) + "</h2>" +
        '<div class="opening-meta"><span class="pill">' + escapeHtml(entry.eco) + '</span><span class="pill muted-pill">' + entry.moves.length + ' Halbzüge</span><span class="pill muted-pill">' + (state.manualMode ? "Analyse" : "Lernlinie") + "</span></div>" +
        '<p class="lesson-copy">' + (state.manualMode ? "Du hast die vorgegebene Linie verlassen. Untersuche die Stellung frei oder setze die Eröffnungssequenz mit Reset zurück." : "Spiele die Zugfolge Schritt für Schritt durch. Nutze das Brett, um die Stellung zu verstehen, statt nur Zugfolgen auswendig zu lernen.") + "</p>" +
        '<div class="panel-head"><span class="panel-title">Zugfolge</span><span class="panel-kicker">' + entry.moves.length + " PLY</span></div>" +
        '<div class="line-list">' + renderMoveList(entry) + "</div>" +
        '<div class="lesson-footer"><button class="primary-button" data-action="add-to-repertoire">＋ Ins Repertoire</button><button class="secondary-button" data-action="reset-line">Neu starten</button></div>' +
      "</section>" +
      '<section class="panel quick-panel"><span class="panel-kicker">DEIN TRAININGSZIEL</span><div class="panel-title">Eine Linie verstehen</div><p class="lesson-copy" style="margin-bottom:0">Achte auf Entwicklung, Zentrum und Königssicherheit. Eine Eröffnung ist mehr als eine Liste von Zügen.</p></section>' +
    "</aside>" +
  "</div>";
}
function renderLibrary() {
  const filtered = state.openings.filter(function(entry) {
    const matchesText = !state.search || (entry.name + " " + entry.eco + " " + entry.pgn).toLowerCase().includes(state.search.toLowerCase());
    const matchesEco = state.eco === "all" || entry.eco.charAt(0).toUpperCase() === state.eco;
    return matchesText && matchesEco;
  });
  const shown = filtered.slice(0, state.listLimit);
  const cards = shown.map(function(entry) {
    const index = state.openings.indexOf(entry);
    return '<article class="panel opening-card"><div class="opening-card-top"><span class="pill">' + escapeHtml(entry.eco) + '</span><span class="panel-kicker">' + entry.moves.length + " HALBZÜGE</span></div>" +
      "<h3>" + escapeHtml(entry.name) + "</h3><p>" + escapeHtml(entry.pgn) + '</p><div class="card-actions">' +
      '<button class="primary-button" data-action="open-opening" data-index="' + index + '">Auf dem Brett ansehen</button>' +
      '<button class="secondary-button" data-action="library-add" data-index="' + index + '" title="Ins Repertoire speichern">＋</button>' +
      "</div></article>";
  }).join("");
  return '<div class="section-toolbar"><div class="filter-row">' +
    '<input class="field" id="librarySearch" type="search" value="' + escapeHtml(state.search) + '" placeholder="Name, ECO-Code oder Zugfolge suchen …">' +
    '<select class="select-field" id="ecoFilter" aria-label="ECO-Bereich">' +
      '<option value="all"' + (state.eco === "all" ? " selected" : "") + '>Alle ECO</option>' +
      ["A","B","C","D","E"].map(function(letter) { return '<option value="' + letter + '"' + (state.eco === letter ? " selected" : "") + ">Bereich " + letter + "</option>"; }).join("") +
    '</select></div><span class="results-count">' + filtered.length.toLocaleString("de-DE") + " ERÖFFNUNGEN GEFUNDEN</span></div>" +
    (cards ? '<div class="opening-grid">' + cards + "</div>" : '<div class="empty-state"><strong>Keine passende Eröffnung gefunden.</strong>Ändere die Suche oder den ECO-Filter.</div>') +
    (filtered.length > shown.length ? '<div class="load-more"><button class="secondary-button" data-action="load-more">Weitere Eröffnungen laden</button></div>' : "");
}
function renderQuiz() {
  if (!state.quiz) {
    return '<div class="quiz-layout"><section class="panel board-panel"><div class="empty-state"><strong>Bereit für den nächsten Zug?</strong>Das Quiz zeigt dir eine echte Eröffnungsstellung. Du findest den passenden nächsten Zug auf dem Brett.</div></section>' +
      '<aside class="panel quiz-info"><span class="panel-kicker">TRAININGSMODUS</span><h2>Welche Fortsetzung spielst du?</h2><p>Wähle, welche Farbe du trainieren möchtest. Die Stellung stammt aus einer Eröffnungsvariante der Bibliothek.</p>' +
      '<label class="panel-kicker" for="quizSide">DEINE SEITE</label><select class="select-field" id="quizSide" style="width:100%;margin:7px 0 16px"><option value="random">Abwechselnd / zufällig</option><option value="w">Weiß trainieren</option><option value="b">Schwarz trainieren</option></select>' +
      '<button class="primary-button" data-action="start-quiz" style="width:100%">Quiz starten ↗</button><div class="stat-strip" style="margin-top:18px"><div class="panel stat-card"><strong>' + state.stats.correct + '</strong><span>RICHTIG</span></div><div class="panel stat-card"><strong>' + state.stats.attempts + '</strong><span>VERSUCHE</span></div><div class="panel stat-card"><strong>' + state.stats.bestStreak + '</strong><span>BESTE SERIE</span></div></div></aside></div>';
  }
  const q = state.quiz;
  const entry = q.entry;
  const feedback = q.message ? '<div class="quiz-feedback' + (q.finished ? "" : " wrong") + '">' + escapeHtml(q.message) + "</div>" : "";
  const explanation = q.finished ? '<p class="lesson-copy">Die Linie war <strong>' + escapeHtml(entry.name) + "</strong> (" + escapeHtml(entry.eco) + "). Schau dir die Fortsetzung im Trainingsbereich an.</p>" : "";
  return '<div class="quiz-layout"><div>' + boardPanel("FINDE DEN NÄCHSTEN ZUG", (q.ply + 1) + ". HALBZUG", (q.ply / Math.max(1, entry.moves.length)) * 100) +
    '<div class="quiz-feedback" style="margin-top:12px">Du spielst ' + (q.color === "w" ? "Weiß" : "Schwarz") + ". Wähle eine Figur und anschließend das Zielfeld.</div></div>' +
    '<aside class="panel quiz-info"><span class="panel-kicker">STELLUNG ERKENNEN</span><h2>' + (q.finished ? "Sauber gespielt." : "Was ist dein Zug?") + "</h2>" +
    '<div class="quiz-question">' + (q.finished ? "Richtiger Zug gefunden." : "Finde den nächsten Zug der Eröffnungslinie.") + "</div>" + feedback + explanation +
    '<div class="stat-strip"><div class="panel stat-card"><strong>' + state.stats.correct + '</strong><span>RICHTIG</span></div><div class="panel stat-card"><strong>' + state.stats.attempts + '</strong><span>VERSUCHE</span></div><div class="panel stat-card"><strong>' + state.stats.streak + '</strong><span>SERIE</span></div></div>' +
    '<div class="quiz-actions">' + (q.finished ? '<button class="primary-button" data-action="new-quiz">Nächste Stellung ↗</button>' : '<button class="secondary-button" data-action="quit-quiz">Quiz beenden</button>') + "</div></aside></div>";
}
function renderRepertoire() {
  const entries = state.repertoire;
  const rows = entries.map(function(item, index) {
    return '<div class="rep-row"><div class="rep-badge">' + escapeHtml(item.eco || "PGN") + "</div><div class="rep-main"><strong>" + escapeHtml(item.name) + "</strong><small>" + escapeHtml(item.pgn) + "</small></div>" +
      '<div class="rep-actions"><button class="small-button" data-action="open-repertoire-entry" data-index="' + index + '">Öffnen</button><button class="small-button" data-action="remove-repertoire" data-index="' + index + '" aria-label="Aus Repertoire entfernen">×</button></div></div>';
  }).join("");
  return '<div class="stat-strip"><div class="panel stat-card"><strong>' + entries.length + '</strong><span>GESPEICHERTE LINIEN</span></div><div class="panel stat-card"><strong>' + state.stats.correct + '</strong><span>RICHTIGE QUIZ-ZÜGE</span></div><div class="panel stat-card"><strong>' + state.stats.bestStreak + '</strong><span>BESTE SERIE</span></div></div>' +
    '<div class="repertoire-grid"><section class="panel repertoire-panel"><div class="panel-head"><div><span class="panel-kicker">DEINE AUSWAHL</span><div class="panel-title">Gespeicherte Eröffnungen</div></div><button class="secondary-button" data-action="export-repertoire">PGN exportieren ↓</button></div>' +
    (rows ? '<div class="rep-list">' + rows + "</div>" : '<div class="empty-state" style="margin-top:14px"><strong>Dein Repertoire ist noch leer.</strong>Speichere Eröffnungen aus der Bibliothek oder aus dem Trainingsbereich.</div>') +
    '<div class="import-panel" style="margin-top:20px;padding-top:18px;border-top:1px solid var(--line)"><span class="panel-kicker">PGN IMPORT</span><div class="panel-title">Eigene Partie oder Variante hinzufügen</div><p>Füge eine PGN-Zugfolge ein. Sie wird lokal in deinem Repertoire gespeichert.</p><textarea id="pgnInput" class="text-field" placeholder="[Event &quot;Opening Lab&quot;]&#10;1. e4 e5 2. Nf3 Nc6"></textarea><div class="import-actions"><button class="primary-button" data-action="import-pgn">PGN importieren</button><button class="secondary-button" data-action="export-repertoire">Exportieren</button></div></div></section>' +
    '<aside class="panel repertoire-panel"><span class="panel-kicker">DEIN WORKFLOW</span><div class="panel-title">So wächst dein Repertoire</div><p class="lesson-copy">Speichere nicht einfach möglichst viele Varianten. Nimm zuerst wenige Linien, die du verstehst, und erweitere sie nach und nach.</p><div class="quick-list"><div class="quick-item"><span>01 · Eröffnung auswählen</span><small>Bibliothek</small></div><div class="quick-item"><span>02 · Zugfolge durchspielen</span><small>Training</small></div><div class="quick-item"><span>03 · Nächsten Zug erkennen</span><small>Quiz</small></div><div class="quick-item"><span>04 · Linie speichern</span><small>Repertoire</small></div></div></aside></div>';
}

function playTo(ply) {
  if (!state.active) return;
  const limit = Math.max(0, Math.min(state.active.moves.length, Number(ply) || 0));
  state.game = new Chess();
  for (let i = 0; i < limit; i++) {
    try { state.game.move(state.active.moves[i]); } catch (error) { break; }
  }
  state.currentPly = state.game.history().length;
  state.selectedSquare = null;
  state.legalTargets = [];
  state.manualMode = false;
  renderApp();
}
function setOpening(entry) {
  if (!entry) return;
  state.active = entry;
  state.view = "train";
  state.flipped = false;
  state.quiz = null;
  playTo(0);
}
function saveEntry(entry) {
  if (!entry) return;
  const exists = state.repertoire.some(function(item) {
    return item.name === entry.name && item.pgn === entry.pgn;
  });
  if (exists) {
    showToast("Diese Linie ist bereits in deinem Repertoire.");
    return;
  }
  state.repertoire.push({ id: entry.id || ("custom-" + Date.now()), name: entry.name, eco: entry.eco, pgn: entry.pgn });
  persist();
  updateStats();
  showToast("Eröffnung im Repertoire gespeichert.");
  if (state.view === "repertoire") renderApp();
}
function startQuiz(side) {
  const possible = state.openings.filter(function(entry) { return entry.moves.length >= 8; });
  if (!possible.length) {
    showToast("Für das Quiz werden längere Eröffnungslinien benötigt.");
    return;
  }
  const wanted = side || state.quizSide || "random";
  let candidates = possible;
  if (wanted === "w") candidates = possible.filter(function(entry) { return entry.moves.some(function(move, i) { return i % 2 === 0 && i >= 4 && i < entry.moves.length - 1; }); });
  if (wanted === "b") candidates = possible.filter(function(entry) { return entry.moves.some(function(move, i) { return i % 2 === 1 && i >= 5 && i < entry.moves.length - 1; }); });
  const entry = candidates[Math.floor(Math.random() * candidates.length)] || possible[Math.floor(Math.random() * possible.length)];
  let plies = [];
  for (let i = 4; i < entry.moves.length - 1; i++) {
    if ((wanted === "w" && i % 2 === 0) || (wanted === "b" && i % 2 === 1) || wanted === "random") plies.push(i);
  }
  if (!plies.length) plies = [Math.min(4, entry.moves.length - 2)];
  const ply = plies[Math.floor(Math.random() * plies.length)];
  state.game = new Chess();
  for (let i = 0; i < ply; i++) state.game.move(entry.moves[i]);
  const expected = state.game.move(entry.moves[ply]);
  const expectedUci = expected.from + expected.to + (expected.promotion || "");
  state.game.undo();
  const color = state.game.turn();
  state.quiz = { entry: entry, ply: ply, expectedUci: expectedUci, color: color, finished: false, message: "" };
  state.quizSide = wanted;
  state.view = "quiz";
  state.flipped = color === "b";
  state.selectedSquare = null;
  state.legalTargets = [];
  renderApp();
}
function clickSquare(square) {
  if (state.view === "quiz" && state.quiz && state.quiz.finished) return;
  const piece = state.game.get(square);
  if (state.selectedSquare && state.legalTargets.indexOf(square) !== -1) {
    let move = null;
    try {
      move = state.game.move({ from: state.selectedSquare, to: square, promotion: "q" });
    } catch (error) {
      move = null;
    }
    state.selectedSquare = null;
    state.legalTargets = [];
    if (!move) {
      renderApp();
      return;
    }
    if (state.view === "quiz" && state.quiz) {
      state.stats.attempts += 1;
      const actualUci = move.from + move.to + (move.promotion || "");
      if (actualUci === state.quiz.expectedUci) {
        state.quiz.finished = true;
        state.quiz.message = "Richtig. Genau dieser Zug setzt die gespeicherte Eröffnungslinie fort.";
        state.stats.correct += 1;
        state.stats.streak += 1;
        state.stats.bestStreak = Math.max(state.stats.bestStreak, state.stats.streak);
        persist();
      } else {
        state.game.undo();
        state.quiz.message = "Noch nicht. Die Stellung bleibt unverändert. Prüfe Entwicklung, Zentrum und mögliche Drohungen.";
        state.stats.streak = 0;
        persist();
      }
    } else {
      state.manualMode = true;
    }
    renderApp();
    return;
  }
  if (piece && piece.color === state.game.turn()) {
    state.selectedSquare = square;
    state.legalTargets = state.game.moves({ square: square, verbose: true }).map(function(move) { return move.to; });
  } else {
    state.selectedSquare = null;
    state.legalTargets = [];
  }
  renderApp();
}
function exportRepertoire() {
  if (!state.repertoire.length) {
    showToast("Dein Repertoire ist noch leer.");
    return;
  }
  const chunks = state.repertoire.map(function(item) {
    const game = new Chess();
    game.setHeader("Event", "Opening Lab Study");
    game.setHeader("Opening", item.name);
    game.setHeader("ECO", item.eco || "—");
    const tokens = validatedMoves(item.pgn);
    tokens.forEach(function(move) { game.move(move); });
    return game.pgn();
  });
  const blob = new Blob([chunks.join("\n\n")], { type: "application/x-chess-pgn;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "opening-lab-repertoire.pgn";
  anchor.click();
  URL.revokeObjectURL(url);
  showToast("PGN-Datei wurde exportiert.");
}
function importPgn() {
  const area = document.getElementById("pgnInput");
  const pgn = area ? area.value.trim() : "";
  if (!pgn) {
    showToast("Füge zuerst eine PGN-Zugfolge ein.");
    return;
  }
  try {
    const game = new Chess();
    game.loadPgn(pgn);
    const moves = game.history();
    if (!moves.length) throw new Error("Keine Züge gefunden");
    const headers = game.getHeaders();
    const name = headers.Opening || headers.Event || "Importierte Variante";
    saveEntry({ id: "import-" + Date.now(), name: name, eco: headers.ECO || "PGN", pgn: moves.map(function(move, i) { return (i % 2 === 0 ? (Math.floor(i / 2) + 1) + ". " : "") + move; }).join(" ") });
    area.value = "";
  } catch (error) {
    showToast("PGN konnte nicht gelesen werden. Prüfe das Format.");
  }
}
function getRepertoireGame(item) {
  const entry = state.openings.find(function(opening) { return opening.id === item.id; });
  return entry || makeEntry(item.eco || "PGN", item.name, item.pgn, item.id);
}

document.addEventListener("click", function(event) {
  const nav = event.target.closest("[data-view]");
  if (nav) {
    state.view = nav.dataset.view;
    state.quiz = null;
    renderApp();
    return;
  }
  const square = event.target.closest("[data-square]");
  if (square) {
    clickSquare(square.dataset.square);
    return;
  }
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  const index = Number(button.dataset.index);
  if (action === "open-opening") setOpening(state.openings[index]);
  else if (action === "library-add") saveEntry(state.openings[index]);
  else if (action === "add-to-repertoire") saveEntry(state.active);
  else if (action === "first-move") playTo(0);
  else if (action === "previous-move") playTo(state.currentPly - 1);
  else if (action === "next-move") playTo(state.currentPly + 1);
  else if (action === "last-move") playTo(state.active ? state.active.moves.length : 0);
  else if (action === "jump-move") playTo(Number(button.dataset.ply));
  else if (action === "reset-line") playTo(0);
  else if (action === "flip-board") { state.flipped = !state.flipped; renderApp(); }
  else if (action === "load-more") { state.listLimit += 80; renderApp(); }
  else if (action === "start-quiz") {
    const select = document.getElementById("quizSide");
    startQuiz(select ? select.value : "random");
  }
  else if (action === "new-quiz") startQuiz(state.quizSide);
  else if (action === "quit-quiz") { state.quiz = null; state.view = "quiz"; renderApp(); }
  else if (action === "remove-repertoire") {
    state.repertoire.splice(index, 1);
    persist();
    renderApp();
    showToast("Eröffnung aus dem Repertoire entfernt.");
  }
  else if (action === "open-repertoire-entry") {
    const entry = getRepertoireGame(state.repertoire[index]);
    if (entry) setOpening(entry);
    else showToast("Diese PGN-Linie konnte nicht geladen werden.");
  }
  else if (action === "export-repertoire") exportRepertoire();
  else if (action === "import-pgn") importPgn();
});
document.addEventListener("input", function(event) {
  if (event.target.id === "librarySearch") {
    state.search = event.target.value;
    state.listLimit = 80;
    const position = event.target.selectionStart;
    renderApp();
    const replacement = document.getElementById("librarySearch");
    if (replacement) { replacement.focus(); replacement.setSelectionRange(position, position); }
  } else if (event.target.id === "globalSearch") {
    state.search = event.target.value;
    if (state.view === "library") renderApp();
  }
});
document.addEventListener("change", function(event) {
  if (event.target.id === "ecoFilter") {
    state.eco = event.target.value;
    renderApp();
  }
});
document.getElementById("quickLibrary").addEventListener("click", function() {
  state.view = "library";
  renderApp();
  const field = document.getElementById("librarySearch");
  if (field && state.search) field.value = state.search;
});
document.getElementById("globalSearch").addEventListener("keydown", function(event) {
  if (event.key === "Enter") {
    state.search = event.target.value;
    state.view = "library";
    renderApp();
  }
});
loadOpeningData().catch(function(error) {
  state.openings = fallbackRows.map(function(row, index) { return makeEntry(row[0], row[1], row[2], "fallback-" + index); }).filter(Boolean);
  state.dataMode = "fallback";
  state.active = state.openings[0];
  updateDataStatus();
  renderApp();
  showToast("Die Online-Datenbank war nicht erreichbar. Die Offline-Auswahl ist geladen.");
});
