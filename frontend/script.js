
const API_URL = "/api/expenses";
const AUTH_URL = "/api/users";

let authToken = sessionStorage.getItem("expenseToken");
let currentUser = null;

// DOM ELEMENTS
const authSection = document.getElementById("authSection");
const dashboardSection = document.getElementById("dashboardSection");

const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");

const authTitle = document.getElementById("authTitle");
const authSubtitle = document.getElementById("authSubtitle");
const authMessage = document.getElementById("authMessage");
const authToggleText = document.getElementById("authToggleText");
const authToggleBtn = document.getElementById("authToggleBtn");

const loggedInUser = document.getElementById("loggedInUser");
const logoutBtn = document.getElementById("logoutBtn");

const form = document.getElementById("expenseForm");
const transactionList = document.getElementById("transactionList");
const message = document.getElementById("message");
const submitBtn = document.getElementById("submitBtn");

const balanceElement = document.getElementById("balance");
const incomeElement = document.getElementById("income");
const expenseElement = document.getElementById("expense");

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

    if (response.status === 401 && authToken) {
        logout("Your session has expired. Please login again.");
        throw new Error("Session expired. Please login again.");
    }

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong");
    }

    return data;
}

// AUTH SCREEN TOGGLE
function showLoginForm() {
    loginForm.hidden = false;
    registerForm.hidden = true;

    authTitle.textContent = " Hey Welcome Back!";
    authSubtitle.textContent = "Login to manage your expenses.";

    authToggleText.textContent = "Don't have an account?";
    authToggleBtn.textContent = "Register";

    showAuthMessage("", "");
}

function showRegisterForm() {
    loginForm.hidden = true;
    registerForm.hidden = false;

    authTitle.textContent = "Create Account";
    authSubtitle.textContent = "Register to start tracking your expenses.";

    authToggleText.textContent = "Already have an account?";
    authToggleBtn.textContent = "Login";

    showAuthMessage("", "");
}

authToggleBtn.addEventListener("click", () => {
    if (loginForm.hidden) {
        showLoginForm();
    } else {
        showRegisterForm();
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

// OPEN DASHBOARD
async function openDashboard() {
    authSection.hidden = true;
    dashboardSection.hidden = false;

    logoutBtn.hidden = false;

    loggedInUser.textContent = currentUser
        ? `Welcome, ${currentUser.name}`
        : "Welcome";

    await loadTransactions();
}

// LOGOUT
function logout(reason = "") {
    authToken = null;
    currentUser = null;

    sessionStorage.removeItem("expenseToken");

    dashboardSection.hidden = true;
    authSection.hidden = false;

    logoutBtn.hidden = true;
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

        showLoginForm();
        return;
    }

    try {
        const result = await apiRequest(`${AUTH_URL}/me`);

        currentUser = result.user;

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

        incomeElement.textContent = formatCurrency(totalIncome);
        expenseElement.textContent = formatCurrency(totalExpense);
        balanceElement.textContent = formatCurrency(balance);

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
checkLoginSession();
