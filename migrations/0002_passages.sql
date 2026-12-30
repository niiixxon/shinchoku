-- Passages with their quiz, as JSON. source is 'claude' (written by it) or 'own' (pasted text).
-- result is the reader's own answers, once finished.
CREATE TABLE passages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  source TEXT NOT NULL,
  title TEXT NOT NULL,
  data TEXT NOT NULL,
  result TEXT
);

-- Requests to Claude per local day, so a day's cost has a ceiling.
CREATE TABLE claude_days (
  day TEXT PRIMARY KEY,
  used INTEGER NOT NULL
);
