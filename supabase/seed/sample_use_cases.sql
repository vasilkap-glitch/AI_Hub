-- =====================================================================
-- AI Use-Case Tracker: sample use cases (made-up data only)
-- 12 records in 8 areas of 6 departments, all seven statuses, all five
-- AI tools (one with ai_tool = 'Other').
--
-- Run in Supabase -> SQL Editor, as postgres, after all migrations.
-- NOT before 20261224000001_departments_areas.sql: that migration stops
-- when there are use cases in the database.
-- As postgres the protect_use_case_fields trigger does not block the
-- statuses and manager comments below.
--
-- Needs these profiles to exist (full_name): 'Demo Manager', 'Ana test',
-- 'Bojan test'. The author is found by name and the area by its code, so
-- no ids are written here. Safe to run more than once: a record whose
-- author and title already exist is skipped.
-- =====================================================================

insert into public.use_cases
  (user_id, title, problem, ai_tool, ai_tool_other, area_id, hours_saved_per_week, status, manager_comment)
select s.user_id, s.title, s.problem, s.ai_tool, s.ai_tool_other, s.area_id, s.hours, s.status, s.comment
from (
  select
    (select id from public.profiles where full_name = v.author) as user_id,
    v.title,
    v.problem,
    v.ai_tool,
    v.ai_tool_other,
    (select id from public.areas where code = v.area)           as area_id,
    v.hours::numeric                                            as hours,
    v.status,
    v.comment
  from (values
    ('Demo Manager', 'Draft replies to customer emails',   'Answering the same customer questions by email takes a lot of time every week.', 'ChatGPT', null,    'sales-support',    3.5,  'In use',             'Good result, keep using it.'),
    ('Demo Manager', 'Summarize customer call notes',      'Call notes are long and the key points are easy to miss.',                       'Claude',  null,    'telesales',        2,    'Testing',            null),
    ('Ana test',     'Checklist for supplier invoices',    'Checking supplier invoices against orders is slow and easy to get wrong.',       'Copilot', null,    'finance',          4.25, 'In use',             'Saves real time at month end.'),
    ('Ana test',     'Explain budget variances',           'Variance reports are hard to read for colleagues outside finance.',              'Claude',  null,    'finance',          1.5,  'Idea',               null),
    ('Bojan test',   'Screen CVs against the job profile', 'Reading every CV by hand takes days when a position is open.',                   'Gemini',  null,    'other',            5,    'In use',             null),
    ('Bojan test',   'Draft onboarding welcome messages',  'Each new employee needs a personal welcome message.',                            'ChatGPT', null,    'other',            1,    'Rejected',           'Already covered by an existing template.'),
    ('Bojan test',   'Ideas for social media posts',       'Coming up with weekly post ideas takes too long.',                               'ChatGPT', null,    'digital-sales',    6,    'In use',             null),
    ('Bojan test',   'Translate product descriptions',     'Product descriptions must be available in several languages.',                   'Other',   'DeepL', 'product-category', 2.75, 'Committee approved', null),
    ('Ana test',     'Write SQL queries for reports',      'Simple report queries wait in the IT queue for days.',                           'Copilot', null,    'it',               3,    'In use',             null),
    ('Demo Manager', 'Draft answers for IT support',       'The same IT support questions come back every week.',                            'Claude',  null,    'it',               2.5,  'In development',     null),
    ('Ana test',     'Summarize delivery route plans',     'Dispatchers read long route plans before every shift.',                          'Gemini',  null,    'logistics',        1.5,  'Manager approved',   null),
    ('Bojan test',   'Write shipment delay notices',       'Customers must be told quickly when a shipment is late.',                        'Claude',  null,    'logistics',        4,    'In use',             'Approved for all dispatchers.')
  ) as v(author, title, problem, ai_tool, ai_tool_other, area, hours, status, comment)
) s
where s.user_id is not null
  and s.area_id is not null
  and not exists (
    select 1 from public.use_cases x
    where x.user_id = s.user_id and x.title = s.title
  );
