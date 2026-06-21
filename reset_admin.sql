-- حذف حساب المدير القديم (إن وجد) لتجنب أي تعارض
DELETE FROM users WHERE email = 'admin@kida-iq.com';

-- إضافة حساب المدير الجديد (كلمة المرور المشفّرة أدناه تعادل: 123456)
INSERT INTO users (full_name, email, password_hash, role) VALUES ('المدير العام', 'admin@kida-iq.com', '$2b$10$ytmn7GxFDMDh7KkJosL0xeYdwz0h.bQuuCok281EliH9DYmdITuVe', 'admin');