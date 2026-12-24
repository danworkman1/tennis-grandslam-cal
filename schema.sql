CREATE TABLE IF NOT EXISTS subscribe_clicks (
  day TEXT NOT NULL,
  button TEXT NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (day, button)
);
