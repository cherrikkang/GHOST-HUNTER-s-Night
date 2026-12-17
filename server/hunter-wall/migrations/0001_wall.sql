CREATE TABLE wall_posts (
  id TEXT PRIMARY KEY NOT NULL,
  author TEXT NOT NULL,
  page INTEGER NOT NULL CHECK (page >= 1),
  slot INTEGER NOT NULL CHECK (slot BETWEEN 0 AND 7),
  x REAL NOT NULL,
  y REAL NOT NULL,
  tilt REAL NOT NULL CHECK (tilt BETWEEN -8 AND 8),
  color INTEGER NOT NULL CHECK (color BETWEEN 0 AND 3),
  shape TEXT NOT NULL CHECK (shape IN ('ghost', 'star')),
  UNIQUE (page, slot)
) STRICT;

CREATE TABLE wall_images (
  id TEXT PRIMARY KEY NOT NULL REFERENCES wall_posts(id) ON DELETE CASCADE,
  jpeg BLOB NOT NULL CHECK (length(jpeg) BETWEEN 1 AND 700000)
) STRICT;

-- Keep only the receipt, never the image, after deleting a post. A lost
-- response can be retried safely and deleting a post cannot reset throttling.
CREATE TABLE wall_uploads (
  id TEXT PRIMARY KEY NOT NULL,
  author TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  posted_at INTEGER NOT NULL,
  page INTEGER NOT NULL
) STRICT;
CREATE INDEX wall_uploads_author ON wall_uploads(author, posted_at);
CREATE INDEX wall_uploads_ip ON wall_uploads(ip_hash, posted_at);
CREATE INDEX wall_uploads_page ON wall_uploads(page);
