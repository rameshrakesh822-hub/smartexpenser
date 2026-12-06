
const express = require("express");
const router = express.Router();
const db = require("../config/db");

// GET: Get all expenses and income
router.get("/", async (req, res) => {
    try {
        const [expenses] = await db.query(
            `SELECT id, title, amount, type, category, date
             FROM transactions
             ORDER BY date DESC, id DESC`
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

// GET: Get income and expense summary
router.get("/summary", async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT
                COALESCE(
                    SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END),
                    0
                ) AS totalIncome,

                COALESCE(
                    SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END),
                    0
                ) AS totalExpense

            FROM transactions
        `);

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

// POST: Add a new transaction
router.post("/", async (req, res) => {
    try {
        const { title, amount, type, category, date } = req.body;

        if (
            !title ||
            typeof title !== "string" ||
            !Number.isFinite(Number(amount)) ||
            Number(amount) <= 0 ||
            !["income", "expense"].includes(type) ||
            !category ||
            !date
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide valid transaction details"
            });
        }

        const [result] = await db.query(
            `INSERT INTO transactions
             (title, amount, type, category, date)
             VALUES (?, ?, ?, ?, ?)`,
            [
                title.trim(),
                Number(amount),
                type,
                category,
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

// DELETE: Delete a transaction by ID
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
            "DELETE FROM transactions WHERE id = ?",
            [id]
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
