CREATE TABLE IF NOT EXISTS kitchen_inventory (
 owner TEXT PRIMARY KEY NOT NULL,
 revision TEXT NOT NULL,
 payload TEXT NOT NULL,
 last_op TEXT
);
