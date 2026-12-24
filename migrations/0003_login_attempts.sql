-- Failed admin logins, to slow down password guessing
CREATE TABLE login_attempts (
  ip TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE INDEX login_attempts_by_ip ON login_attempts (ip, at);
