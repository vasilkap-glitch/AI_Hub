-- =====================================================================
-- AI Use-Case Tracker: seed departments
-- Run after 20261214000001_init_schema.sql. Safe to run more than once.
-- =====================================================================

insert into public.departments (name) values
  ('Sales'),
  ('Finance'),
  ('HR'),
  ('Marketing'),
  ('IT'),
  ('Logistics')
on conflict (name) do nothing;
