VERIFICATION LOG :-


(.venv) ankurkumar@Ankurs-MacBook-Air seatdesk % python -c "import sqlite3; db=sqlite3.connect('seatdesk.db'); print(*db.execute(open('sql/reports.sql').read().split(';')[0]).fetchall(), sep='\n'); db.close()"
('Bengaluru', 'Chennai', 6, 16440, 24)
('Chennai', 'Bengaluru', 9, 12230, 21)
('Bengaluru', 'Hyderabad', 11, 33070, 27)
('Hyderabad', 'Bengaluru', 7, 27900, 21)
('Pune', 'Mumbai', 8, 6620, 21)
('Mumbai', 'Pune', 10, 9730, 29)
('Mumbai', 'Goa', 7, 15450, 17)
('Goa', 'Mumbai', 16, 37440, 38)
('Pune', 'Goa', 8, 22100, 24)
('Hyderabad', 'Pune', 10, 14220, 18)
(.venv) ankurkumar@Ankurs-MacBook-Air seatdesk % python -c "import sqlite3; db=sqlite3.connect('seatdesk.db'); print(*db.execute(open('sql/reports.sql').read().split(';')[1]).fetchall(), sep='\n'); db.close()"
('AC Seater', 67750)
('AC Sleeper', 70000)
(.venv) ankurkumar@Ankurs-MacBook-Air seatdesk % python -c "import sqlite3; db=sqlite3.connect('seatdesk.db'); print(*db.execute(open('sql/reports.sql').read().split(';')[2]).fetchall(), sep='\n'); db.close()"
(13, 'Bengaluru', 'Hyderabad', 0)
(17, 'Hyderabad', 'Bengaluru', 0)
(20, 'Hyderabad', 'Bengaluru', 0)
(50, 'Hyderabad', 'Pune', 0)
(.venv) ankurkumar@Ankurs-MacBook-Air seatdesk % python -c "import sqlite3; db=sqlite3.connect('seatdesk.db'); print(*db.execute(open('sql/reports.sql').read().split(';')[3]).fetchall(), sep='\n'); db.close()"
(8, '2026-12-01 08:40:00')
(11, '2026-12-01 08:02:00')
(14, '2026-12-01 08:34:00')
(25, '2026-12-01 08:02:00')
(28, '2026-12-01 08:07:00')
(58, '2026-12-01 08:41:00')
(63, '2026-12-01 08:44:00')
(78, '2026-12-01 08:29:00')
(104, '2026-12-01 08:36:00')
(105, '2026-12-01 08:09:00')
(106, '2026-12-01 08:20:00')
(107, '2026-12-01 08:21:00')
(.venv) ankurkumar@Ankurs-MacBook-Air seatdesk % python -c "import sqlite3; db=sqlite3.connect('seatdesk.db'); print(*db.execute(open('sql/reports.sql').read().split(';')[4]).fetchall(), sep='\n'); db.close()"
('charge', 90, 195670)
('refund', 12, 12965)
(.venv) ankurkumar@Ankurs-MacBook-Air seatdesk % 