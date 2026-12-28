
const express = require("express");
const router = express.Router();
const db = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");

// Protect all expense routes
router.use(authMiddleware);

// GET: Get logged-in user's transactions
router.get("/", async (req, res) => {
    try {
        const [expenses] = await db.query(
            `SELECT id, title, amount, type, category, date
             FROM transactions
             WHERE user_id = ?
             ORDER BY date DESC, id DESC`,
            [req.user.id]
        );

        res.status(200).json({
            success: true,
            count: expenses.length,
            expenses
        });

    } catch (error) {
        console.error("Get transactions error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to fetch transactions"
        });
    }
});

// GET: Month-over-month expense comparison (last 6 or 12 months)
router.get('/monthly-comparison', async (req, res) => {
    try {
        const requested = Number(req.query.months || 6);
        const months = requested === 12 ? 12 : 6;
        const [rows] = await db.query(
            "SELECT DATE_FORMAT(date, '%Y-%m') AS month, COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS totalExpense FROM transactions WHERE user_id = ? AND date >= DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL ? MONTH), '%Y-%m-01') AND date < DATE_FORMAT(DATE_ADD(CURDATE(), INTERVAL 1 MONTH), '%Y-%m-01') GROUP BY DATE_FORMAT(date, '%Y-%m') ORDER BY month ASC",
            [req.user.id, months - 1]
        );
        res.status(200).json({ success: true, months, data: rows.map(row => ({ month: row.month, totalExpense: Number(row.totalExpense) })) });
    } catch (error) {
        console.error('Monthly comparison error:', error);
        res.status(500).json({ success: false, message: 'Unable to load monthly comparison' });
    }
});
// GET: Get logged-in user's income and expense summary
router.get("/summary", async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT
                COALESCE(
                    SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END),
                    0
                ) AS totalIncome,

                COALESCE(
                    SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END),
                    0
                ) AS totalExpense

             FROM transactions
             WHERE user_id = ?`,
            [req.user.id]
        );

        const totalIncome = Number(rows[0].totalIncome);
        const totalExpense = Number(rows[0].totalExpense);

        res.status(200).json({
            success: true,
            summary: {
                totalIncome,
                totalExpense,
                balance: totalIncome - totalExpense
            }
        });

    } catch (error) {
        console.error("Summary error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to calculate summary"
        });
    }
});

// POST: Add transaction for logged-in user
router.post("/", async (req, res) => {
    try {
        const { title, amount, type, category, date } = req.body;

        if (
            typeof title !== "string" ||
            !title.trim() ||
            title.trim().length > 150 ||
            !Number.isFinite(Number(amount)) ||
            Number(amount) <= 0 ||
            !["income", "expense"].includes(type) ||
            typeof category !== "string" ||
            !category.trim() ||
            category.trim().length > 100 ||
            typeof date !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
            Number.isNaN(Date.parse(`${date}T00:00:00Z`)) ||
            new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide valid transaction details"
            });
        }

        const [result] = await db.query(
            `INSERT INTO transactions
             (user_id, title, amount, type, category, date)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                req.user.id,
                title.trim(),
                Number(amount),
                type,
                category.trim(),
                date
            ]
        );

        res.status(201).json({
            success: true,
            message: "Transaction added successfully",
            id: result.insertId
        });

    } catch (error) {
        console.error("Add transaction error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to add transaction"
        });
    }
});

// DELETE: Delete only logged-in user's transaction
router.delete("/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid transaction ID"
            });
        }

        const [result] = await db.query(
            "DELETE FROM transactions WHERE id = ? AND user_id = ?",
            [id, req.user.id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Transaction not found"
            });
        }

        res.status(200).json({
            success: true,
            message: "Transaction deleted successfully"
        });

    } catch (error) {
        console.error("Delete transaction error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to delete transaction"
        });
    }
});

module.exports = router;
