-- BugSense Database Schema

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Tickets table
CREATE TABLE IF NOT EXISTS tickets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_number VARCHAR(50) UNIQUE NOT NULL,
    title VARCHAR(500) NOT NULL,
    description TEXT NOT NULL,
    component VARCHAR(100) NOT NULL,
    reporter VARCHAR(255),
    owner VARCHAR(255),

    -- ML predictions
    predicted_severity VARCHAR(10),
    severity_confidence DECIMAL(5,4),
    severity_probabilities JSONB,

    -- Actual severity (if labeled)
    actual_severity VARCHAR(10),

    -- Features
    duplicate_count INTEGER DEFAULT 0,
    reporter_bug_count INTEGER DEFAULT 1,

    -- Metadata
    status VARCHAR(50) DEFAULT 'open',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    processed_at TIMESTAMP,

    -- Indexes
    CONSTRAINT valid_predicted_severity CHECK (predicted_severity IN ('P0', 'P1', 'P2', 'P3')),
    CONSTRAINT valid_actual_severity CHECK (actual_severity IN ('P0', 'P1', 'P2', 'P3', NULL))
);

-- Feature importance tracking
CREATE TABLE IF NOT EXISTS feature_importance (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE,
    feature_name VARCHAR(100) NOT NULL,
    importance_score DECIMAL(10,6),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Model performance metrics
CREATE TABLE IF NOT EXISTS model_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    metric_name VARCHAR(100) NOT NULL,
    metric_value DECIMAL(10,6),
    metadata JSONB,
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Component statistics (for feature engineering)
CREATE TABLE IF NOT EXISTS component_stats (
    component VARCHAR(100) PRIMARY KEY,
    p0_count INTEGER DEFAULT 0,
    p1_count INTEGER DEFAULT 0,
    p2_count INTEGER DEFAULT 0,
    p3_count INTEGER DEFAULT 0,
    total_count INTEGER DEFAULT 0,
    avg_resolution_time INTERVAL,
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX idx_tickets_severity ON tickets(predicted_severity);
CREATE INDEX idx_tickets_component ON tickets(component);
CREATE INDEX idx_tickets_created_at ON tickets(created_at DESC);
CREATE INDEX idx_tickets_status ON tickets(status);
CREATE INDEX idx_tickets_ticket_number ON tickets(ticket_number);
CREATE INDEX idx_feature_importance_ticket ON feature_importance(ticket_id);

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_tickets_updated_at BEFORE UPDATE ON tickets
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- View for dashboard statistics
CREATE OR REPLACE VIEW ticket_statistics AS
SELECT
    COUNT(*) as total_tickets,
    COUNT(CASE WHEN predicted_severity = 'P0' THEN 1 END) as p0_count,
    COUNT(CASE WHEN predicted_severity = 'P1' THEN 1 END) as p1_count,
    COUNT(CASE WHEN predicted_severity = 'P2' THEN 1 END) as p2_count,
    COUNT(CASE WHEN predicted_severity = 'P3' THEN 1 END) as p3_count,
    AVG(severity_confidence) as avg_confidence,
    COUNT(CASE WHEN created_at > NOW() - INTERVAL '24 hours' THEN 1 END) as last_24h_count,
    COUNT(CASE WHEN status = 'open' THEN 1 END) as open_count
FROM tickets;
