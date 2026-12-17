CREATE TABLE IF NOT EXISTS telegram_sessions (chat_id TEXT PRIMARY KEY, state TEXT NOT NULL, updated_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS telegram_updates (update_id INTEGER PRIMARY KEY, chat_id TEXT NOT NULL, payload TEXT NOT NULL, next_chunk INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending', updated_at INTEGER NOT NULL);
