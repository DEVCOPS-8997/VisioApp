-- Owner: Tayyab (T1). users table DDL: see docs/DATABASE_DESIGN.md §2.
DROP TABLE IF EXISTS users;
CREATE TABLE users (
    id           INTEGER PRIMARY KEY,
    username     TEXT    NOT NULL UNIQUE,
    password     TEXT    NOT NULL,
    role         TEXT    NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    display_name TEXT    NOT NULL,
    email        TEXT    NOT NULL UNIQUE
);
