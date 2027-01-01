
const API_URL = "/api/expenses";
const AUTH_URL = "/api/users";

let authToken = sessionStorage.getItem("expenseToken");
let currentUser = null;
let resetToken = null;
let reminderRefreshTimer = null;
let summaryValues = { balance: 0, income: 0, expense: 0 };
let safeSpendValue = 0;
let pendingSummaryKey = null;
let summaryAmountsRevealed = false;
let summaryRevealTimer = null;

// DOM ELEMENTS
const authSection = document.getElementById("authSection");
const dashboardSection = document.getElementById("dashboardSection");

const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const forgotPasswordForm = document.getElementById("forgotPasswordForm");
const resetPasswordForm = document.getElementById("resetPasswordForm");

const authTitle = document.getElementById("authTitle");
const authSubtitle = document.getElementById("authSubtitle");
const authMessage = document.getElementById("authMessage");
const authToggle = document.getElementById("authToggle");
const authToggleText = document.getElementById("authToggleText");
const authToggleBtn = document.getElementById("authToggleBtn");

const forgotPasswordBtn = document.getElementById("forgotPasswordBtn");
const backToLoginBtn = document.getElementById("backToLoginBtn");
const loggedInUser = document.getElementById("loggedInUser");

const logoutBtn = document.getElementById("logoutBtn");
const settingsMenuWrap = document.getElementById("settingsMenuWrap");
const settingsMenuBtn = document.getElementById("settingsMenuBtn");
const settingsMenu = document.getElementById("settingsMenu");
const themeOptions = document.querySelectorAll("[data-theme-choice]");

// THEME + SETTINGS MENU
function applyTheme(theme) {
    const selectedTheme = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = selectedTheme;
    try { localStorage.setItem("expenseTheme", selectedTheme); } catch (error) {}
    themeOptions.forEach(option => {
        const selected = option.dataset.themeChoice === selectedTheme;
        option.classList.toggle("active", selected);
        option.setAttribute("aria-pressed", String(selected));
        const check = option.querySelector(".theme-check");
        if (check) check.textContent = selected ? "✓" : "";
    });
}
let savedTheme = "light";
try { savedTheme = localStorage.getItem("expenseTheme") || "light"; } catch (error) {}
applyTheme(savedTheme);

function closeSettingsMenu() {
    if (!settingsMenu || !settingsMenuBtn) return;
    settingsMenu.hidden = true;
    settingsMenuBtn.setAttribute("aria-expanded", "false");
}
settingsMenuBtn?.addEventListener("click", () => {
    settingsMenu.hidden = !settingsMenu.hidden;
    settingsMenuBtn.setAttribute("aria-expanded", String(!settingsMenu.hidden));
});
themeOptions.forEach(option => option.addEventListener("click", () => {
    applyTheme(option.dataset.themeChoice);
    closeSettingsMenu();
}));
document.addEventListener("click", event => {
    if (settingsMenuWrap && !settingsMenuWrap.contains(event.target)) closeSettingsMenu();
});
document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeSettingsMenu();
        closeAccountModal();
    }
});

// Keep up to three authenticated accounts in this browser tab. Passwords are never stored.
const ACCOUNT_STORE_KEY = "expenseSavedAccounts";
let savedAccounts = [];
try { savedAccounts = JSON.parse(sessionStorage.getItem(ACCOUNT_STORE_KEY) || "[]"); } catch (error) { savedAccounts = []; }
const accountModal = document.getElementById("accountModal");
const addAccountForm = document.getElementById("addAccountForm");
const accountList = document.getElementById("accountList");
const accountModalTitle = document.getElementById("accountModalTitle");
const accountModalDescription = document.getElementById("accountModalDescription");
const accountModalMessage = document.getElementById("accountModalMessage");
const addAccountBtn = document.getElementById("addAccountBtn");
const switchAccountBtn = document.getElementById("switchAccountBtn");
const manageAccountsBtn = document.getElementById("manageAccountsBtn");

function saveAccounts() {
    try { sessionStorage.setItem(ACCOUNT_STORE_KEY, JSON.stringify(savedAccounts.slice(0, 3))); } catch (error) {}
}
function syncCurrentAccount() {
    if (!authToken || !currentUser) return;
    savedAccounts = savedAccounts.filter(account => account.email !== currentUser.email);
    savedAccounts.unshift({ id: currentUser.id, name: currentUser.name, email: currentUser.email, token: authToken });
    savedAccounts = savedAccounts.slice(0, 3);
    saveAccounts();
}
function closeAccountModal() {
    if (accountModal) accountModal.hidden = true;
    if (addAccountForm) addAccountForm.hidden = false;
    if (accountList) accountList.hidden = true;
    if (accountModalMessage) accountModalMessage.textContent = "";
}
function showAccountModal(mode) {
    closeSettingsMenu();
    if (!accountModal) return;
    accountModal.hidden = false;
    addAccountForm.hidden = mode !== "add";
    accountList.hidden = mode === "add";
    accountModalTitle.textContent = mode === "add" ? "Add another account" : (mode === "switch" ? "Switch account" : "Manage accounts");
    accountModalDescription.textContent = mode === "add" ? "Sign in to add an account. Maximum 3 accounts on this device." : "Choose an account or remove one from this device.";
    if (mode !== "add") renderAccountList(mode);
}
function renderAccountList(mode) {
    accountList.replaceChildren();
    if (!savedAccounts.length) {
        accountList.textContent = "No saved accounts yet.";
        return;
    }
    savedAccounts.forEach(account => {
        const row = document.createElement("div");
        row.className = "saved-account-row";
        const info = document.createElement("div");
        info.className = "saved-account-info";
        const name = document.createElement("strong");
        name.textContent = account.name || account.email;
        const email = document.createElement("span");
        email.textContent = account.email;
        info.append(name, email);
        row.appendChild(info);
        if (account.email === currentUser?.email) {
            const active = document.createElement("span");
            active.className = "saved-account-active";
            active.textContent = "Current";
            row.appendChild(active);
        } else if (mode === "switch") {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "saved-account-button";
            button.textContent = "Switch";
            button.addEventListener("click", () => switchToSavedAccount(account));
            row.appendChild(button);
        }
        if (mode === "manage") {
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "saved-account-remove";
            remove.textContent = "Remove";
            remove.addEventListener("click", () => {
                if (!confirm("Remove this account from this device? The account and its data will not be deleted.")) return;
                savedAccounts = savedAccounts.filter(item => item.email !== account.email);
                saveAccounts();
                renderAccountList(mode);
            });
            row.appendChild(remove);
        }
        accountList.appendChild(row);
    });
}
async function switchToSavedAccount(account) {
    accountModalMessage.textContent = "Switching account...";
    const previousToken = authToken;
    authToken = account.token;
    try {
        const result = await apiRequest(`${AUTH_URL}/me`, { skipAuthExpiryLogout: true });
        currentUser = result.user;
        authToken = account.token;
        sessionStorage.setItem("expenseToken", authToken);
        syncCurrentAccount();
        closeAccountModal();
        await openDashboard();
    } catch (error) {
        authToken = previousToken;
        savedAccounts = savedAccounts.filter(item => item.email !== account.email);
        saveAccounts();
        accountModalMessage.textContent = "This saved session has expired. Please add the account again.";
        renderAccountList("switch");
    }
}
addAccountBtn?.addEventListener("click", () => {
    if (savedAccounts.length >= 3) {
        showAccountModal("manage");
        accountModalMessage.textContent = "Maximum 3 accounts reached. Remove one to add another.";
        return;
    }
    showAccountModal("add");
});
switchAccountBtn?.addEventListener("click", () => showAccountModal("switch"));
manageAccountsBtn?.addEventListener("click", () => showAccountModal("manage"));
accountModal?.querySelectorAll("[data-account-close]").forEach(el => el.addEventListener("click", closeAccountModal));
addAccountForm?.addEventListener("submit", async event => {
    event.preventDefault();
    if (savedAccounts.length >= 3) {
        accountModalMessage.textContent = "Maximum 3 accounts allowed on this device.";
        return;
    }
    const email = document.getElementById("addAccountEmail").value.trim();
    const password = document.getElementById("addAccountPassword").value;
    const submit = document.getElementById("addAccountSubmit");
    submit.disabled = true;
    submit.textContent = "Checking...";
    accountModalMessage.textContent = "";
    try {
        const response = await fetch(`${AUTH_URL}/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.message || "Unable to add account.");
        if (savedAccounts.some(account => account.email === result.user.email)) throw new Error("This account is already added.");
        savedAccounts.push({ id: result.user.id, name: result.user.name, email: result.user.email, token: result.token });
        saveAccounts();
        addAccountForm.reset();
        closeAccountModal();
        showAccountModal("manage");
    } catch (error) {
        accountModalMessage.textContent = error.message;
    } finally {
        submit.disabled = false;
        submit.textContent = "Add Account";
    }
});


const form = document.getElementById("expenseForm");
const transactionList = document.getElementById("transactionList");
const message = document.getElementById("message");
const submitBtn = document.getElementById("submitBtn");

const balanceElement = document.getElementById("balance");
const incomeElement = document.getElementById("income");
const expenseElement = document.getElementById("expense");
const summaryVerifyModal = document.getElementById("summaryVerifyModal");
const summaryVerifyForm = document.getElementById("summaryVerifyForm");
const summaryVerifyPassword = document.getElementById("summaryVerifyPassword");
const summaryVerifyMessage = document.getElementById("summaryVerifyMessage");
const summaryVerifyBtn = document.getElementById("summaryVerifyBtn");

// TODAY'S DATE
function getTodayDate() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

document.getElementById("todayDate").textContent =
    new Date().toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric"
    });

document.getElementById("date").value = getTodayDate();

// CURRENCY FORMAT
function formatCurrency(amount) {
    return Number(amount || 0).toLocaleString("en-IN", {
        style: "currency",
        currency: "INR"
    });
}

// MESSAGE FUNCTIONS
function showMessage(text, type) {
    message.textContent = text;
    message.className = `message ${type}`;
}

function showAuthMessage(text, type) {
    authMessage.textContent = text;
    authMessage.className = `message ${type}`;
}

// API REQUEST FUNCTION
async function apiRequest(url, options = {}) {
    const headers = {
        "Content-Type": "application/json",
        ...(options.headers || {})
    };

    if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
    }

    const response = await fetch(url, {
        ...options,
        headers
    });

    const data = await response.json().catch(() => ({}));

    if (response.status === 401 && authToken && !options.skipAuthExpiryLogout) {
        logout("Your session has expired. Please login again.");
        throw new Error("Session expired. Please login again.");
    }

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong");
    }

    return data;
}

// HIDE ALL AUTH FORMS
function hideAllAuthForms() {
    loginForm.hidden = true;
    registerForm.hidden = true;
    forgotPasswordForm.hidden = true;
    resetPasswordForm.hidden = true;
}

// LOGIN SCREEN
function showLoginForm() {
    hideAllAuthForms();

    loginForm.hidden = false;
    authToggle.hidden = false;

    authTitle.textContent = "Hey Welcome Back!";
    authSubtitle.textContent = "Login to manage your expenses.";

    authToggleText.textContent = "Don't have an account?";
    authToggleBtn.textContent = "Register";

    showAuthMessage("", "");
}

// REGISTER SCREEN
function showRegisterForm() {
    hideAllAuthForms();

    registerForm.hidden = false;
    authToggle.hidden = false;

    authTitle.textContent = "Create Account";
    authSubtitle.textContent = "Register to start tracking your expenses.";

    authToggleText.textContent = "Already have an account?";
    authToggleBtn.textContent = "Login";

    showAuthMessage("", "");
}

// FORGOT PASSWORD SCREEN
function showForgotPasswordForm() {
    hideAllAuthForms();

    forgotPasswordForm.hidden = false;
    authToggle.hidden = true;

    authTitle.textContent = "Forgot Password?";
    authSubtitle.textContent =
        "Enter your registered email to receive a password reset link.";

    showAuthMessage("", "");
}

// RESET PASSWORD SCREEN
function showResetPasswordForm() {
    hideAllAuthForms();

    resetPasswordForm.hidden = false;
    authToggle.hidden = true;

    authTitle.textContent = "Reset Password";
    authSubtitle.textContent =
        "Create a new password for your account.";

    showAuthMessage("", "");
}

// AUTH SCREEN TOGGLE
authToggleBtn.addEventListener("click", () => {
    if (loginForm.hidden && registerForm.hidden) {
        showLoginForm();
    } else if (loginForm.hidden) {
        showLoginForm();
    } else {
        showRegisterForm();
    }
});

// FORGOT PASSWORD BUTTON
forgotPasswordBtn.addEventListener("click", () => {
    const loginEmail = document.getElementById("loginEmail").value.trim();

    document.getElementById("forgotEmail").value = loginEmail;

    showForgotPasswordForm();
});

// BACK TO LOGIN
backToLoginBtn.addEventListener("click", () => {
    forgotPasswordForm.reset();
    showLoginForm();
});

// SEND PASSWORD RESET EMAIL
forgotPasswordForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("forgotEmail").value.trim();
    const forgotSubmitBtn = document.getElementById("forgotSubmitBtn");

    if (!email) {
        showAuthMessage("Please enter your email address.", "error");
        return;
    }

    forgotSubmitBtn.disabled = true;
    forgotSubmitBtn.textContent = "Sending...";

    try {
        const result = await apiRequest(`${AUTH_URL}/forgot-password`, {
            method: "POST",
            body: JSON.stringify({ email })
        });

        showAuthMessage(
            result.message ||
            "If an account exists with this email, a password reset link has been sent.",
            "success"
        );

    } catch (error) {
        showAuthMessage(error.message, "error");
    } finally {
        forgotSubmitBtn.disabled = false;
        forgotSubmitBtn.textContent = "Send Reset Link";
    }
});

// RESET PASSWORD SUBMISSION
resetPasswordForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const newPassword = document.getElementById("newPassword").value;
    const confirmPassword = document.getElementById("confirmPassword").value;

    const resetPasswordSubmitBtn =
        document.getElementById("resetPasswordSubmitBtn");

    if (!resetToken) {
        showAuthMessage(
            "Invalid or missing reset link. Please request a new one.",
            "error"
        );
        return;
    }

    if (newPassword.length < 8) {
        showAuthMessage(
            "Password must contain at least 8 characters.",
            "error"
        );
        return;
    }

    if (newPassword !== confirmPassword) {
        showAuthMessage("Passwords do not match.", "error");
        return;
    }

    resetPasswordSubmitBtn.disabled = true;
    resetPasswordSubmitBtn.textContent = "Resetting...";

    try {
        const result = await apiRequest(`${AUTH_URL}/reset-password`, {
            method: "POST",
            body: JSON.stringify({
                token: resetToken,
                newPassword
            })
        });

        resetToken = null;
        resetPasswordForm.reset();

        showLoginForm();

        showAuthMessage(
            result.message || "Password reset successfully. Please login with your new password.",
            "success"
        );

    } catch (error) {
        showAuthMessage(error.message, "error");
    } finally {
        resetPasswordSubmitBtn.disabled = false;
        resetPasswordSubmitBtn.textContent = "Reset Password";
    }
});

// REGISTER
registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = document.getElementById("registerName").value.trim();
    const email = document.getElementById("registerEmail").value.trim();
    const password = document.getElementById("registerPassword").value;

    if (!name || !email || !password) {
        showAuthMessage("Please fill all fields.", "error");
        return;
    }

    if (password.length < 8) {
        showAuthMessage("Password must contain at least 8 characters.", "error");
        return;
    }

    const registerBtn = document.getElementById("registerBtn");

    registerBtn.disabled = true;
    registerBtn.textContent = "Creating Account...";

    try {
        const result = await apiRequest(`${AUTH_URL}/register`, {
            method: "POST",
            body: JSON.stringify({
                name,
                email,
                password
            })
        });

        authToken = result.token;

        sessionStorage.setItem("expenseToken", authToken);

        currentUser = result.user;
        syncCurrentAccount();

        registerForm.reset();

        await openDashboard();

    } catch (error) {
        showAuthMessage(error.message, "error");
    } finally {
        registerBtn.disabled = false;
        registerBtn.textContent = "Create Account";
    }
});

// LOGIN
loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    if (!email || !password) {
        showAuthMessage("Please enter email and password.", "error");
        return;
    }

    const loginBtn = document.getElementById("loginBtn");

    loginBtn.disabled = true;
    loginBtn.textContent = "Logging in...";

    try {
        const result = await apiRequest(`${AUTH_URL}/login`, {
            method: "POST",
            body: JSON.stringify({
                email,
                password
            })
        });

        authToken = result.token;

        sessionStorage.setItem("expenseToken", authToken);

        currentUser = result.user;

        loginForm.reset();

        await openDashboard();

    } catch (error) {
        showAuthMessage(error.message, "error");
    } finally {
        loginBtn.disabled = false;
        loginBtn.textContent = "Login";
    }
});


let comparisonData = [];
async function loadMonthlyComparison() {
    const insight = document.getElementById("comparisonInsight");
    const canvas = document.getElementById("monthlyComparisonChart");
    if (!insight || !canvas || !authToken) return;
    try {
        const months = document.getElementById("comparisonMonths").value;
        const result = await apiRequest(API_URL + "/monthly-comparison?months=" + months);
        const rows = result.data || [];
        const now = new Date();
        const values = [];
        for (let i = Number(months) - 1; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
            const found = rows.find(r => r.month === key);
            values.push({ month: key, label: d.toLocaleDateString("en-IN", {month:"short"}), amount: found ? Number(found.totalExpense) : 0 });
        }
        comparisonData = values;
        const width = Math.max(canvas.clientWidth, 280), height = 240, ratio = window.devicePixelRatio || 1;
        canvas.width = width * ratio; canvas.height = height * ratio; canvas.style.height = height + "px";
        const ctx = canvas.getContext("2d"); ctx.setTransform(ratio,0,0,ratio,0,0); ctx.clearRect(0,0,width,height);
        const max = Math.max(1, ...values.map(v => v.amount)), slot = width / values.length;
        // Highlight spending ranks: highest red, second-highest green, lowest blue.
        // Other months use a neutral grey so the three key months stand out.
        const ranked = values
            .map((v, index) => ({ index, amount: v.amount }))
            .sort((a, b) => b.amount - a.amount || a.index - b.index);
        const barColors = values.map(() => "#94a3b8");
        if (ranked.length && ranked[0].amount > 0) {
            barColors[ranked[0].index] = "#ef4444";
            if (ranked.length > 1) barColors[ranked[1].index] = "#22c55e";
            if (ranked.length > 2) barColors[ranked[ranked.length - 1].index] = "#3b82f6";
        }
        values.forEach((v,i) => {
            const bh = v.amount / max * 170, bw = Math.min(38,slot * .58), x = i*slot+(slot-bw)/2, y = 185-bh;
            ctx.fillStyle = barColors[i]; ctx.fillRect(x,y,bw,bh);
            ctx.fillStyle = "#64748b"; ctx.font = "11px Arial"; ctx.textAlign = "center"; ctx.fillText(v.label,x+bw/2,215);
        });
        const previous = values[values.length - 2];
        const latest = values[values.length - 1];
        if (!previous || !latest) {
            insight.textContent = "Not enough monthly data to compare.";
        } else if (previous.amount === 0 && latest.amount === 0) {
            insight.textContent = "No expenses recorded in the latest two months.";
        } else if (previous.amount === 0) {
            insight.textContent = "Latest month expense: " + formatCurrency(latest.amount) + ". Previous month had no expenses.";
        } else {
            const pct = ((latest.amount - previous.amount) / previous.amount) * 100;
            insight.textContent = "Expenses " +
                (pct > 0 ? "increased " : pct < 0 ? "decreased " : "stayed the same ") +
                (pct === 0 ? "" : Math.abs(pct).toFixed(1) + "% ") +
                "compared with the previous calendar month.";
        }
    } catch (error) { insight.textContent = "Unable to load monthly comparison."; console.error(error); }
}
document.getElementById("comparisonMonths")?.addEventListener("change", loadMonthlyComparison);
document.getElementById("downloadComparison")?.addEventListener("click", () => {
    if (!comparisonData.length) return;
    const csv = ["Month,Total Expense (INR)", ...comparisonData.map(v => v.month + "," + v.amount.toFixed(2))].join("\n");
    const url = URL.createObjectURL(new Blob([csv], {type:"text/csv;charset=utf-8"}));
    const a = document.createElement("a"); a.href=url; a.download="monthly-expense-comparison.csv"; a.click(); URL.revokeObjectURL(url);
});

// PAYMENT REMINDER ALERTS
async function loadReminderAlerts() {
    const list = document.getElementById("reminderAlerts");
    const badge = document.getElementById("reminderBadge");
    if (!list || !badge || !authToken) return;

    try {
        const reminders = await apiRequest("/api/payment-reminders");
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const alerts = (Array.isArray(reminders) ? reminders : []).filter(item => {
            if (item.paid_at) return false;
            const due = new Date(String(item.due_date).slice(0, 10) + "T00:00:00");
            const days = Math.round((due - today) / 86400000);
            return days <= 3;
        }).sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)));

        badge.textContent = String(alerts.length);
        badge.hidden = alerts.length === 0;
        reminderBell?.classList.toggle("has-alerts", alerts.length > 0);
        reminderBell?.setAttribute("aria-label", alerts.length > 0 ? `Payment reminders: ${alerts.length} due or overdue` : "Payment reminders: no due alerts");
        list.replaceChildren();

        if (!alerts.length) {
            const empty = document.createElement("p");
            empty.className = "reminder-empty";
            empty.textContent = "No payment alerts right now.";
            list.appendChild(empty);
            return;
        }

        alerts.forEach(item => {
            const due = new Date(String(item.due_date).slice(0, 10) + "T00:00:00");
            const days = Math.round((due - today) / 86400000);
            const row = document.createElement("div");
            row.className = "reminder-alert-item";
            const name = document.createElement("strong");
            name.textContent = item.payment_name;
            const detail = document.createElement("span");
            detail.textContent = formatCurrency(item.amount) + " · " +
                (days < 0 ? Math.abs(days) + " day(s) overdue" :
                 days === 0 ? "Due today" : days + " day(s) left");
            row.append(name, detail);
            list.appendChild(row);
        });
    } catch (error) {
        console.error("Reminder alerts error:", error);
    }
}

const reminderBell = document.getElementById("reminderBell");
if (reminderBell) {
    reminderBell.addEventListener("click", () => {
        const panel = document.getElementById("reminderPanel");
        panel.hidden = !panel.hidden;
        reminderBell.setAttribute("aria-expanded", String(!panel.hidden));
        if (!panel.hidden) loadReminderAlerts();
    });
}

// SUMMARY PRIVACY: reveal one amount only after server-side password verification.
function hideSummaryAmounts() {
    if (summaryRevealTimer) clearTimeout(summaryRevealTimer);
    summaryRevealTimer = null;
    summaryAmountsRevealed = false;
    const elements = { balance: balanceElement, income: incomeElement, expense: expenseElement };
    Object.entries(elements).forEach(([key, element]) => {
        if (element) {
            element.textContent = "••••••";
            element.classList.add("summary-hidden");
        }
    });
    const safeSpendElement = document.getElementById("safeSpendAmount");
    if (safeSpendElement) {
        safeSpendElement.textContent = "••••••";
        safeSpendElement.classList.add("summary-hidden");
    }
    document.querySelectorAll(".summary-reveal-btn").forEach(button => {
        button.textContent = "Tap to view";
        button.setAttribute("aria-label", "Verify password to view " + button.dataset.summaryKey);
    });
}

function closeSummaryVerifyModal() {
    if (!summaryVerifyModal) return;
    summaryVerifyModal.hidden = true;
    summaryVerifyForm.reset();
    summaryVerifyMessage.textContent = "";
    summaryVerifyMessage.className = "summary-verify-message";
    pendingSummaryKey = null;
}

document.querySelectorAll(".summary-reveal-btn").forEach(button => {
    button.addEventListener("click", () => {
        const key = button.dataset.summaryKey;
        if (!key || !Object.prototype.hasOwnProperty.call(summaryValues, key)) return;
        if (summaryAmountsRevealed) {
            hideSummaryAmounts();
            return;
        }
        pendingSummaryKey = key;
        summaryVerifyModal.hidden = false;
        summaryVerifyPassword.value = "";
        summaryVerifyMessage.textContent = "";
        summaryVerifyDescription.textContent = "Enter your Smart Expense Tracker login password to view your balance, income and expenses.";
        window.setTimeout(() => summaryVerifyPassword.focus(), 0);
    });
});

const summaryVerifyDescription = document.getElementById("summaryModalDescription");
document.querySelectorAll("[data-summary-close]").forEach(button => {
    button.addEventListener("click", closeSummaryVerifyModal);
});

summaryVerifyForm.addEventListener("submit", async event => {
    event.preventDefault();
    const password = summaryVerifyPassword.value;
    if (!password || !pendingSummaryKey) return;

    summaryVerifyBtn.disabled = true;
    summaryVerifyBtn.textContent = "Verifying...";
    summaryVerifyMessage.textContent = "";

    try {
        await apiRequest(`${AUTH_URL}/verify-password`, {
            method: "POST",
            body: JSON.stringify({ password }),
            skipAuthExpiryLogout: true
        });

        const elements = { balance: balanceElement, income: incomeElement, expense: expenseElement };
        Object.entries(elements).forEach(([key, element]) => {
            if (element) {
                element.textContent = formatCurrency(summaryValues[key]);
                element.classList.remove("summary-hidden");
            }
        });
        const safeSpendElement = document.getElementById("safeSpendAmount");
        if (safeSpendElement) {
            safeSpendElement.textContent = formatCurrency(safeSpendValue);
            safeSpendElement.classList.remove("summary-hidden");
        }
        summaryAmountsRevealed = true;
        document.querySelectorAll(".summary-reveal-btn").forEach(button => {
            button.textContent = "Hide amounts";
            button.setAttribute("aria-label", "Hide all financial amounts");
        });
        closeSummaryVerifyModal();
        summaryRevealTimer = setTimeout(hideSummaryAmounts, 30000);
    } catch (error) {
        summaryVerifyMessage.textContent = error.message || "Password verification failed.";
        summaryVerifyMessage.className = "summary-verify-message error";
        summaryVerifyPassword.select();
    } finally {
        summaryVerifyBtn.disabled = false;
        summaryVerifyBtn.textContent = "Verify & View";
    }
});

// Safe-to-Spend = current balance minus unpaid reminders due in the next 30 days.
async function loadSafeToSpend() {
    const amountEl = document.getElementById("safeSpendAmount");
    const billsEl = document.getElementById("safeSpendBills");
    const descriptionEl = document.getElementById("safeSpendDescription");
    if (!amountEl || !authToken) return;
    try {
        const reminders = await apiRequest("/api/payment-reminders");
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const end = new Date(today);
        end.setDate(end.getDate() + 30);
        const upcoming = (Array.isArray(reminders) ? reminders : []).filter(item => {
            if (item.paid_at) return false;
            const due = new Date(String(item.due_date).slice(0, 10) + "T00:00:00");
            return due >= today && due <= end;
        });
        const reservedBills = upcoming.reduce((sum, item) => sum + Number(item.amount || 0), 0);
        safeSpendValue = Math.max(0, Number(summaryValues.balance || 0) - reservedBills);
        amountEl.textContent = "••••••";
        amountEl.classList.add("summary-hidden");
        billsEl.textContent = "Upcoming bills (30 days): " + formatCurrency(reservedBills);
        descriptionEl.textContent = "Estimated balance after setting aside unpaid bills due in the next 30 days.";
    } catch (error) {
        amountEl.textContent = "Unavailable";
        billsEl.textContent = "Unable to load upcoming bills";
    }
}

// OPEN DASHBOARD
async function openDashboard() {
    authSection.hidden = true;
    dashboardSection.hidden = false;

    logoutBtn.hidden = false;
    settingsMenuWrap.hidden = false;
    loggedInUser.hidden = false;

    loggedInUser.textContent = currentUser
        ? `Welcome, ${currentUser.name} `
        : "Welcome";

    await loadTransactions();
    await loadReminderAlerts();
    await loadSafeToSpend();
    await loadMonthlyComparison();
    if (reminderRefreshTimer) clearInterval(reminderRefreshTimer);
    reminderRefreshTimer = setInterval(() => {
        loadReminderAlerts();
        loadSafeToSpend();
    }, 60000);
}


// LOGOUT
function logout(reason = "") {
    if (reminderRefreshTimer) clearInterval(reminderRefreshTimer);
    reminderRefreshTimer = null;
    const reminderBadge = document.getElementById("reminderBadge");
    const reminderPanel = document.getElementById("reminderPanel");
    if (reminderBadge) reminderBadge.hidden = true;
    if (reminderPanel) reminderPanel.hidden = true;
    hideSummaryAmounts();
    closeSummaryVerifyModal();
    const loggedOutEmail = currentUser?.email;
    authToken = null;
    currentUser = null;

    sessionStorage.removeItem("expenseToken");
    if (loggedOutEmail) {
        savedAccounts = savedAccounts.filter(account => account.email !== loggedOutEmail);
        saveAccounts();
    }

    dashboardSection.hidden = true;
    authSection.hidden = false;

    logoutBtn.hidden = true;
    settingsMenuWrap.hidden = true;
    closeSettingsMenu();
    loggedInUser.textContent = "";

    loginForm.reset();
    registerForm.reset();

    showLoginForm();

    if (reason) {
        showAuthMessage(reason, "error");
    }
}

logoutBtn.addEventListener("click", () => {
    logout("You have been logged out.");
});

// VERIFY EXISTING LOGIN SESSION
async function checkLoginSession() {
    if (!authToken) {
        authSection.hidden = false;
        dashboardSection.hidden = true;
        logoutBtn.hidden = true;
        settingsMenuWrap.hidden = true;

        showLoginForm();
        return;
    }

    try {
        const result = await apiRequest(`${AUTH_URL}/me`);

        currentUser = result.user;
        syncCurrentAccount();

        await openDashboard();

    } catch (error) {
        if (authToken) {
            logout("Please login to continue.");
        }
    }
}

// LOAD TRANSACTIONS
async function loadTransactions() {
    transactionList.innerHTML = `
        <tr>
            <td colspan="5" class="empty">Loading transactions...</td>
        </tr>
    `;

    try {
        const result = await apiRequest(API_URL);

        const transactions = result.expenses || result.data || [];

        displayTransactions(transactions);

        await loadSummary();

    } catch (error) {
        transactionList.innerHTML = `
            <tr>
                <td colspan="5" class="empty">
                    Unable to load transactions. Please try again.
                </td>
            </tr>
        `;

        console.error("Load error:", error);
    }
}

// LOAD SUMMARY
async function loadSummary() {
    try {
        const result = await apiRequest(`${API_URL}/summary`);

        const summary = result.summary || result.data || result;

        const totalIncome = Number(summary.totalIncome || 0);
        const totalExpense = Number(summary.totalExpense || 0);

        const balance = Number(
            summary.balance ?? (totalIncome - totalExpense)
        );

        summaryValues = { balance, income: totalIncome, expense: totalExpense };
        hideSummaryAmounts();

    } catch (error) {
        console.error("Summary error:", error);
    }
}

// DISPLAY TRANSACTIONS
function displayTransactions(transactions) {
    if (!transactions.length) {
        transactionList.innerHTML = `
            <tr>
                <td colspan="5" class="empty">
                    No transactions found. Add your first transaction!
                </td>
            </tr>
        `;
        return;
    }

    transactionList.innerHTML = "";

    transactions.forEach((transaction) => {
        const row = document.createElement("tr");

        const amount = Number(transaction.amount || 0);
        const type = transaction.type;

        const amountClass =
            type === "income" ? "income-amount" : "expense-amount";

        const sign = type === "income" ? "+" : "-";

        const date = transaction.date
            ? new Date(`${String(transaction.date).slice(0, 10)}T00:00:00`)
                .toLocaleDateString("en-IN")
            : "-";

        const nameCell = document.createElement("td");
        nameCell.textContent = transaction.title;

        const categoryCell = document.createElement("td");
        categoryCell.textContent = transaction.category;

        const dateCell = document.createElement("td");
        dateCell.textContent = date;

        const amountCell = document.createElement("td");
        amountCell.className = amountClass;
        amountCell.textContent = `${sign}${formatCurrency(amount)}`;

        const actionCell = document.createElement("td");
        const deleteButton = document.createElement("button");

        deleteButton.className = "delete-btn";
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", () => {
            deleteTransaction(transaction.id);
        });

        actionCell.appendChild(deleteButton);

        row.append(
            nameCell,
            categoryCell,
            dateCell,
            amountCell,
            actionCell
        );

        transactionList.appendChild(row);
    });
}

// ADD TRANSACTION
form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const transaction = {
        title: document.getElementById("title").value.trim(),
        amount: Number(document.getElementById("amount").value),
        type: document.getElementById("type").value,
        category: document.getElementById("category").value,
        date: document.getElementById("date").value
    };

    if (!transaction.title || transaction.amount <= 0) {
        showMessage("Enter valid transaction details.", "error");
        return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Adding...";

    try {
        await apiRequest(API_URL, {
            method: "POST",
            body: JSON.stringify(transaction)
        });

        showMessage("Transaction added successfully!", "success");

        form.reset();

        document.getElementById("date").value = getTodayDate();

        await loadTransactions();

    } catch (error) {
        showMessage(error.message, "error");
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "+ Add Transaction";
    }
});

// DELETE TRANSACTION
async function deleteTransaction(id) {
    if (!confirm("Are you sure you want to delete this transaction?")) {
        return;
    }

    try {
        await apiRequest(`${API_URL}/${id}`, {
            method: "DELETE"
        });

        showMessage("Transaction deleted successfully!", "success");

        await loadTransactions();

    } catch (error) {
        showMessage(error.message, "error");
    }
}

// REFRESH
document.getElementById("refreshBtn").addEventListener("click", () => {
    loadTransactions();
});

// APPLICATION START
function startApplication() {
    const urlParams = new URLSearchParams(window.location.search);
    const tokenFromURL = urlParams.get("resetToken");

    if (tokenFromURL) {
        resetToken = tokenFromURL;

        // Remove the token from the visible browser address.
        window.history.replaceState(
            {},
            document.title,
            window.location.pathname
        );

        authSection.hidden = false;
        dashboardSection.hidden = true;
        logoutBtn.hidden = true;
        settingsMenuWrap.hidden = true;

        showResetPasswordForm();
        return;
    }

    checkLoginSession();
}

startApplication();
