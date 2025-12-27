/* -------------------- FIREBASE IMPORTS -------------------- */

import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  signInAnonymously,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  getFirestore,
  collection,
  addDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  getDocs,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  getDoc
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

/* -------------------- YOUR FIREBASE CONFIG -------------------- */

const firebaseConfig = {
  apiKey: "AIzaSyDTdanPUCuZy8NCxnqr7rWUYnl8ZpYGRyE",
  authDomain: "expense-tracker-f7d05.firebaseapp.com",
  projectId: "expense-tracker-f7d05",
  storageBucket: "expense-tracker-f7d05.firebasestorage.app",
  messagingSenderId: "139325271528",
  appId: "1:139325271528:web:064f4c7942fe5643e8c85d",
  measurementId: "G-XKW5NPDD3G"
};

/* -------------------- INITIALIZE FIREBASE -------------------- */

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

/* -------------------- DOM ELEMENTS -------------------- */

const authPanel = document.getElementById("auth-panel");
const appContainer = document.getElementById("app");
const userInfo = document.getElementById("user-info");
const userNameEl = document.getElementById("user-name");

const authEmail = document.getElementById("auth-email");
const authPassword = document.getElementById("auth-password");
const authName = document.getElementById("auth-name");

const btnSignup = document.getElementById("btn-signup");
const btnLogin = document.getElementById("btn-login");
const btnGoogle = document.getElementById("btn-google"); // new Google button
const btnLogout = document.getElementById("btn-logout");
const guestLink = document.getElementById("guest-link");

const nameInput = document.getElementById("name");
const amountInput = document.getElementById("amount");
const categoryInput = document.getElementById("category");
const dateInput = document.getElementById("date");
const addBtn = document.getElementById("add");

const listEl = document.getElementById("list");
const totalEl = document.getElementById("total");

const downloadBtn = document.getElementById("downloadCSV");

const filterCategory = document.getElementById("filterCategory");
const filterDate = document.getElementById("filterDate");

const btnApply = document.getElementById("btn-apply");
const btnReset = document.getElementById("btn-reset");

const prefsPanel = document.getElementById("prefs-panel"); // new prefs panel
const currencySelect = document.getElementById("pref-currency");
const categoryColorsContainer = document.getElementById("category-colors");
const savePrefsBtn = document.getElementById("save-prefs");

const monthlyReportContainer = document.getElementById("monthly-report"); // new monthly report area
const monthlyCanvas = document.getElementById("monthlyChart");

let currentUser = null;
let unsubscribeSnapshot = null;

let pieChart = null;
let barChart = null;
let monthlyChart = null;

/* -------------------- Local defaults & state -------------------- */

let userPrefs = {
  theme: 'light',
  currencySymbol: '₹',
  categoryColors: {
    Food: '#2ecc71',
    Travel: '#8e44ad',
    Shopping: '#ff7f50',
    Other: '#95a5a6'
  }
};

/* --------------------------------------------------------
   AUTH SYSTEM
--------------------------------------------------------- */

// SIGN UP
btnSignup.addEventListener("click", async () => {
  const email = authEmail.value.trim();
  const password = authPassword.value.trim();

  if (!email || !password) return alert("Please enter email and password.");

  try {
    await createUserWithEmailAndPassword(auth, email, password);
    alert("Account created successfully!");
  } catch (err) {
    alert(err.message);
  }
});

// LOGIN
btnLogin.addEventListener("click", async () => {
  const email = authEmail.value.trim();
  const password = authPassword.value.trim();

  if (!email || !password) return alert("Please enter email and password.");

  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    alert(err.message);
  }
});

// GOOGLE SIGN-IN
btnGoogle && btnGoogle.addEventListener("click", async () => {
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (err) {
    alert(err.message);
  }
});

// GUEST LOGIN
guestLink.addEventListener("click", async (e) => {
  e.preventDefault();
  await signInAnonymously(auth);
});

// LOGOUT
btnLogout.addEventListener("click", async () => {
  await signOut(auth);
});

/* --------------------------------------------------------
   AUTH STATE LISTENER
--------------------------------------------------------- */

onAuthStateChanged(auth, async (user) => {
  if (user) {
    currentUser = user;
    await loadUserPrefs();      // load preferences from Firestore early
    applyTheme();               // apply theme from prefs
    showApp();
    listenToUserExpenses();
  } else {
    currentUser = null;
    showAuthPanel();
    if (unsubscribeSnapshot) unsubscribeSnapshot();
  }
});

/* --------------------------------------------------------
   UI CONTROL
--------------------------------------------------------- */

function showAuthPanel() {
  authPanel.style.display = "flex";
  appContainer.style.display = "none";
  userInfo.style.display = "none";
}

function showApp() {
  authPanel.style.display = "none";
  appContainer.style.display = "block";
  userInfo.style.display = "flex";
  userNameEl.textContent = currentUser.isAnonymous ? "Guest" : (currentUser.displayName || currentUser.email);
  populatePrefsUI();
}

/* --------------------------------------------------------
   PREFERENCES: Save/Load to Firestore (users collection)
--------------------------------------------------------- */

async function saveUserPrefs() {
  if (!currentUser) return;
  const prefsRef = doc(db, "users", currentUser.uid);
  try {
    await setDoc(prefsRef, userPrefs, { merge: true });
    alert("Preferences saved.");
  } catch (err) {
    console.error("Failed saving prefs", err);
    alert("Could not save preferences.");
  }
}

async function loadUserPrefs() {
  if (!currentUser) return;
  const prefsRef = doc(db, "users", currentUser.uid);
  try {
    const snap = await getDoc(prefsRef);
    if (snap.exists()) {
      const data = snap.data();
      // merge defaults with server values
      userPrefs = { ...userPrefs, ...data };
    } else {
      // Save default prefs for the new user
      await setDoc(prefsRef, userPrefs);
    }
  } catch (err) {
    console.error("Failed loading prefs", err);
  }
}

/* populate preferences UI fields */
function populatePrefsUI() {
  if (!prefsPanel) return;
  currencySelect.value = userPrefs.currencySymbol || '₹';
  // populate category colors editor
  categoryColorsContainer.innerHTML = '';
  for (const [cat, color] of Object.entries(userPrefs.categoryColors)) {
    const row = document.createElement('div');
    row.className = 'cat-row';
    row.innerHTML = `
      <input class="cat-name" value="${cat}" />
      <input type="color" class="cat-color" value="${color}" />
      <button class="cat-remove">Remove</button>
    `;
    categoryColorsContainer.appendChild(row);
  }
}

/* handle save prefs click (UI button) */
savePrefsBtn && savePrefsBtn.addEventListener('click', () => {
  // collect category colors
  const rows = categoryColorsContainer.querySelectorAll('.cat-row');
  const map = {};
  rows.forEach(r => {
    const name = r.querySelector('.cat-name').value.trim() || 'Other';
    const color = r.querySelector('.cat-color').value;
    map[name] = color;
  });
  userPrefs.categoryColors = map;
  userPrefs.currencySymbol = currencySelect.value || '₹';
  // theme toggled via body class - keep it in prefs
  userPrefs.theme = document.body.classList.contains('dark') ? 'dark' : 'light';
  saveUserPrefs();
  // refresh display colors
  listenToUserExpenses(); // quick refresh
});

/* helper: add new category row in prefs */
function addCategoryRow(name = '', color = '#95a5a6') {
  if (!categoryColorsContainer) return;
  const row = document.createElement('div');
  row.className = 'cat-row';
  row.innerHTML = `
    <input class="cat-name" value="${name}" />
    <input type="color" class="cat-color" value="${color}" />
    <button class="cat-remove">Remove</button>
  `;
  categoryColorsContainer.appendChild(row);
  row.querySelector('.cat-remove').addEventListener('click', () => row.remove());
}

/* --------------------------------------------------------
   FIRESTORE REALTIME LISTENER (ORDER BY createdAt)
--------------------------------------------------------- */

function listenToUserExpenses() {
  if (!currentUser) return;
  if (unsubscribeSnapshot) unsubscribeSnapshot();

  const expensesRef = collection(db, "expenses");
  const q = query(expensesRef, where("userId", "==", currentUser.uid), orderBy("createdAt", "desc"));

  unsubscribeSnapshot = onSnapshot(q, (snapshot) => {
    let arr = [];
    snapshot.forEach(docSnap => arr.push({ id: docSnap.id, ...docSnap.data() }));
    render(arr);
    loadCategories(arr);
    renderMonthlyReport(arr);
  });
}

/* --------------------------------------------------------
   ADD EXPENSE (uses serverTimestamp)
--------------------------------------------------------- */

addBtn.addEventListener("click", async () => {
  const name = nameInput.value.trim();
  const amount = amountInput.value.trim();
  const category = categoryInput.value.trim() || "Other";
  const date = dateInput.value;

  if (!name || !amount || !date) {
    alert("Please fill all fields");
    return;
  }

  try {
    await addDoc(collection(db, "expenses"), {
      name,
      amount: Number(amount),
      category,
      date, // user visible date
      createdAt: serverTimestamp(),
      userId: currentUser.uid
    });

    resetInputs();
    // small UX: animate scroll / feedback handled by onSnapshot which will include this item
  } catch (err) {
    console.error("Add error", err);
    alert("Error adding expense");
  }
});

function resetInputs() {
  nameInput.value = "";
  amountInput.value = "";
  categoryInput.value = "";
  dateInput.value = "";
}

/* --------------------------------------------------------
   DELETE EXPENSE
--------------------------------------------------------- */

window.removeItem = async function (id) {
  try {
    await deleteDoc(doc(db, "expenses", id));
  } catch (err) {
    alert("Delete failed");
  }
};

/* --------------------------------------------------------
   RENDER LIST + ANIMATIONS + CATEGORY COLORS
--------------------------------------------------------- */

function render(arr) {
  listEl.innerHTML = "";
  let sum = 0;

  arr.forEach(item => {
    sum += Number(item.amount || 0);
    const color = getCategoryColor(item.category);

    // build item element
    const el = document.createElement('div');
    el.className = 'item enter'; // 'enter' triggers CSS animation
    el.innerHTML = `
      <div class="left">
        <span class="cat-badge" style="background:${color}"></span>
        <div class="meta">
          <b>${escapeHtml(item.name)}</b><br>
          <small>${escapeHtml(item.category)} • ${escapeHtml(item.date)}</small>
        </div>
      </div>
      <div class="right">
        <div class="amount">${userPrefs.currencySymbol || '₹'}${item.amount}</div>
        <button class="delete-btn" onclick="removeItem('${item.id}')">Delete</button>
      </div>
    `;
    listEl.appendChild(el);
    // slight stagger animation
    el.style.animationDelay = `${Math.min(0.12 * listEl.children.length, 0.6)}s`;
  });

  totalEl.textContent = `${userPrefs.currencySymbol || '₹'}${sum}`;

  renderCharts(arr);
}

/* --------------------------------------------------------
   CHARTS (pie + bar)
--------------------------------------------------------- */

function renderCharts(arr) {
  const categories = {};

  arr.forEach(item => {
    categories[item.category] = (categories[item.category] || 0) + Number(item.amount || 0);
  });

  const labels = Object.keys(categories);
  const values = Object.values(categories);

  const colors = labels.map(l => getCategoryColor(l));

  // PIE CHART
  if (pieChart) pieChart.destroy();
  pieChart = new Chart(document.getElementById("pieChart"), {
    type: "pie",
    data: { labels, datasets: [{ data: values, backgroundColor: colors }] }
  });

  // BAR CHART
  if (barChart) barChart.destroy();
  barChart = new Chart(document.getElementById("barChart"), {
    type: "bar",
    data: { labels, datasets: [{ label: "Amount", data: values, backgroundColor: colors }] }
  });
}

/* --------------------------------------------------------
   FILTERS
--------------------------------------------------------- */

btnApply.addEventListener("click", async () => {
  const cat = filterCategory.value;
  const dt = filterDate.value;

  // query ordered by createdAt
  const q = query(
    collection(db, "expenses"),
    where("userId", "==", currentUser.uid),
    orderBy("createdAt", "desc")
  );

  const snap = await getDocs(q);

  let arr = [];
  snap.forEach(d => arr.push({ id: d.id, ...d.data() }));

  const filtered = arr.filter(item =>
    (cat === "All" || item.category === cat) &&
    (!dt || item.date === dt)
  );

  render(filtered);
});

btnReset.addEventListener("click", () => {
  filterCategory.value = "All";
  filterDate.value = "";
  listenToUserExpenses();
});

function loadCategories(arr) {
  const categories = new Set(arr.map(x => x.category || 'Other'));

  filterCategory.innerHTML = `<option value="All">All</option>`;
  categories.forEach(c => filterCategory.innerHTML += `<option value="${c}">${c}</option>`);

  // ensure userPrefs category colors include these keys
  categories.forEach(c => {
    if (!userPrefs.categoryColors[c]) {
      userPrefs.categoryColors[c] = '#'+Math.floor(Math.random()*16777215).toString(16);
    }
  });
}

/* --------------------------------------------------------
   CSV EXPORT
--------------------------------------------------------- */

downloadBtn.addEventListener("click", async () => {
  const q = query(collection(db, "expenses"), where("userId", "==", currentUser.uid), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);

  let csv = "Name,Amount,Category,Date\n";

  snap.forEach(d => {
    const it = d.data();
    csv += `${escapeCsv(it.name)},${it.amount},"${escapeCsv(it.category)}",${it.date}\n`;
  });

  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = "expenses.csv";
  a.click();
});

/* --------------------------------------------------------
   MONTHLY REPORT (summaries + chart)
--------------------------------------------------------- */

function renderMonthlyReport(arr) {
  if (!monthlyReportContainer) return;

  // build map year-month => total
  const monthly = {}; // "2025-07" => sum
  arr.forEach(it => {
    const d = it.date || '';
    // try to parse YYYY-MM-DD or DD/MM/YYYY
    let ymd = parseDateToISOYearMonth(d);
    if (!ymd) {
      // fallback to createdAt if exists
      if (it.createdAt && it.createdAt.seconds) {
        const dt = new Date(it.createdAt.seconds * 1000);
        ymd = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}`;
      }
    }
    if (!ymd) return;
    monthly[ymd] = (monthly[ymd] || 0) + Number(it.amount || 0);
  });

  // sort keys ascending
  const keys = Object.keys(monthly).sort();
  const values = keys.map(k => monthly[k]);

  // render small summary
  monthlyReportContainer.innerHTML = `
    <h3>Monthly Summary</h3>
    <canvas id="monthlyChart"></canvas>
  `;

  // create chart
  if (monthlyChart) monthlyChart.destroy();
  const ctx = document.getElementById("monthlyChart").getContext("2d");
  monthlyChart = new Chart(ctx, {
    type: "line",
    data: {
      labels: keys,
      datasets: [{ label: "Total", data: values, fill: true, backgroundColor: 'rgba(54,162,235,0.15)', borderColor: '#36a2eb' }]
    },
    options: { responsive: true }
  });
}

/* --------------------------------------------------------
   HELPERS
--------------------------------------------------------- */

function parseDateToISOYearMonth(s) {
  if (!s) return null;
  // if format YYYY-MM-DD
  const m1 = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m1) return `${m1[1]}-${m1[2]}`;
  // if format DD/MM/YYYY
  const m2 = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m2) return `${m2[3]}-${m2[2]}`;
  return null;
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (m) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
}
function escapeCsv(s) {
  return String(s || '').replace(/"/g, '""');
}

function getCategoryColor(category) {
  if (!category) return userPrefs.categoryColors['Other'] || '#95a5a6';
  return userPrefs.categoryColors[category] || (userPrefs.categoryColors[category] = '#'+Math.floor(Math.random()*16777215).toString(16));
}

/* --------------------------------------------------------
   THEME SYNC
--------------------------------------------------------- */

window.toggleTheme = function () {
  document.body.classList.toggle("dark");
  userPrefs.theme = document.body.classList.contains('dark') ? 'dark' : 'light';
  // save preference immediately
  saveUserPrefs();
};

function applyTheme() {
  if (userPrefs.theme === 'dark') document.body.classList.add('dark');
  else document.body.classList.remove('dark');
}

/* --------------------------------------------------------
   INIT small handlers for prefs panel
--------------------------------------------------------- */

if (document.getElementById('add-cat-row')) {
  document.getElementById('add-cat-row').addEventListener('click', () => addCategoryRow('', '#95a5a6'));
}

/* --------------------------------------------------------
   UTIL: small startup to ensure prefs UI available
--------------------------------------------------------- */

document.addEventListener('DOMContentLoaded', () => {
  // ensure default rows exist if empty
  if (categoryColorsContainer && categoryColorsContainer.children.length === 0) {
    for (const [k,v] of Object.entries(userPrefs.categoryColors)) addCategoryRow(k,v);
  }
});

/* -------------------- End of file -------------------- */
