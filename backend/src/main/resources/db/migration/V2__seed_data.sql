-- Demo data that matches the frontend's mock data. Prices are in Myanmar Kyat (KS).
-- Users are NOT seeded here: the admin account is created at startup from
-- application settings (see AdminAccountInitializer), so no password lives in SQL.

INSERT INTO theater (name, location, row_count, seats_per_row,
                     premium_rows, regular_rows, economy_rows,
                     premium_price, regular_price, economy_price, basic_price, status)
VALUES ('CINEMA 01', 'J Cineplex (Junction City)', 14, 12, 2, 3, 3, 26000, 12000, 11000, 5000, 'ACTIVE'),
       ('CINEMA 02', 'J Cineplex (Junction City)', 14, 12, 2, 3, 3, 26000, 12000, 11000, 5000, 'ACTIVE'),
       ('CINEMA 03', 'J Cineplex (Junction City)', 14, 12, 2, 3, 3, 26000, 12000, 11000, 5000, 'MAINTENANCE');

INSERT INTO theater_facility (theater_id, facility)
VALUES (1, '2D'), (1, '3D'), (1, 'IMAX'),
       (2, '2D'), (2, '3D'),
       (3, '2D');

INSERT INTO movie (title, description, duration_minutes, genre, rating, release_date, director, language, status)
VALUES ('Candyman', 'A return to the legend of Candyman.', 134, 'Horror', 3.0, '2021-08-25', 'Nia DaCosta', 'English', 'NOW_SHOWING'),
       ('Chaos Walking', 'A world where all thoughts can be heard.', 109, 'Sci-Fi', 3.0, '2021-02-24', 'Doug Liman', 'English', 'NOW_SHOWING'),
       ('Black Widow', 'Natasha Romanoff confronts the darker parts of her ledger.', 134, 'Action', 4.0, '2021-07-09', 'Cate Shortland', 'English', 'NOW_SHOWING'),
       ('Free Guy', 'A bank teller discovers he is a background character in a video game.', 115, 'Comedy', 4.0, '2021-08-13', 'Shawn Levy', 'English', 'NOW_SHOWING'),
       ('No Time to Die', 'Bond is pulled back in to rescue a kidnapped scientist.', 163, 'Action', 4.0, '2021-10-08', 'Cary Joji Fukunaga', 'English', 'NOW_SHOWING'),
       ('House of Gucci', 'The story of the Gucci family empire.', 157, 'Drama', 3.5, '2021-11-24', 'Ridley Scott', 'English', 'COMING_SOON');

INSERT INTO food_item (name, description, category, price, image)
VALUES ('Large Popcorn', 'Classic movie theater popcorn', 'Snacks', 6000, '🍿'),
       ('Medium Coke', 'Refreshing cola drink', 'Drinks', 3000, '🥤'),
       ('Nachos & Cheese', 'Crispy nachos with cheese sauce', 'Snacks', 5000, '🧀'),
       ('Hot Dog', 'Classic hot dog with mustard', 'Food', 4500, '🌭'),
       ('Candy Mix', 'Assorted movie theater candy', 'Snacks', 2500, '🍬'),
       ('Classic Combo', 'Large popcorn and two medium drinks', 'Combo', 11000, '🍿');

-- Showtimes for the next three days in the two active theaters.
INSERT INTO showtime (movie_id, theater_id, starts_at, format, status)
SELECT m.id, t.id, d.day + s.slot, CASE WHEN t.id = 1 THEN '3D' ELSE '2D' END, 'SCHEDULED'
FROM (SELECT id FROM movie WHERE status = 'NOW_SHOWING' AND id <= 3) m
CROSS JOIN (SELECT id FROM theater WHERE status = 'ACTIVE') t
CROSS JOIN (SELECT (current_date + i)::timestamp AS day FROM generate_series(1, 3) i) d
CROSS JOIN (VALUES (interval '10 hours'), (interval '14 hours 30 minutes'), (interval '19 hours')) s(slot)
WHERE (m.id + t.id) % 2 = 0 OR s.slot = interval '19 hours';
