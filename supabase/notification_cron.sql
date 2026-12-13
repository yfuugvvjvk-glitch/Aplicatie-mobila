create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

do $$
begin
  if not exists (
    select 1 from vault.secrets where name = 'task_notification_dispatch_url'
  ) then
    perform vault.create_secret(
      'https://YOUR_PROJECT_REF.supabase.co/functions/v1/notification-dispatch',
      'task_notification_dispatch_url',
      'Internal TaskManager notification dispatcher URL'
    );
  end if;

  if not exists (
    select 1 from vault.secrets where name = 'task_notification_cron_secret'
  ) then
    perform vault.create_secret(
      'REPLACE_WITH_THE_SAME_RANDOM_SECRET_AS_NOTIFICATION_CRON_SECRET',
      'task_notification_cron_secret',
      'Authentication secret for the notification cron job'
    );
  end if;
end;
$$;

do $$
declare
  job_id bigint;
begin
  for job_id in
    select cron_job.jobid
    from cron.job as cron_job
    where cron_job.jobname = 'task-notification-dispatch'
  loop
    perform cron.unschedule(job_id);
  end loop;
end;
$$;

select cron.schedule(
  'task-notification-dispatch',
  '* * * * *',
  $job$
    select net.http_post(
      url := (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'task_notification_dispatch_url'
      ),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'task_notification_cron_secret'
        )
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 5000
    );
  $job$
);
