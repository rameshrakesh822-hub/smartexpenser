
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { Resend } = require("resend");

const db = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// HEALTH CHECK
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
            message: "Database unavailable",
            database: "Disconnected"
        });
    }
});

// REGISTER API
router.post("/users/register", async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (
            typeof name !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string" ||
            !name.trim() ||
            !email.trim() ||
            password.length < 8
        ) {
            return res.status(400).json({
                success: false,
                message: "Enter valid name, email and password (minimum 8 characters)."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const [existingUsers] = await db.query(
            "SELECT id FROM users WHERE email = ?",
            [normalizedEmail]
        );

        if (existingUsers.length > 0) {
            return res.status(409).json({
                success: false,
                message: "Email already registered. Please login."
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const [result] = await db.query(
            "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
            [name.trim(), normalizedEmail, passwordHash]
        );

        const token = jwt.sign(
            { id: result.insertId },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
        );

        res.status(201).json({
            success: true,
            message: "Registration successful.",
            token,
            user: {
                id: result.insertId,
                name: name.trim(),
                email: normalizedEmail
            }
        });

    } catch (error) {
        console.error("Registration error:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                success: false,
                message: "Email already registered."
            });
        }

        res.status(500).json({
            success: false,
            message: "Unable to register user."
        });
    }
});

// LOGIN API
router.post("/users/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const [users] = await db.query(
            "SELECT id, name, email, password_hash FROM users WHERE email = ?",
            [normalizedEmail]
        );

        if (users.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const user = users[0];

        const passwordMatch = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const token = jwt.sign(
            { id: user.id },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
        );

        res.status(200).json({
            success: true,
            message: "Login successful.",
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email
            }
        });

    } catch (error) {
        console.error("Login error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to login."
        });
    }
});

// FORGOT PASSWORD API
router.post("/users/forgot-password", async (req, res) => {
    try {
        const { email } = req.body;

        if (typeof email !== "string" || !email.trim()) {
            return res.status(400).json({
                success: false,
                message: "Please enter your email address."
            });
        }

        if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) {
            console.error("Resend environment variables are missing.");

            return res.status(500).json({
                success: false,
                message: "Email service is temporarily unavailable."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const [users] = await db.query(
            "SELECT id, name, email FROM users WHERE email = ?",
            [normalizedEmail]
        );

        // Do not reveal whether an email is registered.
        if (users.length === 0) {
            return res.status(200).json({
                success: true,
                message: "If your email is registered, a password reset link will be sent."
            });
        }

        const user = users[0];

        // Generate a cryptographically secure random token.
        const resetToken = crypto.randomBytes(32).toString("hex");

        // Store only the SHA-256 hash in MySQL.
        const tokenHash = crypto
            .createHash("sha256")
            .update(resetToken)
            .digest("hex");

        // Allow only one active reset token per user.
        await db.query(
            "DELETE FROM password_reset_tokens WHERE user_id = ?",
            [user.id]
        );

        // Token expires after 15 minutes.
        await db.query(
            `INSERT INTO password_reset_tokens
             (user_id, token_hash, expires_at)
             VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 15 MINUTE))`,
            [user.id, tokenHash]
        );

        const resetLink =
            `https://abishop.xyz/?resetToken=${encodeURIComponent(resetToken)}`;

        const safeName = user.name.replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);

        const resend = new Resend(process.env.RESEND_API_KEY);

        const { data, error } = await resend.emails.send({
            from: process.env.RESEND_FROM_EMAIL,
            to: [user.email],
            subject: "Reset Your Smart Expense Tracker Password",

            html: `
                <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:25px;color:#222;">
                    <h2 style="color:#2563eb;">Smart Expense Tracker</h2>

                    <p>Hello ${safeName},</p>

                    <p>We received a request to reset your account password.</p>

                    <p>Click the button below to create a new password:</p>

                    <p style="margin:30px 0;">
                        <a href="${resetLink}"
                           style="background:#2563eb;color:white;padding:13px 24px;text-decoration:none;border-radius:6px;">
                            Reset Password
                        </a>
                    </p>

                    <p>This link expires in <strong>15 minutes</strong> and can only be used once.</p>

                    <p>If you did not request this, you can safely ignore this email.</p>

                    <hr>

                    <p style="font-size:12px;color:#777;">
                        Smart Expense Tracker | Developed by RAKHI ABI
                    </p>
                </div>
            `,

            text: `Hello ${user.name},

We received a request to reset your Smart Expense Tracker password.

Open this link to reset your password:
${resetLink}

This link expires in 15 minutes and can only be used once.

If you did not request this, ignore this email.`
        });

        if (error) {
            console.error("Resend email error:", error);

            await db.query(
                "DELETE FROM password_reset_tokens WHERE token_hash = ?",
                [tokenHash]
            );

            return res.status(500).json({
                success: false,
                message: "Unable to send reset email. Please try again."
            });
        }

        console.log("Password reset email sent:", data?.id);

        res.status(200).json({
            success: true,
            message: "If your email is registered, a password reset link will be sent."
        });

    } catch (error) {
        console.error("Forgot password error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to process password reset request."
        });
    }
});

// RESET PASSWORD API
router.post("/users/reset-password", async (req, res) => {
    let connection;

    try {
        const { token, newPassword } = req.body;

        if (
            typeof token !== "string" ||
            !/^[a-f0-9]{64}$/i.test(token) ||
            typeof newPassword !== "string" ||
            newPassword.length < 8
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid reset request or password. Minimum 8 characters required."
            });
        }

        const tokenHash = crypto
            .createHash("sha256")
            .update(token)
            .digest("hex");

        const newPasswordHash = await bcrypt.hash(newPassword, 12);

        connection = await db.getConnection();

        await connection.beginTransaction();

        const [tokens] = await connection.query(
            `SELECT id, user_id
             FROM password_reset_tokens
             WHERE token_hash = ?
             AND expires_at > UTC_TIMESTAMP()
             FOR UPDATE`,
            [tokenHash]
        );

        if (tokens.length === 0) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: "Reset link is invalid or expired. Please request a new one."
            });
        }

        const resetRecord = tokens[0];

        await connection.query(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            [newPasswordHash, resetRecord.user_id]
        );

        // Delete all outstanding reset links for this user.
        await connection.query(
            "DELETE FROM password_reset_tokens WHERE user_id = ?",
            [resetRecord.user_id]
        );

        await connection.commit();

        res.status(200).json({
            success: true,
            message: "Password reset successful. Please login with your new password."
        });

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error("Reset password error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to reset password."
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
});

// VERIFY PASSWORD BEFORE REVEALING PRIVATE FINANCIAL SUMMARY
router.post("/users/verify-password", authMiddleware, async (req, res) => {
    try {
        const { password } = req.body;

        if (typeof password !== "string" || !password) {
            return res.status(400).json({
                success: false,
                message: "Please enter your account password."
            });
        }

        const [users] = await db.query(
            "SELECT password_hash FROM users WHERE id = ?",
            [req.user.id]
        );

        if (users.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Account not found."
            });
        }

        const passwordMatch = await bcrypt.compare(password, users[0].password_hash);

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Incorrect password. Please try again."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Password verified."
        });
    } catch (error) {
        console.error("Summary password verification error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to verify password right now."
        });
    }
});

// GET LOGGED-IN USER
router.get("/users/me", authMiddleware, async (req, res) => {
    try {
        const [users] = await db.query(
            "SELECT id, name, email FROM users WHERE id = ?",
            [req.user.id]
        );

        if (users.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        res.status(200).json({
            success: true,
            user: users[0]
        });

    } catch (error) {
        console.error("Get user error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to fetch user details."
        });
    }
});

module.exports = router;
