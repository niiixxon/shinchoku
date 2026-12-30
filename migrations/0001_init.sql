-- Study data (sessions, milestones, settings) as one versioned JSON document.
CREATE TABLE app_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Raising session_version signs out every device.
CREATE TABLE auth (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  session_version INTEGER NOT NULL
);
INSERT INTO auth VALUES (1, 1);

-- Times are Unix milliseconds. blocked_until is 0 when not blocked.
CREATE TABLE login_attempts (
  ip TEXT PRIMARY KEY,
  fails INTEGER NOT NULL,
  window_start INTEGER NOT NULL,
  blocked_until INTEGER NOT NULL
);

-- Latest WaniKani data. part is 'profile', 'assignments' or 'reviewStats'.
CREATE TABLE wk_cache (
  part TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  synced_at TEXT NOT NULL
);

-- WaniKani subjects never move level, so each level is fetched once.
CREATE TABLE wk_subjects (
  type TEXT NOT NULL,
  level INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (type, level)
);

-- Items reviewed per local day. WaniKani only keeps each item's LAST review date,
-- so its history shrinks over time. Counts here never go down.
CREATE TABLE review_days (
  date TEXT PRIMARY KEY,
  items INTEGER NOT NULL
);
