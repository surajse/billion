-- AI Traffic Gravity — Hostinger MySQL / MariaDB Schema
-- Import directly via Hostinger hPanel -> Databases -> phpMyAdmin

CREATE TABLE IF NOT EXISTS users (
  id                   VARCHAR(36) PRIMARY KEY,
  email                VARCHAR(255) UNIQUE NOT NULL,
  plan                 ENUM('free', 'pro', 'agency') DEFAULT 'free',
  dodo_customer_id     VARCHAR(128) NULL,
  dodo_subscription_id VARCHAR(128) NULL,
  subscription_status  VARCHAR(40) DEFAULT 'none',
  credits_balance      INT DEFAULT 100,
  created_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sites (
  id              VARCHAR(36) PRIMARY KEY,
  user_id         VARCHAR(36) NOT NULL,
  hostname        VARCHAR(255) NOT NULL,
  site_key        VARCHAR(64) UNIQUE NOT NULL,
  min_score_alert INT DEFAULT 65,
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sites_user (user_id)
);

CREATE TABLE IF NOT EXISTS scans (
  id          VARCHAR(36) PRIMARY KEY,
  site_id     VARCHAR(36) NULL,
  url         VARCHAR(512) NOT NULL,
  score       TINYINT UNSIGNED NOT NULL,
  grade       CHAR(1) NOT NULL,
  report_json JSON NOT NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_scans_site_time (site_id, created_at)
);

CREATE TABLE IF NOT EXISTS ai_events (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  site_key    VARCHAR(64) NOT NULL DEFAULT 'default',
  engine      VARCHAR(40) NOT NULL,
  source_type ENUM('ai_referral', 'possible_dark_ai') NOT NULL,
  path        VARCHAR(255) NOT NULL,
  referrer    VARCHAR(255) DEFAULT '',
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_events_site_time (site_key, created_at)
);

CREATE TABLE IF NOT EXISTS processed_webhooks (
  webhook_id   VARCHAR(128) PRIMARY KEY,
  event_type   VARCHAR(80) NOT NULL,
  processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
