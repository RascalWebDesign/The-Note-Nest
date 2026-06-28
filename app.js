const LEGACY_STORAGE_KEY = "daybook-notes-v1";
const USERS_KEY = "note-nest-users-v1";
const SESSION_KEY = "note-nest-current-user-v1";
const NOTES_PREFIX = "note-nest-notes-v1:";

const state = {
  viewDate: startOfMonth(new Date()),
  selectedDate: startOfDay(new Date()),
  notes: [],
  currentUser: loadCurrentUser(),
  authMode: "signin",
};

const elements = {
  authScreen: document.querySelector("#authScreen"),
  authForm: document.querySelector("#authForm"),
  authName: document.querySelector("#authName"),
  authNameLabel: document.querySelector("#authNameLabel"),
  authEmail: document.querySelector("#authEmail"),
  authPassword: document.querySelector("#authPassword"),
  authSubmit: document.querySelector("#authSubmit"),
  authMessage: document.querySelector("#authMessage"),
  showSignIn: document.querySelector("#showSignIn"),
  showSignUp: document.querySelector("#showSignUp"),
  appShell: document.querySelector(".app-shell"),
  fab: document.querySelector("#fab"),
  accountEmail: document.querySelector("#accountEmail"),
  signOutButton: document.querySelector("#signOutButton"),
  monthTitle: document.querySelector("#monthTitle"),
  calendarGrid: document.querySelector("#calendarGrid"),
  selectedDayNumber: document.querySelector("#selectedDayNumber"),
  selectedWeekday: document.querySelector("#selectedWeekday"),
  selectedMonthYear: document.querySelector("#selectedMonthYear"),
  noteCount: document.querySelector("#noteCount"),
  notesList: document.querySelector("#notesList"),
  noteDialog: document.querySelector("#noteDialog"),
  noteForm: document.querySelector("#noteForm"),
  noteId: document.querySelector("#noteId"),
  noteTitle: document.querySelector("#noteTitle"),
  noteBody: document.querySelector("#noteBody"),
  dayViewDialog: document.querySelector("#dayViewDialog"),
  dayViewDate: document.querySelector("#dayViewDate"),
  dayViewNotes: document.querySelector("#dayViewNotes"),
  dialogKicker: document.querySelector("#dialogKicker"),
  dialogDate: document.querySelector("#dialogDate"),
  deleteNote: document.querySelector("#deleteNote"),
  toast: document.querySelector("#toast"),
};

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

function notesKeyForEmail(email) {
  return `${NOTES_PREFIX}${normalizeEmail(email)}`;
}

function loadUsers() {
  try {
    const stored = JSON.parse(localStorage.getItem(USERS_KEY));
    return stored && typeof stored === "object" ? stored : {};
  } catch {
    return {};
  }
}

function saveUsers(users) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function loadCurrentUser() {
  try {
    const user = JSON.parse(localStorage.getItem(SESSION_KEY));
    return user?.email ? user : null;
  } catch {
    return null;
  }
}

function saveCurrentUser(user) {
  if (user) localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  else localStorage.removeItem(SESSION_KEY);
}

function loadNotes() {
  const key = state.currentUser ? notesKeyForEmail(state.currentUser.email) : LEGACY_STORAGE_KEY;
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

function saveNotes() {
  if (!state.currentUser) return;
  localStorage.setItem(notesKeyForEmail(state.currentUser.email), JSON.stringify(state.notes));
}

function renderAuth() {
  const isSignedIn = Boolean(state.currentUser);
  elements.authScreen.classList.toggle("hidden", isSignedIn);
  elements.appShell.classList.toggle("locked", !isSignedIn);
  elements.fab.classList.toggle("locked", !isSignedIn);
  elements.accountEmail.textContent = state.currentUser?.email || "";
}

function setAuthMode(mode) {
  state.authMode = mode;
  const isSignUp = mode === "signup";
  elements.showSignIn.classList.toggle("active", !isSignUp);
  elements.showSignUp.classList.toggle("active", isSignUp);
  elements.authName.hidden = !isSignUp;
  elements.authNameLabel.hidden = !isSignUp;
  elements.authPassword.autocomplete = isSignUp ? "new-password" : "current-password";
  elements.authSubmit.textContent = isSignUp ? "Sign up" : "Sign in";
  elements.authMessage.textContent = "";
}

function signInUser(user) {
  state.currentUser = { email: user.email, name: user.name || "" };
  state.notes = loadNotes();
  saveCurrentUser(state.currentUser);
  renderAuth();
  render();
  showToast(`Signed in as ${state.currentUser.email}`);
}

function submitAuth(event) {
  event.preventDefault();
  const users = loadUsers();
  const email = normalizeEmail(elements.authEmail.value);
  const password = elements.authPassword.value;
  const name = elements.authName.value.trim();

  if (!email || !password) return;

  if (state.authMode === "signup") {
    if (users[email]) {
      elements.authMessage.textContent = "That email already has an account. Try signing in.";
      return;
    }

    users[email] = {
      email,
      name,
      password,
      createdAt: new Date().toISOString(),
    };
    saveUsers(users);
    localStorage.setItem(notesKeyForEmail(email), JSON.stringify([]));
    signInUser(users[email]);
    return;
  }

  if (!users[email] || users[email].password !== password) {
    elements.authMessage.textContent = "Email or password does not match.";
    return;
  }

  signInUser(users[email]);
}

function signOut() {
  state.currentUser = null;
  state.notes = [];
  saveCurrentUser(null);
  if (elements.noteDialog.open) closeEditor();
  if (elements.dayViewDialog.open) closeDayView();
  elements.authPassword.value = "";
  renderAuth();
  setAuthMode("signin");
  showToast("Signed out");
}

function notesForDate(date) {
  return state.notes
    .filter((note) => note.date === dateKey(date))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function render() {
  renderCalendar();
  renderSelectedDate();
  renderNotes();
}

function renderCalendar() {
  elements.monthTitle.textContent = state.viewDate.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  elements.calendarGrid.innerHTML = "";

  const firstDay = new Date(state.viewDate.getFullYear(), state.viewDate.getMonth(), 1);
  const gridStart = new Date(firstDay);
  gridStart.setDate(firstDay.getDate() - firstDay.getDay());

  for (let index = 0; index < 42; index += 1) {
    const cellDate = new Date(gridStart);
    cellDate.setDate(gridStart.getDate() + index);
    const dayNotes = notesForDate(cellDate);
    const isOutside = cellDate.getMonth() !== state.viewDate.getMonth();
    const isToday = dateKey(cellDate) === dateKey(new Date());
    const isSelected = dateKey(cellDate) === dateKey(state.selectedDate);

    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = ["day-cell", isOutside && "outside", isToday && "today", isSelected && "selected"].filter(Boolean).join(" ");
    cell.setAttribute("role", "gridcell");
    cell.setAttribute("aria-label", `${cellDate.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}, ${dayNotes.length} ${dayNotes.length === 1 ? "note" : "notes"}`);
    cell.dataset.date = dateKey(cellDate);

    const number = document.createElement("span");
    number.className = "day-number";
    number.textContent = cellDate.getDate();
    cell.append(number);

    dayNotes.slice(0, 2).forEach((note) => {
      const notePill = document.createElement("span");
      notePill.className = `calendar-note ${note.color}`;
      notePill.textContent = note.title;
      cell.append(notePill);
    });

    if (dayNotes.length > 2) {
      const more = document.createElement("span");
      more.className = "more-notes";
      more.textContent = `+${dayNotes.length - 2} more`;
      cell.append(more);
    }

    cell.addEventListener("click", () => {
      selectDate(cellDate);
      openDayView();
    });
    elements.calendarGrid.append(cell);
  }
}

function renderSelectedDate() {
  elements.selectedDayNumber.textContent = state.selectedDate.getDate();
  elements.selectedWeekday.textContent = state.selectedDate.toLocaleDateString(undefined, { weekday: "long" });
  elements.selectedMonthYear.textContent = state.selectedDate.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

function renderNotes() {
  const dayNotes = notesForDate(state.selectedDate);
  elements.noteCount.textContent = dayNotes.length;
  elements.notesList.innerHTML = "";

  if (!dayNotes.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v16H5zM8 8h8M8 12h6" /></svg><p>No notes here yet.<br />Add one to remember this day.</p>`;
    elements.notesList.append(empty);
    return;
  }

  dayNotes.forEach((note) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = `note-card ${note.color}`;
    card.innerHTML = `<span class="note-card-title"></span><span class="note-card-preview"></span>`;
    card.querySelector(".note-card-title").textContent = note.title;
    card.querySelector(".note-card-preview").textContent = notePlainText(note) || "No extra details";
    card.addEventListener("click", () => openEditor(note));
    elements.notesList.append(card);
  });
}

function selectDate(date) {
  state.selectedDate = startOfDay(date);
  if (date.getMonth() !== state.viewDate.getMonth() || date.getFullYear() !== state.viewDate.getFullYear()) {
    state.viewDate = startOfMonth(date);
  }
  render();
}

function renderDayView() {
  const dayNotes = notesForDate(state.selectedDate);
  elements.dayViewDate.textContent = state.selectedDate.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  elements.dayViewNotes.innerHTML = "";

  if (!dayNotes.length) {
    const empty = document.createElement("div");
    empty.className = "day-view-empty";
    empty.innerHTML = "<h3>No notes for this day</h3><p>Add one whenever you are ready.</p>";
    elements.dayViewNotes.append(empty);
    return;
  }

  dayNotes.forEach((note) => {
    const article = document.createElement("article");
    article.className = `day-view-note ${note.color}`;

    const top = document.createElement("div");
    top.className = "day-view-note-top";
    const title = document.createElement("h3");
    title.textContent = note.title;
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "day-view-edit";
    edit.textContent = "Edit";
    edit.addEventListener("click", () => {
      closeDayView();
      openEditor(note);
    });
    top.append(title, edit);

    const body = document.createElement("div");
    body.className = "day-view-note-body";
    if (note.richText) body.innerHTML = note.body || "";
    else body.textContent = note.body || "No extra details";
    article.append(top, body);
    elements.dayViewNotes.append(article);
  });
}

function openDayView() {
  if (!state.currentUser) return;
  renderDayView();
  elements.dayViewDialog.showModal();
}

function closeDayView() {
  elements.dayViewDialog.close();
}

function openEditor(note = null) {
  if (!state.currentUser) return;
  elements.noteForm.reset();
  document.querySelectorAll(".format-button").forEach((button) => button.classList.remove("active"));
  elements.noteId.value = note?.id || "";
  elements.noteTitle.value = note?.title || "";
  elements.noteBody.innerHTML = "";
  if (note?.body) {
    if (note.richText) elements.noteBody.innerHTML = note.body;
    else elements.noteBody.textContent = note.body;
  }
  elements.dialogKicker.textContent = note ? "Edit note" : "New note";
  elements.dialogDate.textContent = state.selectedDate.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  elements.deleteNote.classList.toggle("visible", Boolean(note));
  document.querySelector(`input[name="color"][value="${note?.color || "white"}"]`).checked = true;
  elements.noteDialog.showModal();
  setTimeout(() => elements.noteTitle.focus(), 30);
}

function closeEditor() {
  elements.noteDialog.close();
}

function notePlainText(note) {
  if (!note?.body) return "";
  if (!note.richText) return note.body;
  const container = document.createElement("div");
  container.innerHTML = note.body;
  return container.textContent.trim();
}

function submitNote(event) {
  event.preventDefault();
  const title = elements.noteTitle.value.trim();
  if (!title) return;

  const id = elements.noteId.value;
  const now = new Date().toISOString();
  const note = {
    id: id || (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`),
    date: dateKey(state.selectedDate),
    title,
    body: elements.noteBody.innerHTML.trim(),
    richText: true,
    color: new FormData(elements.noteForm).get("color"),
    updatedAt: now,
    createdAt: now,
  };

  if (id) {
    const existingIndex = state.notes.findIndex((item) => item.id === id);
    if (existingIndex >= 0) {
      note.createdAt = state.notes[existingIndex].createdAt;
      state.notes.splice(existingIndex, 1, note);
    }
  } else {
    state.notes.push(note);
  }

  saveNotes();
  closeEditor();
  render();
  showToast(id ? "Note updated" : "Note saved to this day");
}

function deleteCurrentNote() {
  const id = elements.noteId.value;
  if (!id) return;
  state.notes = state.notes.filter((note) => note.id !== id);
  saveNotes();
  closeEditor();
  render();
  showToast("Note deleted");
}

let toastTimer;
function showToast(message) {
  clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  toastTimer = setTimeout(() => elements.toast.classList.remove("show"), 2200);
}

function goToToday() {
  const today = startOfDay(new Date());
  state.viewDate = startOfMonth(today);
  state.selectedDate = today;
  render();
}

document.querySelector("#prevMonth").addEventListener("click", () => {
  state.viewDate = new Date(state.viewDate.getFullYear(), state.viewDate.getMonth() - 1, 1);
  renderCalendar();
});

document.querySelector("#nextMonth").addEventListener("click", () => {
  state.viewDate = new Date(state.viewDate.getFullYear(), state.viewDate.getMonth() + 1, 1);
  renderCalendar();
});

document.querySelector("#todayButton").addEventListener("click", goToToday);
document.querySelector("#brandButton").addEventListener("click", goToToday);
["#fab", "#mobileAddButton"].forEach((selector) => document.querySelector(selector).addEventListener("click", () => openEditor()));
document.querySelector("#closeDialog").addEventListener("click", closeEditor);
document.querySelector("#cancelNote").addEventListener("click", closeEditor);
elements.deleteNote.addEventListener("click", deleteCurrentNote);
elements.noteForm.addEventListener("submit", submitNote);
document.querySelectorAll(".format-button").forEach((button) => {
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", () => {
    elements.noteBody.focus();
    document.execCommand(button.dataset.command, false, null);
    button.classList.toggle("active", document.queryCommandState(button.dataset.command));
  });
});
elements.noteBody.addEventListener("paste", (event) => {
  event.preventDefault();
  const plainText = event.clipboardData.getData("text/plain");
  document.execCommand("insertText", false, plainText);
});
elements.noteDialog.addEventListener("click", (event) => {
  if (event.target === elements.noteDialog) closeEditor();
});
document.querySelector("#closeDayView").addEventListener("click", closeDayView);
document.querySelector("#dayViewAddNote").addEventListener("click", () => {
  closeDayView();
  openEditor();
});

document.addEventListener("keydown", (event) => {
  const isTyping = ["INPUT", "TEXTAREA"].includes(document.activeElement.tagName);
  if (state.currentUser && event.key.toLowerCase() === "n" && !isTyping && !elements.noteDialog.open) openEditor();
});

elements.authForm.addEventListener("submit", submitAuth);
elements.showSignIn.addEventListener("click", () => setAuthMode("signin"));
elements.showSignUp.addEventListener("click", () => setAuthMode("signup"));
elements.signOutButton.addEventListener("click", signOut);

setAuthMode("signin");
if (state.currentUser) {
  state.notes = loadNotes();
}
renderAuth();
if (state.currentUser) {
  render();
}
