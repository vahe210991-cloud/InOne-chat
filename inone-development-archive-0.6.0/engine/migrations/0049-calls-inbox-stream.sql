-- Calls use a dedicated authenticated device inbox stream for ringing/state/answered-elsewhere events.
ALTER TABLE inbox DROP CONSTRAINT IF EXISTS inbox_stream_check;
ALTER TABLE inbox
  ADD CONSTRAINT inbox_stream_check
  CHECK (stream IN ('to_device', 'security', 'device_list', 'room', 'calls'));
