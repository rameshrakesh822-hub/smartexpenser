
const API_URL = "/api/expenses";

const form = document.getElementById("expenseForm");
const transactionList = document.getElementById("transactionList");
const message = document.getElementById("message");
const submitBtn = document.getElementById("submitBtn");

const balanceElement = document.getElementById("balance");
const incomeElement = document.getElementById("income");
const expenseElement = document.getElementById("expense");

const today = new Date();
document.getElementById("todayDate").textContent =
    today.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric"
    });

document.getElementById("date").value =
    today.toISOString().split("T")[0];

function formatCurrency(amount) {
    return Number(amount || 0).toLocaleString("en-IN", {
        style: "currency",
        currency: "INR"
    });
}

function showMessage(text, type) {
    message.textContent = text;
    message.className = `message ${type}`;
}

async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        headers: {
            "Content-Type": "application/json"
        },
        ...options
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong");
    }

    return data;
}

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
            ? new Date(transaction.date).toLocaleDateString("en-IN")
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

        document.getElementById("date").value =
            new Date().toISOString().split("T")[0];

        await loadTransactions();

    } catch (error) {
        showMessage(error.message, "error");
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "+ Add Transaction";
    }
});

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

document.getElementById("refreshBtn").addEventListener("click", () => {
    loadTransactions();
});

loadTransactions();
