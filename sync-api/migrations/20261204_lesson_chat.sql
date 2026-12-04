-- Separate owner-scoped AI chat queue; learning progress is untouched.
CREATE TABLE IF NOT EXISTS public.tomeng_lesson_chat (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  request_key uuid NOT NULL,
  phrase_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  question text NOT NULL CHECK (char_length(question) BETWEEN 1 AND 1000),
  history jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','done','failed')),
  result jsonb,
  error_code text,
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
  locked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  CONSTRAINT tomeng_lesson_chat_result_done CHECK ((status = 'done') = (result IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS tomeng_lesson_chat_idempotent ON public.tomeng_lesson_chat (user_id, request_key);
CREATE INDEX IF NOT EXISTS tomeng_lesson_chat_owner_created ON public.tomeng_lesson_chat (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS tomeng_lesson_chat_pending ON public.tomeng_lesson_chat (created_at) WHERE status = 'pending';
GRANT SELECT, INSERT, UPDATE ON public.tomeng_lesson_chat TO tomeng_sync_api;
GRANT SELECT, UPDATE ON public.tomeng_lesson_chat TO tomeng_speaking_worker;
