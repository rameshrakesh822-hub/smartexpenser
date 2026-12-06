
const express = require("express");
const router = express.Router();
const db = require("../config/db");

// GET: Application and database health check
router.get("/health", async (req, res) => {
    try {
        await db.query("SELECT 1");

        res.status(200).json({
            success: true,
            status: "OK",
            message: "Smart Expense Tracker backend is running",
            database: "Connected"
        });

    } catch (error) {
        console.error("Health check error:", error);

        res.status(503).json({
            success: false,
            status: "ERROR",
            message: "Backend is running but database is unavailable",
            database: "Disconnected"
        });
    }
});

module.exports = router;
