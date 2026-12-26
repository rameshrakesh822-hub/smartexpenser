require("dotenv").config();

const express = require("express");
const db = require("./config/db");

const expenseRoutes = require("./routes/expenseRoutes");
const userRoutes = require("./routes/userRoutes");
const authMiddleware = require("./middleware/authMiddleware");
const createReminderRoutes = require("./routes/paymentReminderRoutes");

const app = express();

const PORT = Number(process.env.PORT || 5000);

// Middleware
app.use(express.json());

// API Routes
app.use("/api/expenses", expenseRoutes);
app.use("/api", userRoutes);
app.use("/api/payment-reminders", createReminderRoutes(authMiddleware));

// Root route
app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Welcome to Smart Expense Tracker API"
    });
});

// Not found route
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "API endpoint not found"
    });
});

// Start server after database connection succeeds
async function startServer() {
    let connected = false;

    for (let attempt = 1; attempt <= 30; attempt++) {
        try {
            await db.query("SELECT 1");
            connected = true;

            console.log("MySQL database connected successfully");
            break;

        } catch (error) {
            console.log(
                `Database connection attempt ${attempt}/30 failed. Retrying in 3 seconds...`
            );

            await new Promise(resolve => setTimeout(resolve, 3000));
        }
    }

    if (!connected) {
        console.error("Unable to connect to MySQL after 30 attempts");
        process.exit(1);
    }

    app.listen(PORT, "0.0.0.0", () => {
        console.log(`Smart Expense Tracker API running on port ${PORT}`);
    });
}

startServer();