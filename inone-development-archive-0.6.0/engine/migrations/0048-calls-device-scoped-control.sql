-- Exact endpoint ownership for Beta 1.0 calls. Historical rows remain NULL and are never backfilled.
ALTER TABLE calls ADD COLUMN IF NOT EXISTS caller_device_id TEXT;
ALTER TABLE calls ADD COLUMN IF NOT EXISTS callee_device_id TEXT;
ALTER TABLE call_signals ADD COLUMN IF NOT EXISTS sender_device_id TEXT;

CREATE INDEX IF NOT EXISTS calls_caller_device_active
  ON calls(caller_id, caller_device_id) WHERE state IN ('ringing','connecting');
CREATE INDEX IF NOT EXISTS calls_callee_device_active
  ON calls(callee_id, callee_device_id) WHERE state IN ('ringing','connecting');
