-- Qyzylorda Twin — Initial RBAC Users & Metadata Seed (002)

INSERT INTO users (id, username, full_name_ru, full_name_kk, role) VALUES
  ('resident_1', 'aygul.resident', 'Айгуль Серикова (Житель)', 'Айгүл Серікова (Тұрғын)', 'resident'),
  ('analyst_1', 'daniyar.analyst', 'Данияр Нурланов (Градоаналитик)', 'Данияр Нұрланов (Қала талдаушысы)', 'analyst'),
  ('admin_1', 'marat.admin', 'Марат Ермеков (Администратор)', 'Марат Ермеков (Әкімші)', 'admin')
ON CONFLICT (id) DO NOTHING;
