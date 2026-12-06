
-- Create database
CREATE DATABASE IF NOT EXISTS expense_tracker;

USE expense_tracker;

-- Create transactions table
CREATE TABLE IF NOT EXISTS transactions (
    id INT AUTO_INCREMENT PRIMARY KEY,

    title VARCHAR(150) NOT NULL,

    amount DECIMAL(12, 2) NOT NULL,

    type ENUM('income', 'expense') NOT NULL,

    category VARCHAR(100) NOT NULL,

    date DATE NOT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_transaction_amount CHECK (amount > 0)
);

-- Indexes for faster queries
CREATE INDEX idx_transactions_date
ON transactions(date);

CREATE INDEX idx_transactions_type
ON transactions(type);

CREATE INDEX idx_transactions_category
ON transactions(category);

-- Sample income data
INSERT INTO transactions
(title, amount, type, category, date)
VALUES
('Monthly Salary', 25000.00, 'income', 'Salary', '2026-12-01');

-- Sample expense data
INSERT INTO transactions
(title, amount, type, category, date)
VALUES
('Grocery Shopping', 1500.00, 'expense', 'Food', '2026-12-02');

INSERT INTO transactions
(title, amount, type, category, date)
VALUES
('Bus Travel', 300.00, 'expense', 'Travel', '2026-12-03');
