CREATE TABLE public.shift_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 30),
  start_time time NOT NULL,
  end_time time NOT NULL CHECK (end_time > start_time),
  break_minutes integer NOT NULL DEFAULT 0 CHECK (break_minutes BETWEEN 0 AND 240),
  created_at timestamptz DEFAULT now()
);

CREATE INDEX shift_types_user_id_idx ON public.shift_types (user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.shift_types TO authenticated;
GRANT ALL ON public.shift_types TO service_role;

ALTER TABLE public.shift_types ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Business owner manages shift types"
ON public.shift_types
FOR ALL
TO authenticated
USING (user_id = (select auth.uid()))
WITH CHECK (user_id = (select auth.uid()));