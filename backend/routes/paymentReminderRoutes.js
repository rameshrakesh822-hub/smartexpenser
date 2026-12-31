const express = require('express');
const db = require('../config/db');

module.exports = function createReminderRoutes(authenticate) {
  const router = express.Router();
  router.use(authenticate);

  router.get('/', async (req, res) => {
    try {
      const [rows] = await db.query(
        `SELECT id, payment_name, amount, due_date, recurrence, paid_at,
          CASE
            WHEN paid_at IS NOT NULL THEN 'paid'
            WHEN due_date < CURDATE() THEN 'overdue'
            WHEN due_date = CURDATE() THEN 'due_today'
            ELSE 'upcoming'
          END AS status
         FROM payment_reminders
         WHERE user_id = ?
         ORDER BY (paid_at IS NOT NULL), due_date ASC`,
        [req.user.id]
      );
      res.json(rows);
    } catch (err) {
      console.error('List reminders:', err);
      res.status(500).json({ error: 'Could not load reminders' });
    }
  });

  router.post('/', async (req, res) => {
    const { payment_name, amount, due_date, recurrence = 'once' } = req.body;
    if (typeof payment_name !== 'string' || !payment_name.trim() ||
        payment_name.trim().length > 150 || !Number.isFinite(Number(amount)) ||
        Number(amount) <= 0 || Number(amount) > 9999999999.99 ||
        typeof due_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(due_date) ||
        !['once', 'monthly'].includes(recurrence)) {
      return res.status(400).json({ error: 'Enter valid payment details' });
    }
    try {
      const [result] = await db.query(
        `INSERT INTO payment_reminders
         (user_id, payment_name, amount, due_date, recurrence)
         VALUES (?, ?, ?, ?, ?)`,
        [req.user.id, payment_name.trim(), Number(amount), due_date, recurrence]
      );
      res.status(201).json({ id: result.insertId });
    } catch (err) {
      console.error('Create reminder:', err);
      res.status(500).json({ error: 'Could not create reminder' });
    }
  });

  router.patch('/:id', async (req, res) => {
    const { payment_name, amount, due_date, recurrence } = req.body;
    if (typeof payment_name !== 'string' || !payment_name.trim() ||
        payment_name.trim().length > 150 || !Number.isFinite(Number(amount)) ||
        Number(amount) <= 0 || Number(amount) > 9999999999.99 ||
        typeof due_date !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(due_date) ||
        !['once', 'monthly'].includes(recurrence)) {
      return res.status(400).json({ error: 'Enter valid payment details' });
    }
    try {
      const [result] = await db.query(
        `UPDATE payment_reminders
         SET payment_name = ?, amount = ?, due_date = ?, recurrence = ?
         WHERE id = ? AND user_id = ?`,
        [payment_name.trim(), Number(amount), due_date, recurrence, req.params.id, req.user.id]
      );
      if (!result.affectedRows) {
        const [rows] = await db.query(
          'SELECT id FROM payment_reminders WHERE id = ? AND user_id = ?',
          [req.params.id, req.user.id]
        );
        if (!rows.length) return res.status(404).json({ error: 'Reminder not found' });
      }
      res.json({ message: 'Reminder updated successfully' });
    } catch (err) {
      console.error('Update reminder:', err);
      res.status(500).json({ error: 'Could not update reminder' });
    }
  });

  router.delete('/:id', async (req, res) => {
    try {
      const [result] = await db.query(
        'DELETE FROM payment_reminders WHERE id = ? AND user_id = ?',
        [req.params.id, req.user.id]
      );
      if (!result.affectedRows) {
        return res.status(404).json({ error: 'Reminder not found' });
      }
      res.json({ message: 'Reminder deleted successfully' });
    } catch (err) {
      console.error('Delete reminder:', err);
      res.status(500).json({ error: 'Could not delete reminder' });
    }
  });

  router.patch('/:id/paid', async (req, res) => {
    try {
      const [rows] = await db.query(
        `SELECT payment_name, due_date, recurrence, paid_at,
                (due_date > CURDATE()) AS is_future
         FROM payment_reminders
         WHERE id = ? AND user_id = ?`,
        [req.params.id, req.user.id]
      );

      if (!rows.length || rows[0].paid_at) {
        return res.status(404).json({ error: 'Unpaid reminder not found' });
      }

      const reminder = rows[0];
      if (Number(reminder.is_future) === 1) {
        return res.status(409).json({
          error: 'This bill cannot be marked as paid before its due date.'
        });
      }

      const [result] = await db.query(
        `UPDATE payment_reminders
         SET due_date = CASE
               WHEN recurrence = 'monthly' THEN
                 DATE_ADD(
                   due_date,
                   INTERVAL GREATEST(
                     1,
                     TIMESTAMPDIFF(MONTH, due_date, CURDATE()) + 1
                   ) MONTH
                 )
               ELSE due_date
             END,
             paid_at = CASE WHEN recurrence = 'monthly' THEN NULL ELSE NOW() END
         WHERE id = ? AND user_id = ? AND paid_at IS NULL
           AND due_date <= CURDATE()`,
        [req.params.id, req.user.id]
      );

      if (!result.affectedRows) {
        return res.status(409).json({
          error: 'This bill is not due yet or has already been paid.'
        });
      }

      const [updatedRows] = await db.query(
        `SELECT due_date FROM payment_reminders WHERE id = ? AND user_id = ?`,
        [req.params.id, req.user.id]
      );

      res.json({
        message: `Successfully paid ${reminder.payment_name}`,
        payment_name: reminder.payment_name,
        next_due_date: reminder.recurrence === 'monthly' && updatedRows.length
          ? updatedRows[0].due_date
          : null
      });
    } catch (err) {
      console.error('Mark reminder paid:', err);
      res.status(500).json({ error: 'Could not update reminder' });
    }
  });

  return router;
};
