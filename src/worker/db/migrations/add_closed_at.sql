-- Migration: Add closed_at column to registers table
-- Run this with: wrangler d1 execute importbiz-db --file=src/worker/db/migrations/add_closed_at.sql

ALTER TABLE registers ADD COLUMN closed_at TEXT;
