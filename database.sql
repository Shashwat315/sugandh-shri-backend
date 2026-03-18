-- ============================================================
-- Sugandh Shri — MySQL Database Setup
-- Run this file once in MySQL Workbench to create all tables
-- ============================================================

CREATE DATABASE IF NOT EXISTS sugandh_shri
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE sugandh_shri;

-- Users table
CREATE TABLE IF NOT EXISTS users (
  id            INT           AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100)  NOT NULL,
  email         VARCHAR(150)  NOT NULL UNIQUE,
  phone         VARCHAR(20),
  password_hash VARCHAR(255)  NOT NULL,
  avatar        VARCHAR(10)   DEFAULT '',
  role          ENUM('customer','admin') DEFAULT 'customer',
  is_verified   BOOLEAN       DEFAULT FALSE,
  reset_token   VARCHAR(255),
  reset_expires DATETIME,
  created_at    TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Addresses table
CREATE TABLE IF NOT EXISTS addresses (
  id          INT           AUTO_INCREMENT PRIMARY KEY,
  user_id     INT           NOT NULL,
  label       VARCHAR(50)   DEFAULT 'Home',
  full_name   VARCHAR(100)  NOT NULL,
  phone       VARCHAR(20),
  line1       VARCHAR(200)  NOT NULL,
  line2       VARCHAR(200),
  city        VARCHAR(100)  NOT NULL,
  state       VARCHAR(100)  NOT NULL,
  pin_code    VARCHAR(10)   NOT NULL,
  country     VARCHAR(50)   DEFAULT 'India',
  is_default  BOOLEAN       DEFAULT FALSE,
  created_at  TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Orders table
CREATE TABLE IF NOT EXISTS orders (
  id               INT           AUTO_INCREMENT PRIMARY KEY,
  user_id          INT,
  order_number     VARCHAR(30)   NOT NULL UNIQUE,
  status           ENUM('pending','confirmed','packed','dispatched','delivered','cancelled') DEFAULT 'pending',
  subtotal         DECIMAL(10,2) NOT NULL,
  shipping         DECIMAL(10,2) DEFAULT 0.00,
  total            DECIMAL(10,2) NOT NULL,
  payment_method   VARCHAR(50),
  payment_id       VARCHAR(100),
  shipping_address JSON,
  notes            TEXT,
  created_at       TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- Order items table
CREATE TABLE IF NOT EXISTS order_items (
  id           INT           AUTO_INCREMENT PRIMARY KEY,
  order_id     INT           NOT NULL,
  product_id   INT           NOT NULL,
  product_name VARCHAR(150)  NOT NULL,
  product_slug VARCHAR(100),
  price        DECIMAL(10,2) NOT NULL,
  quantity     INT           NOT NULL DEFAULT 1,
  subtotal     DECIMAL(10,2) NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

-- Wishlist table
CREATE TABLE IF NOT EXISTS wishlists (
  id           INT       AUTO_INCREMENT PRIMARY KEY,
  user_id      INT       NOT NULL,
  product_id   INT       NOT NULL,
  product_name VARCHAR(150) NOT NULL,
  added_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_wish (user_id, product_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Newsletter table
CREATE TABLE IF NOT EXISTS newsletter (
  id            INT       AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(150) NOT NULL UNIQUE,
  name          VARCHAR(100),
  is_active     BOOLEAN   DEFAULT TRUE,
  subscribed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Done
SELECT 'All tables created successfully' AS Status;
