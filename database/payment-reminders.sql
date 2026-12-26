USE expense_tracker;

CREATE TABLE IF NOT EXISTS payment_reminders (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    payment_name VARCHAR(150) NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    due_date DATE NOT NULL,
    recurrence ENUM('once', 'monthly') NOT NULL DEFAULT 'once',
    paid_at DATETIME NULL,
    expense_id INT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    INDEX idx_reminder_user_due (user_id, due_date),
    INDEX idx_reminder_expense (expense_id),
    CHECK (amount > 0)
);