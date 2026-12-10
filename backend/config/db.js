
const mysql = require("mysql2/promise");

const db = mysql.createPool({
    host: process.env.DB_HOST || "database",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "expense_user",
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || "expense_tracker",

    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,

    decimalNumbers: true,
    dateStrings: true,

    allowPublicKeyRetrieval: true
});

module.exports = db;
